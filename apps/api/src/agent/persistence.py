import os


def checkpoint_db_url() -> str:
    """The checkpointer uses psycopg, not asyncpg, so the URL scheme must be plain
    'postgresql://'. We reuse your existing URL and just strip '+asyncpg'.
    (If your env var isn't called DATABASE_URL, change the name here.)"""
    return os.environ["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://")