FROM node:26-slim

WORKDIR /app
COPY package*.json ./
COPY index.js ./

EXPOSE 8080
ENTRYPOINT ["node", "index.js"]
