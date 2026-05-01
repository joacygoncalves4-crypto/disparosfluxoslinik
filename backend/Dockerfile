FROM node:20-alpine

WORKDIR /app

# Deps nativas do better-sqlite3
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Cria dirs persistentes
RUN mkdir -p /app/data /app/uploads

EXPOSE 3001

CMD ["node", "src/app.js"]
