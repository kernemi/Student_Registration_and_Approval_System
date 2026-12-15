# Multi-stage build for @uniflow/reports.
# Build context is the repository root so the workspace package
# @uniflow/auth-middleware is available (see docker-compose.yml).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/auth-middleware/package.json packages/auth-middleware/
COPY services/reports/package.json services/reports/
RUN npm ci --workspace @uniflow/reports --workspace @uniflow/auth-middleware --include-workspace-root --no-audit --no-fund

COPY packages/auth-middleware packages/auth-middleware
COPY services/reports services/reports
RUN npm run build -w @uniflow/auth-middleware && npm run build -w @uniflow/reports

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/auth-middleware/package.json packages/auth-middleware/
COPY --from=build /app/packages/auth-middleware/dist packages/auth-middleware/dist
COPY --from=build /app/services/reports/package.json ./package.json
COPY --from=build /app/services/reports/dist ./dist

USER node
EXPOSE 3006
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1:3006/healthz >/dev/null || exit 1
CMD ["node", "dist/index.js"]

