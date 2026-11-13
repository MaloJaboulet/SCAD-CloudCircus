FROM node:26-slim
LABEL authors="malo"

RUN apt-get update && apt-get install -y build-essential python3 make && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY src ./src

EXPOSE 3000
ENTRYPOINT ["node", "src/server.js"]
