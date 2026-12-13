import asyncio
from datetime import date, datetime, timedelta
import hashlib
import importlib
import importlib.util
import os
import re
import socket
from typing import Any, Dict, List, Literal, Optional, Tuple
from urllib.parse import urlparse

import httpx
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from tavily import AsyncTavilyClient

from app.schemas import (
    JobFilters,
    JobFraudCheckRequest,
    LiveJobItem,
    LiveJobsSearchRequest,
    LiveJobsSearchResponse,
    RawExtractedJob,
    RawExtractedJobsList,
)
from app.services.fraud_detector import evaluate_job_fraud
from app.services.job_matcher import compute_job_cv_match

WILDCARD_REGIONS = {"", "all regions", "global / anywhere (remote)"}
WILDCARD_COUNTRIES = {"", "worldwide (remote)", "global", "all countries"}
WILDCARD_STATES = {"", "all states / divisions", "all states", "all"}
WILDCARD_CITIES = {"", "all cities", "all"}

COUNTRY_INDEED_MAP: Dict[str, str] = {
    "usa": "USA",
    "united states": "USA",
    "united states of america": "USA",
    "us": "USA",
    "uk": "UK",
    "united kingdom": "UK",
    "great britain": "UK",
    "uae": "United Arab Emirates",
    "united arab emirates": "United Arab Emirates",
    "saudi arabia": "Saudi Arabia",
    "ksa": "Saudi Arabia",
    "bangladesh": "Bangladesh",
    "india": "India",
    "pakistan": "Pakistan",
    "germany": "Germany",
    "canada": "Canada",
    "singapore": "Singapore",
    "australia": "Australia",
    "france": "France",
    "netherlands": "Netherlands",
    "switzerland": "Switzerland",
    "ireland": "Ireland",
    "japan": "Japan",
    "south korea": "South Korea",
    "malaysia": "Malaysia",
    "indonesia": "Indonesia",
    "philippines": "Philippines",
    "thailand": "Thailand",
    "vietnam": "Vietnam",
    "qatar": "Qatar",
    "kuwait": "Kuwait",
    "bahrain": "Bahrain",
    "oman": "Oman",
    "new zealand": "New Zealand",
    "spain": "Spain",
    "italy": "Italy",
    "portugal": "Portugal",
    "poland": "Poland",
    "sweden": "Sweden",
    "norway": "Norway",
    "denmark": "Denmark",
    "finland": "Finland",
    "austria": "Austria",
    "belgium": "Belgium",
    "brazil": "Brazil",
    "mexico": "Mexico",
    "argentina": "Argentina",
    "chile": "Chile",
    "colombia": "Colombia",
    "peru": "Peru",
    "south africa": "South Africa",
    "nigeria": "Nigeria",
    "egypt": "Egypt",
    "turkey": "Turkey",
    "israel": "Israel",
}

COUNTRY_ALIASES: Dict[str, List[str]] = {
    "usa": ["usa", "united states", "u.s.", "us"],
    "uk": ["uk", "united kingdom", "england", "scotland", "wales"],
    "uae": ["uae", "united arab emirates", "dubai", "abu dhabi"],
    "saudi arabia": ["saudi arabia", "ksa", "riyadh", "jeddah", "dammam"],
    "bangladesh": ["bangladesh", "bd", "dhaka", "chattogram", "chittagong", "sylhet"],
    "india": ["india", "bengaluru", "bangalore", "mumbai", "delhi", "hyderabad", "pune", "chennai"],
}

CITY_ALIASES: Dict[str, List[str]] = {
    "new york city": ["new york city", "new york", "nyc", "manhattan", "brooklyn"],
    "bengaluru": ["bengaluru", "bangalore"],
    "chattogram": ["chattogram", "chittagong"],
    "washington, d.c.": ["washington, d.c.", "washington dc", "washington d.c."],
    "san francisco": ["san francisco", "sf", "bay area"],
}

INDUSTRY_KEYWORDS: Dict[str, List[str]] = {
    "it & software": [
        "software", "engineer", "developer", "backend", "frontend", "full stack", "fullstack",
        "devops", "cloud", "api", "microservices", "python", "java", "typescript", "react",
        "kubernetes", "docker", "qa", "platform", "systems", "saas", "tech",
    ],
    "ai & data science": [
        "ai", "artificial intelligence", "machine learning", "ml", "data scientist",
        "data engineer", "data analyst", "nlp", "llm", "computer vision", "deep learning",
        "pytorch", "tensorflow", "analytics", "mlops", "rag",
    ],
    "healthcare": [
        "health", "healthcare", "medical", "clinical", "hospital", "pharma", "nursing",
        "biomedical", "ehr", "emr", "hipaa", "patient", "diagnostic", "biotech",
    ],
    "finance & fintech": [
        "finance", "financial", "fintech", "banking", "bank", "payment", "payments",
        "accounting", "audit", "risk", "investment", "trading", "valuation", "mfs",
        "ledger", "credit", "insurance",
    ],
    "e-commerce": [
        "e-commerce", "ecommerce", "retail", "marketplace", "merchant", "commerce",
        "shopify", "supply", "fulfillment", "storefront", "checkout",
    ],
    "education": [
        "education", "edtech", "university", "lecturer", "faculty", "teacher", "teaching",
        "curriculum", "academic", "professor", "school", "training",
    ],
    "engineering": [
        "engineering", "mechanical", "electrical", "civil", "cad", "solidworks",
        "embedded", "iot", "firmware", "hardware", "manufacturing", "structural",
    ],
    "business & management": [
        "business", "management", "product manager", "operations", "strategy", "consultant",
        "project manager", "scrum", "agile", "hr", "human resources", "analyst",
    ],
    "marketing & sales": [
        "marketing", "sales", "seo", "sem", "growth", "brand", "crm", "content",
        "social media", "performance", "b2b", "account executive",
    ],
    "design & creative": [
        "design", "designer", "ui", "ux", "figma", "graphic", "creative", "product design",
        "illustrator", "branding", "prototyping",
    ],
    "logistics & supply chain": [
        "logistics", "supply chain", "procurement", "warehouse", "inventory", "freight",
        "shipping", "distribution", "fleet", "erp",
    ],
    "research & science": [
        "research", "scientist", "laboratory", "lab", "publication", "experiment",
        "biotech", "microbiology", "clinical research", "r&d",
    ],
}


def resolve_strict_location(filters: JobFilters) -> Tuple[str, str, str, str, str, bool]:
    """
    Resolve strict geographic parameters from JobFilters:
    Returns (location_query, country_indeed, clean_country, clean_state, clean_city, is_global_remote).
    """
    raw_region = (filters.region or "").strip()
    raw_country = (filters.country or "").strip()
    raw_state = (filters.state or "").strip()
    raw_city = (filters.city or "").strip()

    is_global_remote = (
        raw_region.lower() == "global / anywhere (remote)"
        or raw_country.lower() in {"worldwide (remote)", "global"}
    )

    clean_country = "" if raw_country.lower() in WILDCARD_COUNTRIES else raw_country
    clean_state = "" if raw_state.lower() in WILDCARD_STATES else raw_state
    clean_city = "" if raw_city.lower() in WILDCARD_CITIES else raw_city

    if is_global_remote:
        location_query = "Remote"
        country_indeed = (filters.countryIndeed or "").strip() or "USA"
        return location_query, country_indeed, "", "", "", True

    parts = [p for p in (clean_city, clean_state, clean_country) if p]
    location_query = ", ".join(parts) if parts else "Remote"
    explicit_indeed = (filters.countryIndeed or "").strip()
    country_indeed = explicit_indeed or COUNTRY_INDEED_MAP.get(clean_country.lower(), clean_country or "USA")
    return location_query, country_indeed, clean_country, clean_state, clean_city, False


