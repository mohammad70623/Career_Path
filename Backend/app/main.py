import asyncio
import base64
import json
import math
import os
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import quote
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, UploadFile, File, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import func, inspect, text
from sqlalchemy.orm import Session

# Explicitly load .env from Backend root
backend_root = Path(__file__).resolve().parent.parent
load_dotenv(backend_root / ".env")

from app.database import Base, SessionLocal, engine, get_db
from app.models import CVProfileRecord, JobApplicationRecord, TrustedDeviceSession, User
from app.auth import (
    OTP_COOLDOWN_SECONDS,
    OTP_EXPIRE_MINUTES,
    OTP_MAX_ATTEMPTS,
    TRUSTED_SESSION_DAYS,
    create_access_token,
    decode_access_token,
    decrypt_secret,
    encrypt_secret,
    ensure_utc,
    generate_device_token,
    generate_otp,
    get_current_user,
    get_optional_current_user,
    hash_device_token,
    hash_secret,
    require_admin,
    send_otp_email,
    serialize_user,
    utc_now,
    verify_secret,
)
from app.google_gmail import (
    exchange_code_for_tokens,
    fetch_google_userinfo,
    get_google_auth_url,
    send_via_gmail_api,
)

from app.schemas import (
    CVProfile,
    CareerPredictRequest,
    CareerPredictResponse,
    CVEnhanceRequest,
    CVEnhanceResponse,
    CVAnalyzeRequest,
    CVAnalyzeResponse,
    JobFraudCheckRequest,
    JobFraudCheckResponse,
    LiveJobsSearchRequest,
    LiveJobsSearchResponse,
    RoadmapGenerateRequest,
    RoadmapGenerateResponse,
    SmartApplyAnalyzeRequest,
    SmartApplyAnalyzeResponse,
    ExecuteApplyRequest,
    ExecuteApplyResponse,
    PortalAutofillRequest,
    PortalAutofillResponse,
    CheckEmailRequest,
    CheckEmailResponse,
    RegisterRequest,
    LoginRequest,
    VerifyOtpRequest,
    ResendOtpRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserCvSaveRequest,
    UserApplicationCreateRequest,
    UserApplicationStatusPatchRequest,
    AdminUserUpdateRequest,
)
from app.services.cv_parser import (
    extract_text_from_file,
    parse_cv_text,
    parse_cv_file,
    enhance_cv_section
)
from app.services.cv_analyzer import analyze_cv_profile
from app.services.career_recommender import predict_career_paths
from app.services.fraud_detector import evaluate_job_fraud
from app.services.job_search_service import fetch_and_verify_live_jobs
from app.services.skill_gap_service import generate_role_roadmap
from app.services.apply_service import (
    analyze_and_draft_application,
    resolve_cv_pdf,
    send_application_email,
)
from app.services.portal_autofill_service import autofill_portal_form

def _run_safe_user_migrations() -> None:
    """Safely add OTP, verification, and Google OAuth columns to existing users tables without dropping data."""
    dialect = engine.dialect.name
    with engine.begin() as conn:
        if dialect == "postgresql":
            statements = [
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code_hash VARCHAR",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMPTZ",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_attempts INTEGER NOT NULL DEFAULT 0",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_last_sent_at TIMESTAMPTZ",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_purpose VARCHAR",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR",
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_id ON users (google_id)",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS encrypted_google_refresh_token TEXT",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS google_gmail_enabled BOOLEAN NOT NULL DEFAULT FALSE",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ",
                "ALTER TABLE cv_profiles ADD COLUMN IF NOT EXISTS raw_text TEXT",
                "ALTER TABLE cv_profiles ADD COLUMN IF NOT EXISTS source_mode VARCHAR NOT NULL DEFAULT 'manual'",
                "ALTER TABLE cv_profiles ADD COLUMN IF NOT EXISTS target_region VARCHAR",
                "ALTER TABLE cv_profiles ADD COLUMN IF NOT EXISTS target_sector VARCHAR",
                "ALTER TABLE cv_profiles ADD COLUMN IF NOT EXISTS latest_analysis_json TEXT",
            ]
            for stmt in statements:
                conn.execute(text(stmt))
        elif dialect == "sqlite":
            existing_cols = {
                row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()
            }
            sqlite_cols = {
                "is_verified": "BOOLEAN NOT NULL DEFAULT 0",
                "otp_code_hash": "TEXT",
                "otp_expires_at": "DATETIME",
                "otp_attempts": "INTEGER NOT NULL DEFAULT 0",
                "otp_last_sent_at": "DATETIME",
                "otp_purpose": "TEXT",
                "google_id": "TEXT",
                "encrypted_google_refresh_token": "TEXT",
                "google_gmail_enabled": "BOOLEAN NOT NULL DEFAULT 0",
                "last_login_at": "DATETIME",
            }
            for col_name, col_def in sqlite_cols.items():
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_def}"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_id ON users (google_id)"))

            cv_cols = {
                row[1] for row in conn.execute(text("PRAGMA table_info(cv_profiles)")).fetchall()
            }
            sqlite_cv_cols = {
                "raw_text": "TEXT",
                "source_mode": "TEXT NOT NULL DEFAULT 'manual'",
                "target_region": "TEXT",
                "target_sector": "TEXT",
                "latest_analysis_json": "TEXT",
            }
            for col_name, col_def in sqlite_cv_cols.items():
                if col_name not in cv_cols:
                    conn.execute(text(f"ALTER TABLE cv_profiles ADD COLUMN {col_name} {col_def}"))


def _get_admin_emails() -> set[str]:
    """Parse ADMIN_EMAILS from environment, defaulting to mohammad70623@gmail.com."""
    raw = (os.getenv("ADMIN_EMAILS") or "mohammad70623@gmail.com").strip()
    if not raw:
        raw = "mohammad70623@gmail.com"
    return {email.strip().lower() for email in raw.split(",") if email.strip()}


