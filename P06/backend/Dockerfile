# Container flavour (Cloud Run). The Wasm flavour is built with `npm run build:wasm` and run with Spin.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build:node

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/dist/server.js ./server.js
USER node
EXPOSE 8080
CMD ["node", "server.js"]
