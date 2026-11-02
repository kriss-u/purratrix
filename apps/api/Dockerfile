FROM node:22-alpine AS deps
RUN npm install -g pnpm@12.3.4
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@ecm/api..." \
 && pnpm --filter @ecm/api db:generate

FROM node:22-alpine AS runtime
RUN npm install -g pnpm@12.3.4
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app /app
USER node
EXPOSE 4000
CMD ["pnpm", "--filter", "@ecm/api", "start"]
