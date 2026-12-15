import os
from pathlib import Path

from dotenv import dotenv_values, load_dotenv
import psycopg

MIGRATION_FILE = Path(__file__).resolve().parent / "migrations" / "001_init_skycast_neon.sql"
ROOT_ENV_LOCAL = Path(__file__).resolve().parents[2] / ".env.local"


def resolve_database_url(explicit_url: str | None = None) -> str | None:
    """Resolve DATABASE_URL from argument, env/.env, or repo-root .env.local."""
    if explicit_url and explicit_url.strip():
        return explicit_url.strip()

    raw = os.getenv("DATABASE_URL", "").strip()
    if raw and "your_neon" not in raw:
        return raw

    if ROOT_ENV_LOCAL.exists():
        local_vars = dotenv_values(ROOT_ENV_LOCAL)
        local_url = str(local_vars.get("DATABASE_URL") or "").strip()
        if local_url:
            return local_url

    return None


def run_migrations(database_url: str | None = None) -> None:
    """Execute SQL migrations idempotently against Neon PostgreSQL."""
    load_dotenv()
    dsn = resolve_database_url(database_url)
    if not dsn:
        raise RuntimeError("DATABASE_URL is not configured in backend/.env or .env.local")

    sql = MIGRATION_FILE.read_text(encoding="utf-8")
    with psycopg.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()


if __name__ == "__main__":
    run_migrations()
    print("Neon schema migration applied successfully.")
