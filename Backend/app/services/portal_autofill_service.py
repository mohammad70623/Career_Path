"""
Playwright Human-in-the-Loop (HITL) Portal Auto-Filler Service.
Safely launches a visible Chromium browser, navigates to a job portal form,
intelligently populates candidate details, cover letter, and CV PDF upload,
and leaves the browser open for final human inspection, CAPTCHA solving, and submission.
"""

from pathlib import Path
import re
import tempfile
from typing import Any, Dict, List, Optional, Tuple

from app.schemas import PortalAutofillRequest, PortalAutofillResponse
from app.services.apply_service import resolve_cv_pdf

try:
    from playwright.async_api import async_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    async_playwright = None  # type: ignore
    PLAYWRIGHT_AVAILABLE = False

# Keep detached Playwright/browser references alive so the opened Chromium window
# stays open for user review and manual submission after the HTTP response returns.
_OPEN_SESSIONS: List[Tuple[Any, Any]] = []


def _prune_closed_sessions() -> None:
    still_open: List[Tuple[Any, Any]] = []
    for pw_inst, browser in _OPEN_SESSIONS:
        try:
            if browser and browser.is_connected():
                still_open.append((pw_inst, browser))
        except Exception:
            pass
    _OPEN_SESSIONS[:] = still_open


def _safe_pdf_name(full_name: str, fallback_name: str = "") -> str:
    if fallback_name and fallback_name.strip().lower().endswith(".pdf"):
        clean_base = re.sub(r"[^A-Za-z0-9._-]+", "_", fallback_name.strip()).strip("_")
        if clean_base:
            return clean_base
    safe_base = re.sub(r"[^A-Za-z0-9._-]+", "_", (full_name or "Candidate").strip()).strip("_") or "Candidate"
    return f"{safe_base}_CV.pdf"


def _write_temp_cv_pdf(req: PortalAutofillRequest) -> Path:
    pdf_bytes, resolved_name = resolve_cv_pdf(
        req.cv,
        req.cvPdfBase64 or "",
        req.cvFileName or "",
    )
    clean = req.cv.to_clean_text()
    filename = _safe_pdf_name(clean.get("fullName", "Candidate"), resolved_name)
    out_dir = Path(tempfile.gettempdir()) / "nextjob_portal_autofill"
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = out_dir / filename
    pdf_path.write_bytes(pdf_bytes)
    return pdf_path


def _split_name(full_name: str) -> Tuple[str, str]:
    parts = [p for p in (full_name or "").strip().split() if p]
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])


def _classify_field(meta: Dict[str, Any]) -> Optional[str]:
    """
    Classifies an HTML form element into a canonical CV profile field key.
    """
    tag = (meta.get("tag") or "").lower()
    ftype = (meta.get("type") or "").lower()
    descriptor = " ".join(
        str(meta.get(k) or "")
        for k in ("name", "id", "placeholder", "ariaLabel", "labelText")
    ).lower()

    if ftype in {"hidden", "submit", "button", "reset", "image", "checkbox", "radio", "password"}:
        return None

    if tag == "input" and ftype == "file":
        if any(k in descriptor for k in ("resume", "cv", "curriculum", "document", "upload", "file", "attach")) or not descriptor.strip():
            return "resume_file"
        return "resume_file"

    if tag == "textarea":
        if any(k in descriptor for k in ("cover", "letter", "summary", "why", "about", "motivation", "message", "note", "fit", "experience", "describe")) or True:
            return "cover_letter"

    if tag == "select":
        if any(k in descriptor for k in ("country", "location", "city", "region")):
            return "location_select"
        return None

    # Text / email / tel / url inputs
    if ftype == "email" or any(k in descriptor for k in ("email", "e-mail")):
        return "email"
    if ftype == "tel" or any(k in descriptor for k in ("phone", "mobile", "tel", "contact number", "whatsapp")):
        return "phone"
    if "linkedin" in descriptor:
        return "linkedin"
    if "github" in descriptor:
        return "github"
    if any(k in descriptor for k in ("portfolio", "website", "personal site", "personal url", "blog", "homepage")):
        return "portfolio"
    if any(k in descriptor for k in ("first name", "first_name", "firstname", "fname", "given name", "given_name")):
        return "first_name"
    if any(k in descriptor for k in ("last name", "last_name", "lastname", "lname", "surname", "family name", "family_name")):
        return "last_name"
    if any(k in descriptor for k in ("full name", "full_name", "fullname", "your name", "candidate name", "applicant name")):
        return "full_name"
    if re.search(r"\bname\b", descriptor) and not any(k in descriptor for k in ("company", "employer", "file", "school", "university", "user")):
        return "full_name"
    if any(k in descriptor for k in ("city", "town")):
        return "city"
    if any(k in descriptor for k in ("location", "address", "country", "residence")):
        return "location"

    return None


