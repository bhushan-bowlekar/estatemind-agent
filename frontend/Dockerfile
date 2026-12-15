# ===============================
# frontend/Dockerfile: the Next.js website (for docker compose; Vercel builds it itself)
# ===============================
# NEXT_PUBLIC_API_URL is put into the browser code at build time, so it is a build arg.
#   docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:8000 -t estatemind-web frontend
# ===============================

# 1) install packages
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2) build (output: "standalone" = a small server.js with only the files it needs)
FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# 3) run: no source code or dev packages, normal user
FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
