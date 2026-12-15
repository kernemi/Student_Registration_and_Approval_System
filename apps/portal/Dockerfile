# Multi-stage build for @uniflow/portal.
# Build context is the repository root because the portal imports the
# @uniflow/design-system workspace package.
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/portal/package.json apps/portal/
COPY packages/design-system/package.json packages/design-system/
RUN npm ci --workspace @uniflow/portal --workspace @uniflow/design-system --include-workspace-root --no-audit --no-fund

COPY apps/portal apps/portal
COPY packages/design-system packages/design-system
# VITE_* values are baked at build time. The compose build passes the API base
# (empty = same-origin /api behind the gateway) as a build arg.
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build -w @uniflow/design-system && npm run build -w @uniflow/portal

FROM nginx:alpine AS runtime
COPY apps/portal/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/portal/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
