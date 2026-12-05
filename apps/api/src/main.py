import logging
from contextlib import asynccontextmanager

from dotenv import load_dotenv

load_dotenv()  # first, so os.environ has LLM_MODEL / DATABASE_URL / GROQ_API_KEY before anything uses them

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from src.agent.graph import build_graph
from src.agent.mcp_client import load_tools
from src.agent.persistence import checkpoint_db_url
from src.core.config import get_settings
from src.core.database import get_db
from src.features.admin.router import router as admin_router
from src.features.chat.debug_router import router as debug_router
from src.features.chat.router import router as chat_router

logging.basicConfig(
    level=logging.INFO
)  # so our logger.info/error lines show in the terminal

settings = get_settings()
db = get_db()  # Initialize the database connection


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs ONCE at startup (before `yield`) and once at shutdown (after it)."""
    # 1) Connect to the MCP server and turn its tools into LangChain tools
    try:
        tools = await load_tools()
    except Exception as e:
        raise RuntimeError(
            "Cannot reach the MCP server. Start it first: "
            "uv run python -m src.mcp_server.server --http"
        ) from e

    # 2) Open the Postgres checkpointer (it closes automatically when the app stops)
    async with AsyncPostgresSaver.from_conn_string(checkpoint_db_url()) as checkpointer:
        await checkpointer.setup()  # creates the checkpoint tables if missing

        # 3) Build the graph ONCE and share it with every request
        app.state.graph = build_graph(tools, checkpointer=checkpointer)
        logging.info("Clinic agent ready with %d MCP tools", len(tools))

        yield  # the app serves requests while we're paused here


app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(chat_router, tags=["whatsapp"])
app.include_router(admin_router)
# ...
app.include_router(debug_router, tags=["debug"])
if settings.ENABLE_DEBUG_CHAT:
    app.include_router(debug_router)