async def _scan_and_fill_frame(
    frame: Any,
    values: Dict[str, str],
    pdf_path: Path,
    filled_fields: List[str],
) -> bool:
    attached_cv = False
    locator = frame.locator("input, textarea, select")
    try:
        count = await locator.count()
    except Exception:
        return False

    for idx in range(min(count, 80)):
        el = locator.nth(idx)
        try:
            meta = await el.evaluate(
                """(node) => {
                    const tag = node.tagName.toLowerCase();
                    const type = (node.getAttribute('type') || '').toLowerCase();
                    const style = window.getComputedStyle(node);
                    const isFile = tag === 'input' && type === 'file';
                    const visible = isFile || (style.display !== 'none' && style.visibility !== 'hidden' && node.offsetParent !== null);
                    if (!visible || node.disabled || node.readOnly) return null;

                    let labelText = '';
                    const id = node.getAttribute('id') || '';
                    if (id) {
                        const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
                        if (lbl) labelText = lbl.innerText || '';
                    }
                    if (!labelText) {
                        const parentLabel = node.closest('label');
                        if (parentLabel) labelText = parentLabel.innerText || '';
                    }
                    if (!labelText && node.parentElement) {
                        const prev = node.parentElement.querySelector('label, span, p');
                        if (prev) labelText = prev.innerText || '';
                    }
                    return {
                        tag,
                        type,
                        name: node.getAttribute('name') || '',
                        id,
                        placeholder: node.getAttribute('placeholder') || '',
                        ariaLabel: node.getAttribute('aria-label') || '',
                        labelText: (labelText || '').slice(0, 120),
                        currentValue: node.value || ''
                    };
                }"""
            )
            if not meta:
                continue

            field_key = _classify_field(meta)
            if not field_key:
                continue

            if field_key == "resume_file":
                await el.set_input_files(str(pdf_path))
                attached_cv = True
                if "Resume / CV PDF" not in filled_fields:
                    filled_fields.append("Resume / CV PDF")
                continue

            if field_key == "location_select":
                loc_val = values.get("location", "")
                if loc_val:
                    country_part = loc_val.split(",")[-1].strip()
                    matched_opt = await el.evaluate(
                        """(sel, target) => {
                            const t = target.toLowerCase();
                            for (const opt of sel.options) {
                                if ((opt.text || '').toLowerCase().includes(t) || (opt.value || '').toLowerCase() === t) {
                                    return opt.value;
                                }
                            }
                            return null;
                        }""",
                        country_part,
                    )
                    if matched_opt is not None:
                        await el.select_option(matched_opt)
                        if "Location" not in filled_fields:
                            filled_fields.append("Location")
                continue

            val = values.get(field_key, "")
            if not val or meta.get("currentValue"):
                continue

            await el.fill(val)
            label_map = {
                "first_name": "First Name",
                "last_name": "Last Name",
                "full_name": "Full Name",
                "email": "Email",
                "phone": "Phone",
                "city": "City",
                "location": "Location",
                "linkedin": "LinkedIn URL",
                "github": "GitHub URL",
                "portfolio": "Portfolio URL",
                "cover_letter": "Cover Letter",
            }
            pretty = label_map.get(field_key, field_key)
            if pretty not in filled_fields:
                filled_fields.append(pretty)
        except Exception:
            continue

    return attached_cv


async def _close_playwright_cleanly(pw_inst: Any, browser: Any) -> None:
    if browser:
        try:
            await browser.close()
        except Exception:
            pass
    if pw_inst:
        try:
            await pw_inst.stop()
        except Exception:
            pass


