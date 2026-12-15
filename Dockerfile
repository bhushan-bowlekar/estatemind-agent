# ===============================
# Dockerfile: the backend API (FastAPI + LangGraph agent)
# ===============================
# Build: docker build -t estatemind-agent-api .
# Run:   docker run -p 8000:8000 --env-file .env estatemind-agent-api
# Render builds this file and sets PORT itself.
# ===============================

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# packages first, so code changes do not reinstall them (Docker layer cache)
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY src ./src

# run as a normal user, not root; data/ is only used with SQLite
RUN useradd --create-home --uid 10001 app && mkdir -p data && chown app:app data
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.getenv(\"PORT\", \"8000\")}/health', timeout=4)"

# --proxy-headers: Render sits in front as a proxy (real client IP / https)
CMD ["sh", "-c", "exec uvicorn src.api.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
