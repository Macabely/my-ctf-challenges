FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f

ADD --chmod=0755 --checksum=sha256:c125df9762b0c7233459087bb840c0e5dbfc4d9690ee227f1ed8994f4d51d2e0 \
    https://raw.githubusercontent.com/reproducible-containers/repro-sources-list.sh/v0.1.4/repro-sources-list.sh \
    /usr/local/bin/repro-sources-list.sh
RUN repro-sources-list.sh

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates wget \
  && wget -qO /tmp/google-chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
  && apt-get install -y --no-install-recommends /tmp/google-chrome.deb \
  && rm -f /tmp/google-chrome.deb \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PUPPETEER_EXECUTABLE_PATH=/opt/google/chrome/chrome

RUN mkdir -p /etc/opt/chrome/policies/managed \
  && echo '{"HttpsOnlyMode": "force_enabled"}' > /etc/opt/chrome/policies/managed/policy.json

RUN groupadd --system pptruser \
  && useradd --system --gid pptruser --create-home pptruser

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/

USER pptruser
EXPOSE 3000

CMD ["node", "src/server.js"]