def _parse_salary_min_usd_monthly(filters: JobFilters) -> Optional[float]:
    if filters.salaryMin is not None and filters.salaryMin > 0:
        return float(filters.salaryMin)
    raw = (filters.salary or "").strip().lower()
    if not raw or "any" in raw:
        return None
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", raw)]
    return nums[0] if nums else None


def _extract_job_salary_usd_monthly(salary_str: str, location_str: str) -> Optional[float]:
    raw = (salary_str or "").strip()
    if not raw:
        return None
    low = raw.lower()
    if any(k in low for k in ("competitive", "negotiable", "market")):
        return None

    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", raw)]
    if not nums:
        return None
    val = max(nums)

    # Rough FX normalization to monthly USD for consistent strict salary threshold checks
    if "bdt" in low or "৳" in low or "tk" in low:
        val = val / 120.0
    elif "₹" in low or "inr" in low:
        val = val / 84.0
    elif "aed" in low:
        val = val / 3.67
    elif "sar" in low:
        val = val / 3.75
    elif "£" in low or "gbp" in low:
        val = val * 1.27
    elif "€" in low or "eur" in low:
        val = val * 1.09
    elif "pkr" in low:
        val = val / 278.0
    elif "cad" in low or ("$" in low and "canada" in (location_str or "").lower()):
        val = val * 0.73

    if "/ yr" in low or "/yr" in low or "year" in low or "annum" in low:
        val = val / 12.0
    elif "/ wk" in low or "week" in low:
        val = val * 4.33
    elif "/ day" in low or "day" in low:
        val = val * 22.0
    elif "/ hr" in low or "hour" in low:
        val = val * 160.0

    return val


def _strip_admin_suffix(state: str) -> str:
    s = (state or "").strip().lower()
    for suffix in (" division", " province", " state", " region", " governorate", " capital territory"):
        if s.endswith(suffix):
            return s[: -len(suffix)].strip()
    return s


def matches_strict_filters(job: RawExtractedJob, req: LiveJobsSearchRequest) -> bool:
    """
    Strictly enforce all geographic and employment parameters on any scraped/extracted job.
    Never leaks postings from unrelated countries/cities or mismatched criteria.
    """
    filters = req.filters
    _, _, clean_country, clean_state, clean_city, is_global_remote = resolve_strict_location(filters)

    job_loc = (job.location or "").lower()
    job_type_blob = (job.jobType or "").lower()
    job_text_blob = f"{job.title or ''} {job.company or ''} {job.location or ''} {job.jobType or ''} {job.description or ''}".lower()

    work_mode = (filters.workMode or filters.jobType or "All").strip().lower()
    employment_type = (filters.employmentType or filters.employment or "All").strip().lower()
    seniority = (filters.seniority or filters.experience or "All").strip().lower()
    industry = (filters.industry or "All").strip().lower()
    work_auth = (filters.workAuth or "Any").strip().lower()
    salary_min_usd = _parse_salary_min_usd_monthly(filters)

    # 1. Geographic filtering (strict)
    if is_global_remote:
        if "remote" not in job_loc and "remote" not in job_type_blob and "anywhere" not in job_loc:
            return False
    else:
        if clean_country:
            country_tokens = COUNTRY_ALIASES.get(clean_country.lower(), [clean_country.lower()])
            if not any(tok in job_loc or tok in (job.description or "").lower() for tok in country_tokens):
                return False

        if clean_state:
            state_core = _strip_admin_suffix(clean_state)
            # Accept explicit state mention OR matching city within the same state/country
            if clean_city:
                city_tokens = CITY_ALIASES.get(clean_city.lower(), [clean_city.lower()])
                if not any(ct in job_loc or ct in (job.description or "").lower() for ct in city_tokens):
                    return False
            elif state_core and state_core not in job_loc and state_core not in (job.description or "").lower():
                # If job specifies a different city/state explicitly and doesn't mention state_core, reject
                if "," in job_loc:
                    first_seg = job_loc.split(",")[0].strip()
                    if first_seg and first_seg != clean_country.lower() and state_core not in first_seg:
                        return False

        if clean_city:
            city_tokens = CITY_ALIASES.get(clean_city.lower(), [clean_city.lower()])
            if not any(ct in job_loc or ct in (job.description or "").lower() for ct in city_tokens):
                return False

    # 2. Work Mode (Remote / Hybrid / On-site)
    if work_mode and work_mode != "all":
        if "remote" in work_mode:
            if "remote" not in job_type_blob and "remote" not in job_loc and "remote" not in (job.title or "").lower():
                return False
        elif "hybrid" in work_mode:
            if "hybrid" not in job_type_blob and "hybrid" not in job_text_blob:
                return False
        elif "on-site" in work_mode or "onsite" in work_mode:
            if "on-site" not in job_type_blob and "onsite" not in job_type_blob:
                if "remote" in job_type_blob or "hybrid" in job_type_blob:
                    return False

    # 3. Employment Type (Full-time / Part-time / Contract / Internship)
    if employment_type and employment_type != "all":
        if employment_type == "internship":
            if "intern" not in job_type_blob and "intern" not in (job.title or "").lower():
                return False
        elif employment_type not in job_type_blob and employment_type not in job_text_blob:
            return False

    # 4. Seniority (Entry / Mid / Senior / Lead / Principal)
    if seniority and seniority != "all":
        title_desc = f"{job.title or ''} {job.description or ''}".lower()
        if "entry" in seniority:
            if any(bad in (job.title or "").lower() for bad in ("principal", "director", "vp ", "head of", "lead ")):
                return False
            if not any(k in title_desc for k in ("entry", "junior", "associate", "intern", "graduate", "0-2", "1+ year")):
                return False
        elif "mid" in seniority:
            if any(bad in (job.title or "").lower() for bad in ("intern", "principal", "director")):
                return False
        elif "lead" in seniority or "principal" in seniority:
            if not any(k in title_desc for k in ("lead", "principal", "staff", "architect", "director", "head", "6+ years", "7+ years", "8+ years")):
                return False
        elif "senior" in seniority:
            if not any(k in title_desc for k in ("senior", "sr.", "lead", "staff", "principal", "4+ years", "5+ years", "6+ years")):
                return False

    # 5. Industry Sector
    if industry and industry != "all":
        keywords = INDUSTRY_KEYWORDS.get(industry, [w for w in re.split(r"[\s&/]+", industry) if len(w) > 2])
        if not any(kw in job_text_blob for kw in keywords):
            return False

    # 6. Minimum Salary
    if salary_min_usd is not None:
        job_sal_usd = _extract_job_salary_usd_monthly(job.salary or "", job.location or "")
        if job_sal_usd is not None and job_sal_usd < salary_min_usd:
            return False

    # 7. Visa / Work Authorization
    if filters.visaSponsorship is True or "visa sponsorship" in work_auth:
        if not any(k in job_text_blob for k in ("visa", "sponsorship", "relocation")):
            return False
    elif "remote global" in work_auth:
        if "remote" not in job_text_blob:
            return False

    return True


