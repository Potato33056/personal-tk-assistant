FROM node:24-bookworm-slim
WORKDIR /app
COPY operations-service/package.json operations-service/package-lock.json ./operations-service/
RUN npm --prefix ./operations-service ci --omit=dev --ignore-scripts
COPY operations-service/server.mjs operations-service/index.html operations-service/web.js operations-service/web.css ./operations-service/
COPY src/operations-model.js src/operations-ui.js ./src/
USER node
CMD ["node", "operations-service/server.mjs"]
