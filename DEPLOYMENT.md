# SmartIT Deployment Instructions

## 1. Prerequisites

- **PostgreSQL 16** (or Google Cloud SQL for PostgreSQL in `asia-southeast1`)
- **Node.js 22+**
- **Gemini API Key** configured in server secrets (`GEMINI_API_KEY`)
- **Firebase Project** (only if enabling Google SSO; client config in `firebase-applet-config.json`)

## 2. Production Environment Variables

Configure these secrets in your hosting environment (never commit secrets to `.env` or source control):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | Yes | HTTP port (`3000` default) |
| `NODE_ENV` | Yes | Set to `production` |
| `SQL_HOST` | Yes | PostgreSQL host or Cloud SQL private/socket IP |
| `SQL_USER` | Yes | Database username |
| `SQL_PASSWORD` | Yes | Database password |
| `SQL_DB_NAME` | Yes | Database name (`smartit`) |
| `JWT_SECRET` | Yes | 32+ character CSPRNG secret (`openssl rand -hex 32`) |
| `GEMINI_API_KEY` | Yes | Server-side Google Gemini API key |
| `ALLOW_DEMO_LOGIN` | Recommended `false` | Set `false` in production to disable one-click demo sessions |
| `SPRING_BOOT_URL` | Optional | Set only when fronting the Java 21 Spring Boot backend (`backend/`) |

## 3. Containerized Deployment (Docker / Docker Compose)

Build and launch both PostgreSQL 16 and the SmartIT application:

```bash
export SQL_PASSWORD="$(openssl rand -hex 16)"
export JWT_SECRET="$(openssl rand -hex 32)"
export GEMINI_API_KEY="your-gemini-key"
export ALLOW_DEMO_LOGIN="false"

docker compose up -d --build
docker compose exec app npx drizzle-kit push
```

Verify health:

```bash
curl -fsS http://localhost:3000/api/health
```

## 4. Google Cloud Run + Cloud SQL (`asia-southeast1`)

1. **Provision Cloud SQL (PostgreSQL)** in `asia-southeast1` and create database `smartit`.
2. **Push database schema**:
   ```bash
   npx drizzle-kit push
   ```
3. **Build and deploy container**:
   ```bash
   gcloud builds submit --tag gcr.io/<PROJECT_ID>/smartit:latest
   gcloud run deploy smartit \
     --image gcr.io/<PROJECT_ID>/smartit:latest \
     --region asia-southeast1 \
     --port 3000 \
     --add-cloudsql-instances <PROJECT_ID>:asia-southeast1:<INSTANCE_NAME> \
     --set-env-vars NODE_ENV=production,ALLOW_DEMO_LOGIN=false,SQL_DB_NAME=smartit,SQL_USER=smartit \
     --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest,JWT_SECRET=JWT_SECRET:latest,SQL_PASSWORD=SQL_PASSWORD:latest
   ```
4. **Authorized Domains**: Add your Cloud Run domain to Firebase Authentication Authorized Domains if Google SSO is enabled.

## 5. Optional Java 21 Spring Boot Upstream Mode

If running the Spring Boot backend under `backend/`:

```bash
cd backend
docker compose up -d --build
```

Then set `SPRING_BOOT_URL="http://localhost:8080"` on the Node gateway so `/api/v1/*` routes forward directly to Spring Boot while keeping `/api/health` and static SPA serving on port `3000`.