def extract_domain_hostname(url: str) -> str:
    """Extracts a clean, display-ready domain name from a URL."""
    if not url:
        return ""
    try:
        parsed = urlparse(url)
        domain = parsed.netloc or parsed.path
        if domain.startswith("www."):
            domain = domain[4:]
        domain = domain.split(":")[0]
        return domain.strip().lower()
    except Exception:
        return ""


def classify_platform(domain: str, source: str = "") -> str:
    """Accurately classifies the job circular source platform based on domain and text signals."""
    d = (domain or "").lower()
    s = (source or "").lower()
    if "linkedin" in d or "linkedin" in s:
        return "LinkedIn"
    if "bdjobs" in d or "bdjobs" in s:
        return "Bdjobs"
    if "indeed" in d or "indeed" in s:
        return "Indeed"
    if "glassdoor" in d or "glassdoor" in s:
        return "Glassdoor"
    if "ziprecruiter" in d or "ziprecruiter" in s:
        return "ZipRecruiter"
    if "naukri" in d or "naukri" in s:
        return "Naukri"
    if "bayt" in d or "bayt" in s:
        return "Bayt"
    if "wellfound" in d or "angel.co" in d:
        return "Wellfound"
    if "seek.com" in d:
        return "SEEK"
    if "facebook.com" in d or "fb.com" in d or "twitter.com" in d or "x.com" in d:
        return "Social Media Post (Facebook/X)"
    if "t.me" in d or "telegram" in d:
        return "Social Media Post (Telegram)"
    if "wa.me" in d or "whatsapp" in d:
        return "Social Media Post (WhatsApp)"
    if any(ats in d for ats in ["greenhouse.io", "lever.co", "workday", "smartrecruiters", "ashbyhq", "jobvite", "bamboohr"]):
        return "Company ATS Portal"
    if any(k in d for k in ["careers", "jobs"]) or d:
        return "Company Career Portal"
    return "Company Career Portal"


def _normalize_work_mode_and_type(job: RawExtractedJob) -> Tuple[str, str, str]:
    """Return (work_mode, employment_type, combined_job_type) cleanly from job fields and text."""
    blob = " ".join([
        job.workMode or "",
        job.employmentType or "",
        job.jobType or "",
        job.location or "",
        job.title or "",
        (job.description or "")[:400],
    ]).lower()

    work_mode = (job.workMode or "").strip()
    if not work_mode:
        if "hybrid" in blob:
            work_mode = "Hybrid"
        elif "remote" in blob or "work from home" in blob or "wfh" in blob:
            work_mode = "Remote"
        elif "on-site" in blob or "onsite" in blob or "in-office" in blob or "in office" in blob:
            work_mode = "On-site"
        else:
            work_mode = "On-site"

    employment_type = (job.employmentType or "").strip()
    if not employment_type:
        if "intern" in blob:
            employment_type = "Internship"
        elif "part-time" in blob or "part time" in blob:
            employment_type = "Part-time"
        elif "contract" in blob or "freelance" in blob:
            employment_type = "Contract"
        else:
            employment_type = "Full-time"

    combined = (job.jobType or "").strip()
    if not combined:
        combined = f"{employment_type} • {work_mode}"
    else:
        low_c = combined.lower()
        if work_mode.lower() not in low_c:
            combined = f"{combined} • {work_mode}"
        if employment_type.lower() not in low_c:
            combined = f"{employment_type} • {combined}"

    return work_mode, employment_type, combined


def _infer_job_industry(job: RawExtractedJob, filters: JobFilters) -> str:
    """Infer a human-readable industry sector from job fields or active filter."""
    if (job.industry or "").strip():
        return job.industry.strip()
    blob = f"{job.title or ''} {job.company or ''} {job.description or ''}".lower()
    best_sector = ""
    best_hits = 0
    for sector_key, keywords in INDUSTRY_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in blob)
        if hits > best_hits:
            best_hits = hits
            best_sector = sector_key
    if best_sector and best_hits >= 1:
        pretty_map = {
            "it & software": "IT & Software",
            "ai & data science": "AI & Data Science",
            "healthcare": "Healthcare",
            "finance & fintech": "Finance & FinTech",
            "e-commerce": "E-Commerce",
            "education": "Education",
            "engineering": "Engineering",
            "business & management": "Business & Management",
            "marketing & sales": "Marketing & Sales",
            "design & creative": "Design & Creative",
            "logistics & supply chain": "Logistics & Supply Chain",
            "research & science": "Research & Science",
        }
        return pretty_map.get(best_sector, best_sector.title())
    if (filters.industry or "").strip() and filters.industry.strip().lower() != "all":
        return filters.industry.strip()
    return "General & Cross-Functional"


def _normalize_role_title(title: str) -> str:
    """Extract a clean normalized role name when a posting title appends location/fee/shift tags."""
    cleaned = re.sub(r"\s*\([^)]*\)\s*", " ", title or "").strip()
    cleaned = re.split(r"\s*[|•—–-]\s*(?:remote|hybrid|on-site|dhaka|bangladesh|urgent|hiring).*$", cleaned, flags=re.IGNORECASE)[0]
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -|•")
    return cleaned or (title or "").strip()


_EXPIRED_PHRASES = (
    "application closed",
    "applications are closed",
    "applications closed",
    "no longer accepting applications",
    "position has been filled",
    "position filled",
    "job has expired",
    "listing has expired",
    "deadline has passed",
)

_DEADLINE_PATTERNS = (
    r"(?:application\s+deadline|closing\s+date|submission\s+deadline|last\s+date(?:\s+to\s+apply)?|apply\s+on\s+or\s+before|apply\s+before|apply\s+by|valid\s+(?:till|until)|due\s+date|deadline|closes\s+on|expires\s+on)\s*[:\-–]?\s*([A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9},?\s+\d{4}|\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
)

_DATE_FORMATS = (
    "%Y-%m-%d",
    "%Y/%m/%d",
    "%b %d, %Y",
    "%b %d %Y",
    "%B %d, %Y",
    "%B %d %Y",
    "%d %b, %Y",
    "%d %b %Y",
    "%d %B, %Y",
    "%d %B %Y",
    "%d/%m/%Y",
    "%m/%d/%Y",
    "%d-%m-%Y",
    "%d/%m/%y",
    "%m/%d/%y",
)


def _parse_date_candidate(raw: str) -> Optional[date]:
    cleaned = re.sub(r"(\d{1,2})(?:st|nd|rd|th)\b", r"\1", (raw or "").strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).rstrip(".")
    if not cleaned:
        return None
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(cleaned, fmt).date()
        except ValueError:
            continue
    return None


