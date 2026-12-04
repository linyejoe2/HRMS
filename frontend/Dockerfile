# Build stage
FROM node:21-alpine AS build

WORKDIR /app

# Install exactly what package-lock.json pins; this layer is cached until package*.json changes.
# The Linux binaries for esbuild/rollup are pinned in optionalDependencies because a lockfile
# generated on Windows omits them (npm/cli#4828) — bump them together with vite/rollup.
COPY package*.json ./
RUN npm ci --no-audit --no-fund

# Copy source code
COPY . .

# Build the app
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy built app
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]