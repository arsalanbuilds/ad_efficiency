"""Train a reproducible numeric-feature CTR baseline from a local Criteo TSV."""
import argparse
import hashlib
import json
import platform
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
import torch
from sklearn.metrics import accuracy_score, log_loss, roc_auc_score
from sklearn.preprocessing import StandardScaler
from torch import nn


class ClickModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.network = nn.Sequential(nn.Linear(13, 64), nn.ReLU(), nn.Linear(64, 32), nn.ReLU(), nn.Linear(32, 1))

    def forward(self, values):
        return self.network(values).squeeze(-1)


def digest(path):
    result = hashlib.sha256()
    with open(path, 'rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()


def run(args):
    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    columns = ['label'] + [f'n{i}' for i in range(13)] + [f'c{i}' for i in range(26)]
    df = pd.read_csv(args.data, sep='\t', header=None, names=columns, nrows=args.max_rows, usecols=range(14))
    if len(df) < 20 or not df['label'].isin([0, 1]).all():
        raise ValueError('Expected at least 20 labeled rows with binary click labels.')
    y = df['label'].to_numpy(dtype=np.float32)
    X = df[columns[1:14]].apply(pd.to_numeric, errors='raise').fillna(0).to_numpy(dtype=np.float32)
    split = int(len(X) * 0.8)  # Keep the chronological order of the source file.
    scaler = StandardScaler().fit(X[:split])
    train = np.clip(scaler.transform(X[:split]), -10, 10).astype(np.float32)
    test = np.clip(scaler.transform(X[split:]), -10, 10).astype(np.float32)
    if len(np.unique(y[split:])) != 2:
        raise ValueError('The held-out split needs both click and non-click examples for ROC AUC.')
    model = ClickModel()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    loss_fn = nn.BCEWithLogitsLoss()
    generator = torch.Generator().manual_seed(args.seed)
    dataset = torch.utils.data.TensorDataset(torch.from_numpy(train), torch.from_numpy(y[:split]))
    loader = torch.utils.data.DataLoader(dataset, batch_size=1024, shuffle=True, generator=generator)
    model.train()
    for _ in range(args.epochs):
        for features, labels in loader:
            optimizer.zero_grad()
            loss = loss_fn(model(features), labels)
            loss.backward()
            optimizer.step()
    model.eval()
    with torch.no_grad():
        probabilities = torch.sigmoid(model(torch.from_numpy(test))).numpy()
    baseline = float(y[:split].mean())
    baseline_predictions = np.full(len(test), baseline)
    report = {'input_sha256': digest(args.data), 'rows': len(X), 'train_rows': split, 'test_rows': len(test),
              'train_click_rate': baseline, 'test_click_rate': float(y[split:].mean()), 'seed': args.seed,
              'epochs': args.epochs, 'split': 'chronological 80/20',
              'versions': {'python': platform.python_version(), 'numpy': np.__version__,
                           'pandas': pd.__version__, 'scikit_learn': sklearn.__version__, 'torch': str(torch.__version__)},
              'model': {'roc_auc': float(roc_auc_score(y[split:], probabilities)),
                        'log_loss': float(log_loss(y[split:], probabilities, labels=[0, 1])),
                        'accuracy': float(accuracy_score(y[split:], probabilities >= .5))},
              'constant_baseline': {'roc_auc': .5, 'log_loss': float(log_loss(y[split:], baseline_predictions, labels=[0, 1])),
                                    'accuracy': float(accuracy_score(y[split:], baseline_predictions >= .5))}}
    args.output.mkdir(parents=True, exist_ok=True)
    torch.save({'model_state': model.state_dict(), 'scaler_mean': scaler.mean_.tolist(),
                'scaler_scale': scaler.scale_.tolist(), 'features': columns[1:14], 'report': report}, args.output / 'model_bundle.pt')
    (args.output / 'metrics.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--max-rows', type=int, default=50000)
    parser.add_argument('--epochs', type=int, default=10)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()
    if args.epochs < 1 or args.max_rows < 20:
        parser.error('epochs must be positive and max-rows must be at least 20')
    run(args)