async def autofill_portal_form(req: PortalAutofillRequest) -> PortalAutofillResponse:
    """
    Launches real Google Chrome (falling back to Chromium) at req.applyUrl, fills matching
    candidate fields & uploads the CV PDF, and keeps the browser open for HITL review.
    Recovers cleanly on bdjobs.com / 502 WAF blocks and detects social hiring announcements.
    """
    apply_url = (req.applyUrl or "").strip()
    if not apply_url or not apply_url.startswith("http"):
        return PortalAutofillResponse(
            status="error",
            filledFields=[],
            attachedCv=False,
            message="Invalid or missing career portal URL for browser auto-fill.",
        )

    url_lower = apply_url.lower()

    # Known WAF/502 portals (e.g. bdjobs.com) block automated browser sessions — open in user's main browser
    if "bdjobs.com" in url_lower:
        return PortalAutofillResponse(
            status="open_in_user_browser",
            filledFields=[],
            attachedCv=False,
            message=(
                "Bdjobs blocks automated browser sessions. Opening directly in your main browser "
                "with your Cover Letter copied and CV PDF ready to attach."
            ),
        )

    if not PLAYWRIGHT_AVAILABLE or async_playwright is None:
        return PortalAutofillResponse(
            status="unavailable",
            filledFields=[],
            attachedCv=False,
            message=(
                "Playwright is not installed in the backend environment. "
                "Using 1-Click Copy & Open Portal fallback instead."
            ),
        )

    clean = req.cv.to_clean_text()
    full_name = clean.get("fullName") or ""
    first_name, last_name = _split_name(full_name)
    location = clean.get("location") or ""
    city = location.split(",")[0].strip() if location else ""

    values: Dict[str, str] = {
        "full_name": full_name,
        "first_name": first_name,
        "last_name": last_name,
        "email": clean.get("email") or "",
        "phone": clean.get("phone") or "",
        "location": location,
        "city": city,
        "linkedin": clean.get("linkedin") or "",
        "github": clean.get("github") or "",
        "portfolio": clean.get("portfolio") or clean.get("github") or clean.get("linkedin") or "",
        "cover_letter": (req.coverLetter or clean.get("summary") or "").strip(),
    }

    pdf_path = _write_temp_cv_pdf(req)
    _prune_closed_sessions()

    pw_inst = None
    browser = None
    launch_args = [
        "--disable-blink-features=AutomationControlled",
        "--start-maximized",
        "--no-sandbox",
    ]
    browser_label = "Google Chrome"
    try:
        pw_inst = await async_playwright().start()
        try:
            browser = await pw_inst.chromium.launch(
                channel="chrome",
                headless=False,
                slow_mo=120,
                args=launch_args,
            )
        except Exception:
            browser_label = "Chromium"
            browser = await pw_inst.chromium.launch(
                headless=False,
                slow_mo=120,
                args=launch_args,
            )

        context = await browser.new_context(
            no_viewport=True,
            locale="en-US",
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
        )
        await context.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', { get: () => undefined });"
        )
        page = await context.new_page()

        nav_response = await page.goto(apply_url, timeout=25000, wait_until="domcontentloaded")
        try:
            await page.wait_for_timeout(1200)
        except Exception:
            pass

        nav_status = getattr(nav_response, "status", 200) if nav_response else 200
        page_title = ""
        page_text = ""
        try:
            page_title = (await page.title() or "").lower()
        except Exception:
            pass
        try:
            page_text = (await page.inner_text("body") or "").lower()
        except Exception:
            pass

        is_blocked_502 = (
            (isinstance(nav_status, int) and nav_status >= 500)
            or "bad gateway" in page_title
            or "bad gateway" in page_text
            or "host error" in page_title
            or "host error" in page_text
        )
        if is_blocked_502:
            await _close_playwright_cleanly(pw_inst, browser)
            return PortalAutofillResponse(
                status="open_in_user_browser",
                filledFields=[],
                attachedCv=False,
                message=(
                    "Portal blocked automated browser access (HTTP 502 / Gateway Error). "
                    "Opening directly in your main browser with your Cover Letter copied and CV PDF ready to attach."
                ),
            )

        filled_fields: List[str] = []
        attached_cv = False

        # Scan primary page and any embedded ATS frames (Greenhouse/Lever/Workable iframes)
        for frame in page.frames:
            frame_attached = await _scan_and_fill_frame(frame, values, pdf_path, filled_fields)
            if frame_attached:
                attached_cv = True

        # Keep browser open and detached for human-in-the-loop review & final submit
        _OPEN_SESSIONS.append((pw_inst, browser))

        is_social_post = (
            len(filled_fields) == 0
            and (
                "facebook.com" in url_lower
                or "linkedin.com/posts" in url_lower
                or "comment below" in page_text
            )
        )
        if is_social_post:
            return PortalAutofillResponse(
                status="social_post_opened",
                filledFields=[],
                attachedCv=False,
                message=(
                    "Job announcement opened. Check the post description or comments for the direct "
                    "apply link/email—your Cover Letter is copied and CV PDF is ready."
                ),
            )

        fields_summary = ", ".join(filled_fields) if filled_fields else "Page opened for manual entry"
        return PortalAutofillResponse(
            status="browser_opened",
            filledFields=filled_fields,
            attachedCv=attached_cv,
            message=(
                f"{browser_label} opened at {apply_url}. Auto-filled: {fields_summary}. "
                f"Please review fields, complete any human verification if shown, and click Submit manually."
            ),
        )
    except Exception as exc:
        err_msg = str(exc)
        await _close_playwright_cleanly(pw_inst, browser)

        is_missing_browser = any(
            hint in err_msg.lower()
            for hint in ("executable doesn't exist", "playwright install", "browser", "notimplementederror")
        )
        return PortalAutofillResponse(
            status="unavailable" if is_missing_browser else "error",
            filledFields=[],
            attachedCv=False,
            message=(
                f"Browser auto-fill unavailable ({err_msg[:180]}). "
                "Using 1-Click Copy & Open Portal fallback instead."
            ),
        )
