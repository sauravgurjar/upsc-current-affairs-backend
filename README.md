# UPSC Current Affairs Intelligence

A backend-only NestJS and Fastify service with separate BullMQ workers. The working deployment path is a local pilot. ISRO collection is enabled on a fresh database. PRS is opt-in for noncommercial use. The other sources and production gaps are documented in [the source register](docs/sources.md) and [the roadmap](docs/architecture.md).

## Local Docker deployment

Use Docker Compose v2. From this directory, run the following commands. The first initializes PostgreSQL with pgvector, seeds data and starts Redis, Ollama, the API and the worker. The second downloads the local generation model. Run the last command privately to read generated credentials if you have not supplied your own.

```sh
docker compose up -d --build
docker compose exec ollama ollama pull qwen2.5:3b
docker compose exec api cat /keys/runtime.env
```

Keep the keys private. Use the normal key for reading and AI requests and the admin key for administration and metrics. The server binds to loopback on port 3000. Health probes are public. A browser UI is intentionally absent. Model downloads need internet access. Transformers.js caches the multilingual model in the models volume. Until the generation model is installed, summaries may contain an attributed excerpt and an insufficient-information status. Requeue notes for those articles after setup.

For a small CPU-only machine use `docker compose -f docker-compose.yml -f docker/light.yml up -d --build`. This disables model calls, uses rule scoring and lexical search, and keeps one worker per queue. Semantic-only search returns 503 and practice generation cannot complete in this mode. Hybrid search uses keywords. Ollama stays idle.

For production configuration set independent random API_KEY and ADMIN_KEY values of at least 24 characters and a URL-safe POSTGRES_PASSWORD **before the first initialization**. Use `docker compose -f docker-compose.yml -f docker/production.yml up -d --build`. Terminate TLS at a trusted reverse proxy. Restrict network egress, impose resource limits and review the remaining release checks before exposing the API. The local database password is for isolated development. Changing the environment after volume creation does not rotate a PostgreSQL password.

## Run from source

Use Node.js 22 LTS, pnpm 10.28.2, PostgreSQL 16 with pgvector and Redis 7. A local Ollama server is optional. Set up a dedicated database and Redis instance. The database role needs permission to create the vector extension or an administrator must install it first.

```sh
pnpm install --frozen-lockfile
pnpm exec tsx scripts/keys.ts
# Edit .env to match your local database, Redis and model settings
pnpm exec prisma generate
pnpm exec prisma migrate deploy
pnpm build
pnpm seed
pnpm api
# In a second shell
pnpm worker
```

The key script creates a private .env only when absent. See .env.example for optional settings. Set MODEL=gemma3:4b to use the model tested locally. Use `pnpm reindex` to rebuild reference and article vectors after lightweight operation. Stop writers before switching embedding models. The database requires 384 dimensions. A reindex does not rescore old articles.

## API usage

```sh
curl http://localhost:3000/health/ready
curl -H "x-api-key: $API_KEY" http://localhost:3000/openapi.json
curl -H "x-api-key: $API_KEY" 'http://localhost:3000/api/v1/current-affairs?paper=GS3&minRelevance=30&limit=10'
curl -H "x-api-key: $API_KEY" -H 'content-type: application/json' \
  -d '{"q":"अंतरिक्ष उपग्रह प्रक्षेपण","limit":5}' http://localhost:3000/api/v1/search/hybrid
curl -H "x-api-key: $ADMIN_KEY" http://localhost:3000/api/v1/admin/sources
curl -H "x-api-key: $ADMIN_KEY" -H 'content-type: application/json' \
  -d '{}' http://localhost:3000/api/v1/admin/scraping/run
```

Use the same filters with pagination.nextCursor as cursor. Dates are inclusive IST calendar days. Language filters select the source language. Study notes include en and hi when generation succeeds. The relevance score is heuristic. AI notes and practice questions require editorial verification. An evidence quote does not guarantee entailment. Original question papers and model-generated practice have separate endpoints and tables. MCQ answers use zero-based indexes.

POST /api/v1/ai/ask accepts a question and explicit filters such as paper, source, startDate and endDate. POST /api/v1/ai/generate-test accepts article filters and limit, queuing one MCQ per returned article. POST /api/v1/ai/generate-notes takes articleId. A 202 response acknowledges a queued request. Use /api/v1/admin/jobs for the database job UUID to retry with POST /api/v1/admin/scraping/retry and a JSON id. The BullMQ jobId in the enqueue response is the suffix of the job run field.

## Checks and operations

```sh
pnpm typecheck
pnpm lint
pnpm test
# Only against a disposable seeded database and isolated Redis
pnpm test:integration
# Optional live listing and one extraction
pnpm smoke isro
```

Run scripts/backup.sh to make a custom-format PostgreSQL dump. Use `scripts/restore.sh file.dump restored_upsc` to restore into a new database. Redis queue data, model caches and API keys are separate volumes. Test recovery and key rotation before use with real users.
