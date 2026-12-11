"""
Autonomous Human-in-the-Loop (HITL) Smart Job Application Service.
Supports:
  1. Application mode detection (Direct Email vs. Official Career Portal) via regex + OpenAI
  2. Tailored email body, formal 3-paragraph cover letter, and portal Q&A synthesis
  3. Uploaded PDF decoding or dynamic single-page resume PDF generation via fpdf2
  4. Forward-compatible multi-user / RBAC SMTP dispatch (accepting per-user sender credentials
     with seamless fallback to environment SMTP_USER / SMTP_PASSWORD)
"""

import asyncio
import base64
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr
import os
import re
import socket
from typing import Dict, List, Optional, Tuple

from fpdf import FPDF
from langchain_openai import ChatOpenAI

from app.auth import dispatch_smtp_message, resolve_smtp_env_config
from app.schemas import (
    CVProfile,
    ExecuteApplyRequest,
    ExecuteApplyResponse,
    SmartApplyAnalyzeRequest,
    SmartApplyAnalyzeResponse,
)


EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")

# Filter out non-recruiter image/asset or obvious placeholder addresses
IGNORED_EMAIL_DOMAINS = {
    "example.com",
    "example.org",
    "domain.com",
    "sentry.io",
    "wixpress.com",
}


def _is_network_available(host: str, port: int = 443, timeout: float = 0.6) -> bool:
    try:
        sock = socket.create_connection((host, port), timeout=timeout)
        sock.close()
        return True
    except Exception:
        return False


def _extract_valid_emails(text: str) -> List[str]:
    if not text:
        return []
    matches = EMAIL_REGEX.findall(text)
    cleaned: List[str] = []
    for email in matches:
        low = email.lower().strip(".")
        domain = low.split("@")[-1]
        if domain in IGNORED_EMAIL_DOMAINS:
            continue
        if any(low.endswith(ext) for ext in (".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif")):
            continue
        if low not in [c.lower() for c in cleaned]:
            cleaned.append(email.strip("."))
    return cleaned


def _pdf_safe_text(text: str) -> str:
    """
    Sanitizes Unicode punctuation for built-in Helvetica PDF rendering without encoding errors.
    """
    if not text:
        return ""
    replacements = {
        "\u2022": "-",
        "\u2013": "-",
        "\u2014": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2026": "...",
        "\u00a0": " ",
        "\u202f": " ",
    }
    out = str(text)
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    return out.encode("latin-1", errors="replace").decode("latin-1")


def _safe_filename(name: str, suffix: str = "CV.pdf") -> str:
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", (name or "Candidate").strip()).strip("_")
    if not base:
        base = "Candidate"
    return f"{base}_{suffix}"


def _clean_company_name(raw_company: str) -> str:
    """
    Cleans truncated company strings (e.g. 'T...', 'Company...') into a natural name
    or falls back to 'your engineering team' when truncated to <= 2 chars.
    """
    comp = (raw_company or "").strip()
    if not comp:
        return "your engineering team"
    if comp.endswith("...") or comp.endswith("…"):
        stripped = comp.rstrip(".… ").strip()
        if len(stripped) <= 2:
            return "your engineering team"
        return stripped
    if len(comp) <= 1:
        return "your engineering team"
    return comp


def _select_top_relevant_skills(
    cv: CVProfile, job_title: str, job_desc: str, limit: int = 5
) -> List[str]:
    """
    Intersects candidate CV skills with keywords in the job title/description
    and returns ONLY the top 4 to 5 most relevant skills (never dumping the whole CV list).
    """
    cv_skills = [s.strip() for s in cv.get_skills_list() if s and s.strip()]
    if not cv_skills:
        return ["Python", "API Design", "System Architecture", "Testing"]

    job_blob = f"{job_title or ''} {job_desc or ''}".lower()
    matched: List[str] = []
    remaining: List[str] = []

    for sk in cv_skills:
        low = sk.lower()
        # Strip parenthetical notes like "Vector DBs (Qdrant)" -> tokens ["vector", "dbs", "qdrant"]
        tokens = [t for t in re.split(r"[\s,/()]+", low) if len(t) >= 2]
        if low in job_blob or any(
            re.search(r"(?<![a-z0-9])" + re.escape(tok) + r"(?![a-z0-9])", job_blob)
            for tok in tokens
        ):
            if sk not in matched:
                matched.append(sk)
        else:
            if sk not in remaining:
                remaining.append(sk)

    selected = matched[:limit]
    if len(selected) < 4:
        for sk in remaining:
            if len(selected) >= min(limit, 5):
                break
            selected.append(sk)
    return selected[:limit]


