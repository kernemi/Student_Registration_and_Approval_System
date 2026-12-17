# Multi-stage build for @uniflow/notifications.
# Build context is the repository root so the workspace package
# @uniflow/auth-middleware is available (see docker-compose.yml).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/auth-middleware/package.json packages/auth-middleware/
COPY services/notifications/package.json services/notifications/
RUN npm ci --workspace @uniflow/notifications --workspace @uniflow/auth-middleware --include-workspace-root --no-audit --no-fund

COPY packages/auth-middleware packages/auth-middleware
COPY services/notifications services/notifications
RUN npm run build -w @uniflow/auth-middleware && npm run build -w @uniflow/notifications

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/auth-middleware/package.json packages/auth-middleware/
COPY --from=build /app/packages/auth-middleware/dist packages/auth-middleware/dist
COPY --from=build /app/services/notifications/package.json ./package.json
COPY --from=build /app/services/notifications/dist ./dist

USER node
EXPOSE 3005
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1:3005/healthz >/dev/null || exit 1
CMD ["node", "dist/index.js"]