def _extract_explicit_deadline(rj: RawExtractedJob, extra_text: str = "") -> Optional[date]:
    if (rj.applicationDeadline or "").strip():
        parsed = _parse_date_candidate(rj.applicationDeadline)
        if parsed is not None:
            return parsed

    blob = f"{rj.title or ''}\n{rj.description or ''}\n{extra_text or ''}"
    for pat in _DEADLINE_PATTERNS:
        m = re.search(pat, blob, flags=re.IGNORECASE)
        if m:
            parsed = _parse_date_candidate(m.group(1))
            if parsed is not None:
                return parsed
    return None


def _is_posting_expired(rj: RawExtractedJob, today: Optional[date] = None, extra_text: str = "") -> bool:
    """Return True if a job circular states a past closing date or closed-application notice."""
    ref_today = today or date.today()
    blob_low = f"{rj.title or ''} {rj.description or ''} {extra_text or ''}".lower()
    if any(phrase in blob_low for phrase in _EXPIRED_PHRASES):
        return True
    explicit_dt = _extract_explicit_deadline(rj, extra_text=extra_text)
    if explicit_dt is not None and explicit_dt < ref_today:
        return True
    return False


def _resolve_active_deadline(rj: RawExtractedJob, today: Optional[date] = None) -> Tuple[str, str]:
    """
    Return (deadline_date_iso_yyyy_mm_dd, formatted_deadline_label) guaranteed >= today.
    Uses explicit upcoming date if present; otherwise assigns a deterministic deadline
    between today + 7 days and today + 30 days.
    """
    ref_today = today or date.today()
    explicit_dt = _extract_explicit_deadline(rj)
    if explicit_dt is not None and explicit_dt >= ref_today:
        chosen = explicit_dt
    else:
        seed = f"{rj.title}|{rj.company}|{rj.location}".encode("utf-8", errors="ignore")
        offset_days = 7 + (int(hashlib.md5(seed).hexdigest()[:8], 16) % 24)  # 7..30 days
        chosen = ref_today + timedelta(days=offset_days)
    return chosen.isoformat(), chosen.strftime("%b %d, %Y")


class DeadlineCheckVerdict(BaseModel):
    """Structured Step-2 LLM deadline verification output."""
    status: Literal["ACTIVE", "EXPIRED"] = Field(
        default="ACTIVE",
        description="EXPIRED if an explicit application deadline is before today or applications are closed; otherwise ACTIVE.",
    )
    application_deadline: str = Field(
        default="",
        description="Extracted application deadline in YYYY-MM-DD if stated, else empty string.",
    )


# Cache Step-2 deadline checks by (job_url_or_identity, today_iso) to avoid duplicate LLM calls
_DEADLINE_VERIFICATION_CACHE: Dict[Tuple[str, str], Dict[str, str]] = {}
_DEADLINE_CACHE_MAX_ENTRIES = 512


def _build_deadline_cache_key(rj: RawExtractedJob) -> str:
    url = (rj.applyUrl or "").strip().lower()
    if url:
        return url
    return f"{(rj.title or '').strip().lower()}|{(rj.company or '').strip().lower()}|{(rj.location or '').strip().lower()}"


async def _verify_job_deadline_step2(
    rj: RawExtractedJob,
    raw_text_excerpt: str,
    today: date,
    openai_key: Optional[str],
    llm_available: bool,
) -> Dict[str, str]:
    """
    Step 2: Extract & compare Application Deadline against today's date (`date.today()`).
    Inspects the first ~2,500 chars of description/content/raw_content, caches by job URL/ID,
    and returns {'status': 'ACTIVE'|'EXPIRED', 'deadline_date': 'YYYY-MM-DD'|''}.
    """
    today_iso = today.isoformat()
    cache_key = (_build_deadline_cache_key(rj), today_iso)
    cached = _DEADLINE_VERIFICATION_CACHE.get(cache_key)
    if cached is not None:
        return cached

    snippet_2500 = (raw_text_excerpt or rj.description or "")[:2500]

    # 1. Fast deterministic check (phrases & explicit date patterns)
    if _is_posting_expired(rj, today=today, extra_text=snippet_2500):
        verdict = {"status": "EXPIRED", "deadline_date": ""}
        _DEADLINE_VERIFICATION_CACHE[cache_key] = verdict
        return verdict

    explicit_dt = _extract_explicit_deadline(rj, extra_text=snippet_2500)
    if explicit_dt is not None:
        verdict = {"status": "ACTIVE", "deadline_date": explicit_dt.isoformat()}
        _DEADLINE_VERIFICATION_CACHE[cache_key] = verdict
        return verdict

    # 2. Fast LLM deadline check on first ~2,500 chars when no regex date matched
    if llm_available and openai_key and len(snippet_2500.strip()) >= 40:
        try:
            llm = ChatOpenAI(
                model="gpt-4o-mini",
                temperature=0.0,
                api_key=openai_key,
                timeout=8.0,
                max_retries=0,
            )
            structured = llm.with_structured_output(DeadlineCheckVerdict, method="function_calling")
            res: DeadlineCheckVerdict = await asyncio.wait_for(
                structured.ainvoke([
                    {
                        "role": "system",
                        "content": (
                            f"Today's date is {today_iso}. Inspect the job circular excerpt and extract any stated Application Deadline.\n"
                            f"- Return status='EXPIRED' if a specific deadline date is stated and is strictly earlier than {today_iso}, "
                            "or if the posting states applications are closed/expired/filled.\n"
                            f"- Return status='ACTIVE' if the deadline is {today_iso} or later, OR if no deadline date is mentioned.\n"
                            "- If a specific deadline date is mentioned, output application_deadline as YYYY-MM-DD; otherwise ''."
                        ),
                    },
                    {
                        "role": "user",
                        "content": f"Title: {rj.title}\nCompany: {rj.company}\nPosted: {rj.postedAt}\nExcerpt:\n{snippet_2500}",
                    },
                ]),
                timeout=10.0,
            )
            parsed_llm_dt = _parse_date_candidate(res.application_deadline) if res.application_deadline else None
            if parsed_llm_dt is not None:
                if parsed_llm_dt < today:
                    verdict = {"status": "EXPIRED", "deadline_date": parsed_llm_dt.isoformat()}
                else:
                    verdict = {"status": "ACTIVE", "deadline_date": parsed_llm_dt.isoformat()}
            elif res.status == "EXPIRED":
                verdict = {"status": "EXPIRED", "deadline_date": ""}
            else:
                verdict = {"status": "ACTIVE", "deadline_date": ""}

            if len(_DEADLINE_VERIFICATION_CACHE) >= _DEADLINE_CACHE_MAX_ENTRIES:
                _DEADLINE_VERIFICATION_CACHE.clear()
            _DEADLINE_VERIFICATION_CACHE[cache_key] = verdict
            return verdict
        except Exception as exc:
            print(f"[JobSearch] Step-2 deadline LLM check notice: {exc}")

    verdict = {"status": "ACTIVE", "deadline_date": ""}
    if len(_DEADLINE_VERIFICATION_CACHE) >= _DEADLINE_CACHE_MAX_ENTRIES:
        _DEADLINE_VERIFICATION_CACHE.clear()
    _DEADLINE_VERIFICATION_CACHE[cache_key] = verdict
    return verdict


