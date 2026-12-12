FROM python:3.11-slim

WORKDIR /app

COPY requirements-space.txt .
RUN pip install --no-cache-dir torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements-space.txt

# Explicit runtime inputs prevent copying local datasets, checkpoints or Git history.
COPY app.py environment.py comparison.py ./
COPY templates/index.html templates/compare.html templates/experiments.html ./templates/
COPY static/css/story.css static/css/compare.css ./static/css/
COPY static/images/decision-world.png ./static/images/
COPY static/js/session.mjs static/js/story.js static/js/world.js static/js/world-state.mjs static/js/scene-batch.mjs ./static/js/
COPY static/vendor/three/LICENSE.txt static/vendor/three/three.module.min.js ./static/vendor/three/

EXPOSE 7860
ENV PYTHONUNBUFFERED=1
CMD ["python", "app.py"]
