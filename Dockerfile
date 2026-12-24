FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit && mkdir -p /data && chown node:node /data
COPY server.js commentary.js database.js scorecard.js scoreview.js groq.js push.js recap.js voice.js pwa.js sw.js ./
COPY index.html style.css stadium.svg icon192.png icon512.png manifest.webmanifest ./
ENV NODE_ENV=production DB_PATH=/data/match.db
USER node
EXPOSE 3000
CMD ["node","server.js"]