def _extract_concise_project(cv: CVProfile) -> str:
    """
    Extracts a concise, single-project highlight (title + 1 crisp sentence) from CV projects.
    """
    proj_text = cv.get_clean_projects()
    if not proj_text:
        return ""
    first_block = proj_text.split("\n\n")[0].strip()
    lines = [l.strip(" -•\t") for l in first_block.split("\n") if l.strip()]
    if not lines:
        return ""
    title = lines[0].split("|")[0].strip()
    detail = lines[1] if len(lines) > 1 else ""
    if detail:
        detail = detail.split(".")[0].strip()
        return f"{title} ({detail[:110]})"
    return title


def _extract_concise_education(cv: CVProfile) -> str:
    edu_items = cv.get_education_items()
    if not edu_items:
        return "relevant academic training"
    top = edu_items[0]
    parts = [p for p in [top.level, f"in {top.major}" if top.major else "", f"from {top.institution}" if top.institution else ""] if p]
    base = " ".join(parts) if parts else "relevant degree"
    if top.grade:
        return f"{base} ({top.grade})"
    return base


def _deterministic_draft_application(
    req: SmartApplyAnalyzeRequest,
    detected_email: str,
) -> SmartApplyAnalyzeResponse:
    """
    Deterministic, CV-grounded drafting engine producing concise, human-sounding
    emails (110-140 words), cover letters (160-200 words), and portal Q&A.
    """
    cv = req.cv
    clean = cv.to_clean_text()
    job = req.job

    full_name = clean.get("fullName") or "Candidate"
    target_role = (job.title or clean.get("targetRole") or "Software Engineer").strip()
    company_raw = _clean_company_name(job.company)
    is_generic_company = company_raw == "your engineering team"

    top_skills = _select_top_relevant_skills(cv, target_role, job.description or "", limit=5)
    skills_phrase = ", ".join(top_skills[:4])
    if len(top_skills) >= 5:
        skills_phrase = f"{', '.join(top_skills[:4])}, and {top_skills[4]}"

    edu_concise = _extract_concise_education(cv)
    proj_concise = _extract_concise_project(cv)
    exp_lines = [l.strip() for l in (clean.get("experience") or "").split("\n") if l.strip()]
    exp_role = exp_lines[0].split("|")[0].strip() if exp_lines else target_role

    mode = "email" if detected_email else "portal"
    platform = "Direct Email" if mode == "email" else (job.sourcePlatform or job.source or "Company Career Portal")
    subject = f"Application for {target_role} – {full_name}"

    greeting_email = "Dear Hiring Team," if is_generic_company else f"Dear Hiring Team at {company_raw},"
    company_ref = "your team" if is_generic_company else company_raw

    bullet_project = (
        f"- Project Impact: Built {proj_concise}."
        if proj_concise
        else f"- Execution: Delivered production systems focused on reliability and clean architecture."
    )
    bullet_exp = f"- Experience: Served as {exp_role} building scalable workflows aligned with {target_role}."

    contact_footer = " | ".join(p for p in [clean.get("email"), clean.get("phone")] if p)

    email_body = (
        f"{greeting_email}\n\n"
        f"I am applying for the {target_role} position at {company_ref}, bringing {edu_concise} and practical production experience.\n\n"
        f"- Core Fit: Hands-on proficiency in {skills_phrase}.\n"
        f"{bullet_project}\n"
        f"{bullet_exp}\n\n"
        f"My CV PDF is attached for your review, and I would welcome a brief conversation about contributing to {company_ref}.\n\n"
        f"Best regards,\n"
        f"{full_name}"
        f"{(chr(10) + contact_footer) if contact_footer else ''}"
    ).strip()

    greeting_cl = "Dear Hiring Manager," if is_generic_company else f"Dear {company_raw} Hiring Team,"
    cover_letter = (
        f"{greeting_cl}\n\n"
        f"I am writing to apply for the {target_role} opening at {company_ref}. "
        f"With {edu_concise} and focused experience in {skills_phrase}, I am eager to support your team's upcoming deliverables with reliable engineering execution.\n\n"
        f"Most recently, as {exp_role}, I delivered production features emphasizing clean architecture and measurable stability. "
        f"{('On the applied side, ' + proj_concise + ' strengthened my ability to move quickly from prototype to production.') if proj_concise else 'My project work reflects a practical commitment to testable, maintainable software delivery.'}\n\n"
        f"Thank you for your time and consideration. I have attached my CV and look forward to discussing how I can contribute to {company_ref}.\n\n"
        f"Sincerely,\n{full_name}"
    )

    portal_answers = [
        {
            "question": f"Why are you a strong fit for the {target_role} role?",
            "answer": (
                f"My background in {edu_concise} and hands-on work with {', '.join(top_skills[:4])} directly match this role's core requirements. "
                f"As {exp_role}, I focused on turning technical specifications into reliable production deliverables."
            ),
        },
        {
            "question": "Highlight a relevant project or technical achievement.",
            "answer": (
                f"{proj_concise or 'Built an end-to-end production system'} leveraging {', '.join(top_skills[:3])}, "
                f"with an emphasis on clean validation, stability, and measurable real-world performance."
            ),
        },
        {
            "question": "What is your availability and notice period?",
            "answer": "Available to start promptly (immediate to 2 weeks notice) and ready for technical evaluation rounds.",
        },
    ]

    # Compact skill chips only (max 5-6 items)
    highlights = list(top_skills[:5])

    return SmartApplyAnalyzeResponse(
        applicationMode=mode,
        detectedEmail=detected_email,
        portalPlatform=platform,
        subject=subject,
        emailBody=email_body,
        coverLetter=cover_letter,
        portalFormAnswers=portal_answers,
        alignmentHighlights=highlights,
    )


