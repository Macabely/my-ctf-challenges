FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY index.html ./
COPY src/ ./src/
RUN npm run build

FROM nginx:alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae

COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 80

