#!/usr/bin/env bash
# Starts the legacy Azure App Service deployment. Takes no arguments and reads PORT from
# the environment. Prepares persistent storage, restores the workspace symlink, applies
# database migrations, and replaces the shell with the Node server.
set -e
export NODE_ENV=production

cd /home/site/wwwroot

echo "[startup] Creating data directory..."
mkdir -p /home/data

echo "[startup] Restoring workspace symlinks..."
mkdir -p node_modules/@familypassportmap
ln -sfn /home/site/wwwroot/packages/shared node_modules/@familypassportmap/shared

echo "[startup] Running database migrations..."
cd /home/site/wwwroot/apps/server
npx prisma migrate deploy 2>&1

echo "[startup] Starting server on port ${PORT:-8080}..."
cd /home/site/wwwroot
exec node apps/server/dist/index.js
