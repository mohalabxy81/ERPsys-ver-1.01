# Production Vendor Platform Dockerfile (Zero Customer ERP code or customer business DB credentials)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S vendor && adduser -S vendor -G vendor

COPY --from=deps --chown=vendor:vendor /app/node_modules ./node_modules
COPY --chown=vendor:vendor package.json ./package.json
COPY --chown=vendor:vendor apps ./apps
COPY --chown=vendor:vendor packages ./packages
COPY --chown=vendor:vendor prisma ./prisma

RUN mkdir -p /app/data /app/keys /app/artifacts \
  && chown -R vendor:vendor /app/data /app/keys /app/artifacts

USER vendor
EXPOSE 4100 4200 4300

HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "const p=process.env.HEALTH_PORT||4200;fetch('http://127.0.0.1:'+p+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/licensing-api/src/server.ts"]
