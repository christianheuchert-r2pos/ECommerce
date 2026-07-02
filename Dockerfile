# Stage 1: build the Angular frontend
FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: build the Go backend
FROM golang:1.23-alpine AS backend
WORKDIR /app
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -o /server ./cmd/server

# Stage 3: minimal runtime — one binary serving API + SPA + uploads
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata \
    && adduser -D -u 10001 app \
    && mkdir -p /data/uploads \
    && chown -R app /data
WORKDIR /app
COPY --from=backend /server ./server
COPY --from=frontend /app/dist/frontend/browser ./static
USER app
ENV STATIC_DIR=/app/static \
    UPLOAD_DIR=/data/uploads
EXPOSE 8080
ENTRYPOINT ["./server"]
