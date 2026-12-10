import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Ensure Backend/.env is loaded even when this module is imported directly
backend_root = Path(__file__).resolve().parent.parent
load_dotenv(backend_root / ".env")

_raw_database_url = os.getenv("DATABASE_URL", "sqlite:///./career_path.db").strip()
DATABASE_URL = _raw_database_url or "sqlite:///./career_path.db"

# Normalize legacy postgres:// scheme to postgresql:// for SQLAlchemy 2.x
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
else:
    # Ensure sslmode=require is preserved/present for Neon Serverless PostgreSQL
    if "neon.tech" in DATABASE_URL and "sslmode=" not in DATABASE_URL:
        separator = "&" if "?" in DATABASE_URL else "?"
        DATABASE_URL = f"{DATABASE_URL}{separator}sslmode=require"

    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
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
