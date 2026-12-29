FROM node:26-bookworm-slim AS frontend-build

WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
ENV NODE_ENV=production
ENV VITE_API_URL=/
RUN npm run build


FROM node:26-bookworm-slim AS backend-build

WORKDIR /build
COPY backend/package*.json ./
RUN npm ci --omit=dev


FROM python:3.14-slim-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx libatomic1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=backend-build /usr/local/bin/node /usr/local/bin/node

WORKDIR /app

COPY ai-service/requirements-runtime.txt /app/ai-service/
RUN pip install --no-cache-dir \
    -r /app/ai-service/requirements-runtime.txt

COPY ai-service/main.py /app/ai-service/
COPY ai-service/scam_detector.py /app/ai-service/
COPY ai-service/portable_model_v5.py /app/ai-service/
COPY ai-service/scamshield_model_hindi_v5.json /app/ai-service/

COPY backend/pg/ /app/backend/pg/
COPY backend/package.json backend/security.js backend/engine.js backend/urlReputation.js backend/urlScanner.js /app/backend/
COPY backend/moderation/page.js /app/backend/moderation/
COPY backend/moderation/web/ /app/backend/moderation/web/
COPY --from=backend-build /build/node_modules /app/backend/node_modules

COPY --from=frontend-build /build/dist /app/frontend/dist

COPY nginx.conf /etc/nginx/nginx.conf
COPY deploy-pg/launch.sh /app/launch.sh
RUN sed -i 's/\r$//' /app/launch.sh && bash -n /app/launch.sh && node --version && nginx -t
ENV NODE_ENV=production
EXPOSE 10000
CMD ["bash", "/app/launch.sh"]
