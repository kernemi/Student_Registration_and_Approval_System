# Multi-stage build for @uniflow/payments.
# Build context is the repository root so the workspace package
# @uniflow/auth-middleware is available (see docker-compose.yml).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/tsconfig.base.json backend/
COPY backend/auth-middleware/package.json backend/auth-middleware/
COPY backend/payments/package.json backend/payments/
RUN npm ci --workspace @uniflow/payments --workspace @uniflow/auth-middleware --include-workspace-root --no-audit --no-fund

COPY backend/auth-middleware backend/auth-middleware
COPY backend/payments backend/payments
RUN npm run build -w @uniflow/auth-middleware && npm run build -w @uniflow/payments

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/auth-middleware/package.json backend/auth-middleware/
COPY --from=build /app/backend/auth-middleware/dist backend/auth-middleware/dist
COPY --from=build /app/backend/payments/package.json ./package.json
COPY --from=build /app/backend/payments/dist ./dist

USER node
EXPOSE 3004
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1:3004/healthz >/dev/null || exit 1
CMD ["node", "dist/index.js"]

