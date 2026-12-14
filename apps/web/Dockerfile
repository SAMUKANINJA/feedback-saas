# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @signalboard/core --workspace @signalboard/web --include-workspace-root
COPY packages/core packages/core
COPY apps/web apps/web
RUN npm run build --workspace @signalboard/core && npm run build --workspace @signalboard/web

FROM nginx:1.27-alpine
COPY --from=build /app/apps/web/out /usr/share/nginx/html
EXPOSE 80
