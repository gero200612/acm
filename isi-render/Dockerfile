# Render de los videos de «Isi te cuenta» con HyperFrames (Chrome sin pantalla + ffmpeg). Solo lo usa el editor, por la red interna.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-liberation libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2 libx11-xcb1 libxshmfence1 \
  && rm -rf /var/lib/apt/lists/*
ENV HYPERFRAMES_CACHE_DIR=/opt/hf NODE_ENV=production HYPERFRAMES_TELEMETRY=0 DO_NOT_TRACK=1
RUN npm install -g hyperframes@0.10.44 && mkdir -p /opt/hf /trabajos && chown -R node:node /opt/hf /trabajos && chmod 700 /opt/hf
USER node
RUN hyperframes browser ensure
WORKDIR /app
COPY --chown=node:node server.mjs ./
EXPOSE 4100
CMD ["node", "server.mjs"]
