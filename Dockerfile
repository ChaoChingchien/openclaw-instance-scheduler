# Server stage
FROM node:22-alpine AS server

WORKDIR /app

# Copy root workspace config
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/server/package.json ./packages/server/

# Install dependencies
RUN npm install

# Copy source code
COPY packages/shared/ ./packages/shared/
COPY packages/server/ ./packages/server/

# Build shared package
RUN npm run build -w packages/shared

EXPOSE 3001

CMD ["npm", "run", "start", "-w", "packages/server"]

# Web stage
FROM node:22-alpine AS web

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/web/package.json ./packages/web/

RUN npm install

COPY packages/shared/ ./packages/shared/
COPY packages/web/ ./packages/web/

RUN npm run build -w packages/shared

EXPOSE 3000

CMD ["npm", "run", "start", "-w", "packages/web"]
