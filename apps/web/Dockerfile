# Build from monorepo root: docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS builder

WORKDIR /repo

COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build --workspace=@repo/web

FROM nginx:1.27-alpine AS runtime

ENV PORT=80

# Nginx's official entrypoint runs envsubst on /etc/nginx/templates/*.template -> /etc/nginx/conf.d/
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /repo/apps/web/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
