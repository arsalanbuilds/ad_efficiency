FROM python:3.11-slim

WORKDIR /app

COPY requirements-space.txt .
RUN pip install --no-cache-dir torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements-space.txt

COPY . .

EXPOSE 7860

ENV PYTHONUNBUFFERED=1

CMD ["python", "app.py"]

