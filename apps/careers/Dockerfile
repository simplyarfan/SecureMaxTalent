# Build stage
FROM node:20-alpine AS builder

# Install dependencies
RUN apk add --no-cache libc6-compat

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY turbo.json ./
COPY apps/careers/package*.json ./apps/careers/
COPY packages/database/package*.json ./packages/database/
COPY packages/ui/package*.json ./packages/ui/
COPY packages/utils/package*.json ./packages/utils/
COPY packages/auth/package*.json ./packages/auth/

# Install dependencies
RUN npm ci --legacy-peer-deps

# Copy source code
COPY apps/careers ./apps/careers
COPY packages ./packages
COPY tsconfig.json ./

# Generate Prisma client
WORKDIR /app/packages/database
RUN npx prisma generate

# Build the careers app
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build --workspace=apps/careers

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Set environment
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy standalone build
COPY --from=builder /app/apps/careers/.next/standalone ./
COPY --from=builder /app/apps/careers/.next/static ./apps/careers/.next/static
COPY --from=builder /app/apps/careers/public ./apps/careers/public

# Set ownership
RUN chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 3001

ENV PORT=3001
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/api/health || exit 1

CMD ["node", "apps/careers/server.js"]
