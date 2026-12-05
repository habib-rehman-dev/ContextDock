# ContextDock

ContextDock is an AI-powered clinic appointment booking system featuring a **WhatsApp AI Assistant** (FastAPI + LangGraph + FastMCP + PostgreSQL) and a **Clinic Admin Dashboard** (Next.js 16 + shadcn/ui + Base UI).

Patients book, view, and manage appointments over WhatsApp through an intelligent conversational agent, while clinic administrators manage doctors, weekly schedules, time-off leaves, patients, appointments, and the medical catalog from the web dashboard.

---

## Dashboard Preview

### Admin Login

![Admin Login](./docs/images/login.png)

### Clinic Overview Dashboard

![Clinic Admin Dashboard](./docs/images/dashboard.png)

---

## Architecture & Monorepo Layout

```text
ContextDock/
├── apps/
│   ├── api/                 # FastAPI backend, LangGraph agent, FastMCP server, SQLAlchemy + Alembic
│   └── web/                 # Next.js 16 Admin Dashboard (App Router, Server Actions, httpOnly JWT cookie)
├── packages/
│   ├── ui/                  # Shared shadcn/ui (Base UI) component library & Tailwind v4 theme
│   ├── eslint-config/       # Shared ESLint configuration
│   └── typescript-config/   # Shared TypeScript configuration
└── docs/
    └── images/              # UI screenshots
```

---

## Key Features

### Admin Dashboard (`apps/web`)
- **Overview Analytics**: Daily KPI cards (today's visits, next 7 days, 30-day completions, revenue in PKR, cancellations/no-shows, patients & active doctors), 14-day appointment trend chart, busiest doctors breakdown, and today's live queue.
- **Appointments Management**: Filter by date presets (`Today`, `Next 7 days`, `Last 30 days`), custom date range, doctor, patient, status (`booked`, `completed`, `cancelled`, `no_show`), search by patient name/phone, and update statuses with optional cancellation reasons.
- **Doctors & Schedules**: Create and edit doctors, toggle WhatsApp booking visibility (`is_active`), assign treated conditions, configure multi-shift 7-day weekly availability schedules, and add/remove time-off leaves with conflict warnings for existing bookings.
- **Patients Directory**: Searchable, paginated patient directory with direct links to each patient's appointment history.
- **Medical Catalog**: Manage specialties and conditions used by doctors and the WhatsApp triage assistant.
- **Authentication**: JWT-backed admin login stored in an `httpOnly` cookie via Next.js Server Actions (`ADMIN_JWT_SECRET` stays strictly on the backend).

### AI WhatsApp & MCP Backend (`apps/api`)
- **FastAPI** REST API (`/admin/*` for the dashboard, WhatsApp webhook routes for chat).
- **LangGraph** conversational booking workflow with PostgreSQL checkpointing (`AsyncPostgresSaver`).
- **FastMCP** HTTP tool server consumed by the LangGraph agent.
- **PostgreSQL + Alembic** with exclusion constraints preventing overlapping double-bookings per doctor.

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 20.9.0` & **npm**
- **Python** `>= 3.13` & **[uv](https://docs.astral.sh/uv/)**
- **PostgreSQL** (with `btree_gist` extension support)

### 1. Backend (`apps/api`)

```bash
cd apps/api
uv sync
```

Configure `apps/api/.env` (see [apps/api/.env.example](apps/api/.env.example)):

```env
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/contextdock
GROQ_API_KEY=your_groq_api_key
LLM_MODEL=your_model_name

# Admin Auth & CORS
ADMIN_JWT_SECRET=your_long_random_secret
ADMIN_JWT_EXPIRE_MINUTES=480
FRONTEND_URL=http://localhost:3000

# WhatsApp Cloud API
WHATSAPP_TOKEN=your_meta_access_token
WHATSAPP_PHONE_ID=your_phone_number_id
WHATSAPP_WEBHOOK_SECRET=your_verify_token
WHATSAPP_APP_SECRET=your_app_secret
```

Run migrations, seed sample clinic data (optional), and create your admin user:

```bash
cd apps/api
uv run alembic upgrade head
PYTHONPATH=.. uv run python -m api.src.scripts.seed
PYTHONPATH=.. uv run python -m api.src.scripts.create_admin
```

Start the MCP server first, then start FastAPI:

```bash
# Terminal 1 — MCP server
cd apps/api
PYTHONPATH=.. uv run python -m api.src.mcp_server.server --http

# Terminal 2 — FastAPI API server
cd apps/api
PYTHONPATH=.. uv run uvicorn api.src.main:app --reload --port 8000
```

### 2. Frontend (`apps/web`)

From the repository root:

```bash
npm install
```

Configure `apps/web/.env`:

```env
API_URL=http://127.0.0.1:8000
```

Start the Next.js development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the admin credentials created via `create_admin`.

### Useful Root Scripts

```bash
npm run dev         # Start Turborepo dev servers
npm run build       # Build apps/web
npm run typecheck   # Run TypeScript checks across workspaces
npm run lint        # Run ESLint across workspaces
```

---

## Deployment

### Backend on Render (`apps/api`)

Configure a **Web Service** on Render with the following settings:

| Setting | Value |
| --- | --- |
| **Branch** | `main` |
| **Root Directory** | `apps/api/` |
| **Build Command** | `uv sync --frozen --no-dev && uv cache prune --ci` |
| **Start Command** | `(PYTHONPATH=.. uv run python -m api.src.mcp_server.server --http &) && sleep 5 && PYTHONPATH=.. uv run uvicorn api.src.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1` |

**Required Backend Environment Variables:**
- `DATABASE_URL`
- `GROQ_API_KEY`
- `LLM_MODEL`
- `ADMIN_JWT_SECRET`
- `FRONTEND_URL` — set to your deployed frontend URL (supports comma-separated origins, e.g. `https://your-dashboard.vercel.app`)
- WhatsApp credentials (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_WEBHOOK_SECRET`, `WHATSAPP_APP_SECRET`)

### Frontend (`apps/web`)

Deploy `apps/web` as a standard Next.js monorepo app (e.g. **Vercel** or **Render**):
- **Build Command**: `npx turbo build --filter=web` (or `npm run build` from the repo root)
- **Root / App Directory**: `apps/web` (with monorepo workspace install from the repository root)
- **Start Command**: `npm run start` (inside `apps/web`)
- **Environment Variable**:
  - `API_URL` — your deployed Render API URL (e.g. `https://your-api.onrender.com`)
