FROM node:22-alpine AS base
RUN corepack enable

# ── deps: instala só as deps do api_node (não instala front/python) ───────────
FROM base AS deps
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY api_node/package.json  ./api_node/
COPY contracts/package.json ./contracts/
COPY shared/package.json    ./shared/
COPY front/package.json     ./front/
RUN pnpm install --frozen-lockfile --filter api_node

# ── builder: compila TypeScript ───────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules          ./node_modules
COPY --from=deps /app/api_node/node_modules ./api_node/node_modules
# workspace config necessário para o pnpm 11 encontrar allowBuilds
COPY pnpm-workspace.yaml package.json ./
COPY shared/   ./shared/
COPY api_node/ ./api_node/
WORKDIR /app/api_node
RUN pnpm db:generate && pnpm build

# ── runner: imagem final enxuta ───────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 fastify
# Copia virtual store + node_modules do pacote (symlinks relativos funcionam)
COPY --from=builder /app/node_modules          ./node_modules
COPY --from=builder /app/api_node/node_modules ./api_node/node_modules
COPY --from=builder /app/api_node/dist         ./api_node/dist
COPY --from=builder /app/api_node/prisma       ./api_node/prisma
COPY --from=builder /app/api_node/package.json ./api_node/
WORKDIR /app/api_node
USER fastify
EXPOSE 3001
CMD ["node", "dist/index.js"]