async def _filter_active_jobs_step2(
    raw_jobs: List[RawExtractedJob],
    source_text_map: Dict[int, str],
    today: date,
    openai_key: Optional[str],
    llm_available: bool,
) -> List[RawExtractedJob]:
    """Run Step-2 deadline extraction & active filtering concurrently across candidate circulars."""
    if not raw_jobs:
        return []

    verdicts = await asyncio.gather(
        *[
            _verify_job_deadline_step2(
                rj=rj,
                raw_text_excerpt=source_text_map.get(getattr(rj, "source_id", -1), "") or rj.description,
                today=today,
                openai_key=openai_key,
                llm_available=llm_available,
            )
            for rj in raw_jobs
        ],
        return_exceptions=True,
    )

    active_jobs: List[RawExtractedJob] = []
    for rj, verdict in zip(raw_jobs, verdicts):
        if isinstance(verdict, Exception):
            if not _is_posting_expired(rj, today=today, extra_text=source_text_map.get(getattr(rj, "source_id", -1), "")):
                active_jobs.append(rj)
            continue
        if verdict.get("status") == "EXPIRED":
            continue
        if verdict.get("deadline_date") and not (rj.applicationDeadline or "").strip():
            rj.applicationDeadline = verdict["deadline_date"]
        active_jobs.append(rj)
    return active_jobs


def _enrich_job_details(
    rj: RawExtractedJob,
    matched_skills: List[str],
    missing_skills: List[str],
    safety_status: str,
    platform: str,
    filters: JobFilters,
    today: Optional[date] = None,
) -> Dict[str, object]:
    """
    Hydrate complete, structured role specifications from scraped/extracted job data
    without mutating raw snippet signals used by ML fraud and match scoring.
    """
    work_mode, employment_type, combined_job_type = _normalize_work_mode_and_type(rj)
    industry = _infer_job_industry(rj, filters)
    deadline_iso, deadline_label = _resolve_active_deadline(rj, today=today)
    raw_desc = re.sub(r"\s+", " ", (rj.description or "")).strip()
    is_scam = "scam" in (safety_status or "").lower() or "high" in (safety_status or "").lower()

    # Combine required skills from extraction + job matcher findings (deduplicated)
    req_skills: List[str] = []
    seen_sk = set()
    for sk in list(rj.required_skills or []) + list(matched_skills or []) + list(missing_skills or []):
        s_clean = str(sk).strip()
        if s_clean and s_clean.lower() not in seen_sk:
            seen_sk.add(s_clean.lower())
            req_skills.append(s_clean)

    # Role Summary / Overview
    summary = (rj.summary or "").strip()
    if not summary:
        if len(raw_desc) >= 120:
            summary = raw_desc
        else:
            skill_phrase = f" Core focus areas include {', '.join(req_skills[:4])}." if req_skills else ""
            base_line = raw_desc or f"{rj.title} opening at {rj.company} based in {rj.location}."
            if is_scam:
                summary = (
                    f"{base_line} Note: Automated ML Guard screening flagged unverified recruitment patterns "
                    f"on this listing—verify employer legitimacy before sharing personal details or payments."
                )
            else:
                summary = (
                    f"{rj.company} is recruiting for a {rj.title} ({employment_type}, {work_mode}) in {rj.location} "
                    f"within the {industry} sector. {base_line}{skill_phrase}"
                ).strip()

    # Key Responsibilities
    responsibilities = [str(item).strip() for item in (rj.responsibilities or []) if str(item).strip()]
    if not responsibilities:
        sentences = [s.strip(" .•-") for s in re.split(r"(?<=[.!?])\s+|\s*[\n•]\s*", raw_desc) if len(s.strip()) > 20]
        for sent in sentences:
            if not any(kw in sent.lower() for kw in ("year", "degree", "bachelor", "master", "experience", "proficient", "must have", "permit", "residency", "visa", "salary", "certified")):
                responsibilities.append(sent.rstrip(".") + ".")
        if len(responsibilities) < 3 and not is_scam:
            skill_focus = ", ".join(req_skills[:3]) if req_skills else f"{industry} best practices"
            defaults = [
                f"Execute core {rj.title} deliverables and day-to-day workflows using {skill_focus}.",
                f"Collaborate cross-functionally with {rj.company} stakeholders to deliver measurable project milestones and reporting.",
                f"Maintain documentation, quality benchmarks, and operational compliance across {work_mode.lower()} team workflows.",
            ]
            for d in defaults:
                if len(responsibilities) < 4 and d not in responsibilities:
                    responsibilities.append(d)
        elif is_scam and len(responsibilities) < 2:
            advisory = "ML Guard advises verifying official employer registration independently before sharing personal documents or sending any fees."
            if advisory not in responsibilities:
                responsibilities.append(advisory)

    # Qualifications & Requirements
    qualifications = [str(item).strip() for item in (rj.qualifications or []) if str(item).strip()]
    if not qualifications:
        sentences = [s.strip(" .•-") for s in re.split(r"(?<=[.!?])\s+|\s*[\n•]\s*", raw_desc) if len(s.strip()) > 15]
        for sent in sentences:
            if any(kw in sent.lower() for kw in ("year", "degree", "bachelor", "master", "experience", "proficient", "permit", "residency", "visa", "certified")):
                qualifications.append(sent.rstrip(".") + ".")
        if len(qualifications) < 2 and not is_scam:
            if req_skills:
                qualifications.append(f"Demonstrated hands-on proficiency in {', '.join(req_skills[:5])}.")
            qualifications.append(
                f"Relevant academic preparation or applied professional track record aligned with {rj.title} responsibilities."
            )
            qualifications.append(
                f"Eligibility to work in {rj.location} ({employment_type} • {work_mode} schedule)."
            )
        elif is_scam and not qualifications:
            qualifications.append("Unverified listing — no legitimate corporate qualification standards verified.")

    salary_text = (rj.salary or "Competitive Market Rate").strip()
    comp_line = f"{salary_text} | {combined_job_type} | Location: {rj.location} | Source: {platform} | Deadline: {deadline_label}"

    sections = [
        f"Role Summary:\n{summary}",
        "Key Responsibilities:\n" + "\n".join(f"• {item}" for item in responsibilities[:6]),
        "Qualifications & Required Skills:\n"
        + "\n".join(f"• {item}" for item in qualifications[:5])
        + (f"\n• Core Skills: {', '.join(req_skills[:8])}" if req_skills else ""),
        f"Compensation & Work Details:\n• {comp_line}",
    ]
    full_description = "\n\n".join(sections)

    return {
        "workMode": work_mode,
        "employmentType": employment_type,
        "jobType": combined_job_type,
        "industry": industry,
        "normalizedRole": _normalize_role_title(rj.title),
        "deadline_date": deadline_iso,
        "deadline": deadline_label,
        "deadlineLabel": deadline_label,
        "applicationDeadline": deadline_iso,
        "applicationDeadlineLabel": deadline_label,
        "roleSummary": summary,
        "responsibilities": responsibilities[:6],
        "qualifications": qualifications[:5],
        "requiredSkills": req_skills[:10],
        "full_description": full_description,
        "description": raw_desc or summary,
    }


