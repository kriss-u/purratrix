# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
RUN npm install -g pnpm@12.3.4
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@purratrix/api..."

# The runtime needs no package manager: the server and the migrator are started with node directly, so nothing writes outside /tmp.
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=root:root /app /app
WORKDIR /app/apps/api
USER node
EXPOSE 4000
# Node runs the TypeScript sources itself by stripping the types; there is no build step.
CMD ["node", "src/server.ts"]
