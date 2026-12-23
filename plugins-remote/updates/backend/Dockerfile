# syntax=docker/dockerfile:1
# Backend do plugin "Mural de novidades" (cms.updates). Contexto de build: raiz do repositório.
ARG NODE_IMAGE=node:26-alpine
FROM ${NODE_IMAGE}
WORKDIR /srv
COPY plugins-remote/updates/backend/package.json ./
RUN --mount=type=cache,target=/root/.npm npm install --omit=dev --no-audit --no-fund
COPY plugins-remote/updates/backend/server.mjs ./
COPY plugins-remote/updates/package/plugin.json ./package/plugin.json
COPY packages/contracts/proto ./proto
ENV PROTO_ROOT=/srv/proto MANIFEST_PATH=/srv/package/plugin.json DATA_DIR=/data PORT=50070
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 50070
HEALTHCHECK --interval=10s --timeout=3s --retries=6 CMD nc -z 127.0.0.1 50070 || exit 1
CMD ["node", "server.mjs"]
