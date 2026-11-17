FROM node:26-slim
LABEL authors="malo"

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY src ./src

EXPOSE 3000
ENTRYPOINT ["node", "src/server.js"]
