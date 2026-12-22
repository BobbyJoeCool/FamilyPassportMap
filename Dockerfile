# FamilyPassportMap's production image for Voyager (docs/Phase-13-Sign-In-Methods.md, "Move to
# Voyager"). One container runs one Node process: Express serves the API, the photos and the built
# web app on port 8080. The SQLite database and uploaded photos live in /app/data, which compose.yaml
# mounts from the server's disk so they survive rebuilds.
#
# Two stages: "build" has the C/C++ toolchain that native modules (better-sqlite3) need when no
# prebuilt binary matches, installs everything and builds; the final image copies only the result,
# so compilers never ship to production.

# ---- Stage 1: install and build ----
# Node 24 on Debian (bookworm), the "slim" variant: small, but with the glibc the native modules
# need. Same Node major as CI.
FROM node:24-bookworm-slim AS build
# python3, make and g++: what node-gyp needs to compile a native module from source.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Set before npm ci, because apps/server's postinstall runs `prisma generate`, which reads them.
ENV DATA_DIR=/app/data DATABASE_URL=file:/app/data/app.db
# Copy workspace build inputs explicitly. Prisma's postinstall needs the schema and config.
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/server/package.json apps/server/prisma.config.ts apps/server/tsconfig.json ./apps/server/
COPY apps/server/prisma ./apps/server/prisma
COPY apps/web/package.json apps/web/index.html apps/web/vite.config.ts apps/web/tsconfig*.json ./apps/web/
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
RUN npm ci
COPY apps/server/src ./apps/server/src
COPY apps/web/src ./apps/web/src
COPY apps/web/public ./apps/web/public
COPY apps/web/scripts ./apps/web/scripts
COPY packages/shared/src ./packages/shared/src
# The web type check includes the demo's shared API contract tests.
COPY packages/shared/contract ./packages/shared/contract
RUN CHECKPOINT_DISABLE=1 npm run build && npm prune --omit=dev --ignore-scripts

# Assemble the runtime tree without the build inputs. Preserve the npm workspace layout so node
# can follow workspace symlinks and resolve dependencies installed below a workspace.
RUN mkdir -p /runtime/apps/server /runtime/apps/web /runtime/packages/shared \
  && cp -a package.json node_modules /runtime/ \
  && cp -a apps/server/package.json apps/server/prisma.config.ts apps/server/prisma apps/server/dist /runtime/apps/server/ \
  && cp -a apps/web/package.json apps/web/dist /runtime/apps/web/ \
  && cp -a packages/shared/package.json packages/shared/dist /runtime/packages/shared/ \
  && for workspace in apps/server packages/shared; do \
       if [ -d "$workspace/node_modules" ]; then cp -a "$workspace/node_modules" "/runtime/$workspace/" || exit 1; fi; \
     done

# ---- Stage 2: the image that runs ----
FROM node:24-bookworm-slim
# openssl: Prisma's migration engine links against it.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV DATA_DIR=/app/data DATABASE_URL=file:/app/data/app.db NODE_ENV=production PORT=8080
COPY --from=build /runtime/ /app/
EXPOSE 8080
# On every start: apply any new database migrations, then run the server. `exec` makes Node the
# container's main process, so `docker compose stop` reaches it directly and it shuts down cleanly.
CMD ["sh", "-c", "cd apps/server && /app/node_modules/.bin/prisma migrate deploy && cd /app && exec node apps/server/dist/index.js"]
