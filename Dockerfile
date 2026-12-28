FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build && rm -rf dist/.vite

FROM python:3.12-slim
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY --from=web /web/dist /www
USER 10001:10001
CMD ["gunicorn","--no-control-socket","--bind","0.0.0.0:8000","--workers","2","--threads","3","--timeout","45","backend.wsgi:application"]
