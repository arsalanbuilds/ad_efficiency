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

An interactive simulation for exploring how an ad decision unfolds. A miniature 3D studio guides you through a fictional visitor, an ad choice, a bid, a simulated response and the result. A Flask API powers the journey, and a separate comparison explores three selection strategies.

**[Open the live demo](https://11arsalan-ad-auction-env.hf.space/)** · The hosted Space may take a little time to wake up.

> **Live demo status:** The linked Space currently runs the earlier dashboard. The 3D journey described below is available when running this repository locally; it has not yet been deployed to the Space.

## Explore the decision studio

The animated studio follows a single decision: **Visitor → Choose ad → Set bid → Response → Result**. Select a card in the scene or the form, then see the server's simulated response and remaining budget. Back and replay show the recorded outcome without submitting the decision again.

Rotate the scene with the mouse, keyboard or camera buttons. Pause motion or use your system's reduced-motion preference; an illustration fallback is available when WebGL is unavailable. Three.js is included locally.

## What you can explore

- **Decision story (`/`):** explore up to ten simulated ad decisions with an isolated session.
- **Strategy comparison (`/compare`):** compare an interest-matching rule, random selection and your own choices over 30 paired runs with three fictional visitors.
- **Experiments (`/experiments`):** explore the existing classifier training, predictor, audience, A/B and what-if demonstrations.
- **API:** inspect observations, submit choices, and retrieve episode state and scores.

## Try the dashboard

1. Run the project locally and open the home page. Meet the fictional visitor and review their interests.
2. Choose an ad, set a bid in simulation units, and see the sampled click outcome and reward.
3. Use **Back** to review the same decision or continue to the next one; use **Compare** to explore different strategies.
4. Open **Experiments** for the separate classifier and calculator demonstrations.

The bid is the cost of showing an ad in this simulation. It affects the remaining budget and can affect the reward; it does not change the click probability or compete against other bidders.

## Data and interpretation

By default, when no Criteo sample file is present, the dashboard creates a synthetic dataset. `/health` reports the active source. The API auction environment separately generates its own synthetic users and simulated clicks; it does not use the Criteo dataset to generate its episodes.

The dashboard training model is separate from the checkpoint used by the predictor, A/B comparison, and audience demos. Training does not update that predictor. Financial outputs and the what-if calculator are illustrative simulations, not measured advertising performance or actual ROI. The calculator uses classification accuracy as a conversion proxy; this is a simplifying assumption, not a valid estimate of real campaign conversions. No external benchmark results are claimed here.

The optional `criteo_sample.tsv` should have the Criteo format: a label, 13 numeric fields, and 26 categorical fields separated by tabs. Alternatively, set `CRITEO_DATA_PATH` to a local sample. The dashboard reads up to 50,000 rows. The bundled checkpoint lacks its original fitted scaler; its illustrative input mapping is not validated against Criteo features.

## Reproduce a local CTR experiment

The project includes `scripts/train_criteo.py` for an experiment with a locally supplied, labeled sample. It preserves the source order for an 80/20 split, fits scaling on the training portion only, and saves the fitted scaler with the model. It uses the 13 numerical columns; the 26 categorical fields are not used. Data and generated artifacts are not included in this repository.

```bash
python scripts/train_criteo.py --data /path/to/criteo_sample.tsv --output criteo-results --epochs 10
```

The report contains ROC AUC, log loss, and accuracy for the model and a constant-probability baseline. Results describe the supplied sample and split, not a benchmark of the separate dashboard predictor or real-world campaign results.

The dataset is credited to Criteo and was used in the [Display Advertising Challenge](https://www.kaggle.com/competitions/criteo-display-ad-challenge). Criteo also describes a [noncommercial release](https://ailab.criteo.com/kaggle-contest-dataset-now-available-academic-use/). Obtain data separately and check the applicable terms for your source and intended use; no dataset is redistributed here.

The story uses isolated in-memory sessions; the classifier and experiment dashboard maintain shared state within the server process. A restart clears sessions. This is a prototype, not a production advertising system.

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
| `/compare` | GET, POST | Show or run the illustrative paired-strategy comparison |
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

The Dockerfile installs CPU-only PyTorch and the pinned Space dependencies, with an allowlist that excludes local datasets and model checkpoints from the image. The local packaging inventory has been reviewed, but a Docker build and in-container startup have not yet been verified. See [SETUP.md](SETUP.md) for the local runtime and test instructions.

## Tests

```bash
python -m unittest discover -s tests -v
```

The Python suite covers the journey, session isolation, comparisons, synthetic data reporting and dashboard behavior. With Node.js installed, run `node --test tests/test_session.mjs tests/test_world.mjs` and `node tests/test_training_ui.cjs` for the session, 3D-state and training-reset checks.

## Technology

Python, Flask, Three.js, vanilla JavaScript, PyTorch, NumPy, pandas, scikit-learn, Pydantic, and Chart.js.