def sync_admin_roles(db: Session) -> None:
    """Ensure configured ADMIN_EMAILS users hold role='admin' and is_verified=True in PostgreSQL."""
    admin_emails = _get_admin_emails()
    changed = False

    if admin_emails:
        matched_admins = (
            db.query(User)
            .filter(func.lower(User.email).in_(admin_emails))
            .all()
        )
        for admin_user in matched_admins:
            if admin_user.role != "admin":
                admin_user.role = "admin"
                changed = True
            if not admin_user.is_verified:
                admin_user.is_verified = True
                changed = True

    invalid_role_users = (
        db.query(User)
        .filter((User.role.is_(None)) | (~User.role.in_(("admin", "user"))))
        .all()
    )
    for usr in invalid_role_users:
        usr.role = "user"
        changed = True

    if changed:
        db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables, run safe migrations, and sync RBAC admin roles on startup."""
    Base.metadata.create_all(bind=engine)
    _run_safe_user_migrations()
    db = SessionLocal()
    try:
        sync_admin_roles(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="NextJob AI Career Engine",
    description="Enterprise FastAPI backend with Custom ML Career Path Predictor, ML Fraud Guard, and CV Intelligence",
    version="1.0.0",
    lifespan=lifespan,
)

# Configure CORS for local development across Vite ports
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "http://localhost:5176",
    "http://127.0.0.1:5176",
    "http://localhost:5177",
    "http://127.0.0.1:5177",
    "http://localhost:5178",
    "http://127.0.0.1:5178"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
async def health_check():
    """
    Health check verifying API readiness and AI engine configurations.
    """
    return {
        "status": "ok",
        "engines": ["LangGraph", "OpenAI", "Tavily"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "openai_configured": bool(os.getenv("OPENAI_API_KEY")),
        "tavily_configured": bool(os.getenv("TAVILY_API_KEY"))
    }


@app.get("/api/db/health")
async def db_health_check(db: Session = Depends(get_db)):
    """
    Verifies live database connectivity via SELECT 1 and inspects available tables.
    """
    try:
        db.execute(text("SELECT 1"))
        tables = sorted(inspect(engine).get_table_names())
        return {
            "status": "connected",
            "dialect": engine.dialect.name,
            "tables": tables,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database health check failed: {str(e)}",
        )


# ============================================================================
# Authentication, Email OTP Verification & 7-Day Trusted Device Session Routes
# ============================================================================

def _find_user_by_email(db: Session, email: str) -> Optional[User]:
    clean_email = (email or "").strip().lower()
    return db.query(User).filter(func.lower(User.email) == clean_email).first()


def _serialize_application(rec: JobApplicationRecord) -> dict:
    created_iso = ensure_utc(rec.created_at).isoformat() if rec.created_at else utc_now().isoformat()
    return {
        "id": rec.id,
        "jobId": f"db-app-{rec.id}",
        "title": rec.job_title,
        "jobTitle": rec.job_title,
        "company": rec.company,
        "location": rec.location,
        "matchScore": rec.match_score if rec.match_score is not None else 85,
        "applyUrl": rec.apply_url or "",
        "method": rec.application_mode,
        "applicationMode": rec.application_mode,
        "status": rec.status,
        "sentFrom": rec.sent_from or "",
        "sentTo": rec.sent_to or "",
        "subject": rec.subject or "",
        "emailBody": rec.email_body or "",
        "coverLetter": rec.cover_letter or "",
        "attachedFileName": rec.attached_file_name or "",
        "appliedAt": created_iso,
        "appliedDate": created_iso.split("T")[0],
        "createdAt": created_iso,
    }


@app.post("/api/auth/check-email", response_model=CheckEmailResponse)
async def check_email_endpoint(req: CheckEmailRequest, db: Session = Depends(get_db)):
    """Stage 1 Email Discovery: checks whether an account exists for the normalized email."""
    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)
    return CheckEmailResponse(
        exists=user is not None,
        isVerified=bool(user.is_verified) if user is not None else False,
        email=clean_email,
    )


@app.post("/api/auth/register")
async def register_endpoint(req: RegisterRequest, db: Session = Depends(get_db)):
    """Stage 2 Sign Up: creates/updates unverified account and sends a 6-digit registration OTP."""
    clean_email = str(req.email).strip().lower()
    clean_name = (req.fullName or "").strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name is required.",
        )

    user = _find_user_by_email(db, clean_email)
    if user is not None and user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists. Please sign in.",
        )

    now = utc_now()
    otp = generate_otp()
    hashed_pw = hash_secret(req.password)
    hashed_otp = hash_secret(otp)

    if user is None:
        user = User(
            full_name=clean_name,
            email=clean_email,
            hashed_password=hashed_pw,
            role="admin" if clean_email in _get_admin_emails() else "user",
            is_active=True,
            is_verified=False,
        )
        db.add(user)
    else:
        user.full_name = clean_name
        user.hashed_password = hashed_pw
        if clean_email in _get_admin_emails():
            user.role = "admin"

    user.otp_code_hash = hashed_otp
    user.otp_purpose = "register"
    user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRE_MINUTES)
    user.otp_attempts = 0
    user.otp_last_sent_at = now

    try:
        await asyncio.to_thread(send_otp_email, clean_email, clean_name, otp, "register")
    except Exception:
        db.rollback()
        raise

    db.commit()
    db.refresh(user)
    return {
        "requiresOtp": True,
        "purpose": "register",
        "email": clean_email,
        "message": "Verification code sent to your email.",
    }


@app.post("/api/auth/login")
async def login_endpoint(req: LoginRequest, db: Session = Depends(get_db)):
    """Stage 2 Sign In: validates password and bypasses OTP if a valid 7-day trusted session exists."""
    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this email. Please create an account first.",
        )

    if not verify_secret(req.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect password. Please try again.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    sync_admin_roles(db)
    db.refresh(user)

    now = utc_now()

    if not user.is_verified:
        otp = generate_otp()
        user.otp_code_hash = hash_secret(otp)
        user.otp_purpose = "register"
        user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRE_MINUTES)
        user.otp_attempts = 0
        user.otp_last_sent_at = now

        try:
            await asyncio.to_thread(send_otp_email, user.email, user.full_name, otp, "register")
        except Exception:
            db.rollback()
            raise

        db.commit()
        return {
            "requiresOtp": True,
            "purpose": "register",
            "email": user.email,
            "message": "Your email is not verified yet. Enter the 6-digit code sent to your email.",
        }

    # Check 7-day Trusted Device Session
    raw_device_token = (req.deviceToken or "").strip()
    if raw_device_token:
        token_hash = hash_device_token(raw_device_token)
        trusted = (
            db.query(TrustedDeviceSession)
            .filter(
                TrustedDeviceSession.user_id == user.id,
                TrustedDeviceSession.device_token_hash == token_hash,
            )
            .first()
        )
        if trusted is not None and ensure_utc(trusted.trusted_until) > now:
            user.last_login_at = now
            db.commit()
            db.refresh(user)
            access_token = create_access_token(
                {"sub": str(user.id), "email": user.email, "role": user.role}
            )
            return {
                "requiresOtp": False,
                "access_token": access_token,
                "token_type": "bearer",
                "device_token": raw_device_token,
                "trustedUntil": ensure_utc(trusted.trusted_until).isoformat(),
                "user": serialize_user(user),
            }

    # New or expired session: issue login OTP
    otp = generate_otp()
    user.otp_code_hash = hash_secret(otp)
    user.otp_purpose = "login"
    user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRE_MINUTES)
    user.otp_attempts = 0
    user.otp_last_sent_at = now

    try:
        await asyncio.to_thread(send_otp_email, user.email, user.full_name, otp, "login")
    except Exception:
        db.rollback()
        raise

    db.commit()
    return {
        "requiresOtp": True,
        "purpose": "login",
        "email": user.email,
        "message": "New session detected. Enter the 6-digit code sent to your email.",
    }


def _check_otp_cooldown(user: User, now: datetime) -> Optional[JSONResponse]:
    """Enforce OTP_COOLDOWN_SECONDS between consecutive OTP dispatches."""
    if user.otp_last_sent_at is not None:
        elapsed = (now - ensure_utc(user.otp_last_sent_at)).total_seconds()
        if elapsed < OTP_COOLDOWN_SECONDS:
            retry_after = max(1, math.ceil(OTP_COOLDOWN_SECONDS - elapsed))
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "detail": f"Please wait {retry_after}s before requesting a new verification code.",
                    "retryAfterSeconds": retry_after,
                },
            )
    return None


def _validate_and_clear_otp(
    db: Session,
    user: User,
    raw_otp: str,
    expected_purpose: str,
    now: datetime,
    strict_purpose: bool = False,
) -> None:
    """Validate an active OTP against expiry, attempt limits, purpose, and hash."""
    if not user.otp_code_hash or not user.otp_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification code found. Please request a new code.",
        )

    if (user.otp_attempts or 0) >= OTP_MAX_ATTEMPTS:
        user.otp_code_hash = None
        user.otp_expires_at = None
        user.otp_purpose = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum verification attempts reached. Please request a new code.",
        )

    if ensure_utc(user.otp_expires_at) <= now:
        user.otp_code_hash = None
        user.otp_expires_at = None
        user.otp_purpose = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code.",
        )

    if strict_purpose and user.otp_purpose != expected_purpose:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active password reset code found. Please request a new code.",
        )
    if not strict_purpose and user.otp_purpose and expected_purpose and user.otp_purpose != expected_purpose:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification purpose mismatch. Please request a fresh code.",
        )

    if not verify_secret((raw_otp or "").strip(), user.otp_code_hash):
        user.otp_attempts = (user.otp_attempts or 0) + 1
        remaining = max(0, OTP_MAX_ATTEMPTS - user.otp_attempts)
        if user.otp_attempts >= OTP_MAX_ATTEMPTS:
            user.otp_code_hash = None
            user.otp_expires_at = None
            user.otp_purpose = None
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Too many incorrect attempts. Verification code cleared; please request a new code.",
            )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid verification code. {remaining} attempt(s) remaining.",
        )

    user.otp_code_hash = None
    user.otp_expires_at = None
    user.otp_attempts = 0
    user.otp_purpose = None


def _issue_trusted_session_response(
    db: Session,
    user: User,
    request: Request,
    req_user_agent: Optional[str],
    now: datetime,
) -> dict:
    """Create a fresh TrustedDeviceSession, commit DB state, and return JWT + session payload."""
    raw_device_token = generate_device_token()
    trusted_until = now + timedelta(days=TRUSTED_SESSION_DAYS)
    user_agent = (req_user_agent or request.headers.get("user-agent") or "")[:300] or None

    user.last_login_at = now
    trusted_session = TrustedDeviceSession(
        user_id=user.id,
        device_token_hash=hash_device_token(raw_device_token),
        user_agent=user_agent,
        trusted_until=trusted_until,
    )
    db.add(trusted_session)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(
        {"sub": str(user.id), "email": user.email, "role": user.role}
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "device_token": raw_device_token,
        "trustedUntil": trusted_until.isoformat(),
        "user": serialize_user(user),
    }


@app.post("/api/auth/verify-otp")
async def verify_otp_endpoint(
    req: VerifyOtpRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Stage 3 OTP Verification: validates 6-digit code and creates a 7-day TrustedDeviceSession."""
    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    now = utc_now()
    _validate_and_clear_otp(db, user, req.otp, req.purpose, now, strict_purpose=False)
    user.is_verified = True
    sync_admin_roles(db)
    return _issue_trusted_session_response(db, user, request, req.userAgent, now)


