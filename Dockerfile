FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* && npm install -g pnpm@10.28.2
WORKDIR /app
RUN mkdir -p /models /keys && chown node:node /models /keys /app
USER node
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node prisma ./prisma
RUN pnpm install --frozen-lockfile && pnpm exec prisma generate
COPY --chown=node:node . .
RUN pnpm build
CMD ["node","dist/apps/api/index.js"]
