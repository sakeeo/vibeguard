# Dashboard lokal VibeGuard dalam container (opsional). Jalankan:
#   docker build -t vibeguard .
#   docker run --rm -p 127.0.0.1:4317:4317 -v vibeguard-data:/data --read-only --tmpfs /tmp vibeguard
# Buka tautan ber-token yang dicetak di log. Petakan port HANYA ke 127.0.0.1.

FROM node:22-bookworm-slim AS build
# Alat kompilasi sebagai cadangan: bila unduhan binary prebuilt better-sqlite3 gagal,
# node-gyp mengompilasi dari sumber (butuh python3, make, g++).
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000
WORKDIR /src
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile \
 && VIBEGUARD_DATA_DIR=/tmp/vg-build VIBEGUARD_NO_WORKER=1 pnpm build \
 && pnpm --filter vibeguard build

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    VIBEGUARD_DATA_DIR=/data \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    NEXT_TELEMETRY_DISABLED=1 \
    # Filesystem read-only: Chromium & Node menulis profil/cache ke HOME → arahkan ke /tmp (tmpfs).
    HOME=/tmp
WORKDIR /app
COPY --from=build /src /app
# Chromium headless + dependensi sistem (butuh root), lalu turunkan hak ke user non-root.
RUN node /app/packages/collector/node_modules/playwright-core/cli.js install --with-deps chromium-headless-shell \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4317
# Di dalam container server mendengarkan 0.0.0.0 (dibatasi lewat pemetaan port ke 127.0.0.1 di host).
# Proteksi token lokal + cek Host/Origin tetap aktif.
CMD ["node", "apps/web/scripts/start.mjs", "start", "--host", "0.0.0.0", "--port", "4317"]
