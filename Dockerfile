# syntax=docker/dockerfile:1

FROM node:26-alpine AS deps
WORKDIR /app
ARG PNPM_VERSION=12.30.1
RUN npm install --global "pnpm@${PNPM_VERSION}"
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY app/package.json ./app/
COPY api/package.json ./api/
COPY shared/package.json ./shared/
COPY tests/package.json ./tests/
RUN pnpm install --frozen-lockfile

FROM deps AS source
COPY tsconfig.base.json ./
COPY app ./app
COPY api ./api
COPY shared ./shared
COPY tests ./tests

FROM source AS development
ENV HOST=0.0.0.0
ENV VITE_DEV_HOST=0.0.0.0
EXPOSE 5173 3001
CMD ["pnpm", "dev"]

FROM source AS build
RUN pnpm test && pnpm build

FROM node:26-alpine AS production-deps
WORKDIR /app
ARG PNPM_VERSION=12.30.1
RUN npm install --global "pnpm@${PNPM_VERSION}"
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY app/package.json ./app/
COPY api/package.json ./api/
COPY shared/package.json ./shared/
COPY tests/package.json ./tests/
RUN pnpm install --prod --frozen-lockfile --filter '@fuku/api...'

FROM node:26-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV FUKU_STATIC_DIR=/app/public

COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=production-deps /app/api/node_modules ./api/node_modules
COPY --from=build /app/api/package.json ./api/package.json
COPY --from=build /app/api/dist ./api/dist
COPY --from=build /app/app/dist ./public

USER node
EXPOSE 8080
CMD ["node", "api/dist/main.js"]