async def analyze_and_draft_application(req: SmartApplyAnalyzeRequest) -> SmartApplyAnalyzeResponse:
    """
    Analyzes a live job circular to detect whether it accepts Direct Email or Career Portal
    submissions, extracts any HR/recruiter email, and synthesizes a concise, recruiter-friendly
    email draft, cover letter, and quick-copy portal answers using only top 4-5 matched skills.
    """
    combined_job_blob = f"{req.job.description or ''}\n{req.job.applyUrl or ''}"
    regex_emails = _extract_valid_emails(combined_job_blob)
    primary_email = regex_emails[0] if regex_emails else ""

    top_skills = _select_top_relevant_skills(
        req.cv, req.job.title or "", req.job.description or "", limit=5
    )
    clean_company = _clean_company_name(req.job.company)

    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if api_key and _is_network_available("api.openai.com"):
        try:
            clean = req.cv.to_clean_text()
            concise_edu = _extract_concise_education(req.cv)
            concise_proj = _extract_concise_project(req.cv)

            llm = ChatOpenAI(
                model="gpt-4o-mini",
                temperature=0.25,
                api_key=api_key,
                timeout=22.0,
                max_retries=1,
            )
            structured_llm = llm.with_structured_output(
                SmartApplyAnalyzeResponse, method="function_calling"
            )

            system_prompt = (
                "You are an executive career strategist drafting crisp, human-written job applications.\n"
                "Rules:\n"
                "1. Use ONLY the provided Top Relevant Skills (4-5 max). NEVER list or dump long comma-separated CV skill lists.\n"
                "2. 'emailBody' MUST be short & scannable (110-140 words max): brief greeting, 1 opening sentence, 2-3 concise bullet points (skills + 1 project), and polite closing mentioning the attached CV PDF.\n"
                "3. 'coverLetter' MUST be 2-3 concise paragraphs (160-200 words max) sounding natural and human-written.\n"
                "4. 'portalFormAnswers' MUST contain 3 crisp Q&A dicts (keys 'question', 'answer'), 2-3 natural sentences each.\n"
                "5. 'alignmentHighlights' MUST contain ONLY 4-5 short skill chip labels matching the job circular.\n"
                "6. Never invent facts, employers, metrics, or truncated company names ending in '...'."
            )

            user_prompt = (
                f"--- CANDIDATE PROFILE ---\n"
                f"Name: {clean.get('fullName')}\n"
                f"Contact: {clean.get('email')} | {clean.get('phone')}\n"
                f"Education: {concise_edu}\n"
                f"Top 5 Relevant Skills (USE ONLY THESE): {', '.join(top_skills)}\n"
                f"Experience Highlight: {(clean.get('experience') or '')[:600]}\n"
                f"Key Project Highlight: {concise_proj}\n\n"
                f"--- TARGET JOB CIRCULAR ---\n"
                f"Title: {req.job.title}\n"
                f"Company: {clean_company}\n"
                f"Location: {req.job.location}\n"
                f"Platform: {req.job.sourcePlatform or req.job.source}\n"
                f"Regex Extracted Emails: {regex_emails}\n"
                f"Description:\n{(req.job.description or '')[:1600]}\n"
            )

            result: SmartApplyAnalyzeResponse = await asyncio.wait_for(
                structured_llm.ainvoke([
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ]),
                timeout=22.0,
            )

            # Enforce deterministic regex email, mode correctness, and compact skill chips
            final_email = primary_email or (result.detectedEmail or "").strip()
            if final_email and "@" not in final_email:
                final_email = ""
            result.detectedEmail = final_email
            result.applicationMode = "email" if final_email else "portal"
            result.portalPlatform = (
                "Direct Email"
                if result.applicationMode == "email"
                else (req.job.sourcePlatform or req.job.source or "Company Career Portal")
            )
            result.alignmentHighlights = top_skills[:5]
            if not result.subject:
                result.subject = f"Application for {req.job.title} – {clean.get('fullName') or 'Candidate'}"
            return result
        except Exception as exc:
            print(f"[SmartApply] OpenAI drafting fallback triggered: {exc}")

    return _deterministic_draft_application(req, primary_email)


