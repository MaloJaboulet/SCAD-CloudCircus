FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src

# Scrape once and exit; the scheduler starts the container again.
CMD ["node", "src/index.js"]
