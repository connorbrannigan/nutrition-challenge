# Two images, built from the repository root by compose.prod.yaml:
#   api: runs the TypeScript directly on Node (research R1)
#   web: the built web app inside Caddy

FROM node:24-slim AS api
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --omit=dev --workspace apps/api && npm cache clean --force
COPY apps/api/src apps/api/src
WORKDIR /app/apps/api
USER node
CMD ["node", "src/server.ts"]

FROM node:24-slim AS web-build
WORKDIR /app
COPY package.json package-lock.json .npmrc tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --workspace apps/web
COPY packages/contracts packages/contracts
COPY apps/web apps/web
RUN npm run build --workspace apps/web

FROM caddy:2 AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv
