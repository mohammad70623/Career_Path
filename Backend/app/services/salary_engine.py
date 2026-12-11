"""
Multi-Factor Dynamic Salary Estimation Engine for NextJob AI.
Computes realistic, role-specific, city-calibrated compensation ranges across all 60
ML career classes using:
  1. Role-Specific Base Multiplier (60 classes)
  2. Country Currency, Billing Cadence & City Cost-of-Living Tier
  3. Seniority Level (0-1 yr Intern/Entry -> 8+ yrs Lead/Principal)
  4. Industry Sector Multiplier
  5. Employment Type Rate Scaling (Full-time / Contract / Part-time / Internship)
  6. Candidate CV Skill-Fit Upper-Bound Bonus (+3% to +8%)
"""

import re
from typing import Any, Dict, Optional, Tuple

from app.schemas import JobFilters

# 1. Role-Specific Base Multipliers across all 60 model classes
ROLE_COMPENSATION_MULTIPLIERS: Dict[str, float] = {
    # High-premium specialized roles (1.15x - 1.35x)
    "Generative AI Engineer": 1.33,
    "AI Engineer": 1.29,
    "Investment Banking Analyst": 1.28,
    "Computer Vision Engineer": 1.26,
    "NLP Engineer": 1.25,
    "Blockchain Developer": 1.22,
    "Corporate Lawyer": 1.21,
    "Cyber Security Analyst": 1.19,
    "Cloud Engineer": 1.17,
    "Prompt Engineer": 1.16,

    # Core engineering & product roles (1.00x - 1.15x)
    "Machine Learning Engineer": 1.14,
    "Product Manager": 1.13,
    "Data Scientist": 1.12,
    "FinTech Specialist": 1.12,
    "DevOps Engineer": 1.11,
    "Data Engineer": 1.10,
    "Management Consultant": 1.10,
    "Full Stack Developer": 1.07,
    "Backend Developer": 1.06,
    "Embedded Systems Engineer": 1.05,
    "Software Engineer": 1.04,
    "Mobile App Developer": 1.03,
    "Biomedical Engineer": 1.02,
    "Electrical Engineer": 1.01,
    "Game Developer": 1.01,
    "Frontend Developer": 1.00,
    "Mechanical Engineer": 1.00,
    "Civil Engineer": 0.98,

    # Analytical, design & operations roles (0.72x - 0.92x)
    "Product Designer": 0.92,
    "Risk and Compliance Analyst": 0.91,
    "Business Intelligence Analyst": 0.90,
    "Clinical Research Associate": 0.89,
    "Financial Analyst": 0.89,
    "Pharmacist": 0.88,
    "UI UX Designer": 0.88,
    "Business Analyst": 0.87,
    "Growth Analyst": 0.86,
    "Software Quality Assurance Engineer": 0.86,
    "Data Analyst": 0.85,
    "Supply Chain Analyst": 0.83,
    "Performance Marketer": 0.82,
    "Research Analyst": 0.81,
    "Accountant": 0.80,
    "Project Coordinator": 0.79,
    "Business Development Executive": 0.78,
    "Operations Executive": 0.77,
    "Logistics and Procurement Executive": 0.76,
    "Brand Executive": 0.75,
    "Human Resources Executive": 0.75,
    "Bank Probationary Officer": 0.74,
    "Customer Success Specialist": 0.74,
    "Digital Marketing Executive": 0.74,
    "Graphic Designer": 0.73,
    "SEO Specialist": 0.72,
    "Social Media Manager": 0.72,

    # Academic & early-track roles (0.55x - 0.78x)
    "Microbiologist": 0.77,
    "University Lecturer": 0.74,
    "Management Trainee Officer": 0.68,
    "NGO Program Officer": 0.66,
    "Journalist": 0.64,
}

