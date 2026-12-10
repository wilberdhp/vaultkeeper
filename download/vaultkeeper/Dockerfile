# F7-03 — Imagen de producción VaultKeeper.
# Multi-stage: dependencias → build → runtime mínimo con solo producción.
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# El secret de auth NO se incluye: el build no lo necesita (rutas dinámicas).
RUN npx prisma generate && npx next build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Usuario no privilegiado (checklist SEC §9)
RUN addgroup -S vaultkeeper && adduser -S vaultkeeper -G vaultkeeper
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/prisma ./prisma
USER vaultkeeper
EXPOSE 3000
#healthcheck: la app responde en el puerto expuesto
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/auth/ok >/dev/null 2>&1 || exit 1
CMD ["npx", "next", "start", "-p", "3000"]
