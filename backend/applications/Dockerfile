# Multi-stage build for @uniflow/applications.
# Build context is the repository root so the workspace package
# @uniflow/auth-middleware is available (see docker-compose.yml).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/tsconfig.base.json backend/
COPY backend/auth-middleware/package.json backend/auth-middleware/
COPY backend/applications/package.json backend/applications/
RUN npm ci --workspace @uniflow/applications --workspace @uniflow/auth-middleware --include-workspace-root --no-audit --no-fund

COPY backend/auth-middleware backend/auth-middleware
COPY backend/applications backend/applications
RUN npm run build -w @uniflow/auth-middleware && npm run build -w @uniflow/applications

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/auth-middleware/package.json backend/auth-middleware/
COPY --from=build /app/backend/auth-middleware/dist backend/auth-middleware/dist
COPY --from=build /app/backend/applications/package.json ./package.json
COPY --from=build /app/backend/applications/dist ./dist

USER node
EXPOSE 3002
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1:3002/healthz >/dev/null || exit 1
CMD ["node", "dist/index.js"]

