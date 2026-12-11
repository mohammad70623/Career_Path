import asyncio
import importlib
import importlib.util
import os
import re
import socket
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
from langchain_openai import ChatOpenAI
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
    if "facebook.com" in d or "fb.com" in d or "twitter.com" in d or "x.com" in d:
        return "Social Media Post (Facebook/X)"
    if "t.me" in d or "telegram" in d:
        return "Social Media Post (Telegram)"
    if "wa.me" in d or "whatsapp" in d:
        return "Social Media Post (WhatsApp)"
    if any(ats in d for ats in ["greenhouse.io", "lever.co", "workday", "smartrecruiters", "ashbyhq", "jobvite"]):
        return "Company ATS Portal"
    if any(k in d for k in ["careers", "jobs"]) or d:
        return "Company Career Portal"
    return "Company Career Portal"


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

    # Step 1: Formulate Strict Active-Job Query
    if req.useFilters:
        query_parts = [target_role.strip(), location_query]
        if industry and industry != "All":
            query_parts.append(industry)
        if work_mode and work_mode != "All":
            query_parts.append(work_mode)
        if employment_type and employment_type != "All":
            query_parts.append(employment_type)
        query = " ".join(p for p in query_parts if p) + " job vacancy hiring apply 2026"
    else:
        country_hint = clean_country or req.cv.location or "Bangladesh"
        query = f"{target_role} job vacancy circular hiring apply {country_hint} 2026"

    tavily_key = os.getenv("TAVILY_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    raw_jobs: List[RawExtractedJob] = []
    used_live_source = False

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
                    days=30,
                    timeout=12.0,
                ),
                timeout=12.0,
            )
            used_live_source = True
            search_items = search_res.get("results", [])

            verified_url_map: dict[int, str] = {}
            numbered_sources: list[str] = []

            for idx, item in enumerate(search_items):
                url = (item.get("url") or "").strip()
                if not url.startswith(("http://", "https://")):
                    continue
                verified_url_map[idx] = url
                title = (item.get("title") or "Job Circular").strip()
                content = (item.get("content") or "").strip()
                numbered_sources.append(
                    f"[Source ID: {idx}]\nURL: {url}\nTitle: {title}\nContent:\n{content}"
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
                    "4. PLATFORM CLASSIFICATION: Classify 'sourcePlatform' accurately from the domain."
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
        platform = rj.sourcePlatform or classify_platform(domain, rj.source)
        match_eval = compute_job_cv_match(cv=req.cv, job=rj, filters=req.filters)
        dynamic_score = match_eval["cvMatchScore"]

        live_items.append(
            LiveJobItem(
                id=f"job-{idx + 1}-{int(abs(hash(rj.title + rj.company + rj.location)) % 100000)}",
                source_id=getattr(rj, "source_id", idx),
                title=rj.title,
                company=rj.company,
                location=rj.location,
                salary=rj.salary,
                jobType=rj.jobType,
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
                description=rj.description,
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
