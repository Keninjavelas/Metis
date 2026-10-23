FROM node:22-alpine

WORKDIR /app

# Enable corepack for modern package managers if needed, or just use npm
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/

RUN npm ci

# Copy source
COPY apps/web ./apps/web
COPY packages ./packages

# Build-time public configuration (Next.js inlines NEXT_PUBLIC_* at build time)
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_ENABLE_BILLING=false
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_ENABLE_BILLING=$NEXT_PUBLIC_ENABLE_BILLING
RUN npm run build:web

EXPOSE 3000

CMD ["npm", "run", "start:web"]
