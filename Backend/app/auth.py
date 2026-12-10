"""
Authentication, pure-Python PBKDF2-SHA256 hashing, JWT issuance, Fernet SMTP encryption,
trusted device session utilities, and Email OTP dispatching for NextJob AI.
"""

import base64
import hashlib
import os
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import jwt
from cryptography.fernet import Fernet, InvalidToken
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.hash import pbkdf2_sha256
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User

backend_root = Path(__file__).resolve().parent.parent
load_dotenv(backend_root / ".env")

JWT_SECRET_KEY = (os.getenv("JWT_SECRET_KEY") or "").strip() or "nextjob-dev-jwt-secret-change-in-production"
JWT_ALGORITHM = (os.getenv("JWT_ALGORITHM") or "HS256").strip() or "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES") or 10080)
TRUSTED_SESSION_DAYS = int(os.getenv("TRUSTED_SESSION_DAYS") or 7)
OTP_EXPIRE_MINUTES = int(os.getenv("OTP_EXPIRE_MINUTES") or 5)
OTP_COOLDOWN_SECONDS = 60
OTP_MAX_ATTEMPTS = 5

_bearer_scheme = HTTPBearer(auto_error=False)


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Normalize naive (SQLite) or aware (PostgreSQL) datetimes to UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def generate_otp() -> str:
    """Generate a cryptographically secure 6-digit numeric OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def generate_device_token() -> str:
    """Generate a high-entropy random token for 7-day trusted browser sessions."""
    return secrets.token_urlsafe(32)


def hash_device_token(token: str) -> str:
    """Deterministically SHA-256 hash a high-entropy device token for indexed lookup."""
    return hashlib.sha256((token or "").encode("utf-8")).hexdigest()


def hash_secret(plain: str) -> str:
    """Hash a password or OTP using pure-Python PBKDF2-SHA256 (no native C DLLs)."""
    return pbkdf2_sha256.hash(plain)


def verify_secret(plain: str, hashed: str) -> bool:
    """Verify a password or OTP against a PBKDF2-SHA256 hash."""
    if not plain or not hashed:
        return False
    try:
        return pbkdf2_sha256.verify(plain, hashed)
    except Exception:
        return False


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Create a signed HS256 JWT access token."""
    to_encode = dict(data)
    now = utc_now()
    expire = now + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"iat": now, "exp": expire})
    return jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate a signed JWT access token."""
    try:
        return jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session token has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def _get_fernet() -> Fernet:
    """Resolve or derive a valid 32-byte urlsafe Fernet key from SMTP_ENCRYPTION_KEY."""
    raw_key = (os.getenv("SMTP_ENCRYPTION_KEY") or "").strip()
    if raw_key:
        try:
            return Fernet(raw_key.encode("utf-8"))
        except Exception:
            pass
    seed = raw_key or JWT_SECRET_KEY
    derived = base64.urlsafe_b64encode(hashlib.sha256(seed.encode("utf-8")).digest())
    return Fernet(derived)


def encrypt_secret(value: str) -> str:
    """Encrypt sensitive per-user secrets (e.g., Gmail App Password) using Fernet."""
    if not value:
        return ""
    return _get_fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(token: str) -> str:
    """Decrypt a Fernet-encrypted secret back to plaintext."""
    if not token:
        return ""
    try:
        return _get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")
    except (InvalidToken, Exception):
        return ""


def serialize_user(user: User) -> Dict[str, Any]:
    """Return a safe public representation of a User record."""
    return {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "role": user.role,
        "isActive": bool(user.is_active),
        "isVerified": bool(user.is_verified),
        "googleGmailEnabled": bool(user.google_gmail_enabled and user.encrypted_google_refresh_token),
        "hasGoogleAuth": bool(user.google_id),
        "lastLoginAt": ensure_utc(user.last_login_at).isoformat() if user.last_login_at else None,
        "createdAt": ensure_utc(user.created_at).isoformat() if user.created_at else None,
    }


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency that authenticates the Bearer JWT and loads the active User."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = int(sub)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )
    return user


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Optional Bearer authentication dependency for endpoints supporting authenticated personalization."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        return get_current_user(credentials=credentials, db=db)
    except HTTPException:
        return None


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Strict RBAC dependency guard allowing only active administrator accounts."""
    if not current_user.is_active or (current_user.role or "").strip().lower() != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return current_user


def resolve_smtp_env_config() -> Tuple[str, int, str, str]:
    """
    Resolve SMTP host, port, username, and password from environment variables,
    supporting both SMTP_* and GMAIL_* naming conventions.
    """
    smtp_host = (os.getenv("SMTP_HOST") or "smtp.gmail.com").strip() or "smtp.gmail.com"
    smtp_port = int((os.getenv("SMTP_PORT") or "587").strip() or 587)
    smtp_user = (
        os.getenv("SMTP_USER")
        or os.getenv("GMAIL_USER")
        or os.getenv("SMTP_EMAIL")
        or ""
    ).strip()
    smtp_password = (
        os.getenv("SMTP_PASSWORD")
        or os.getenv("GMAIL_APP_PASSWORD")
        or os.getenv("GMAIL_PASSWORD")
        or ""
    ).replace(" ", "").strip()
    return smtp_host, smtp_port, smtp_user, smtp_password


