# Build stage: install deps, generate prisma client, build Next.js
FROM node:20-alpine AS builder
RUN apk add --no-cache openssl
WORKDIR /app
# Copy source before dependencies so prisma generate (postinstall) can find the schema
COPY . .
RUN npm ci
RUN npx prisma generate
RUN npm run build

# Production stage: minimal image running `next start`
FROM node:20-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Prisma needs the Client, and Next.js standalone needs node_modules
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["npm", "run", "start"]