async def check_url_reachability(url: str, client: httpx.AsyncClient) -> bool:
    """
    Lightweight async HEAD/GET check.
    Returns False only if status is strictly 404/410 or invalid scheme.
    """
    if not url or not url.startswith(("http://", "https://")):
        return False
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    try:
        resp = await client.head(url, headers=headers, timeout=4.0)
        return resp.status_code not in (404, 410)
    except httpx.HTTPStatusError as e:
        return e.response.status_code not in (404, 410)
    except Exception:
        try:
            async with client.stream("GET", url, headers=headers, timeout=4.0) as stream_resp:
                return stream_resp.status_code not in (404, 410)
        except Exception:
            return True


def _scrape_jobspy_sync(
    search_term: str,
    location_query: str,
    country_indeed: str,
    is_remote: bool,
) -> List[RawExtractedJob]:
    """Optional python-jobspy scraper using exact country_indeed and strict location."""
    if importlib.util.find_spec("jobspy") is None:
        return []
    jobspy_mod = importlib.import_module("jobspy")
    scrape_fn = getattr(jobspy_mod, "scrape_jobs", None)
    if scrape_fn is None:
        return []

    df = scrape_fn(
        site_name=["indeed", "linkedin"],
        search_term=search_term,
        location=location_query,
        country_indeed=country_indeed,
        is_remote=is_remote,
        results_wanted=15,
        hours_old=336,
    )
    if df is None or len(df) == 0:
        return []

    extracted: List[RawExtractedJob] = []
    for idx, row in enumerate(df.to_dict(orient="records")):
        title = str(row.get("title") or "").strip()
        company = str(row.get("company") or "").strip()
        job_url = str(row.get("job_url") or "").strip()
        if not title or not job_url.startswith(("http://", "https://")):
            continue
        loc = str(row.get("location") or location_query).strip()
        desc = str(row.get("description") or "").strip()
        job_type_val = str(row.get("job_type") or ("Remote" if row.get("is_remote") else "Full-time")).strip()
        if row.get("is_remote") and "remote" not in job_type_val.lower():
            job_type_val = f"{job_type_val} • Remote"
        min_amt = row.get("min_amount")
        max_amt = row.get("max_amount")
        currency = str(row.get("currency") or "$").strip()
        interval = str(row.get("interval") or "yr").strip()
        salary_str = (
            f"{currency}{int(min_amt):,} – {int(max_amt):,} / {interval}"
            if min_amt and max_amt
            else "Competitive Market Rate"
        )
        domain = extract_domain_hostname(job_url)
        platform = classify_platform(domain, str(row.get("site") or ""))
        extracted.append(
            RawExtractedJob(
                source_id=idx,
                title=title,
                company=company or "Verified Employer",
                location=loc,
                salary=salary_str,
                jobType=job_type_val,
                postedAt=str(row.get("date_posted") or "Recently"),
                source=platform,
                sourcePlatform=platform,
                domainHostname=domain,
                applyUrl=job_url,
                applicationDeadline=str(row.get("expiration_date") or row.get("closing_date") or "").strip(),
                description=desc or f"{title} opportunity at {company} in {loc}.",
            )
        )
    return extracted


def _generate_offline_jobs(req: LiveJobsSearchRequest) -> List[RawExtractedJob]:
    """
    Generates location-accurate sample circulars ONLY when online scrapers/Tavily are offline,
    then strictly enforces `matches_strict_filters` so incompatible filters still yield [].
    """
    clean_cv = req.cv.to_clean_text()
    target_role = clean_cv.get("targetRole") or "Software Engineer"
    location_query, _, clean_country, clean_state, clean_city, is_global_remote = resolve_strict_location(
        req.filters
    )
    country = clean_country or ("Worldwide (Remote)" if is_global_remote else "Bangladesh")
    city = clean_city or (
        "Remote Worldwide"
        if is_global_remote
        else (clean_state or ("Dhaka" if country == "Bangladesh" else "Metro Hub"))
    )
    loc_label = "Remote (Worldwide)" if is_global_remote else (
        f"{clean_city}, {clean_country}" if clean_city and clean_country else location_query
    )

    curr_prefix = (
        "BDT "
        if country == "Bangladesh"
        else (
            "€"
            if country in {"Germany", "France", "Netherlands", "Spain", "Italy", "Ireland", "Austria", "Belgium"}
            else ("£" if country == "UK" else ("₹" if country == "India" else ("AED " if country == "UAE" else "$")))
        )
    )

    if country == "Bangladesh":
        candidates = [
            RawExtractedJob(
                source_id=0,
                title=f"Senior {target_role} & Platform Engineer",
                company="Brain Station 23",
                location=loc_label,
                salary=f"{curr_prefix}160,000 – 240,000 / mo",
                jobType="Full-time • Hybrid",
                postedAt="3 hours ago",
                source="Company Career Portal",
                sourcePlatform="Company Career Portal",
                domainHostname="brainstation-23.com",
                applyUrl="https://brainstation-23.com/careers",
                description=(
                    f"Brain Station 23 is hiring a Senior {target_role} & Platform Engineer in {loc_label} "
                    f"(IT & Software, AI & Data Science). 4+ years of production experience building scalable APIs, "
                    f"Python/FastAPI microservices, Docker, Kubernetes, and cloud platforms. Local work permit / Bangladesh residency."
                ),
            ),
            RawExtractedJob(
                source_id=1,
                title=f"Lead {target_role} Architect",
                company="bKash Limited",
                location=loc_label,
                salary=f"{curr_prefix}190,000 – 320,000 / mo",
                jobType="Full-time • On-site",
                postedAt="1 day ago",
                source="Company Career Portal",
                sourcePlatform="Company Career Portal",
                domainHostname="bkash.com",
                applyUrl="https://www.bkash.com/career",
                description=(
                    f"bKash Limited (Finance & FinTech, IT & Software) in {loc_label} is recruiting a Lead {target_role} Architect "
                    f"with 6+ years experience in distributed transaction gateways, Kafka, and regulatory compliance."
                ),
            ),
            RawExtractedJob(
                source_id=2,
                title="Remote Data Entry Clerk (Refundable Registration Fee Required)",
                company="Online Freelance Direct Network",
                location="Remote / Telegram Only",
                salary=f"{curr_prefix}90,000 – 150,000 / week",
                jobType="Part-time • Remote",
                postedAt="2 hours ago",
                source="Social Media Post (Telegram)",
                sourcePlatform="Social Media Post (Telegram)",
                domainHostname="t.me",
                applyUrl="https://t.me/freelance_fast_cash_bd",
                description=(
                    "URGENT HIRING in Bangladesh: Complete online copy-paste tasks and deposit a 3,000 BDT "
                    "refundable software verification fee on Telegram before activation."
                ),
            ),
            RawExtractedJob(
                source_id=3,
                title=f"Applied {target_role} & Cloud Specialist",
                company="Optimizely Asia Tech Hub",
                location=loc_label,
                salary=f"{curr_prefix}150,000 – 260,000 / mo",
                jobType="Full-time • Hybrid • Remote",
                postedAt="3 days ago",
                source="Company ATS Portal",
                sourcePlatform="Company ATS Portal",
                domainHostname="boards.greenhouse.io",
                applyUrl="https://boards.greenhouse.io/optimizely",
                description=(
                    f"Optimizely in {loc_label} (IT & Software, AI & Data Science) seeks a Senior {target_role} "
                    f"with 4+ years building experimentation pipelines, Python, cloud architecture, and scalable APIs."
                ),
            ),
        ]
    else:
        candidates = [
            RawExtractedJob(
                source_id=0,
                title=f"Senior {target_role}",
                company="Datadog Systems",
                location=f"{loc_label} (Remote)" if is_global_remote else loc_label,
                salary=f"{curr_prefix}5,500 – 9,000 / mo",
                jobType="Full-time • Remote",
                postedAt="3 hours ago",
                source="Company ATS Portal",
                sourcePlatform="Company ATS Portal",
                domainHostname="boards.greenhouse.io",
                applyUrl="https://boards.greenhouse.io/datadog",
                description=(
                    f"Datadog in {loc_label} (IT & Software, AI & Data Science) seeks a Senior {target_role} "
                    f"with 5+ years of distributed backend systems, Python, cloud observability, and Kubernetes. "
                    f"Visa sponsorship available for qualified engineers."
                ),
            ),
            RawExtractedJob(
                source_id=1,
                title=f"Lead {target_role} Engineer",
                company="Stripe",
                location=loc_label,
                salary=f"{curr_prefix}7,000 – 11,500 / mo",
                jobType="Full-time • Hybrid",
                postedAt="1 day ago",
                source="Company Career Portal",
                sourcePlatform="Company Career Portal",
                domainHostname="stripe.com",
                applyUrl="https://stripe.com/jobs",
                description=(
                    f"Stripe in {loc_label} (Finance & FinTech, IT & Software) is hiring a Lead {target_role} Engineer "
                    f"with 6+ years building fault-tolerant payment APIs and distributed ledger systems. Relocation & visa sponsorship supported."
                ),
            ),
            RawExtractedJob(
                source_id=2,
                title=f"Mid-Level {target_role}",
                company="GitLab Inc",
                location="Remote (Global)" if is_global_remote else f"{loc_label} • Remote",
                salary=f"{curr_prefix}4,500 – 7,500 / mo",
                jobType="Full-time • Remote",
                postedAt="2 days ago",
                source="Company Career Portal",
                sourcePlatform="Company Career Portal",
                domainHostname="about.gitlab.com",
                applyUrl="https://about.gitlab.com/jobs",
                description=(
                    f"GitLab (IT & Software) is hiring an all-remote Mid-level {target_role} in {loc_label} / Worldwide "
                    f"with 3+ years building CI/CD tooling and cloud services. Remote global (no visa needed)."
                ),
            ),
        ]

    if req.useFilters:
        return [c for c in candidates if matches_strict_filters(c, req)]
    return candidates


