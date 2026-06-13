FROM node:22-alpine

WORKDIR /app

# Enable corepack for modern package managers if needed, or just use npm
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/

RUN npm install

# Copy source
COPY apps/web ./apps/web
COPY packages ./packages

# Build
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build:web

EXPOSE 3000

CMD ["npm", "run", "start:web", "--workspace", "web"]