@app.post("/api/auth/forgot-password")
async def forgot_password_endpoint(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Initiates OTP-based password recovery while preventing email enumeration."""
    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)

    if user is not None and user.is_active:
        now = utc_now()
        cooldown_resp = _check_otp_cooldown(user, now)
        if cooldown_resp is not None:
            return cooldown_resp

        otp = generate_otp()
        user.otp_code_hash = hash_secret(otp)
        user.otp_purpose = "reset_password"
        user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRE_MINUTES)
        user.otp_attempts = 0
        user.otp_last_sent_at = now

        try:
            await asyncio.to_thread(send_otp_email, user.email, user.full_name, otp, "reset_password")
        except Exception:
            db.rollback()
            raise

        db.commit()

    return {
        "message": "If an account exists for this email, a 6-digit password reset code has been sent.",
        "email": clean_email,
    }


@app.post("/api/auth/reset-password")
async def reset_password_endpoint(
    req: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Validates password reset OTP, updates password, revokes all old trusted devices, and signs in."""
    if len(req.newPassword or "") < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 6 characters.",
        )

    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    now = utc_now()
    _validate_and_clear_otp(db, user, req.otp, "reset_password", now, strict_purpose=True)

    user.hashed_password = hash_secret(req.newPassword)
    user.is_verified = True
    sync_admin_roles(db)

    # Revoke all existing trusted devices so stale browsers are re-challenged after password reset
    db.query(TrustedDeviceSession).filter(TrustedDeviceSession.user_id == user.id).delete(
        synchronize_session=False
    )

    return _issue_trusted_session_response(db, user, request, req.userAgent, now)


