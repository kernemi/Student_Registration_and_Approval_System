# Multi-stage build for @p7/payments.
# Build context is the repository root so the workspace package
# @p7/auth-middleware is available (see docker-compose.yml).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/auth-middleware/package.json packages/auth-middleware/
COPY services/payments/package.json services/payments/
RUN npm ci --workspace @p7/payments --workspace @p7/auth-middleware --include-workspace-root --no-audit --no-fund

COPY packages/auth-middleware packages/auth-middleware
COPY services/payments services/payments
RUN npm run build -w @p7/auth-middleware && npm run build -w @p7/payments

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/auth-middleware/package.json packages/auth-middleware/
COPY --from=build /app/packages/auth-middleware/dist packages/auth-middleware/dist
COPY --from=build /app/services/payments/package.json ./package.json
COPY --from=build /app/services/payments/dist ./dist

USER node
EXPOSE 3004
CMD ["node", "dist/index.js"]
