FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# Dependensi dulu agar layer cache tidak ikut invalid saat kode berubah.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY scripts ./scripts
COPY schema.sql seed.sql ./

USER node
EXPOSE 5000
CMD ["node", "src/server.js"]
