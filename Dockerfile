# syntax=docker/dockerfile:1

# ---- 1. pasang dependensi ----
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json ./
# `npm ci` butuh package-lock.json yang sinkron. Jika belum (mis. setelah menambah dependensi), pakai `npm install`.
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

# ---- 2. build ----
FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Font Google diunduh saat build, jadi proses build butuh internet. Hasilnya sudah menyatu di image.
RUN npm run build

# ---- 3. jalankan ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Jayapura \
    EVIDENCE_DIR=/data/evidence
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
 && mkdir -p /data/evidence && chown -R nextjs:nodejs /data
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Skema database: dijalankan otomatis saat aplikasi pertama kali terhubung ke database
COPY --from=builder --chown=nextjs:nodejs /app/db ./db
USER nextjs
EXPOSE 3000
VOLUME ["/data/evidence"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 || exit 1
CMD ["node", "server.js"]