def dispatch_smtp_message(
    smtp_host: str,
    smtp_port: int,
    smtp_user: str,
    smtp_password: str,
    msg: EmailMessage,
) -> None:
    """
    Send an EmailMessage using an explicit SSL context for Gmail / standard SMTP:
    - Port 465: implicit TLS via smtplib.SMTP_SSL
    - Other ports (default 587): STARTTLS handshake via smtplib.SMTP
    """
    context = ssl.create_default_context()
    if int(smtp_port) == 465:
        with smtplib.SMTP_SSL(smtp_host, 465, context=context, timeout=20) as server:
            server.ehlo()
            server.login(smtp_user, smtp_password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(smtp_host, int(smtp_port), timeout=20) as server:
            server.ehlo()
            server.starttls(context=context)
            server.ehlo()
            server.login(smtp_user, smtp_password)
            server.send_message(msg)


def send_otp_email(to_email: str, full_name: str, otp_code: str, purpose: str) -> Dict[str, Any]:
    """
    Send a clean, branded HTML + plain-text 6-digit OTP email via Gmail / SMTP.
    Raises HTTPException(502) if credentials are missing or SMTP delivery fails.
    """
    smtp_host, smtp_port, smtp_user, smtp_password = resolve_smtp_env_config()

    if not smtp_user or not smtp_password:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to send verification email: SMTP credentials are not configured.",
        )

    safe_name = (full_name or "there").strip()
    is_reset = purpose == "reset_password"
    if is_reset:
        action_label = "Reset your NextJob password"
        subject = "Reset your NextJob password — Verification Code"
        intro_text = (
            f"Hi {safe_name}, enter the 6-digit security code below to reset your password. "
            f"For your protection, it expires in <strong>{OTP_EXPIRE_MINUTES} minutes</strong>."
        )
        security_note_plain = (
            f"This code expires in {OTP_EXPIRE_MINUTES} minutes.\n\n"
            f"SECURITY WARNING: Never share this code with anyone, including anyone claiming to represent NextJob AI. "
            f"If you did not request a password reset, please ignore this email — your password will remain unchanged."
        )
        security_note_html = (
            "<strong style=\"color:#B91C1C;\">Security Warning:</strong> Never share this verification code with anyone, "
            "even if they claim to be from NextJob AI. If you didn&rsquo;t request a password reset, you can safely ignore "
            "this email and your password will remain unchanged."
        )
    else:
        action_label = "Verify your NextJob AI account" if purpose == "register" else "Sign in to NextJob AI"
        subject = (
            f"{otp_code} is your NextJob AI verification code"
            if purpose == "register"
            else f"{otp_code} is your NextJob AI sign-in code"
        )
        intro_text = (
            f"Hi {safe_name}, enter the 6-digit verification code below to continue. "
            f"For your protection, it expires in <strong>{OTP_EXPIRE_MINUTES} minutes</strong>."
        )
        security_note_plain = (
            f"This code expires in {OTP_EXPIRE_MINUTES} minutes. Once verified, this browser will stay "
            f"trusted for {TRUSTED_SESSION_DAYS} days.\n\n"
            f"If you did not request this code, you can safely ignore this email."
        )
        security_note_html = (
            f"Once verified, this browser will remain trusted for {TRUSTED_SESSION_DAYS} days. "
            f"If you didn&rsquo;t initiate this request, you can ignore this email."
        )

    plain_body = (
        f"Hi {safe_name},\n\n"
        f"Use the 6-digit security code below to {action_label.lower()}:\n\n"
        f"    {otp_code}\n\n"
        f"{security_note_plain}\n\n"
        f"— NextJob AI Career Intelligence"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#FAFAFA;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:32px;">
          <tr>
            <td>
              <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#059669;margin-bottom:8px;">
                NextJob AI Security
              </div>
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#111827;">
                {action_label}
              </h1>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#4B5563;">
                {intro_text}
              </p>
              <div style="background:#FAFAFA;border:1px solid #E5E7EB;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
                <span style="font-family:'SFMono-Regular',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#111827;">
                  {otp_code}
                </span>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6B7280;">
                {security_note_html}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    msg = EmailMessage()
    msg["From"] = smtp_user if "<" in smtp_user else f"NextJob AI <{smtp_user}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        dispatch_smtp_message(smtp_host, smtp_port, smtp_user, smtp_password, msg)
        return {"sent": True}
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unable to send verification email: {exc}",
        ) from exc
