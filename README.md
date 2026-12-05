# ContextDock — AI Clinic Appointment Platform

**ContextDock — AI Clinic Appointment Platform** combines a WhatsApp AI assistant with a web-based clinic admin dashboard. Patients can find doctors and manage appointments in WhatsApp, while clinic staff manage doctors, schedules, patients, appointments, and the medical catalog from the dashboard.

## Screenshots

### Admin login

![ContextDock — AI Clinic Appointment Platform admin login](./docs/images/login.png)

### Clinic dashboard

![ContextDock — AI Clinic Appointment Platform dashboard](./docs/images/dashboard.png)

## Features

- **Admin dashboard:** appointment and clinic overview, searchable appointment and patient lists, doctor profiles and availability, time-off management, and specialty/condition catalog.
- **WhatsApp assistant:** conversational doctor discovery, appointment booking, rescheduling, and cancellation using the WhatsApp Cloud API.
- **API and agent:** FastAPI backend, LangGraph conversation workflow, and a FastMCP server that provides clinic tools to the agent.
- **Booking safeguards:** PostgreSQL persistence, Alembic migrations, and database constraints to prevent overlapping appointments.
- **Admin authentication:** JWT-based login; the dashboard stores the token in an HTTP-only cookie.

## Repository layout

```text
ContextDock/
├── apps/
│   ├── api/                 # FastAPI API, LangGraph agent, and FastMCP server
│   └── web/                 # Next.js admin dashboard
├── packages/
│   ├── ui/                  # Shared UI components and styles
│   ├── eslint-config/       # Shared ESLint configuration
│   └── typescript-config/   # Shared TypeScript configuration
└── docs/
    └── images/              # README screenshots
```

## Local development

### Requirements

- Node.js 20.9 or later and npm
- Python 3.13 or later and [uv](https://docs.astral.sh/uv/)
- PostgreSQL (the migrations use the `btree_gist` extension)

### 1. Configure and run the API

Create `apps/api/.env` and set the backend values:

```env
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/contextdock
GROQ_API_KEY=your_groq_api_key
LLM_MODEL=your_groq_model
ADMIN_JWT_SECRET=replace_with_a_long_random_secret
FRONTEND_URL=http://localhost:3000

# WhatsApp Cloud API
WHATSAPP_TOKEN=your_meta_access_token
WHATSAPP_PHONE_ID=your_phone_number_id
WHATSAPP_WEBHOOK_SECRET=your_webhook_verify_token
WHATSAPP_APP_SECRET=your_meta_app_secret
```

`WHATSAPP_APP_SECRET` is used to verify incoming webhook signatures. `FRONTEND_URL` can contain multiple comma-separated frontend origins.

Install dependencies and apply the database migrations:

```bash
cd apps/api
uv sync
uv run alembic upgrade head
```

Optionally add sample clinic data and create an admin login:

```bash
PYTHONPATH=.. uv run python -m api.src.scripts.seed
PYTHONPATH=.. uv run python -m api.src.scripts.create_admin
```

Run the MCP server and API in separate terminals, both from `apps/api`:

```bash
PYTHONPATH=.. uv run python -m api.src.mcp_server.server --http
```

```bash
PYTHONPATH=.. uv run uvicorn api.src.main:app --reload --port 8000
```

### 2. Configure and run the dashboard

From the repository root, install the npm workspaces:

```bash
npm install
```

Set `API_URL` in `apps/web/.env` to the API's base URL:

```env
API_URL=http://127.0.0.1:8000
```

Start the dashboard from the repository root:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the admin account created above.

### Root scripts

```bash
npm run dev       # Start development tasks through Turborepo
npm run build     # Build the workspaces
npm run lint      # Lint the workspaces
npm run typecheck # Type-check the workspaces
```

## Deployment

### Backend API on Render

Create a Render **Web Service** for this repository and use these settings:

| Render setting | Value |
| --- | --- |
| Branch | `main` |
| Root Directory | `apps/api/` |
| Build Command | `uv sync --frozen --no-dev && uv cache prune --ci` |
| Auto-Deploy | On Commit |
| Build Filters | Leave unset to use Render's default behavior |

Use this **Start Command** so the MCP server is available to the API:

```bash
(PYTHONPATH=.. uv run python -m api.src.mcp_server.server --http &) && sleep 5 && PYTHONPATH=.. uv run uvicorn api.src.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1
```

Set these environment variables in Render. Use your actual production values; do not commit secrets to the repository.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection URL |
| `GROQ_API_KEY` | API key for the language model provider |
| `LLM_MODEL` | Model identifier used by the agent |
| `ADMIN_JWT_SECRET` | Long, random secret for signing admin sessions |
| `FRONTEND_URL` | Deployed dashboard origin; multiple origins may be comma-separated |
| `WHATSAPP_TOKEN` | Meta WhatsApp access token |
| `WHATSAPP_PHONE_ID` | WhatsApp phone number ID |
| `WHATSAPP_WEBHOOK_SECRET` | Verify token configured for the Meta webhook |
| `WHATSAPP_APP_SECRET` | Meta app secret used for webhook signature verification |

Apply database migrations to the production database before using the service:

```bash
uv run alembic upgrade head
```

Configure the WhatsApp webhook in Meta to use the deployed API URL with the `/webhook` path and the same verify token as `WHATSAPP_WEBHOOK_SECRET`.

### Frontend dashboard

Deploy `apps/web` as a standard Next.js application. For example, when deploying the monorepo to Vercel:

1. Import the repository and select `apps/web` as the **Root Directory**.
2. Keep the framework preset set to **Next.js** and use the standard build and start settings.
3. Set `API_URL` to the deployed Render API's base URL (for example, `https://your-api.onrender.com`).
4. Set the backend's `FRONTEND_URL` to the deployed dashboard's origin.

The dashboard makes server-side requests to `API_URL`; it does not need a public `NEXT_PUBLIC_` API variable.
