#!/bin/bash
# Starts MySQL and then the app. If one of them stops, the container stops too, and the host starts it again.
mysqld --defaults-file=/app/demo/mysql.cnf &
until mysqladmin -u root --socket=/data/mysql.sock ping >/dev/null 2>&1; do
  kill -0 $! 2>/dev/null || exit 1
  sleep 0.3
done
mysql -u root --socket=/data/mysql.sock </app/server/db/create-user.sql

# A new secret at every start is fine here: it only means that visitors choose their role again.
export JWT_SECRET="${JWT_SECRET:-$(node -p 'crypto.randomBytes(32).toString("hex")')}"
node src/index.js &

trap 'kill $(jobs -p)' TERM INT
wait -n
kill $(jobs -p) 2>/dev/null
wait
