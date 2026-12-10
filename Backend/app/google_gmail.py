"""
Pure-Python Google OAuth 2.0 & Gmail REST API (gmail.send) helper for NextJob AI.
Uses httpx and Python stdlib (urllib.parse, email.mime, base64) without google-auth
or google-api-python-client dependencies.
"""

import base64
import os
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlencode

import httpx
from dotenv import load_dotenv
from fastapi import HTTPException, status

backend_root = Path(__file__).resolve().parent.parent
load_dotenv(backend_root / ".env")

GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v3/userinfo"
GMAIL_SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"

GOOGLE_SCOPES = "openid email profile https://www.googleapis.com/auth/gmail.send"


def _get_google_oauth_config(require_secret: bool = True) -> Tuple[str, str, str]:
    """Resolve Google OAuth client ID, client secret, and callback URI from environment."""
    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    client_secret = (os.getenv("GOOGLE_CLIENT_SECRET") or "").strip()
    redirect_uri = (
        os.getenv("GOOGLE_REDIRECT_URI") or "http://127.0.0.1:8000/api/auth/google/callback"
    ).strip()

    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured: GOOGLE_CLIENT_ID is missing.",
        )
    if require_secret and not client_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured: GOOGLE_CLIENT_SECRET is missing.",
        )
    return client_id, client_secret, redirect_uri


def get_google_auth_url(state: str) -> str:
    """Build the Google OAuth 2.0 consent URL requesting offline refresh token and gmail.send."""
    client_id, _, redirect_uri = _get_google_oauth_config(require_secret=False)
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": GOOGLE_SCOPES,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state,
    }
    return f"{GOOGLE_AUTH_ENDPOINT}?{urlencode(params)}"


def exchange_code_for_tokens(code: str) -> Dict[str, Any]:
    """Exchange an authorization code for Google OAuth access & refresh tokens."""
    client_id, client_secret, redirect_uri = _get_google_oauth_config(require_secret=True)
    payload = {
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
    }
    with httpx.Client(timeout=20.0) as client:
        resp = client.post(GOOGLE_TOKEN_ENDPOINT, data=payload)
    if resp.status_code >= 400:
        raise RuntimeError(f"Google token exchange failed ({resp.status_code}): {resp.text}")
    data = resp.json()
    if not data.get("access_token"):
        raise RuntimeError("Google token exchange did not return an access_token.")
    return data


def fetch_google_userinfo(access_token: str) -> Dict[str, Any]:
    """Fetch verified Google account identity details using an OAuth access token."""
    with httpx.Client(timeout=20.0) as client:
        resp = client.get(
            GOOGLE_USERINFO_ENDPOINT,
            headers={"Authorization": f"Bearer {access_token}"},
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Failed to fetch Google user profile ({resp.status_code}): {resp.text}")
    return resp.json()


def refresh_google_access_token(refresh_token: str) -> str:
    """Exchange a stored Google OAuth refresh token for a fresh Gmail API access token."""
    client_id, client_secret, _ = _get_google_oauth_config(require_secret=True)
    payload = {
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }
    with httpx.Client(timeout=20.0) as client:
        resp = client.post(GOOGLE_TOKEN_ENDPOINT, data=payload)
    if resp.status_code >= 400:
        raise RuntimeError(f"Google token refresh failed ({resp.status_code}): {resp.text}")
    data = resp.json()
    access_token = data.get("access_token")
    if not access_token:
        raise RuntimeError("Google token refresh did not return an access_token.")
    return access_token


def send_via_gmail_api(
    refresh_token: str,
    sender_name: str,
    sender_email: str,
    to_email: str,
    subject: str,
    body_text: str,
    attachment_bytes: Optional[bytes] = None,
    attachment_filename: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Send an application email with optional PDF CV attachment directly via the
    authenticated user's Gmail API (saved automatically in their Sent folder).
    """
    access_token = refresh_google_access_token(refresh_token)

    msg = MIMEMultipart()
    msg["From"] = formataddr((sender_name, sender_email)) if sender_name else sender_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.attach(MIMEText(body_text or "", "plain", "utf-8"))

    if attachment_bytes:
        fname = (attachment_filename or "Resume.pdf").strip() or "Resume.pdf"
        pdf_part = MIMEApplication(attachment_bytes, _subtype="pdf")
        pdf_part.add_header("Content-Disposition", "attachment", filename=fname)
        msg.attach(pdf_part)

    raw_encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")

    with httpx.Client(timeout=25.0) as client:
        resp = client.post(
            GMAIL_SEND_ENDPOINT,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            json={"raw": raw_encoded},
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Gmail API send failed ({resp.status_code}): {resp.text}")
    return resp.json()