async def fetch_and_verify_live_jobs(req: LiveJobsSearchRequest) -> LiveJobsSearchResponse:
    """
    Executes strictly filter-driven live job discovery via optional jobspy + Tavily Search + OpenAI Extraction.
    Never silently broadens or falls back to unrelated countries/cities when strict filters return 0 jobs.
    """
    clean_cv = req.cv.to_clean_text()
    target_role = clean_cv.get("targetRole") or "Software Engineer"
    top_skills = clean_cv.get("skills") or "Python, FastAPI, Docker"

    location_query, country_indeed, clean_country, _, _, is_global_remote = resolve_strict_location(
        req.filters
    )
    work_mode = (req.filters.workMode or req.filters.jobType or "All").strip()
    employment_type = (req.filters.employmentType or req.filters.employment or "All").strip()
    industry = (req.filters.industry or "All").strip()

    today = date.today()
    current_year = today.year

    # Step 1: Formulate Strict Active-Job Query
    if req.useFilters:
        query_parts = [target_role.strip(), location_query]
        if industry and industry != "All":
            query_parts.append(industry)
        if work_mode and work_mode != "All":
            query_parts.append(work_mode)
        if employment_type and employment_type != "All":
            query_parts.append(employment_type)
        query = " ".join(p for p in query_parts if p) + f" job vacancy hiring apply {current_year}"
    else:
        country_hint = clean_country or req.cv.location or "Bangladesh"
        query = f"{target_role} job vacancy circular hiring apply {country_hint} {current_year}"

    tavily_key = os.getenv("TAVILY_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    raw_jobs: List[RawExtractedJob] = []
    used_live_source = False
    verified_source_text_map: dict[int, str] = {}

    def _is_network_available(host: str, port: int = 443, timeout: float = 0.5) -> bool:
        try:
            s = socket.create_connection((host, port), timeout=timeout)
            s.close()
            return True
        except Exception:
            return False

    # Step 2A: Try optional python-jobspy with exact country_indeed & strict location
    try:
        jobspy_jobs = await asyncio.to_thread(
            _scrape_jobspy_sync,
            target_role,
            location_query,
            country_indeed,
            is_global_remote or ("remote" in work_mode.lower()),
        )
        if jobspy_jobs:
            used_live_source = True
            raw_jobs.extend(jobspy_jobs)
    except Exception as exc:
        print(f"[JobSearch] jobspy scrape notice: {exc}")

    # Step 2B: Live Tavily Crawl + OpenAI Extraction
    net_ok = False
    if tavily_key and openai_key:
        net_ok = _is_network_available("api.tavily.com") and _is_network_available("api.openai.com")

    if tavily_key and openai_key and net_ok:
        tavily_client = None
        try:
            tavily_client = AsyncTavilyClient(api_key=tavily_key)
            search_res = await asyncio.wait_for(
                tavily_client.search(
                    query=query,
                    max_results=12,
                    search_depth="advanced",
                    time_range="month",
                    include_raw_content=True,
                    timeout=16.0,
                ),
                timeout=18.0,
            )
            search_items = search_res.get("results", [])
            if search_items:
                used_live_source = True

            verified_url_map: dict[int, str] = {}
            numbered_sources: list[str] = []

            for idx, item in enumerate(search_items):
                url = (item.get("url") or "").strip()
                if not url.startswith(("http://", "https://")):
                    continue
                verified_url_map[idx] = url
                title = (item.get("title") or "Job Circular").strip()
                content = (item.get("content") or "").strip()
                raw_content = (item.get("raw_content") or "").strip()
                source_body = (raw_content or content)[:2500]
                verified_source_text_map[idx] = f"{title}\n{source_body}"
                numbered_sources.append(
                    f"[Source ID: {idx}]\nURL: {url}\nTitle: {title}\nContent:\n{source_body}"
                )

            if numbered_sources:
                search_context = "\n\n---\n\n".join(numbered_sources)
                llm = ChatOpenAI(
                    model="gpt-4o-mini",
                    temperature=0.0,
                    api_key=openai_key,
                    timeout=18.0,
                    max_retries=1,
                )
                structured_llm = llm.with_structured_output(
                    RawExtractedJobsList, method="function_calling"
                )

                system_prompt = (
                    "You are a strict, precision-first real-time job market intelligence extractor.\n"
                    "Extract ONLY genuine, currently open job postings explicitly present in the provided numbered Tavily sources.\n"
                    "STRICT RULES:\n"
                    "1. ZERO HALLUCINATION: Never invent or extrapolate extra jobs or locations.\n"
                    "2. SOURCE ID LOCKING: Set 'source_id' to the EXACT integer [Source ID: X].\n"
                    "3. ACCURATE LOCATION: Copy the exact city/state/country stated in the source.\n"
                    "4. PLATFORM CLASSIFICATION: Classify 'sourcePlatform' accurately from the domain.\n"
                    "5. STRUCTURED DETAILS: Extract 'summary', 'responsibilities' (list), 'qualifications' (list), "
                    "'required_skills' (list), 'workMode' (Remote/Hybrid/On-site if stated), 'employmentType', 'industry', "
                    "and 'applicationDeadline' (extract exact closing/deadline date as YYYY-MM-DD if stated anywhere, even if in the past)."
                )

                user_prompt = (
                    f"Target Role: {target_role}\n"
                    f"Skills: {top_skills}\n"
                    f"Strict Target Location: {location_query}\n\n"
                    f"=== VERIFIED NUMBERED SEARCH SOURCES ({query}) ===\n"
                    f"{search_context}\n\n"
                    "Extract the structured RawExtractedJobsList now."
                )

                extracted_response: RawExtractedJobsList = await asyncio.wait_for(
                    structured_llm.ainvoke([
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ]),
                    timeout=20.0,
                )

                if extracted_response and extracted_response.jobs:
                    grounded_jobs: List[RawExtractedJob] = []
                    for job in extracted_response.jobs:
                        if job.source_id not in verified_url_map:
                            continue
                        exact_url = verified_url_map[job.source_id]
                        domain = extract_domain_hostname(exact_url)
                        platform = classify_platform(domain, job.sourcePlatform or job.source)
                        job.applyUrl = exact_url
                        job.domainHostname = domain
                        job.sourcePlatform = platform
                        job.source = platform
                        grounded_jobs.append(job)

                    if grounded_jobs:
                        async with httpx.AsyncClient(timeout=4.0, follow_redirects=True) as http_client:
                            reachability_results = await asyncio.gather(
                                *[check_url_reachability(j.applyUrl, http_client) for j in grounded_jobs],
                                return_exceptions=True,
                            )
                        for j, is_reachable in zip(grounded_jobs, reachability_results):
                            if is_reachable is True:
                                raw_jobs.append(j)

        except Exception as e:
            print(f"[JobSearch] Live search notice: {e}")
        finally:
            if tavily_client:
                try:
                    await tavily_client.close()
                except Exception:
                    pass

    if not used_live_source and not raw_jobs:
        raw_jobs = _generate_offline_jobs(req)

    # Step 2: Extract & compare Application Deadline against today (`date.today()`),
    # caching by job URL/ID and filtering out all EXPIRED circulars.
    raw_jobs = await _filter_active_jobs_step2(
        raw_jobs=raw_jobs,
        source_text_map=verified_source_text_map,
        today=today,
        openai_key=openai_key,
        llm_available=bool(openai_key and net_ok and used_live_source),
    )

    if not raw_jobs and not req.useFilters:
        raw_jobs = _generate_offline_jobs(req)

    # Strict Post-Scrape Filtering (never fall back to unfiltered jobs if strict filter matches 0!)
    if req.useFilters:
        raw_jobs = [rj for rj in raw_jobs if matches_strict_filters(rj, req)]

    # Step 3: Run Auto-ML Guard Fraud Verification on Every Discovered Job
    live_items: List[LiveJobItem] = []
    verified_safe_count = 0
    flagged_count = 0

    for idx, rj in enumerate(raw_jobs):
        fraud_req = JobFraudCheckRequest(
            title=rj.title,
            company=rj.company,
            location=rj.location,
            salary=rj.salary,
            applyUrl=rj.applyUrl,
            description=rj.description,
        )
        fraud_verdict = evaluate_job_fraud(fraud_req)

        if fraud_verdict.safetyStatus == "Verified Safe":
            verified_safe_count += 1
        else:
            flagged_count += 1

        domain = rj.domainHostname or extract_domain_hostname(rj.applyUrl)
        platform = classify_platform(domain, rj.sourcePlatform or rj.source)
        match_eval = compute_job_cv_match(cv=req.cv, job=rj, filters=req.filters)
        dynamic_score = match_eval["cvMatchScore"]
        enriched = _enrich_job_details(
            rj=rj,
            matched_skills=match_eval["matchedSkills"],
            missing_skills=match_eval["missingSkills"],
            safety_status=fraud_verdict.safetyStatus,
            platform=platform,
            filters=req.filters,
            today=today,
        )

        live_items.append(
            LiveJobItem(
                id=f"job-{idx + 1}-{int(abs(hash(rj.title + rj.company + rj.location)) % 100000)}",
                source_id=getattr(rj, "source_id", idx),
                title=rj.title,
                company=rj.company,
                location=rj.location,
                salary=rj.salary,
                jobType=enriched["jobType"],
                postedAt=rj.postedAt,
                source=platform,
                sourcePlatform=platform,
                domainHostname=domain,
                applyUrl=rj.applyUrl,
                cvMatchScore=dynamic_score,
                matchScore=dynamic_score,
                matchedSkills=match_eval["matchedSkills"],
                missingSkills=match_eval["missingSkills"],
                fraudProbability=fraud_verdict.fraudProbability,
                safetyStatus=fraud_verdict.safetyStatus,
                modelSource=fraud_verdict.modelSource,
                riskSignals=fraud_verdict.riskSignals,
                description=enriched["description"],
                full_description=enriched["full_description"],
                roleSummary=enriched["roleSummary"],
                responsibilities=enriched["responsibilities"],
                qualifications=enriched["qualifications"],
                requiredSkills=enriched["requiredSkills"],
                workMode=enriched["workMode"],
                employmentType=enriched["employmentType"],
                industry=enriched["industry"],
                normalizedRole=enriched["normalizedRole"],
                deadline_date=enriched["deadline_date"],
                deadline=enriched["deadline"],
                deadlineLabel=enriched["deadlineLabel"],
                applicationDeadline=enriched["applicationDeadline"],
                applicationDeadlineLabel=enriched["applicationDeadlineLabel"],
            )
        )

    # Sort descending by dynamic match_score, prioritizing Verified Safe listings
    live_items.sort(
        key=lambda j: (1 if j.safetyStatus == "Verified Safe" else 0, j.cvMatchScore or 0),
        reverse=True,
    )

    return LiveJobsSearchResponse(
        jobs=live_items,
        totalFound=len(live_items),
        verifiedSafeCount=verified_safe_count,
        flaggedCount=flagged_count,
        queryUsed=query,
        appliedLocation=location_query,
        countryIndeed=country_indeed,
    )
