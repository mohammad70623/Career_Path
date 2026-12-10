import os
import ssl
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Ensure Backend/.env is loaded even when this module is imported directly
backend_root = Path(__file__).resolve().parent.parent
load_dotenv(backend_root / ".env")

_raw_database_url = os.getenv("DATABASE_URL", "sqlite:///./career_path.db").strip()
DATABASE_URL = _raw_database_url or "sqlite:///./career_path.db"

# Normalize PostgreSQL schemes to the pure-Python pg8000 driver
for _pg_prefix in (
    "postgres://",
    "postgresql://",
    "postgresql+psycopg://",
    "postgresql+psycopg2://",
):
    if DATABASE_URL.startswith(_pg_prefix):
        DATABASE_URL = DATABASE_URL.replace(_pg_prefix, "postgresql+pg8000://", 1)
        break

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
else:
    # Strip libpq-specific query params (e.g., sslmode, channel_binding) unsupported by pg8000
    _parsed = urlsplit(DATABASE_URL)
    _query_params = parse_qsl(_parsed.query, keep_blank_values=True)
    _sslmode_values = [v.lower() for k, v in _query_params if k.lower() == "sslmode"]
    _filtered_query = [
        (k, v)
        for k, v in _query_params
        if k.lower() not in {"sslmode", "channel_binding"}
    ]
    DATABASE_URL = urlunsplit(
        (
            _parsed.scheme,
            _parsed.netloc,
            _parsed.path,
            urlencode(_filtered_query),
            _parsed.fragment,
        )
    )

    _is_local = (_parsed.hostname or "").lower() in {"localhost", "127.0.0.1", "::1"}
    _use_ssl = (
        "neon.tech" in _parsed.netloc.lower()
        or any(mode != "disable" for mode in _sslmode_values)
        or (not _is_local and "disable" not in _sslmode_values)
    )
    _connect_args = {"ssl_context": ssl.create_default_context()} if _use_ssl else {}

    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
        connect_args=_connect_args,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Yield a scoped SQLAlchemy database session and ensure it closes cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
