FROM node:26-slim
LABEL authors="malo"

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY src ./src

ENTRYPOINT ["node", "src/scraper.js"]
