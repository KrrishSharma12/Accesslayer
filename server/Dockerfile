FROM node:22-bookworm-slim

WORKDIR /app

# Copy all workspace manifests so npm ci matches package-lock.json cleanly
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/package.json
COPY server/package.json ./server/package.json
COPY extension/package.json ./extension/package.json
COPY dashboard/package.json ./dashboard/package.json
COPY demo-site/package.json ./demo-site/package.json

# Install only shared + server workspaces cleanly
RUN npm ci --workspace=shared --workspace=server --include-workspace-root

# Install Playwright Chromium and required OS libraries
RUN npx playwright install --with-deps chromium

# Copy source and build shared + server
COPY tsconfig.base.json ./
COPY shared ./shared
COPY server ./server

RUN npm run build --workspace=shared && npm run build --workspace=server

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["sh", "-c", "node server/dist/seed.js && node server/dist/index.js"]