# 2. Country Market Profiles: (currency_symbol, cadence, mid_low, mid_high, usd_per_unit, default_city_mult, city_mults)
COUNTRY_SALARY_PROFILES: Dict[str, Dict[str, Any]] = {
    "bangladesh": {
        "currency": "৳",
        "cadence": "mo",
        "low": 75_000,
        "high": 145_000,
        "usd_per_unit": 1.0 / 120.0,
        "default_city_mult": 0.85,
        "cities": {"dhaka": 1.10, "gazipur": 0.95, "narayanganj": 0.95, "chattogram": 0.92, "chittagong": 0.92, "sylhet": 0.88},
    },
    "india": {
        "currency": "₹",
        "cadence": "LPA",
        "low": 10.0,
        "high": 18.0,
        "usd_per_unit": 100_000.0 / 12.0 / 84.0,
        "default_city_mult": 0.88,
        "cities": {"bengaluru": 1.18, "bangalore": 1.18, "mumbai": 1.15, "gurugram": 1.14, "new delhi": 1.12, "noida": 1.08, "hyderabad": 1.12, "pune": 1.06, "chennai": 1.04},
    },
    "pakistan": {
        "currency": "PKR ",
        "cadence": "mo",
        "low": 140_000,
        "high": 280_000,
        "usd_per_unit": 1.0 / 278.0,
        "default_city_mult": 0.90,
        "cities": {"karachi": 1.08, "lahore": 1.08, "islamabad": 1.10},
    },
    "uk": {
        "currency": "£",
        "cadence": "yr",
        "low": 49_500,
        "high": 69_000,
        "usd_per_unit": 1.27 / 12.0,
        "default_city_mult": 0.95,
        "cities": {"london": 1.20, "cambridge": 1.12, "oxford": 1.10, "manchester": 0.98, "edinburgh": 1.00},
    },
    "usa": {
        "currency": "$",
        "cadence": "yr",
        "low": 102_000,
        "high": 142_000,
        "usd_per_unit": 1.0 / 12.0,
        "default_city_mult": 1.00,
        "cities": {
            "san francisco": 1.25, "san jose": 1.25, "palo alto": 1.25, "mountain view": 1.25,
            "new york city": 1.25, "new york": 1.25, "brooklyn": 1.22,
            "seattle": 1.22, "bellevue": 1.20, "redmond": 1.20,
            "boston": 1.18, "cambridge": 1.18, "los angeles": 1.15, "austin": 1.10, "washington, d.c.": 1.15,
        },
    },
    "canada": {
        "currency": "CA$",
        "cadence": "yr",
        "low": 86_000,
        "high": 122_000,
        "usd_per_unit": 0.73 / 12.0,
        "default_city_mult": 0.95,
        "cities": {"toronto": 1.12, "vancouver": 1.10, "waterloo": 1.08, "montreal": 1.00, "ottawa": 1.02},
    },
    "australia": {
        "currency": "A$",
        "cadence": "yr",
        "low": 96_000,
        "high": 138_000,
        "usd_per_unit": 0.65 / 12.0,
        "default_city_mult": 0.95,
        "cities": {"sydney": 1.14, "melbourne": 1.10, "brisbane": 1.00, "canberra": 1.05},
    },
    "singapore": {
        "currency": "S$",
        "cadence": "yr",
        "low": 74_000,
        "high": 112_000,
        "usd_per_unit": 0.74 / 12.0,
        "default_city_mult": 1.05,
        "cities": {"singapore": 1.08, "marina bay": 1.12, "one-north": 1.10},
    },
    "germany": {
        "currency": "€",
        "cadence": "yr",
        "low": 58_000,
        "high": 82_000,
        "usd_per_unit": 1.09 / 12.0,
        "default_city_mult": 0.96,
        "cities": {"munich": 1.15, "frankfurt": 1.12, "berlin": 1.08, "hamburg": 1.06, "stuttgart": 1.08},
    },
    "netherlands": {
        "currency": "€",
        "cadence": "yr",
        "low": 58_000,
        "high": 84_000,
        "usd_per_unit": 1.09 / 12.0,
        "default_city_mult": 0.96,
        "cities": {"amsterdam": 1.14, "rotterdam": 1.04, "eindhoven": 1.06, "utrecht": 1.05},
    },
    "switzerland": {
        "currency": "CHF ",
        "cadence": "yr",
        "low": 105_000,
        "high": 145_000,
        "usd_per_unit": 1.13 / 12.0,
        "default_city_mult": 1.00,
        "cities": {"zurich": 1.15, "geneva": 1.12, "zug": 1.14, "basel": 1.08},
    },
    "europe": {
        "currency": "€",
        "cadence": "yr",
        "low": 50_000,
        "high": 74_000,
        "usd_per_unit": 1.09 / 12.0,
        "default_city_mult": 0.96,
        "cities": {"paris": 1.14, "dublin": 1.18, "stockholm": 1.12, "copenhagen": 1.14, "oslo": 1.14, "madrid": 0.95, "barcelona": 1.00, "milan": 1.02, "warsaw": 0.85},
    },
    "uae": {
        "currency": "AED ",
        "cadence": "mo",
        "low": 15_000,
        "high": 25_000,
        "usd_per_unit": 1.0 / 3.67,
        "default_city_mult": 0.92,
        "cities": {"dubai": 1.12, "abu dhabi": 1.10, "difc": 1.16, "dubai internet city": 1.14},
    },
    "saudi_arabia": {
        "currency": "SAR ",
        "cadence": "mo",
        "low": 14_000,
        "high": 23_500,
        "usd_per_unit": 1.0 / 3.75,
        "default_city_mult": 0.92,
        "cities": {"riyadh": 1.10, "neom": 1.18, "jeddah": 1.04, "dhahran": 1.06},
    },
    "gcc": {
        "currency": "$",
        "cadence": "mo",
        "low": 3_800,
        "high": 6_400,
        "usd_per_unit": 1.0,
        "default_city_mult": 1.00,
        "cities": {"doha": 1.12, "kuwait city": 1.08, "manama": 1.00, "muscat": 0.96},
    },
    "japan": {
        "currency": "¥",
        "cadence": "yr",
        "low": 6_200_000,
        "high": 9_600_000,
        "usd_per_unit": 1.0 / 150.0 / 12.0,
        "default_city_mult": 0.92,
        "cities": {"tokyo": 1.12, "yokohama": 1.04, "osaka": 1.00},
    },
    "global": {
        "currency": "$",
        "cadence": "yr",
        "low": 82_000,
        "high": 124_000,
        "usd_per_unit": 1.0 / 12.0,
        "default_city_mult": 1.00,
        "cities": {},
    },
}

