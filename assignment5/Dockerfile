FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=optional --no-audit --no-fund
COPY Casino.sol lab.mjs server.mjs verify.mjs ./
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 UWS_USE_FALLBACK=1
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