def resolve_cv_pdf(
    cv: CVProfile, cvPdfBase64: str = "", cvFileName: str = ""
) -> Tuple[bytes, str]:
    """
    Returns (pdf_bytes, filename) by decoding the candidate's uploaded PDF CV when present,
    or generating a clean executive PDF resume from CVProfile using fpdf2.
    """
    clean = cv.to_clean_text()
    full_name = clean.get("fullName") or "Candidate"

    if cvPdfBase64 and cvPdfBase64.strip():
        raw_b64 = cvPdfBase64.strip()
        if "," in raw_b64 and raw_b64.lower().startswith("data:"):
            raw_b64 = raw_b64.split(",", 1)[1]
        try:
            decoded = base64.b64decode(raw_b64, validate=False)
            if decoded and (decoded.startswith(b"%PDF") or len(decoded) > 100):
                fname = (cvFileName or "").strip() or _safe_filename(full_name, "CV.pdf")
                if not fname.lower().endswith(".pdf"):
                    fname = f"{fname}.pdf"
                return decoded, fname
        except Exception as exc:
            print(f"[SmartApply] Failed to decode uploaded cvPdfBase64, generating via fpdf2: {exc}")

    # Generate structured clean A4 PDF resume using fpdf2 (compact margins, zero trailing blank page)
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(14, 12, 14)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    # Header: Full Name & Target Role
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(17, 24, 39)
    pdf.cell(0, 7, _pdf_safe_text(full_name), new_x="LMARGIN", new_y="NEXT")

    target_role = clean.get("targetRole") or ""
    if target_role:
        pdf.set_font("Helvetica", "B", 10.5)
        pdf.set_text_color(55, 65, 81)
        pdf.cell(0, 5.5, _pdf_safe_text(target_role), new_x="LMARGIN", new_y="NEXT")

    contact_parts = [
        p
        for p in [
            clean.get("email"),
            clean.get("phone"),
            clean.get("location"),
            clean.get("linkedin"),
            clean.get("github"),
        ]
        if p
    ]
    if contact_parts:
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(75, 85, 99)
        pdf.multi_cell(0, 4.2, _pdf_safe_text(" | ".join(contact_parts)))

    pdf.ln(2.5)
    pdf.set_draw_color(209, 213, 219)
    pdf.line(14, pdf.get_y(), 196, pdf.get_y())
    pdf.ln(3)

    sections = [
        ("Professional Summary", clean.get("summary", "")),
        ("Core Skills & Technologies", clean.get("skills", "")),
        ("Work Experience", clean.get("experience", "")),
        ("Key Projects", clean.get("projects", "")),
        ("Education", clean.get("education", "")),
        ("Certifications", clean.get("certifications", "")),
    ]
    non_empty_sections = [(title, content.strip()) for title, content in sections if content and content.strip()]

    for idx, (title, content_text) in enumerate(non_empty_sections):
        if idx > 0:
            if pdf.get_y() > 266:
                pdf.add_page()
            else:
                pdf.ln(2.8)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(17, 24, 39)
        pdf.cell(0, 5.5, _pdf_safe_text(title.upper()), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9.5)
        pdf.set_text_color(31, 41, 55)
        pdf.multi_cell(0, 4.4, _pdf_safe_text(content_text))

    pdf_bytes = bytes(pdf.output())
    fname = _safe_filename(full_name, "Resume.pdf")
    return pdf_bytes, fname


