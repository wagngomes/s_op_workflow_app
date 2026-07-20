FROM node:22-alpine AS base
RUN corepack enable

# ── deps: instala só as deps do front ────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY front/package.json     ./front/
COPY api_node/package.json  ./api_node/
COPY contracts/package.json ./contracts/
COPY shared/package.json    ./shared/
RUN pnpm install --frozen-lockfile --filter front

# ── builder: compila Next.js ──────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules       ./node_modules
COPY --from=deps /app/front/node_modules ./front/node_modules
# workspace config necessário para o pnpm 11 encontrar allowBuilds
COPY pnpm-workspace.yaml package.json ./
COPY front/ ./front/
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/front
RUN pnpm build

# ── runner: imagem final enxuta ───────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
# outputFileTracingRoot aponta para a raiz do workspace, então o standalone
# espelha essa estrutura: server.js fica em front/server.js
COPY --from=builder /app/front/.next/standalone      ./
COPY --from=builder /app/front/.next/static          ./front/.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000
CMD ["node", "front/server.js"]
