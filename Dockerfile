# Stage 1: Build React + Vite frontend
FROM node:22-bookworm-slim AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Production Node.js + Python (google-genai) runtime
FROM node:22-bookworm-slim AS runner
WORKDIR /app

# Install Python 3 and venv for the RAG worker
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Install server Node dependencies
COPY server/package*.json ./server/
RUN npm ci --omit=dev --prefix server

# Install Python dependencies inside an isolated virtualenv
COPY server/rag_python/requirements.txt ./server/rag_python/requirements.txt
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir --upgrade pip \
  && /app/.venv/bin/pip install --no-cache-dir -r ./server/rag_python/requirements.txt

# Copy backend source and built frontend assets
COPY server/ ./server/
COPY --from=client-builder /app/client/dist ./client/dist

ENV NODE_ENV=production
ENV PORT=5000
ENV PYTHON_BIN=/app/.venv/bin/python

EXPOSE 5000

CMD ["node", "server/index.js"]
