FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine-slim AS server
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5173

FROM server AS prebuilt
COPY dist/ /usr/share/nginx/html/

FROM server AS release
COPY --from=build /app/dist/ /usr/share/nginx/html/
