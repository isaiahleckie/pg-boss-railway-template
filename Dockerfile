# Pinned Node 22 (Jod LTS). The dashboard's react-router@8 transitive dep needs
# >=22.22, so we pin a recent 22.x patch instead of an unpinned `22-alpine` tag.
# Pinned to the multi-arch manifest digest of node:22.23.5-alpine so rebuilds
# cannot silently pull a different image than the one tested.
FROM node:22.23.5-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694

ENV NODE_ENV=production

# Keep V8 heap small on Railway; tune with `docker stats` if needed.
ENV NODE_OPTIONS="--max-old-space-size=160"

WORKDIR /app

# Install dependencies first (better layer caching).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Copy application source.
COPY src ./src

# Run as the non-root `node` user (already defined in the node image).
USER node

EXPOSE 3000

# Liveness check against the dashboard child process. Uses the port the
# dashboard listens on (PORT env var, or 3000 fallback).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:$${PORT:-3000}/" >/dev/null 2>&1 || exit 1

CMD ["node", "src/index.js"]