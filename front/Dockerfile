# Multi-stage build for @uniflow/front.
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY front/package.json front/
RUN npm ci --workspace @uniflow/front --include-workspace-root --no-audit --no-fund

COPY front front
# VITE_* values are baked at build time. The compose build passes the API base
# (empty = same-origin /api behind the gateway) as a build arg.
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build -w @uniflow/front

FROM nginx:alpine AS runtime
COPY front/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/front/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