SENIORITY_SCALE: Dict[str, float] = {
    "intern_entry": 0.60,
    "junior": 0.80,
    "mid": 1.00,
    "senior": 1.35,
    "lead_principal": 1.65,
}


def resolve_seniority_scale(seniority_tier: str, filters: JobFilters, cv_years: Optional[int] = None) -> float:
    """Resolve granular 5-tier seniority multiplier from filters and CV tenure."""
    explicit = (getattr(filters, "seniority", "") or filters.experience or "").strip().lower()
    if explicit and explicit != "all":
        if "intern" in explicit or "entry" in explicit or "fresh" in explicit:
            return SENIORITY_SCALE["intern_entry"]
        if "junior" in explicit:
            return SENIORITY_SCALE["junior"]
        if "mid" in explicit:
            return SENIORITY_SCALE["mid"]
        if "lead" in explicit or "principal" in explicit:
            return SENIORITY_SCALE["lead_principal"]
        if "senior" in explicit:
            return SENIORITY_SCALE["senior"]

    if cv_years is not None:
        if cv_years <= 1:
            return SENIORITY_SCALE["intern_entry"]
        if cv_years == 2:
            return SENIORITY_SCALE["junior"]
        if cv_years <= 5:
            return SENIORITY_SCALE["mid"]
        if cv_years <= 8:
            return SENIORITY_SCALE["senior"]
        return SENIORITY_SCALE["lead_principal"]

    tier_map = {
        "entry": SENIORITY_SCALE["junior"],
        "mid": SENIORITY_SCALE["mid"],
        "senior": SENIORITY_SCALE["senior"],
    }
    return tier_map.get(seniority_tier, 1.00)


