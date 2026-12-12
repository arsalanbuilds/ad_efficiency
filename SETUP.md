# Run locally

Requires Python 3.11+ (3.12 recommended) and optionally Node.js for JavaScript tests.

From this app directory on Windows PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-local.txt
.\.venv\Scripts\python.exe -m pip install torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe app.py
```

Open http://127.0.0.1:7860. The decision journey is at `/`. The paired strategy comparison is at `/compare`. The preserved classifier, model comparison, audience, calculator and old journey experiments are at `/experiments`.

Run commands from the repository root so templates and local artifacts resolve correctly.

## Checks

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
node tests/test_training_ui.cjs
node --test tests/test_session.mjs tests/test_world.mjs
```

Tests assume synthetic fallback data. Do not put a Criteo sample in this checkout when running the synthetic-data tests. No training dataset is needed for the main journey. The optional upstream checkpoint remains local; without it the existing predictor experiment uses random weights and must be labeled accordingly.

## Portability
The 3D engine is vendored under `static/vendor/three/` with its MIT license; no Node package install or external asset service is needed. For isolated real-WebGL lifecycle checks, run `.venv\Scripts\python.exe -B tests/serve_world_checks.py`, open http://127.0.0.1:7861, and read the on-page PASS/FAIL report. Stop that test server when finished. It serves only the test fixture and public static files; it does not load Criteo data or model artifacts.

Virtual environments are machine-specific: recreate `.venv` on another machine instead of copying it. There are no API keys required for this local simulation. Keep data and newly trained model artifacts outside version control.

## Scope
The story uses the synthetic environment and is independent of Criteo and the classifier experiments. The server holds sessions in memory; restarting it clears episodes. It is a local prototype, not a production multi-user service.
