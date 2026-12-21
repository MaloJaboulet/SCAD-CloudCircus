# build stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
RUN npm run build

# runtime stage: static files + reverse proxy to the API Gateway.
# nginx substitutes GATEWAY_URL and API_KEY from the environment at start-up
# (API_KEY is mounted from Secret Manager on Cloud Run).
FROM nginx:1.27-alpine
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV NGINX_ENVSUBST_FILTER="^(GATEWAY_URL|API_KEY)$"
EXPOSE 8080
