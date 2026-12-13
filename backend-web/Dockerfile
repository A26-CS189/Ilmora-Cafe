# Template Dockerfile untuk backend-web (Express + Better Auth + Sequelize)
# Aktif setelah package.json dan src/server.js diinisialisasi pada fase Backend Web.
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
