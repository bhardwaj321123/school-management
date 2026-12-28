# The public demo in one container: the app and its own small MySQL.
# Nothing has to be kept, because the demo makes its data new at every start.
# For a real school, use a MySQL server with backups instead. See "Put it online" in the README.

FROM node:22-bookworm-slim AS build
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server ./
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

FROM mysql:8.4
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app/client/dist /app/client/dist
COPY --from=build /app/server /app/server
COPY demo/mysql.cnf demo/start.sh /app/demo/

# The app does not run as root. The empty database is made now, so that the container starts faster.
RUN useradd --uid 1000 app \
  && mkdir -p /data /app/server/uploads && chown app /data /app/server/uploads
USER app
RUN mysqld --defaults-file=/app/demo/mysql.cnf --initialize-insecure

ENV NODE_ENV=production DEMO_MODE=true PORT=4000 TRUST_PROXY=1 \
    DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=school DB_PASSWORD=school DB_NAME=school DB_CONNECTIONS=5 MAX_PHOTO_MEGAPIXELS=3
WORKDIR /app/server
EXPOSE 4000
ENTRYPOINT []
CMD ["bash", "/app/demo/start.sh"]
