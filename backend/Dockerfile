FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN node src/db/migrate.js
EXPOSE 3001
CMD ["node", "src/app.js"]
