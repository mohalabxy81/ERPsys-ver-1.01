# Production Customer ERP Dockerfile (Contains ZERO Vendor Admin code or private keys)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p /app/public && npx prisma generate && npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN addgroup -S erpsys && adduser -S erpsys -G erpsys

COPY --from=builder --chown=erpsys:erpsys /app/package.json ./package.json
COPY --from=builder --chown=erpsys:erpsys /app/node_modules ./node_modules
COPY --from=builder --chown=erpsys:erpsys /app/.next ./.next
COPY --from=builder --chown=erpsys:erpsys /app/public ./public
COPY --from=builder --chown=erpsys:erpsys /app/prisma ./prisma
COPY --from=builder --chown=erpsys:erpsys /app/next.config.ts ./next.config.ts

RUN mkdir -p /var/erpsys/backups /var/erpsys/attachments /var/erpsys/updates \
  && chown -R erpsys:erpsys /var/erpsys

USER erpsys
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npm", "run", "start"]
