# syntax=docker/dockerfile:1

FROM node:26-alpine AS base
RUN npm install -g pnpm@12.30.1
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json

RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/server apps/server
COPY apps/web apps/web

RUN pnpm build
RUN pnpm --filter @cdi/server deploy --prod --legacy /prod/server

FROM node:26-alpine AS runner
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    WEB_DIST_DIR=/app/public \
    TELEMETRY_DIR=/app/data/telemetry \
    MIGRATIONS_DIR=/app/drizzle

WORKDIR /app

COPY --from=build --chown=node:node /prod/server ./
COPY --from=build --chown=node:node /app/apps/server/drizzle ./drizzle
COPY --from=build --chown=node:node /app/apps/web/dist ./public

RUN mkdir -p /app/data/telemetry && chown -R node:node /app/data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/index.js"]