def resolve_industry_multiplier(industry: str) -> float:
    low = (industry or "All").strip().lower()
    if any(k in low for k in ("finance", "fintech", "banking", "ai & data", "saas")):
        return 1.12
    if "it & software" in low:
        return 1.08
    if any(k in low for k in ("health", "biotech", "research", "science")):
        return 1.05
    if any(k in low for k in ("education", "non-profit", "nonprofit", "ngo")):
        return 0.82
    return 1.00


def resolve_employment_multiplier(filters: JobFilters) -> float:
    emp = (getattr(filters, "employmentType", "") or filters.employment or "All").strip().lower()
    if "contract" in emp or "freelance" in emp:
        return 1.18
    if "part-time" in emp or "part time" in emp:
        return 0.55
    if "intern" in emp:
        return 0.35
    return 1.00


def _resolve_country_profile(filters: JobFilters) -> Tuple[Dict[str, Any], float]:
    region_low = (filters.region or "").strip().lower()
    country_low = (filters.country or "").strip().lower()
    city_low = (filters.city or "").strip().lower()

    if region_low == "global / anywhere (remote)" or country_low in {"", "worldwide (remote)", "global"}:
        profile = COUNTRY_SALARY_PROFILES["global"]
    elif country_low in {"bangladesh", "bd"}:
        profile = COUNTRY_SALARY_PROFILES["bangladesh"]
    elif country_low == "india":
        profile = COUNTRY_SALARY_PROFILES["india"]
    elif country_low == "pakistan":
        profile = COUNTRY_SALARY_PROFILES["pakistan"]
    elif country_low in {"uk", "united kingdom", "england", "scotland", "wales", "northern ireland"}:
        profile = COUNTRY_SALARY_PROFILES["uk"]
    elif country_low in {"usa", "united states", "united states of america", "us"}:
        profile = COUNTRY_SALARY_PROFILES["usa"]
    elif country_low == "canada":
        profile = COUNTRY_SALARY_PROFILES["canada"]
    elif country_low in {"australia", "new zealand"}:
        profile = COUNTRY_SALARY_PROFILES["australia"]
    elif country_low == "singapore":
        profile = COUNTRY_SALARY_PROFILES["singapore"]
    elif country_low == "germany":
        profile = COUNTRY_SALARY_PROFILES["germany"]
    elif country_low == "netherlands":
        profile = COUNTRY_SALARY_PROFILES["netherlands"]
    elif country_low == "switzerland":
        profile = COUNTRY_SALARY_PROFILES["switzerland"]
    elif country_low in {"uae", "united arab emirates", "dubai", "abu dhabi"}:
        profile = COUNTRY_SALARY_PROFILES["uae"]
    elif country_low in {"saudi arabia", "ksa"}:
        profile = COUNTRY_SALARY_PROFILES["saudi_arabia"]
    elif country_low in {"qatar", "kuwait", "bahrain", "oman"}:
        profile = COUNTRY_SALARY_PROFILES["gcc"]
    elif country_low == "japan":
        profile = COUNTRY_SALARY_PROFILES["japan"]
    elif region_low == "europe" or country_low in {
        "france", "ireland", "sweden", "norway", "denmark", "finland",
        "spain", "italy", "portugal", "poland", "austria", "belgium",
    }:
        profile = COUNTRY_SALARY_PROFILES["europe"]
    else:
        profile = COUNTRY_SALARY_PROFILES["global"]

    city_mult = profile["default_city_mult"]
    if city_low and city_low not in {"all cities", "all"}:
        city_mult = profile["cities"].get(city_low, profile["default_city_mult"])
    elif not city_low or city_low in {"all cities", "all"}:
        # Country-wide average sits modestly above outer-division floor
        city_mult = max(profile["default_city_mult"], 1.00 if profile is not COUNTRY_SALARY_PROFILES["bangladesh"] else 1.00)

    return profile, city_mult


