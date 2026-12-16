# Backend Web Ilmora Cafe: Node.js + Express + JWT + PostgreSQL (pg)
# `npm start` menyiapkan database (schema + migrasi + data contoh, aman diulang) lalu menjalankan server.
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