def _smtp_dispatch_sync(
    smtp_host: str,
    smtp_port: int,
    smtp_user: str,
    smtp_pass: str,
    msg: EmailMessage,
) -> None:
    dispatch_smtp_message(smtp_host, smtp_port, smtp_user, smtp_pass, msg)


async def send_application_email(
    req: ExecuteApplyRequest,
    sender_display_name: Optional[str] = None,
) -> ExecuteApplyResponse:
    """
    Executes the HITL-approved job application email dispatch with attached CV PDF
    via platform SMTP relay (setting From display name and Reply-To when provided).
    """
    smtp_host, smtp_port, default_user, default_pass = resolve_smtp_env_config()
    smtp_user = (req.senderEmail or "").strip() or default_user
    smtp_pass = (req.senderPassword or "").replace(" ", "").strip() or default_pass
    reply_to = (req.replyToEmail or "").strip() or smtp_user
    from_header = formataddr((sender_display_name, smtp_user)) if sender_display_name else smtp_user

    pdf_bytes, filename = resolve_cv_pdf(req.cv, req.cvPdfBase64, req.cvFileName)
    now_iso = datetime.now(timezone.utc).isoformat()
    to_email = (req.toEmail or "").strip()

    if smtp_user and smtp_pass and to_email:
        msg = EmailMessage()
        msg["From"] = from_header
        msg["To"] = to_email
        msg["Reply-To"] = reply_to
        msg["Subject"] = (req.subject or f"Application for {req.jobTitle or 'Open Role'}").strip()
        msg.set_content(req.emailBody or req.coverLetter or "Please find my attached CV.")
        msg.add_attachment(
            pdf_bytes,
            maintype="application",
            subtype="pdf",
            filename=filename,
        )

        try:
            await asyncio.to_thread(
                _smtp_dispatch_sync, smtp_host, smtp_port, smtp_user, smtp_pass, msg
            )
            return ExecuteApplyResponse(
                status="sent",
                sentFrom=from_header,
                sentTo=to_email,
                attachedFileName=filename,
                sentAt=now_iso,
                message=f"Application email sent cleanly via NextJob Relay ({smtp_user}, replies route to {reply_to}) to {to_email} with {filename} attached.",
                generatedPdfBase64="",
            )
        except Exception as exc:
            print(f"[SmartApply SMTP Notice] {exc}. Returning fallback_ready PDF package.")
            return ExecuteApplyResponse(
                status="fallback_ready",
                sentFrom=smtp_user,
                sentTo=to_email,
                attachedFileName=filename,
                sentAt=now_iso,
                message=f"SMTP delivery failed ({exc}). Your CV PDF ({filename}) is ready for one-click download and Gmail compose fallback.",
                generatedPdfBase64=base64.b64encode(pdf_bytes).decode("ascii"),
            )

    return ExecuteApplyResponse(
        status="fallback_ready",
        sentFrom=smtp_user,
        sentTo=to_email,
        attachedFileName=filename,
        sentAt=now_iso,
        message=(
            f"SMTP credentials not configured — CV PDF ({filename}) prepared for immediate download and Gmail compose dispatch."
        ),
        generatedPdfBase64=base64.b64encode(pdf_bytes).decode("ascii"),
    )
