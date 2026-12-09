---
title: Ad Auction Efficiency Environment
emoji: ⚡
colorFrom: blue
colorTo: green
sdk: docker
pinned: false
license: mit
tags:
  - openenv
  - reinforcement-learning
  - advertising
  - pytorch
---

# Ad Auction Efficiency Environment

An experimental ad-auction simulator and dashboard for exploring ad selection, bidding, and click prediction. The project includes a Flask API for running short agent episodes and a visual dashboard for training and inspecting model behavior.

**[Open the live demo](https://11arsalan-ad-auction-env.hf.space/)** · The hosted Space may take a little time to wake up.

## What you can explore

- Run ten-step simulated ad-auction episodes at three difficulty levels.
- Inspect an observation, select an ad and bid, then receive a reward and an episode score.
- Train a fresh classifier in the dashboard and compare its accuracy with a majority-class baseline.
- Explore an illustrative A/B comparison, audience visualization, what-if calculator, and user journey.

## Try the dashboard

1. Open the live demo and check the data-source notice at the top.
2. Select **Start Live Training** to watch loss and held-out accuracy change. Use **Reset** to start over.
3. Open **A/B comparison** or **Audience** to explore the separate predictor demo.
4. Try the **What-if calculator** with different inputs. Its output is an illustrative simulation, not a forecast or measured ROI.

## Data and interpretation

By default, when no Criteo sample file is present, the dashboard creates a synthetic dataset. `/health` reports the active source. The API auction environment separately generates its own synthetic users and simulated clicks; it does not use the Criteo dataset to generate its episodes.

The dashboard training model is separate from the checkpoint used by the predictor, A/B comparison, and audience demos. Training does not update that predictor. Financial outputs and the what-if calculator are illustrative simulations, not measured advertising performance or actual ROI. The calculator uses classification accuracy as a conversion proxy; this is a simplifying assumption, not a valid estimate of real campaign conversions. No external benchmark results are claimed here.

The optional `criteo_sample.tsv` should have the Criteo format: a label, 13 numeric fields, and 26 categorical fields separated by tabs. The dashboard reads up to 50,000 rows. The bundled checkpoint lacks its original fitted scaler; its illustrative input mapping is not validated against Criteo features.

## Reproduce a local CTR experiment

The project includes `scripts/train_criteo.py` for an experiment with a locally supplied, labeled sample. It preserves the source order for an 80/20 split, fits scaling on the training portion only, and saves the fitted scaler with the model. It uses the 13 numerical columns; the 26 categorical fields are not used. Data and generated artifacts are not included in this repository.

```bash
python scripts/train_criteo.py --data /path/to/criteo_sample.tsv --output criteo-results --epochs 10
```

The report contains ROC AUC, log loss, and accuracy for the model and a constant-probability baseline. Results describe the supplied sample and split, not a benchmark of the separate dashboard predictor or real-world campaign results.

The dataset is credited to Criteo and was used in the [Display Advertising Challenge](https://www.kaggle.com/competitions/criteo-display-ad-challenge). Criteo also describes a [noncommercial release](https://ailab.criteo.com/kaggle-contest-dataset-now-available-academic-use/). Obtain data separately and check the applicable terms for your source and intended use; no dataset is redistributed here.

Dashboard training and demo state are shared within the running server process. API sessions are kept in memory and are not persistent. This is a prototype, not a production advertising system.

## API quick start

```python
import requests

base = "https://11arsalan-ad-auction-env.hf.space"
session = "example-session"

health = requests.get(f"{base}/health", timeout=30).json()
print("Data source:", health["data_source"])

response = requests.post(
    f"{base}/reset", json={"task": "easy", "session_id": session}, timeout=30
)
response.raise_for_status()
observation = response.json()["observation"]

done = False
while not done:
    ad = "tech_ad" if observation["user_tech_interest"] > 0.6 else "general_ad"
    response = requests.post(
        f"{base}/step",
        json={"session_id": session, "selected_ad": ad, "bid_amount": 10.0},
        timeout=30,
    )
    response.raise_for_status()
    result = response.json()
    observation, done = result["observation"], result["done"]

response = requests.post(f"{base}/grade", json={"session_id": session}, timeout=30)
response.raise_for_status()
print(response.json())
```

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/health` | GET | Service status and active dashboard data source |
| `/tasks` | GET | Available episode tasks |
| `/reset` | POST | Start an API episode for a session ID |
| `/step` | POST | Submit an ad selection and bid |
| `/state` | GET | Inspect a session using the `session_id` query parameter |
| `/grade` | POST | Score an episode |
| `/dashboard_reset` | POST | Reset dashboard training state and model |

## Run locally

Requires Python 3.11 or newer. From the repository root:

```bash
git clone https://github.com/arsalanbuilds/ad_efficiency.git
cd ad_efficiency
python -m venv .venv
# Activate .venv using the command for your shell
pip install -r requirements.txt
python app.py
```

Open [http://localhost:7860](http://localhost:7860). You can also build and run the included Dockerfile:

```bash
docker build -t ad-auction-env .
docker run -p 7860:7860 ad-auction-env
```

The Docker image installs the CPU-only PyTorch build and the pinned Space dependencies in `requirements-space.txt`. The broader `requirements.txt` also supports the optional project scripts.

## Tests

```bash
python -m unittest discover -s tests -v
```

The Python tests cover synthetic data reporting, the training reset, and the illustrative calculator. With Node.js installed, run `node tests/test_training_ui.cjs` to check the browser-side reset behavior.

## Technology

Python, Flask, PyTorch, NumPy, pandas, scikit-learn, Pydantic, and Chart.js.


