FROM oven/bun:1.4.2-alpine
WORKDIR /app
COPY server server
COPY web web
USER bun
CMD ["bun", "server/main.mjs"]
