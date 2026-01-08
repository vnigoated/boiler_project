# Multi-stage Dockerfile: build frontend, then run Node server

# --- Builder: install deps and build the Vite frontend ---
FROM node:18-alpine AS builder
WORKDIR /app

# Install dependencies (use package.json only to leverage layer caching)
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps

# Copy full repo and build frontend
COPY . .
RUN npm run build

# --- Runner: copy only what's needed to run the server ---
FROM node:18-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy package.json + production node_modules from builder
COPY package.json package-lock.json* ./
RUN npm install --production --legacy-peer-deps

# Copy server and built frontend from builder
COPY --from=builder /app/server ./server
COPY --from=builder /app/dist ./dist

# Ensure server's working files (CSV, etc.) are present in server/
# (they were copied with the server folder above)

EXPOSE 3001

# Do not bake secrets into the image; set env vars in Render or with --env-file when running locally.
CMD ["node", "server/index.js"]
