# syntax=docker/dockerfile:1
# Backends dos plugins de exemplo. Contexto de build: raiz do repositório.
ARG NODE_IMAGE=node:26-alpine
FROM ${NODE_IMAGE}
WORKDIR /srv/tools/plugin-backends
COPY tools/plugin-backends/package.json tools/plugin-backends/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund
COPY tools/plugin-backends/*.mjs ./
COPY packages/contracts/proto /srv/packages/contracts/proto
COPY plugins /srv/plugins
COPY plugins-remote /srv/plugins-remote
ENV DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
USER node
HEALTHCHECK --interval=10s --timeout=3s --retries=6 CMD nc -z 127.0.0.1 50071 || exit 1
CMD ["node", "host.mjs"]
