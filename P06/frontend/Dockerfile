# build stage
FROM node:22-alpine AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY openapi.yaml ../openapi.yaml
RUN npm run build

# runtime stage: static files + reverse proxy to the API Gateway.
# nginx substitutes GATEWAY_URL and API_KEY from the environment at start-up
# (API_KEY is mounted from Secret Manager on Cloud Run).
FROM nginx:1.31-alpine
COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html
ENV NGINX_ENVSUBST_FILTER="^(GATEWAY_URL|API_KEY)$"
EXPOSE 8080
