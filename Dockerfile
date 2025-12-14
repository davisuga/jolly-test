# syntax=docker/dockerfile:1

# Multi-stage Dockerfile for the Bun API
# - Generates Prisma client
# - Runs migrations + seeds a SQLite DB for a ready-to-run container

FROM oven/bun:1 AS base
WORKDIR /usr/src/app

FROM base AS install
RUN mkdir -p /temp/dev /temp/prod

COPY package.json bun.lock /temp/dev/
RUN cd /temp/dev && bun install --frozen-lockfile

COPY package.json bun.lock /temp/prod/
RUN cd /temp/prod && bun install --frozen-lockfile --production

FROM base AS build
COPY --from=install /temp/dev/node_modules ./node_modules

COPY package.json ./
COPY tsconfig.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src ./src
COPY tests ./tests
COPY index.ts ./
COPY data.json ./

ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/dev.db

RUN mkdir -p /data

RUN bunx prisma generate
RUN bunx prisma migrate deploy
RUN bun run src/db/seed.ts
RUN bun test

FROM base AS release
COPY --from=install /temp/prod/node_modules ./node_modules
COPY --from=build /usr/src/app/src ./src
COPY --from=build /usr/src/app/prisma ./prisma
COPY --from=build /usr/src/app/index.ts ./index.ts
COPY package.json bun.lock ./
COPY --from=build /data /data

ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/dev.db
ENV PORT=3000

RUN mkdir -p /data && chown -R bun:bun /data
USER bun

EXPOSE 3000
CMD ["bun", "run", "index.ts"]