def _round_and_format_salary(low_val: float, high_val: float, profile: Dict[str, Any]) -> Tuple[str, float, float]:
    curr = profile["currency"]
    cadence = profile["cadence"]

    if cadence == "LPA":
        low_r = max(2.5, round(low_val * 2) / 2)
        high_r = max(low_r + 2.0, round(high_val * 2) / 2)
        formatted = f"{curr}{low_r:.1f} – {curr}{high_r:.1f} LPA"
        return formatted, low_r, high_r

    if curr == "¥":
        step = 100_000
    elif cadence == "mo" and curr in {"AED ", "SAR ", "$"}:
        step = 500
    else:
        step = 1_000

    low_r = max(step, int(round(low_val / step) * step))
    high_r = max(low_r + step, int(round(high_val / step) * step))
    formatted = f"{curr}{low_r:,} – {curr}{high_r:,} / {cadence}"
    return formatted, float(low_r), float(high_r)


def parse_target_salary_min_usd_monthly(filters: JobFilters) -> Optional[float]:
    if getattr(filters, "salaryMin", None) is not None and filters.salaryMin > 0:
        return float(filters.salaryMin)
    raw = (filters.salary or "").strip().lower()
    if not raw or "any" in raw:
        return None
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", raw)]
    return nums[0] if nums else None


def estimate_dynamic_salary(
    role: str,
    family: str,
    seniority_tier: str,
    filters: JobFilters,
    skill_overlap_ratio: float = 0.0,
    cv_years: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Calculate a role-specific, geography-calibrated, seniority- & skill-adjusted salary band.
    Returns formatted string + USD monthly equivalents for target salary filtering.
    """
    role_mult = ROLE_COMPENSATION_MULTIPLIERS.get(role)
    if role_mult is None:
        family_defaults = {
            "Data & AI": 1.15,
            "Cloud, DevOps & Security": 1.14,
            "Software Development": 1.06,
            "Finance & Banking": 1.02,
            "Core Engineering": 1.00,
            "Business & Operations": 0.88,
            "Design": 0.85,
            "Marketing & Sales": 0.80,
            "Health & Life Sciences": 0.88,
            "Research, Media, Legal & Education": 0.78,
        }
        role_mult = family_defaults.get(family, 0.95)

    profile, city_mult = _resolve_country_profile(filters)
    sen_mult = resolve_seniority_scale(seniority_tier, filters, cv_years=cv_years)
    ind_mult = resolve_industry_multiplier(filters.industry)
    emp_mult = resolve_employment_multiplier(filters)

    # Upper-bound skill-fit bonus (+3% to +8% when candidate matches core skills)
    clamped_overlap = max(0.0, min(1.0, float(skill_overlap_ratio)))
    skill_upper_bonus = 1.03 + (0.05 * clamped_overlap) if clamped_overlap > 0 else 1.00

    combined_base = role_mult * city_mult * sen_mult * ind_mult * emp_mult
    raw_low = profile["low"] * combined_base
    raw_high = profile["high"] * combined_base * skill_upper_bonus

    formatted, low_num, high_num = _round_and_format_salary(raw_low, raw_high, profile)
    usd_low_monthly = low_num * profile["usd_per_unit"]
    usd_high_monthly = high_num * profile["usd_per_unit"]

    target_min = parse_target_salary_min_usd_monthly(filters)
    matches_target = True
    filter_note = ""
    if target_min is not None and usd_high_monthly < target_min:
        matches_target = False
        filter_note = f"Estimated upper band (~${int(round(usd_high_monthly)):,}/mo eq.) is below target ${int(target_min):,}/mo"

    return {
        "salaryRange": formatted,
        "monthlyUsdLow": round(usd_low_monthly, 2),
        "monthlyUsdHigh": round(usd_high_monthly, 2),
        "matchesTargetSalary": matches_target,
        "salaryFilterNote": filter_note,
        "roleMultiplier": role_mult,
    }
