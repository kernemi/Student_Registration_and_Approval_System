FROM nginx:alpine
COPY backend/gateway/render.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1:${PORT:-8080}/healthz >/dev/null || exit 1
