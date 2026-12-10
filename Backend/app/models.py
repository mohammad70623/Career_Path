from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Core user account and optional encrypted SMTP credentials."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="user", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    smtp_email = Column(String, nullable=True)
    encrypted_smtp_password = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    cv_profile = relationship(
        "CVProfileRecord",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    applications = relationship(
        "JobApplicationRecord",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class CVProfileRecord(Base):
    """Persisted structured CV profile and optional base64 PDF per user."""

    __tablename__ = "cv_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    profile_json = Column(Text, nullable=False)
    cv_pdf_base64 = Column(Text, nullable=True)
    cv_file_name = Column(String, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False)

    user = relationship("User", back_populates="cv_profile")


class JobApplicationRecord(Base):
    """Persisted smart job application record linked to a user."""

    __tablename__ = "job_applications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    job_title = Column(String, nullable=False)
    company = Column(String, nullable=False)
    location = Column(String, nullable=False)
    match_score = Column(Integer, nullable=True)
    apply_url = Column(String, nullable=True)
    application_mode = Column(String, nullable=False)
    status = Column(String, default="Applied", nullable=False)
    sent_from = Column(String, nullable=True)
    sent_to = Column(String, nullable=True)
    subject = Column(String, nullable=True)
    email_body = Column(Text, nullable=True)
    cover_letter = Column(Text, nullable=True)
    attached_file_name = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    user = relationship("User", back_populates="applications")
