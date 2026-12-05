# ingest-worker (Coolify application). Build context: monorepo root.
# One long-lived process: fetch queue (Firecrawl, proxy basic), parse queue, job finalization and webhooks.

FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN corepack enable

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
# pnpm.patchedDependencies: install needs the patch files.
COPY patches patches
COPY packages/domain/package.json packages/domain/
COPY packages/db/package.json packages/db/
COPY packages/ingest-core/package.json packages/ingest-core/
COPY packages/ingest/package.json packages/ingest/
RUN pnpm install --frozen-lockfile --filter @kit/ingest...
COPY packages/domain packages/domain
COPY packages/db packages/db
COPY packages/ingest-core packages/ingest-core
COPY packages/ingest packages/ingest
RUN pnpm --filter @kit/domain build && pnpm --filter @kit/db build && pnpm --filter @kit/ingest-core build && pnpm --filter @kit/ingest build

FROM base AS runtime
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY packages/domain/package.json packages/domain/
COPY packages/db/package.json packages/db/
COPY packages/ingest-core/package.json packages/ingest-core/
COPY packages/ingest/package.json packages/ingest/
RUN pnpm install --frozen-lockfile --prod --filter @kit/ingest...
COPY --from=build /app/packages/domain/dist packages/domain/dist
COPY --from=build /app/packages/db/dist packages/db/dist
COPY --from=build /app/packages/ingest-core/dist packages/ingest-core/dist
COPY --from=build /app/packages/ingest/dist packages/ingest/dist
WORKDIR /app/packages/ingest
USER node
CMD ["node", "dist/worker-main.js"]