@app.post("/api/auth/resend-otp")
async def resend_otp_endpoint(req: ResendOtpRequest, db: Session = Depends(get_db)):
    """Resends a fresh 6-digit OTP subject to a strict 60-second cooldown."""
    clean_email = str(req.email).strip().lower()
    user = _find_user_by_email(db, clean_email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this email.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    now = utc_now()
    cooldown_resp = _check_otp_cooldown(user, now)
    if cooldown_resp is not None:
        return cooldown_resp

    resolved_purpose = (
        req.purpose
        if req.purpose in ("register", "login", "reset_password")
        else ("login" if user.is_verified else "register")
    )
    otp = generate_otp()
    user.otp_code_hash = hash_secret(otp)
    user.otp_purpose = resolved_purpose
    user.otp_expires_at = now + timedelta(minutes=OTP_EXPIRE_MINUTES)
    user.otp_attempts = 0
    user.otp_last_sent_at = now

    try:
        await asyncio.to_thread(send_otp_email, user.email, user.full_name, otp, resolved_purpose)
    except Exception:
        db.rollback()
        raise

    db.commit()
    return {
        "requiresOtp": True,
        "purpose": resolved_purpose,
        "email": user.email,
        "message": "A fresh 6-digit verification code has been sent to your email.",
    }


@app.get("/api/auth/me")
async def auth_me_endpoint(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the currently authenticated user profile and trusted session status."""
    sync_admin_roles(db)
    db.refresh(current_user)
    user_data = serialize_user(current_user)
    device_token = (request.headers.get("x-device-token") or "").strip()
    trusted_until = None
    if device_token:
        sess = (
            db.query(TrustedDeviceSession)
            .filter(
                TrustedDeviceSession.user_id == current_user.id,
                TrustedDeviceSession.device_token_hash == hash_device_token(device_token),
            )
            .first()
        )
        if sess is not None and ensure_utc(sess.trusted_until) > utc_now():
            trusted_until = ensure_utc(sess.trusted_until).isoformat()

    user_data["trustedUntil"] = trusted_until
    return {"user": user_data}


@app.get("/api/auth/google/login")
async def google_login_endpoint():
    """Returns the signed Google OAuth 2.0 consent URL requesting gmail.send permission."""
    state_jwt = create_access_token(
        {"purpose": "google_oauth", "nonce": secrets.token_urlsafe(16)},
        expires_delta=timedelta(minutes=10),
    )
    return {"authUrl": get_google_auth_url(state_jwt)}


@app.get("/api/auth/google/callback")
async def google_callback_endpoint(
    request: Request,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Handles Google OAuth 2.0 callback, stores encrypted refresh token, issues JWT, and redirects."""
    frontend_url = (os.getenv("FRONTEND_URL") or "http://localhost:5173").strip().rstrip("/")

    if error or not code or not state:
        err_msg = error or "missing_oauth_code"
        return RedirectResponse(
            url=f"{frontend_url}/login?google_error={quote(str(err_msg))}",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        state_payload = decode_access_token(state)
        if state_payload.get("purpose") != "google_oauth":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OAuth state.")
    except HTTPException:
        return RedirectResponse(
            url=f"{frontend_url}/login?google_error=invalid_oauth_state",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        tokens = await asyncio.to_thread(exchange_code_for_tokens, code)
        userinfo = await asyncio.to_thread(fetch_google_userinfo, tokens["access_token"])
    except Exception as exc:
        return RedirectResponse(
            url=f"{frontend_url}/login?google_error={quote(str(exc))}",
            status_code=status.HTTP_302_FOUND,
        )

    google_id = str(userinfo.get("sub") or "").strip()
    clean_email = str(userinfo.get("email") or "").strip().lower()
    full_name = str(userinfo.get("name") or "").strip() or clean_email.split("@")[0] or "Candidate"

    if not google_id or not clean_email:
        return RedirectResponse(
            url=f"{frontend_url}/login?google_error=missing_google_identity",
            status_code=status.HTTP_302_FOUND,
        )

    user = db.query(User).filter(User.google_id == google_id).first()
    if user is None:
        user = _find_user_by_email(db, clean_email)

    now = utc_now()
    if user is None:
        user = User(
            full_name=full_name,
            email=clean_email,
            hashed_password=hash_secret(secrets.token_urlsafe(32)),
            role="admin" if clean_email in _get_admin_emails() else "user",
            is_active=True,
            is_verified=True,
            google_id=google_id,
            google_gmail_enabled=False,
            last_login_at=now,
        )
        db.add(user)
    else:
        if not user.is_active:
            return RedirectResponse(
                url=f"{frontend_url}/login?google_error=account_deactivated",
                status_code=status.HTTP_302_FOUND,
            )
        user.google_id = google_id
        user.is_verified = True
        if not user.full_name and full_name:
            user.full_name = full_name
        user.last_login_at = now

    refresh_token = (tokens.get("refresh_token") or "").strip()
    if refresh_token:
        user.encrypted_google_refresh_token = encrypt_secret(refresh_token)
        user.google_gmail_enabled = True
    elif user.encrypted_google_refresh_token:
        user.google_gmail_enabled = True

    db.flush()
    sync_admin_roles(db)

    raw_device_token = generate_device_token()
    trusted_until = now + timedelta(days=TRUSTED_SESSION_DAYS)
    user_agent = (request.headers.get("user-agent") or "")[:300] or None

    db.add(
        TrustedDeviceSession(
            user_id=user.id,
            device_token_hash=hash_device_token(raw_device_token),
            user_agent=user_agent,
            trusted_until=trusted_until,
        )
    )
    db.commit()
    db.refresh(user)

    access_token = create_access_token(
        {"sub": str(user.id), "email": user.email, "role": user.role}
    )
    redirect_target = (
        f"{frontend_url}/login?google_token={quote(access_token)}&device_token={quote(raw_device_token)}"
    )
    return RedirectResponse(url=redirect_target, status_code=status.HTTP_302_FOUND)


# ============================================================================
# Administrator RBAC Management & Platform Telemetry Routes (Neon PostgreSQL)
# ============================================================================

def _serialize_admin_user(user: User, cv_count: int = 0, app_count: int = 0) -> dict:
    return {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "role": user.role,
        "isVerified": bool(user.is_verified),
        "isActive": bool(user.is_active),
        "googleGmailEnabled": bool(user.google_gmail_enabled and user.encrypted_google_refresh_token),
        "hasGoogleAuth": bool(user.google_id),
        "cvCount": cv_count,
        "applicationCount": app_count,
        "createdAt": ensure_utc(user.created_at).isoformat() if user.created_at else None,
    }


@app.get("/api/admin/stats")
async def admin_stats_endpoint(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns platform-wide user, CV, and job application KPI counts."""
    total_users = db.query(func.count(User.id)).scalar() or 0
    verified_users = db.query(func.count(User.id)).filter(User.is_verified.is_(True)).scalar() or 0
    active_users = db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0
    admin_count = db.query(func.count(User.id)).filter(User.role == "admin").scalar() or 0
    total_cv_profiles = db.query(func.count(CVProfileRecord.id)).scalar() or 0
    total_applications = db.query(func.count(JobApplicationRecord.id)).scalar() or 0

    return {
        "totalUsers": int(total_users),
        "verifiedUsers": int(verified_users),
        "activeUsers": int(active_users),
        "adminCount": int(admin_count),
        "totalCvProfiles": int(total_cv_profiles),
        "totalApplications": int(total_applications),
    }


@app.get("/api/admin/users")
async def admin_users_endpoint(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns all registered users ordered newest-first with CV & application counts."""
    users = db.query(User).order_by(User.created_at.desc(), User.id.desc()).all()

    cv_counts = dict(
        db.query(CVProfileRecord.user_id, func.count(CVProfileRecord.id))
        .group_by(CVProfileRecord.user_id)
        .all()
    )
    app_counts = dict(
        db.query(JobApplicationRecord.user_id, func.count(JobApplicationRecord.id))
        .group_by(JobApplicationRecord.user_id)
        .all()
    )

    return {
        "users": [
            _serialize_admin_user(
                u,
                cv_count=int(cv_counts.get(u.id, 0)),
                app_count=int(app_counts.get(u.id, 0)),
            )
            for u in users
        ]
    }


@app.patch("/api/admin/users/{user_id}")
async def admin_update_user_endpoint(
    user_id: int,
    req: AdminUserUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Updates a user's RBAC role or active status, revoking trusted sessions on suspension."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if target_user.id == admin_user.id:
        if req.role is not None and req.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot demote your own administrator account.",
            )
        if req.isActive is not None and not req.isActive:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot suspend your own administrator account.",
            )

    if req.role is not None:
        target_user.role = req.role
    if req.isActive is not None:
        target_user.is_active = req.isActive
        if not req.isActive:
            db.query(TrustedDeviceSession).filter(
                TrustedDeviceSession.user_id == target_user.id
            ).delete(synchronize_session=False)

    db.commit()
    db.refresh(target_user)

    cv_count = db.query(func.count(CVProfileRecord.id)).filter(CVProfileRecord.user_id == target_user.id).scalar() or 0
    app_count = db.query(func.count(JobApplicationRecord.id)).filter(JobApplicationRecord.user_id == target_user.id).scalar() or 0
    return {"user": _serialize_admin_user(target_user, int(cv_count), int(app_count))}


@app.delete("/api/admin/users/{user_id}")
async def admin_delete_user_endpoint(
    user_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Deletes a non-self user and all associated sessions, CV records, and applications."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if target_user.id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own administrator account.",
        )

    db.query(TrustedDeviceSession).filter(TrustedDeviceSession.user_id == target_user.id).delete(
        synchronize_session=False
    )
    db.query(CVProfileRecord).filter(CVProfileRecord.user_id == target_user.id).delete(
        synchronize_session=False
    )
    db.query(JobApplicationRecord).filter(JobApplicationRecord.user_id == target_user.id).delete(
        synchronize_session=False
    )
    db.delete(target_user)
    db.commit()
    return {"status": "deleted", "deletedUserId": user_id}


@app.get("/api/admin/applications")
async def admin_applications_endpoint(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns the latest 50 platform-wide job applications joined with applicant details."""
    rows = (
        db.query(JobApplicationRecord, User)
        .join(User, JobApplicationRecord.user_id == User.id)
        .order_by(JobApplicationRecord.created_at.desc(), JobApplicationRecord.id.desc())
        .limit(50)
        .all()
    )

    applications = []
    for rec, applicant in rows:
        item = _serialize_application(rec)
        item["userId"] = applicant.id
        item["applicantName"] = applicant.full_name
        item["applicantEmail"] = applicant.email
        applications.append(item)

    return {"applications": applications}


# ============================================================================
# Authenticated User CV & Job Application Sync Routes (Neon PostgreSQL)
# ============================================================================

def _normalize_cv_payload_for_storage(cv_obj: Optional[dict], raw_text: Optional[str] = None) -> dict:
    """Normalize CV JSON into consistent camelCase structured fields before persistence."""
    src = dict(cv_obj or {})
    if raw_text is not None and not src.get("rawText"):
        src["rawText"] = raw_text

    experience_val = src.get("experience")
    if (not experience_val or isinstance(experience_val, str)) and isinstance(src.get("experienceList"), list) and src.get("experienceList"):
        experience_val = src.get("experienceList")

    projects_val = src.get("projects")
    if (not projects_val or isinstance(projects_val, str)) and isinstance(src.get("projectsList"), list) and src.get("projectsList"):
        projects_val = src.get("projectsList")

    skills_val = src.get("skills", "")
    if isinstance(skills_val, list):
        skills_val = ", ".join(str(s).strip() for s in skills_val if str(s).strip())

    certs_val = src.get("certifications", "")
    if isinstance(certs_val, list):
        certs_val = "\n".join(str(c).strip() for c in certs_val if str(c).strip())

    return {
        "fullName": src.get("fullName") or src.get("full_name") or "",
        "targetRole": src.get("targetRole") or src.get("target_role") or "",
        "email": src.get("email") or "",
        "phone": src.get("phone") or "",
        "location": src.get("location") or "",
        "linkedin": src.get("linkedin") or "",
        "github": src.get("github") or "",
        "portfolio": src.get("portfolio") or "",
        "summary": src.get("summary") or "",
        "skills": skills_val or "",
        "experience": experience_val if experience_val is not None else [],
        "projects": projects_val if projects_val is not None else [],
        "education": src.get("education") if isinstance(src.get("education"), list) else [],
        "certifications": certs_val or "",
        "rawText": src.get("rawText") or raw_text or "",
    }


def _upsert_user_cv_record(
    db: Session,
    user_id: int,
    profile_data: Optional[dict],
    *,
    raw_text: Optional[str] = None,
    filename: Optional[str] = None,
    pdf_base64: Optional[str] = None,
    source_mode: Optional[str] = None,
    target_region: Optional[str] = None,
    target_sector: Optional[str] = None,
    latest_analysis: Optional[dict] = None,
) -> CVProfileRecord:
    """Insert or update a user's persisted CV record in PostgreSQL."""
    rec = db.query(CVProfileRecord).filter(CVProfileRecord.user_id == user_id).first()
    now = utc_now()
    normalized = _normalize_cv_payload_for_storage(profile_data, raw_text=raw_text)
    serialized_profile = json.dumps(normalized)
    resolved_raw = raw_text if raw_text is not None else (normalized.get("rawText") or None)

    if rec is None:
        rec = CVProfileRecord(
            user_id=user_id,
            profile_json=serialized_profile,
            raw_text=resolved_raw,
            cv_pdf_base64=pdf_base64 if pdf_base64 is not None else None,
            cv_file_name=filename if filename is not None else None,
            source_mode=(source_mode or "manual").strip() or "manual",
            target_region=target_region,
            target_sector=target_sector,
            latest_analysis_json=json.dumps(latest_analysis) if latest_analysis is not None else None,
            updated_at=now,
        )
        db.add(rec)
    else:
        rec.profile_json = serialized_profile
        if resolved_raw is not None:
            rec.raw_text = resolved_raw
        if pdf_base64 is not None:
            rec.cv_pdf_base64 = pdf_base64 or None
        if filename is not None:
            rec.cv_file_name = filename or None
        if source_mode:
            rec.source_mode = source_mode.strip()
        if target_region is not None:
            rec.target_region = target_region or None
        if target_sector is not None:
            rec.target_sector = target_sector or None
        if latest_analysis is not None:
            rec.latest_analysis_json = json.dumps(latest_analysis)
        rec.updated_at = now

    db.commit()
    db.refresh(rec)
    return rec


def _serialize_cv_record(rec: Optional[CVProfileRecord], user: User) -> dict:
    """Serialize persisted CV record cleanly for both /api/cv/me and /api/user/cv consumers."""
    if rec is None:
        return {
            "has_saved_cv": False,
            "hasProfile": False,
            "cv_data": None,
            "profile": None,
            "starterUser": {
                "fullName": user.full_name or "",
                "email": user.email or "",
            },
            "raw_text": "",
            "original_filename": "",
            "cvFileName": "",
            "source_mode": "manual",
            "target_region": None,
            "target_sector": None,
            "latest_analysis": None,
            "cvPdfBase64": "",
            "updated_at": None,
            "updatedAt": None,
        }

    try:
        profile = json.loads(rec.profile_json)
    except Exception:
        profile = {}

    if rec.raw_text and not profile.get("rawText"):
        profile["rawText"] = rec.raw_text

    latest_analysis = None
    if rec.latest_analysis_json:
        try:
            latest_analysis = json.loads(rec.latest_analysis_json)
        except Exception:
            latest_analysis = None

    updated_iso = ensure_utc(rec.updated_at).isoformat() if rec.updated_at else None
    raw_text_val = rec.raw_text or profile.get("rawText") or ""
    filename_val = rec.cv_file_name or ""

    return {
        "has_saved_cv": True,
        "hasProfile": True,
        "cv_data": profile,
        "profile": profile,
        "raw_text": raw_text_val,
        "original_filename": filename_val,
        "cvFileName": filename_val,
        "source_mode": rec.source_mode or "manual",
        "target_region": rec.target_region,
        "target_sector": rec.target_sector,
        "latest_analysis": latest_analysis,
        "cvPdfBase64": rec.cv_pdf_base64 or "",
        "updated_at": updated_iso,
        "updatedAt": updated_iso,
    }


@app.get("/api/cv/me")
@app.get("/api/user/cv")
async def get_user_cv_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetches the authenticated user's persisted CV profile, raw text, analysis, and base64 PDF."""
    rec = db.query(CVProfileRecord).filter(CVProfileRecord.user_id == current_user.id).first()
    return _serialize_cv_record(rec, current_user)


@app.put("/api/cv/me")
@app.post("/api/cv/save")
@app.put("/api/user/cv")
async def save_user_cv_endpoint(
    req: UserCvSaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates or updates the authenticated user's CV profile in Neon PostgreSQL."""
    payload = req.profile if req.profile is not None else (req.cv_data or {})
    filename = req.original_filename if req.original_filename is not None else req.cvFileName
    rec = _upsert_user_cv_record(
        db,
        current_user.id,
        payload,
        raw_text=req.raw_text,
        filename=filename,
        pdf_base64=req.cvPdfBase64,
        source_mode=req.source_mode,
        target_region=req.target_region,
        target_sector=req.target_sector,
        latest_analysis=req.latest_analysis,
    )
    updated_iso = ensure_utc(rec.updated_at).isoformat()
    return {
        "status": "saved",
        "has_saved_cv": True,
        "hasProfile": True,
        "cvFileName": rec.cv_file_name or "",
        "source_mode": rec.source_mode or "manual",
        "updated_at": updated_iso,
        "updatedAt": updated_iso,
    }


@app.get("/api/user/applications")
async def get_user_applications_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns all persisted job applications belonging to the authenticated user."""
    records = (
        db.query(JobApplicationRecord)
        .filter(JobApplicationRecord.user_id == current_user.id)
        .order_by(JobApplicationRecord.created_at.desc())
        .all()
    )
    return {"applications": [_serialize_application(r) for r in records]}


@app.post("/api/user/applications")
async def create_user_application_endpoint(
    req: UserApplicationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates or updates a job application record for the authenticated user."""
    job_title = (req.jobTitle or req.title or "Target Role").strip()
    company = (req.company or "Employer").strip()
    app_mode = (req.applicationMode or req.method or "portal").strip()

    existing = (
        db.query(JobApplicationRecord)
        .filter(
            JobApplicationRecord.user_id == current_user.id,
            func.lower(JobApplicationRecord.job_title) == job_title.lower(),
            func.lower(JobApplicationRecord.company) == company.lower(),
        )
        .first()
    )

    if existing is None:
        rec = JobApplicationRecord(
            user_id=current_user.id,
            job_title=job_title,
            company=company,
            location=(req.location or "").strip(),
            match_score=req.matchScore,
            apply_url=(req.applyUrl or "").strip() or None,
            application_mode=app_mode,
            status=(req.status or "Applied").strip(),
            sent_from=(req.sentFrom or "").strip() or None,
            sent_to=(req.sentTo or "").strip() or None,
            subject=(req.subject or "").strip() or None,
            email_body=(req.emailBody or "").strip() or None,
            cover_letter=(req.coverLetter or "").strip() or None,
            attached_file_name=(req.attachedFileName or "").strip() or None,
        )
        db.add(rec)
    else:
        existing.location = (req.location or existing.location or "").strip()
        if req.matchScore is not None:
            existing.match_score = req.matchScore
        if req.applyUrl:
            existing.apply_url = req.applyUrl.strip()
        existing.application_mode = app_mode or existing.application_mode
        existing.status = (req.status or existing.status).strip()
        if req.sentFrom:
            existing.sent_from = req.sentFrom.strip()
        if req.sentTo:
            existing.sent_to = req.sentTo.strip()
        if req.subject:
            existing.subject = req.subject.strip()
        if req.emailBody:
            existing.email_body = req.emailBody.strip()
        if req.coverLetter:
            existing.cover_letter = req.coverLetter.strip()
        if req.attachedFileName:
            existing.attached_file_name = req.attachedFileName.strip()
        rec = existing

    db.commit()
    db.refresh(rec)
    return {"application": _serialize_application(rec)}


@app.patch("/api/user/applications/{app_id}")
async def patch_user_application_status_endpoint(
    app_id: int,
    req: UserApplicationStatusPatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Updates the pipeline status of an existing user job application."""
    rec = (
        db.query(JobApplicationRecord)
        .filter(
            JobApplicationRecord.id == app_id,
            JobApplicationRecord.user_id == current_user.id,
        )
        .first()
    )
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Application record not found.",
        )

    rec.status = req.status.strip()
    db.commit()
    db.refresh(rec)
    return {"application": _serialize_application(rec)}

@app.post("/api/cv/parse", response_model=CVProfile)
@app.post("/api/cv/upload", response_model=CVProfile)
async def parse_cv_endpoint(
    file: UploadFile = File(...),
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Accepts an uploaded PDF or DOCX file, extracts text, parses it into a structured CVProfile,
    and automatically upserts the parsed CV into PostgreSQL when authenticated.
    """
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must have a valid filename."
        )

    ext = file.filename.lower().split('.')[-1]
    if ext not in ('pdf', 'docx', 'doc'):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF and DOCX files are supported."
        )

    try:
        file_bytes = await file.read()
        cv_profile = await parse_cv_file(file_bytes, file.filename)

        if current_user is not None:
            pdf_data_uri: Optional[str] = ""
            if ext == "pdf" and len(file_bytes) <= 4 * 1024 * 1024:
                pdf_data_uri = f"data:application/pdf;base64,{base64.b64encode(file_bytes).decode('ascii')}"
            _upsert_user_cv_record(
                db,
                current_user.id,
                cv_profile.model_dump(),
                raw_text=cv_profile.rawText,
                filename=file.filename,
                pdf_base64=pdf_data_uri,
                source_mode="upload",
            )

        return cv_profile
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(ve)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error parsing resume with AI engine: {str(e)}"
        )

@app.post("/api/cv/enhance", response_model=CVEnhanceResponse)
async def enhance_cv_endpoint(req: CVEnhanceRequest):
    """
    Rewrites and enhances a resume section (summary or experience) using executive action verbs and STAR metrics.
    """
    if not req.content or not req.content.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Content to enhance cannot be empty."
        )

    try:
        enhanced = await enhance_cv_section(
            section_type=req.section_type,
            content=req.content,
            target_role=req.target_role
        )
        return CVEnhanceResponse(enhanced_text=enhanced)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error enhancing CV section: {str(e)}"
        )

@app.post("/api/career/predict", response_model=CareerPredictResponse)
@app.post("/api/career-paths", response_model=CareerPredictResponse)
async def predict_career_endpoint(req: CareerPredictRequest):
    """
    Zero-API Custom ML Career Path Predictor (TF-IDF + Logistic Regression).
    Executes 100% offline using Backend/saved_models/career_model.joblib with zero external API calls.
    """
    try:
        response = await predict_career_paths(req.cv, req.filters)
        return response
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error running custom career ML predictor: {str(e)}"
        )

@app.post("/api/cv/analyze", response_model=CVAnalyzeResponse)
async def analyze_cv_endpoint(
    req: CVAnalyzeRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Step 6B: Universal Multi-Sector AI CV Analysis & JD Match Engine.
    Evaluates 12 core modules across 8 weighted criteria (100 pts max)
    with real evidence quotes and ready-to-use section rewrites.
    """
    try:
        result = await analyze_cv_profile(req)
        if current_user is not None:
            existing = db.query(CVProfileRecord).filter(CVProfileRecord.user_id == current_user.id).first()
            if existing is not None:
                existing.latest_analysis_json = json.dumps(result.model_dump())
                if req.targetSector:
                    existing.target_sector = req.targetSector
                db.commit()
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing CV profile: {str(e)}"
        )

@app.post("/api/jobs/search", response_model=LiveJobsSearchResponse)
@app.post("/api/jobs/discover", response_model=LiveJobsSearchResponse)
async def search_jobs_endpoint(req: LiveJobsSearchRequest):
    """
    Real-time Tavily Job Discovery + Automated ML Scam Guard Verification.
    Searches matching live job openings and audits each against advance-fee fraud,
    shadow messaging channels, and phantom employers.
    """
    try:
        response = await fetch_and_verify_live_jobs(req)
        return response
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error executing live jobs search & verification: {str(e)}"
        )

@app.post("/api/jobs/check-fraud", response_model=JobFraudCheckResponse)
async def check_job_fraud_endpoint(req: JobFraudCheckRequest):
    """
    Deep ML Scam & Ghost-Job Fraud Verification on any job posting or recruiter message.
    Calculates scam probability, confidence score, and explainable trust & risk signals.
    """
    try:
        verdict = evaluate_job_fraud(req)
        return verdict
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error executing ML fraud evaluation: {str(e)}"
        )

@app.post("/api/roadmap/generate", response_model=RoadmapGenerateResponse)
async def generate_roadmap_endpoint(req: RoadmapGenerateRequest):
    """
    Seniority-Aware & Live-Job-Grounded Skill Gap & Learning Roadmap Engine.
    Generates tailored 8-week curriculum calibrated by candidate seniority, live job circular
    demand frequencies, and authentic verified official documentation links.
    """
    try:
        response = await generate_role_roadmap(req)
        return response
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating skill gap roadmap: {str(e)}"
        )

@app.post("/api/jobs/smart-apply/analyze", response_model=SmartApplyAnalyzeResponse)
async def smart_apply_analyze_endpoint(req: SmartApplyAnalyzeRequest):
    """
    HITL Smart Application Analyzer: detects Direct Email vs. Career Portal mode,
    extracts HR emails, and drafts a tailored email, formal cover letter, and portal Q&A.
    """
    try:
        return await analyze_and_draft_application(req)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error analyzing application requirements: {str(e)}"
        )

@app.post("/api/jobs/smart-apply/send", response_model=ExecuteApplyResponse)
async def smart_apply_send_endpoint(
    req: ExecuteApplyRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    HITL Smart Application Dispatch: attaches uploaded or fpdf2-generated CV PDF
    and sends directly via the user's Google Gmail API (when Google OAuth gmail.send is enabled)
    or via platform SMTP relay with Reply-To routing to the user's verified email.
    """
    try:
        to_email = (req.toEmail or "").strip()
        res: Optional[ExecuteApplyResponse] = None

        effective_cv = req.cv
        effective_pdf_b64 = req.cvPdfBase64
        effective_pdf_name = req.cvFileName
        if current_user is not None and not effective_pdf_b64:
            saved_cv = db.query(CVProfileRecord).filter(CVProfileRecord.user_id == current_user.id).first()
            if saved_cv is not None:
                if saved_cv.cv_pdf_base64:
                    effective_pdf_b64 = saved_cv.cv_pdf_base64
                if saved_cv.cv_file_name and not effective_pdf_name:
                    effective_pdf_name = saved_cv.cv_file_name
                if effective_cv is None and saved_cv.profile_json:
                    try:
                        effective_cv = CVProfile(**json.loads(saved_cv.profile_json))
                    except Exception:
                        pass

        if (
            current_user is not None
            and to_email
            and current_user.google_gmail_enabled
            and current_user.encrypted_google_refresh_token
        ):
            refresh_token = decrypt_secret(current_user.encrypted_google_refresh_token)
            if refresh_token:
                pdf_bytes, filename = resolve_cv_pdf(effective_cv, effective_pdf_b64, effective_pdf_name)
                now_iso = utc_now().isoformat()
                subject_line = (req.subject or f"Application for {req.jobTitle or 'Open Role'}").strip()
                body_text = req.emailBody or req.coverLetter or "Please find my attached CV."
                try:
                    await asyncio.to_thread(
                        send_via_gmail_api,
                        refresh_token=refresh_token,
                        sender_name=(current_user.full_name or current_user.email).strip(),
                        sender_email=current_user.email,
                        to_email=to_email,
                        subject=subject_line,
                        body_text=body_text,
                        attachment_bytes=pdf_bytes,
                        attachment_filename=filename,
                    )
                    res = ExecuteApplyResponse(
                        status="sent",
                        sentFrom=current_user.email,
                        sentTo=to_email,
                        attachedFileName=filename,
                        sentAt=now_iso,
                        message=(
                            f"Email sent directly from your Gmail ({current_user.email}) via Gmail API "
                            f"with {filename} attached."
                        ),
                        generatedPdfBase64="",
                    )
                except Exception as gmail_exc:
                    res = ExecuteApplyResponse(
                        status="fallback_ready",
                        sentFrom=current_user.email,
                        sentTo=to_email,
                        attachedFileName=filename,
                        sentAt=now_iso,
                        message=(
                            f"Direct Gmail API dispatch failed ({gmail_exc}). Your CV PDF ({filename}) is ready "
                            f"for download and Gmail compose fallback."
                        ),
                        generatedPdfBase64=base64.b64encode(pdf_bytes).decode("ascii"),
                    )

        if res is None:
            sender_display_name: Optional[str] = None
            req.cv = effective_cv
            req.cvPdfBase64 = effective_pdf_b64
            req.cvFileName = effective_pdf_name
            req.senderEmail = ""
            req.senderPassword = ""
            if current_user is not None:
                display_name = (current_user.full_name or "").strip()
                sender_display_name = f"{display_name} via NextJob AI" if display_name else "NextJob AI"
                req.replyToEmail = current_user.email
            res = await send_application_email(req, sender_display_name=sender_display_name)

        if current_user is not None and (req.toEmail or "").strip():
            job_title = (req.jobTitle or "Target Role").strip()
            company = (req.company or "Employer").strip()
            app_status = "Applied • Email Sent" if res.status == "sent" else "Applied • Email Drafted"
            existing = (
                db.query(JobApplicationRecord)
                .filter(
                    JobApplicationRecord.user_id == current_user.id,
                    func.lower(JobApplicationRecord.job_title) == job_title.lower(),
                    func.lower(JobApplicationRecord.company) == company.lower(),
                )
                .first()
            )
            if existing is None:
                db.add(
                    JobApplicationRecord(
                        user_id=current_user.id,
                        job_title=job_title,
                        company=company,
                        location=(req.location or "").strip(),
                        match_score=req.matchScore,
                        apply_url=(req.applyUrl or "").strip() or None,
                        application_mode="email",
                        status=app_status,
                        sent_from=res.sentFrom or None,
                        sent_to=res.sentTo or (req.toEmail or "").strip() or None,
                        subject=(req.subject or "").strip() or None,
                        email_body=(req.emailBody or "").strip() or None,
                        cover_letter=(req.coverLetter or "").strip() or None,
                        attached_file_name=res.attachedFileName or None,
                    )
                )
            else:
                existing.status = app_status
                existing.application_mode = "email"
                existing.sent_from = res.sentFrom or existing.sent_from
                existing.sent_to = res.sentTo or (req.toEmail or "").strip() or existing.sent_to
                existing.subject = (req.subject or "").strip() or existing.subject
                existing.email_body = (req.emailBody or "").strip() or existing.email_body
                existing.cover_letter = (req.coverLetter or "").strip() or existing.cover_letter
                existing.attached_file_name = res.attachedFileName or existing.attached_file_name
            db.commit()

        return res
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error executing smart application dispatch: {str(e)}"
        )

@app.post("/api/jobs/smart-apply/portal-autofill", response_model=PortalAutofillResponse)
async def smart_apply_portal_autofill_endpoint(req: PortalAutofillRequest):
    """
    Playwright HITL Portal Auto-Filler: launches a visible Chromium window at the job portal,
    populates candidate contact info, cover letter, and CV PDF upload, and waits for manual Submit.
    """
    try:
        return await autofill_portal_form(req)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error launching portal auto-filler: {str(e)}"
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
