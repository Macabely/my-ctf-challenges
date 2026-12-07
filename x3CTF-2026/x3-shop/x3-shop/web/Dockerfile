FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c

RUN apk add --no-cache openssl \
  && mkdir -p /certs && chown node:node /certs

ENV NODE_ENV=production

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/

USER node
EXPOSE 80 443

CMD ["node", "src/server.js"]
