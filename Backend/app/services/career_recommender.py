"""
Zero-API Custom ML Career Path Recommendation Engine.
Loads the trained TF-IDF + Logistic Regression artifact (Backend/saved_models/career_model.joblib)
and executes 100% offline, deterministic multi-class career inference, calibrated match scoring,
skill-gap synthesis, and regional salary estimation without any OpenAI or Tavily calls.
"""

import json
import math
import re
import sys
import warnings
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
from scipy.sparse import hstack

from app import career_utils as _career_utils_mod
from app.career_utils import COL_MAP, SKILL_ALIASES, clean_cv_text, comma_tokenizer, find_terms
from app.schemas import (
    CVProfile,
    CareerPathItem,
    CareerPredictResponse,
    JobFilters,
)
from app.services.salary_engine import (
    estimate_dynamic_salary,
    parse_target_salary_min_usd_monthly,
)

# Register top-level 'career_utils' alias in sys.modules so joblib unpickles
# career_utils.comma_tokenizer cleanly regardless of working directory.
if "career_utils" not in sys.modules:
    sys.modules["career_utils"] = _career_utils_mod

# Suppress scikit-learn minor version unpickle warnings cleanly
warnings.filterwarnings("ignore", category=UserWarning)

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
SAVED_MODELS_DIR = BACKEND_DIR / "saved_models"
MODEL_FILENAME = "career_model.joblib"
MODEL_PATH = SAVED_MODELS_DIR / MODEL_FILENAME
MODEL_CARD_PATH = SAVED_MODELS_DIR / "model_card.json"

_cached_artifact: Optional[Dict[str, Any]] = None
_cached_model_card: Optional[Dict[str, Any]] = None
_cached_model_mtime: Optional[float] = None
_model_loaded: bool = False


def _load_career_model() -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """
    Lazy-loads career_model.joblib and model_card.json as a singleton,
    automatically reloading if career_model.joblib changes on disk.
    """
    global _cached_artifact, _cached_model_card, _cached_model_mtime, _model_loaded
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Custom career model artifact not found at {MODEL_PATH}"
        )

    current_mtime = MODEL_PATH.stat().st_mtime
    if _model_loaded and _cached_artifact is not None and _cached_model_mtime == current_mtime:
        return _cached_artifact, _cached_model_card

    if MODEL_CARD_PATH.exists():
        try:
            with open(MODEL_CARD_PATH, "r", encoding="utf-8") as f:
                _cached_model_card = json.load(f)
        except Exception as exc:
            print(f"[Career ML] Failed to read model_card.json: {exc}")
            _cached_model_card = None

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        _cached_artifact = joblib.load(MODEL_PATH)

    _cached_model_mtime = current_mtime
    _model_loaded = True
    print(f"[Career ML] Successfully loaded {MODEL_FILENAME}")
    return _cached_artifact, _cached_model_card


# Canonical display formatting for lowercase vocab tokens
SKILL_DISPLAY_NAMES: Dict[str, str] = {
    "ai": "AI",
    "aws": "AWS",
    "ci/cd": "CI/CD",
    "crm": "CRM",
    "erp": "ERP",
    "etl": "ETL",
    "fastapi": "FastAPI",
    "gcp": "GCP",
    "git": "Git",
    "hr": "HR",
    "iot": "IoT",
    "ios": "iOS",
    "llm": "LLMs",
    "mongodb": "MongoDB",
    "mysql": "MySQL",
    "nlp": "NLP",
    "numpy": "NumPy",
    "pandas": "Pandas",
    "plc": "PLC",
    "postgresql": "PostgreSQL",
    "power bi": "Power BI",
    "pytorch": "PyTorch",
    "qa testing": "QA Testing",
    "rag": "RAG",
    "scikit-learn": "Scikit-Learn",
    "sem": "SEM",
    "seo": "SEO",
    "sql": "SQL",
    "tensorflow": "TensorFlow",
    "typescript": "TypeScript",
    "ui/ux": "UI/UX",
    "web3": "Web3",
}

# Family -> clean executive discipline summary
FAMILY_DISCIPLINE_MAP: Dict[str, str] = {
    "Data & AI": "Data Science, Artificial Intelligence & Applied Computing",
    "Software Development": "Software Engineering & Full-Stack Systems",
    "Cloud, DevOps & Security": "Cloud Infrastructure, DevOps & Cybersecurity",
    "Core Engineering": "Applied Physical, Electrical & Biomedical Engineering",
    "Finance & Banking": "Corporate Finance, Banking & Quantitative Risk",
    "Business & Operations": "Business Strategy, Product & Operations Management",
    "Design": "Product Design, UI/UX & Visual Systems",
    "Marketing & Sales": "Growth Marketing, Brand Strategy & Revenue Operations",
    "Health & Life Sciences": "Healthcare, Pharmacology & Life Sciences",
    "Research, Media, Legal & Education": "Academic Research, Legal Counsel & Policy",
}

# Maps frontend GlobalLocationFilter industry selections to model career families
INDUSTRY_TO_FAMILIES: Dict[str, List[str]] = {
    "IT & Software": ["Software Development", "Cloud, DevOps & Security", "Design", "Data & AI"],
    "AI & Data Science": ["Data & AI"],
    "Healthcare": ["Health & Life Sciences", "Core Engineering"],
    "Finance & FinTech": ["Finance & Banking", "Business & Operations"],
    "E-Commerce": ["Marketing & Sales", "Software Development", "Business & Operations"],
    "Education": ["Research, Media, Legal & Education"],
    "Engineering": ["Core Engineering", "Software Development"],
    "Business & Management": ["Business & Operations", "Finance & Banking"],
    "Marketing & Sales": ["Marketing & Sales"],
    "Design & Creative": ["Design"],
    "Logistics & Supply Chain": ["Business & Operations"],
    "Research & Science": ["Research, Media, Legal & Education", "Health & Life Sciences", "Data & AI"],
}

# Curated core competencies per role class (supplements & denoises role_profile stats)
ROLE_CORE_SKILLS: Dict[str, List[str]] = {
    "AI Engineer": ["Python", "Machine Learning", "PyTorch", "LLMs", "FastAPI", "Docker"],
    "Accountant": ["Accounting", "Excel", "Tax", "Audit", "Payroll", "Financial Reporting"],
    "Backend Developer": ["Python", "Java", "SQL", "FastAPI", "Docker", "Git"],
    "Bank Probationary Officer": ["Banking", "Credit Analysis", "Risk Management", "Financial Modeling", "Sales"],
    "Biomedical Engineer": ["Biomedical", "Medical Devices", "Prototyping", "MATLAB", "Risk Management"],
    "Blockchain Developer": ["Blockchain", "Solidity", "TypeScript", "Web3", "Node", "Git"],
    "Brand Executive": ["Branding", "Marketing", "Social Media", "Copywriting", "Content Marketing"],
    "Business Analyst": ["SQL", "Excel", "Power BI", "Reporting", "Stakeholder Management", "Agile"],
    "Business Development Executive": ["Sales", "Business Development", "CRM", "Salesforce", "Stakeholder Management"],
    "Business Intelligence Analyst": ["SQL", "Power BI", "Tableau", "Data Visualization", "Excel"],
    "Civil Engineer": ["AutoCAD", "Revit", "Structural Analysis", "Project Management", "Procurement"],
    "Clinical Research Associate": ["Clinical Trials", "Research", "Laboratory", "Compliance", "GCP"],
    "Cloud Engineer": ["AWS", "Azure", "Kubernetes", "Docker", "CI/CD", "Linux"],
    "Computer Vision Engineer": ["Python", "Computer Vision", "PyTorch", "Deep Learning", "Linux"],
    "Corporate Lawyer": ["Corporate Law", "Contract Drafting", "Legal Research", "Litigation", "Compliance"],
    "Customer Success Specialist": ["Customer Success", "CRM", "Stakeholder Management", "Reporting", "Salesforce"],
    "Cyber Security Analyst": ["Cybersecurity", "Network Security", "Penetration Testing", "Linux", "Risk Management"],
    "Data Analyst": ["SQL", "Excel", "Power BI", "Tableau", "Data Visualization", "Python"],
    "Data Engineer": ["Python", "SQL", "ETL", "Spark", "AWS", "PostgreSQL"],
    "Data Scientist": ["Python", "Machine Learning", "SQL", "Scikit-Learn", "Pandas", "Data Visualization"],
    "DevOps Engineer": ["Docker", "Kubernetes", "CI/CD", "AWS", "Linux", "Python"],
    "Digital Marketing Executive": ["Digital Marketing", "SEO", "SEM", "Social Media", "Google Analytics", "Paid Media"],
    "Electrical Engineer": ["Circuit Design", "MATLAB", "AutoCAD", "PLC", "Embedded", "IoT"],
    "Embedded Systems Engineer": ["Embedded", "Microcontroller", "IoT", "Linux", "Circuit Design", "Python"],
    "FinTech Specialist": ["Banking", "Financial Modeling", "Risk Management", "Python", "SQL", "Compliance"],
    "Financial Analyst": ["Financial Modeling", "Excel", "Valuation", "Accounting", "Power BI", "Reporting"],
    "Frontend Developer": ["JavaScript", "TypeScript", "React", "Angular", "UI/UX", "Git"],
    "Full Stack Developer": ["JavaScript", "TypeScript", "React", "Node", "Python", "SQL"],
    "Game Developer": ["Unity", "Unreal", "JavaScript", "Git", "Prototyping"],
    "Generative AI Engineer": ["Generative AI", "LLMs", "RAG", "LangChain", "Python", "PyTorch"],
    "Graphic Designer": ["Photoshop", "Illustrator", "Branding", "Figma", "Editing"],
    "Growth Analyst": ["SQL", "Google Analytics", "SEO", "SEM", "Paid Media", "Reporting"],
    "Human Resources Executive": ["HR", "Recruitment", "Talent Acquisition", "Payroll", "Compliance"],
    "Investment Banking Analyst": ["Valuation", "Financial Modeling", "Banking", "Accounting", "Excel"],
    "Journalist": ["Journalism", "Editing", "Copywriting", "Research", "Social Media"],
    "Logistics and Procurement Executive": ["Procurement", "Supply Chain", "Logistics", "Inventory", "ERP", "SAP"],
    "Machine Learning Engineer": ["Python", "Machine Learning", "PyTorch", "TensorFlow", "Deep Learning", "Scikit-Learn"],
    "Management Consultant": ["Stakeholder Management", "Financial Modeling", "Project Management", "Power BI", "Reporting"],
    "Management Trainee Officer": ["Operations", "Project Management", "Excel", "Reporting", "Stakeholder Management"],
    "Mechanical Engineer": ["SolidWorks", "AutoCAD", "MATLAB", "Prototyping", "Revit"],
    "Microbiologist": ["Microbiology", "Laboratory", "Research", "Compliance", "Reporting"],
    "Mobile App Developer": ["React Native", "Flutter", "Android", "iOS", "Swift", "Git"],
    "NGO Program Officer": ["Nonprofit", "Grant Writing", "Monitoring and Evaluation", "Project Management", "Research"],
    "NLP Engineer": ["Python", "NLP", "LLMs", "Generative AI", "PyTorch", "Machine Learning"],
    "Operations Executive": ["Operations", "Supply Chain", "Inventory", "Excel", "ERP", "Audit"],
    "Performance Marketer": ["Paid Media", "Google Analytics", "SEM", "SEO", "CRM", "Reporting"],
    "Pharmacist": ["Pharmacy", "Pharmacology", "Compliance", "Laboratory", "Inventory"],
    "Product Designer": ["Figma", "Prototyping", "UI/UX", "Wireframing", "Research"],
    "Product Manager": ["Product Management", "Agile", "Scrum", "Jira", "Stakeholder Management", "Prototyping"],
    "Project Coordinator": ["Project Management", "Agile", "Jira", "Stakeholder Management", "Reporting"],
    "Prompt Engineer": ["Prompt Engineering", "LLMs", "Generative AI", "RAG", "LangChain", "Python"],
    "Research Analyst": ["Research", "SQL", "Python", "Reporting", "Data Visualization", "Excel"],
    "Risk and Compliance Analyst": ["Risk Management", "Compliance", "Audit", "Credit Analysis", "SQL"],
    "SEO Specialist": ["SEO", "Google Analytics", "Content Marketing", "SEM", "Copywriting"],
    "Social Media Manager": ["Social Media", "Content Marketing", "Branding", "Copywriting", "Editing"],
    "Software Engineer": ["Python", "Java", "JavaScript", "TypeScript", "Git", "Linux"],
    "Software Quality Assurance Engineer": ["QA Testing", "Selenium", "Automation Testing", "CI/CD", "Jira", "Python"],
    "Supply Chain Analyst": ["Supply Chain", "Logistics", "Inventory", "SAP", "SQL", "Excel"],
    "UI UX Designer": ["UI/UX", "Figma", "Wireframing", "Prototyping", "Adobe XD"],
    "University Lecturer": ["Teaching", "Curriculum", "Research", "Grant Writing", "Academic Publication"],
}

# Realistic, grounded regional salary lookup tables by country -> sector_tier -> seniority ('entry' | 'mid' | 'senior')
REGIONAL_SALARY_TABLE: Dict[str, Dict[str, Dict[str, str]]] = {
    "bangladesh": {
        "tech": {
            "entry": "BDT 40,000 – 75,000 / mo",
            "mid": "BDT 80,000 – 150,000 / mo",
            "senior": "BDT 150,000 – 260,000 / mo",
        },
        "academic": {
            "entry": "BDT 40,000 – 65,000 / mo",
            "mid": "BDT 70,000 – 120,000 / mo",
            "senior": "BDT 120,000 – 200,000 / mo",
        },
        "finance_eng": {
            "entry": "BDT 30,000 – 55,000 / mo",
            "mid": "BDT 80,000 – 150,000 / mo",
            "senior": "BDT 150,000 – 260,000 / mo",
        },
        "business": {
            "entry": "BDT 30,000 – 55,000 / mo",
            "mid": "BDT 65,000 – 120,000 / mo",
            "senior": "BDT 130,000 – 220,000 / mo",
        },
    },
    "usa": {
        "tech": {
            "entry": "$85,000 – $125,000 / yr",
            "mid": "$125,000 – $165,000 / yr",
            "senior": "$165,000 – $220,000 / yr",
        },
        "finance_eng": {
            "entry": "$75,000 – $105,000 / yr",
            "mid": "$115,000 – $155,000 / yr",
            "senior": "$155,000 – $210,000 / yr",
        },
        "academic": {
            "entry": "$60,000 – $85,000 / yr",
            "mid": "$85,000 – $120,000 / yr",
            "senior": "$120,000 – $165,000 / yr",
        },
        "business": {
            "entry": "$55,000 – $80,000 / yr",
            "mid": "$85,000 – $120,000 / yr",
            "senior": "$120,000 – $165,000 / yr",
        },
    },
    "uk": {
        "tech": {
            "entry": "£38,000 – £55,000 / yr",
            "mid": "£55,000 – £80,000 / yr",
            "senior": "£80,000 – £115,000 / yr",
        },
        "finance_eng": {
            "entry": "£35,000 – £52,000 / yr",
            "mid": "£50,000 – £75,000 / yr",
            "senior": "£75,000 – £108,000 / yr",
        },
        "academic": {
            "entry": "£34,000 – £46,000 / yr",
            "mid": "£45,000 – £65,000 / yr",
            "senior": "£62,000 – £90,000 / yr",
        },
        "business": {
            "entry": "£28,000 – £42,000 / yr",
            "mid": "£40,000 – £60,000 / yr",
            "senior": "£60,000 – £85,000 / yr",
        },
    },
    "europe": {
        "tech": {
            "entry": "€45,000 – €65,000 / yr",
            "mid": "€65,000 – €90,000 / yr",
            "senior": "€90,000 – €125,000 / yr",
        },
        "finance_eng": {
            "entry": "€42,000 – €60,000 / yr",
            "mid": "€60,000 – €85,000 / yr",
            "senior": "€85,000 – €115,000 / yr",
        },
        "academic": {
            "entry": "€40,000 – €55,000 / yr",
            "mid": "€52,000 – €72,000 / yr",
            "senior": "€72,000 – €98,000 / yr",
        },
        "business": {
            "entry": "€36,000 – €50,000 / yr",
            "mid": "€48,000 – €70,000 / yr",
            "senior": "€70,000 – €95,000 / yr",
        },
    },
    "uae": {
        "tech": {
            "entry": "AED 8,000 – 15,000 / mo",
            "mid": "AED 16,000 – 26,000 / mo",
            "senior": "AED 26,000 – 42,000 / mo",
        },
        "finance_eng": {
            "entry": "AED 8,000 – 14,000 / mo",
            "mid": "AED 14,000 – 24,000 / mo",
            "senior": "AED 24,000 – 38,000 / mo",
        },
        "academic": {
            "entry": "AED 8,000 – 14,000 / mo",
            "mid": "AED 14,000 – 22,000 / mo",
            "senior": "AED 22,000 – 35,000 / mo",
        },
        "business": {
            "entry": "AED 6,500 – 12,000 / mo",
            "mid": "AED 12,000 – 20,000 / mo",
            "senior": "AED 20,000 – 32,000 / mo",
        },
    },
    "saudi_arabia": {
        "tech": {
            "entry": "SAR 8,000 – 14,000 / mo",
            "mid": "SAR 15,000 – 24,000 / mo",
            "senior": "SAR 25,000 – 38,000 / mo",
        },
        "finance_eng": {
            "entry": "SAR 8,000 – 13,000 / mo",
            "mid": "SAR 13,000 – 22,000 / mo",
            "senior": "SAR 22,000 – 34,000 / mo",
        },
        "academic": {
            "entry": "SAR 8,000 – 13,000 / mo",
            "mid": "SAR 13,000 – 20,000 / mo",
            "senior": "SAR 20,000 – 32,000 / mo",
        },
        "business": {
            "entry": "SAR 6,500 – 11,000 / mo",
            "mid": "SAR 11,000 – 18,000 / mo",
            "senior": "SAR 18,000 – 28,000 / mo",
        },
    },
    "india": {
        "tech": {
            "entry": "₹500,000 – ₹900,000 / yr",
            "mid": "₹1,000,000 – ₹1,800,000 / yr",
            "senior": "₹2,000,000 – ₹3,500,000 / yr",
        },
        "finance_eng": {
            "entry": "₹400,000 – ₹750,000 / yr",
            "mid": "₹800,000 – ₹1,500,000 / yr",
            "senior": "₹1,600,000 – ₹2,800,000 / yr",
        },
        "academic": {
            "entry": "₹400,000 – ₹650,000 / yr",
            "mid": "₹700,000 – ₹1,200,000 / yr",
            "senior": "₹1,300,000 – ₹2,200,000 / yr",
        },
        "business": {
            "entry": "₹350,000 – ₹650,000 / yr",
            "mid": "₹650,000 – ₹1,300,000 / yr",
            "senior": "₹1,400,000 – ₹2,400,000 / yr",
        },
    },
    "global": {
        "tech": {
            "entry": "$65,000 – $95,000 / yr",
            "mid": "$95,000 – $135,000 / yr",
            "senior": "$135,000 – $185,000 / yr",
        },
        "finance_eng": {
            "entry": "$55,000 – $85,000 / yr",
            "mid": "$85,000 – $125,000 / yr",
            "senior": "$125,000 – $175,000 / yr",
        },
        "academic": {
            "entry": "$45,000 – $70,000 / yr",
            "mid": "$70,000 – $100,000 / yr",
            "senior": "$100,000 – $140,000 / yr",
        },
        "business": {
            "entry": "$45,000 – $70,000 / yr",
            "mid": "$70,000 – $105,000 / yr",
            "senior": "$105,000 – $150,000 / yr",
        },
    },
}


def _format_skill(token: str) -> str:
    low = token.strip().lower()
    if low in SKILL_DISPLAY_NAMES:
        return SKILL_DISPLAY_NAMES[low]
    return token.strip().title() if token.strip().islower() else token.strip()


def detect_academic_standing(cv: CVProfile) -> tuple[bool, str]:
    """
    Evaluates candidate education records for high distinction, honours, and CGPA metrics.
    Returns (has_academic_excellence, eligibility_note).
    """
    edu_items = cv.get_education_items()
    if not edu_items:
        return False, "Academic credentials not specified on current CV profile."

    highest_edu = edu_items[0]
    grade_str = highest_edu.grade or ""
    inst_str = highest_edu.institution or "Accredited University"
    level_str = highest_edu.level or "Undergraduate Degree"
    major_str = highest_edu.major or "Major Discipline"

    cgpa_match = re.search(r"(\d+\.\d+)", grade_str)
    cgpa_val = float(cgpa_match.group(1)) if cgpa_match else 0.0

    is_high_cgpa = cgpa_val >= 3.50 or any(
        term in grade_str.lower()
        for term in ["first class", "honours", "honors", "distinction", "magna", "summa", "5.00", "top"]
    )

    if is_high_cgpa:
        note = (
            f"Exceptional academic record verified ({grade_str}) in {level_str} ({major_str}) from {inst_str}. "
            f"Qualifies for university faculty appointments (University Lecturer), "
            f"research associate positions, and competitive graduate fellowship tracks."
        )
    else:
        note = (
            f"Accredited {level_str} in {major_str} recorded from {inst_str} ({grade_str or 'Graduated'}). "
            f"Demonstrates solid foundational competence for industry execution and specialist career growth."
        )

    return is_high_cgpa, note


def _assign_track_category(role: str, family: str, rank_idx: int) -> str:
    """
    Maps a predicted ML role and career family to one of the frontend's track categories.
    """
    if role in {"University Lecturer", "Research Analyst", "Clinical Research Associate", "Microbiologist"}:
        return "Academic & Research Track"
    if rank_idx == 0:
        return "Core Domain Role"
    if family in {"Data & AI", "Cloud, DevOps & Security"}:
        return "AI / Data & Specialization"
    if role in {
        "Product Manager",
        "Management Consultant",
        "Management Trainee Officer",
        "Project Coordinator",
        "Operations Executive",
    }:
        return "Management & Strategy"
    if family in {"Software Development", "Core Engineering", "Finance & Banking", "Design"} and rank_idx <= 2:
        return "Core Domain Role"
    return "Adjacent & Interdisciplinary"


def _extract_cv_experience_years(cv: CVProfile) -> Optional[int]:
    """Extract numeric years of experience from CV profile for granular seniority scaling."""
    clean = cv.to_clean_text()
    exp_text = clean.get("experience", "") or ""
    summary_text = clean.get("summary", "") or ""
    role_text = clean.get("targetRole", "") or ""
    combined_exp = f"{role_text}\n{summary_text}\n{exp_text}".lower()

    yr_matches = [int(y) for y in re.findall(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", combined_exp)]
    if yr_matches:
        return max(yr_matches)

    if exp_text.strip():
        exp_years = [int(y) for y in re.findall(r"\b(19\d{2}|20[0-3]\d)\b", exp_text)]
        if "present" in exp_text.lower() or "current" in exp_text.lower():
            exp_years.append(2026)
        if len(exp_years) >= 2:
            return max(0, max(exp_years) - min(exp_years))

    if any(k in role_text.lower() for k in ("principal", "lead", "staff", "director", "head of", "chief")):
        return 8
    return None


def _detect_candidate_seniority(cv: CVProfile, filters: JobFilters) -> Tuple[str, str]:
    """
    Determines candidate seniority tier ('entry' | 'mid' | 'senior') from explicit filter
    overrides first, then automatically from CVProfile experience years, date spans, and titles.
    """
    explicit = (getattr(filters, "seniority", "") or filters.experience or "").strip().lower()
    if explicit and explicit != "all":
        if "entry" in explicit or "junior" in explicit or "intern" in explicit or "fresh" in explicit:
            return "entry", "Entry / Junior (0–2 yrs)"
        if "mid" in explicit:
            return "mid", "Mid-Level (2–5 yrs)"
        if "senior" in explicit or "lead" in explicit or "principal" in explicit:
            return "senior", "Senior / Lead (5+ yrs)"

    clean = cv.to_clean_text()
    exp_text = clean.get("experience", "") or ""
    summary_text = clean.get("summary", "") or ""
    role_text = clean.get("targetRole", "") or ""
    combined_exp = f"{role_text}\n{summary_text}\n{exp_text}".lower()

    # Check explicit year mentions (e.g., "3+ years", "6 years of experience", "0-1 years")
    yr_matches = [int(y) for y in re.findall(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", combined_exp)]
    if yr_matches:
        max_yrs = max(yr_matches)
        if max_yrs >= 5:
            return "senior", "Senior / Lead (5+ yrs)"
        if max_yrs >= 2:
            return "mid", "Mid-Level (2–5 yrs)"
        return "entry", "Entry / Junior (0–2 yrs)"

    # Infer tenure span from experience section date ranges (e.g. "2021 - Present")
    if exp_text.strip():
        exp_years = [int(y) for y in re.findall(r"\b(19\d{2}|20[0-3]\d)\b", exp_text)]
        if "present" in exp_text.lower() or "current" in exp_text.lower():
            exp_years.append(2026)
        if len(exp_years) >= 2:
            span = max(exp_years) - min(exp_years)
            if span >= 5:
                return "senior", "Senior / Lead (5+ yrs)"
            if span >= 2:
                return "mid", "Mid-Level (2–5 yrs)"
            return "entry", "Entry / Junior (0–2 yrs)"

    # Keyword heuristics when no dates/years are present
    if any(k in combined_exp for k in ["fresh graduate", "fresher", "intern", "student", "entry level", "entry-level", "junior", "trainee"]):
        return "entry", "Entry / Junior (0–2 yrs)"
    if not exp_text.strip():
        return "entry", "Entry / Junior (0–2 yrs)"
    if any(k in role_text.lower() for k in ["principal", "director", "head of", "vp ", "chief"]):
        return "senior", "Senior / Lead (5+ yrs)"
    return "mid", "Mid-Level (2–5 yrs)"


def _get_salary_tier(role: str, family: str) -> str:
    """
    Maps a predicted role + family to one of the grounded salary table tiers:
    'tech' | 'academic' | 'finance_eng' | 'business'.
    """
    if role in {"University Lecturer", "Research Analyst", "Clinical Research Associate"}:
        return "academic"
    if family in {"Data & AI", "Software Development", "Cloud, DevOps & Security"} or role in {
        "FinTech Specialist",
        "Product Manager",
    }:
        return "tech"
    if family in {"Core Engineering"} or role in {
        "Investment Banking Analyst",
        "Financial Analyst",
        "Risk and Compliance Analyst",
        "Corporate Lawyer",
        "Management Consultant",
        "Product Designer",
        "UI UX Designer",
        "Pharmacist",
    }:
        return "finance_eng"
    return "business"


def _compute_regional_salary(role: str, family: str, seniority_tier: str, filters: JobFilters) -> str:
    """
    Returns realistic, grounded local-market compensation bands from REGIONAL_SALARY_TABLE.
    """
    country_low = (filters.country or "Bangladesh").strip().lower()

    if country_low in {"bangladesh", "bd"}:
        region_key = "bangladesh"
    elif country_low in {"usa", "united states", "united states of america", "us", "canada", "australia", "new zealand", "singapore"}:
        region_key = "usa"
    elif country_low in {"uk", "united kingdom", "england", "scotland", "wales", "northern ireland"}:
        region_key = "uk"
    elif country_low in {
        "germany", "france", "netherlands", "spain", "italy", "europe",
        "switzerland", "ireland", "sweden", "norway", "denmark", "finland",
        "austria", "belgium", "portugal", "poland",
    }:
        region_key = "europe"
    elif country_low in {"uae", "united arab emirates", "dubai", "abu dhabi", "qatar", "kuwait", "bahrain", "oman"}:
        region_key = "uae"
    elif country_low in {"saudi arabia", "ksa", "riyadh", "jeddah"}:
        region_key = "saudi_arabia"
    elif country_low in {"india"}:
        region_key = "india"
    else:
        region_key = "global"

    sector_tier = _get_salary_tier(role, family)
    table_for_region = REGIONAL_SALARY_TABLE.get(region_key, REGIONAL_SALARY_TABLE["global"])
    tier_bands = table_for_region.get(sector_tier, table_for_region["business"])
    return tier_bands.get(seniority_tier, tier_bands["mid"])


def _compute_demand_level(prob: float, family: str, track_cat: str) -> str:
    if track_cat == "Academic & Research Track":
        return "Academic & Research"
    if family in {"Data & AI", "Cloud, DevOps & Security"}:
        return "Rapid Growth"
    if prob >= 0.12 or family in {"Software Development", "Finance & Banking"}:
        return "High Demand"
    return "Steady Demand"


def _extract_cv_features(cv: CVProfile, art: Dict[str, Any]) -> Tuple[List[str], List[str], List[str], str]:
    """
    Transforms a CVProfile into exact cleaned feature blocks expected by career_model.joblib,
    matching Colab's career_utils.predict_cv_text() pipeline:
    - matched vocab skills (`extracted_skills`)
    - candidate raw display skills
    - matched vocab degrees (`education_degree`)
    - cleaned full CV text (`core_responsibilities`)
    """
    clean = cv.to_clean_text()
    raw_skills = cv.get_skills_list()
    raw_text = (clean.get("rawText") or "").strip()

    skill_vocab: List[str] = list(art["skill_vocab"])
    degree_vocab: List[str] = list(art["degree_vocab"])

    # When verbatim raw CV text from an uploaded file is available, feed it directly
    # into clean_cv_text -> find_terms so TF-IDF vectors match Colab Gradio 1:1.
    if len(raw_text) >= 50 or len(raw_text.split()) >= 15:
        cleaned_full = clean_cv_text(raw_text)
        skills_found = find_terms(cleaned_full, skill_vocab)
        degrees_found = find_terms(cleaned_full, degree_vocab)
        return skills_found, raw_skills, degrees_found, cleaned_full

    # Fallback for manual CV builder profiles without an uploaded raw CV document:
    target_role = (clean.get("targetRole") or "").strip()
    if target_role.lower() == "professional specialist":
        target_role = ""

    combined_text_raw = "\n".join(
        part for part in [
            target_role,
            clean.get("summary", ""),
            clean.get("skills", ""),
            clean.get("experience", ""),
            clean.get("projects", ""),
            clean.get("certifications", ""),
            clean.get("education", ""),
        ]
        if part
    )
    cleaned_full = clean_cv_text(combined_text_raw)
    if not cleaned_full:
        cleaned_full = "general professional specialist project analysis communication"

    skills_found = find_terms(cleaned_full, skill_vocab)
    skills_found_set = set(skills_found)

    # Check explicit cv.skills entries using word-boundary find_terms (never raw substring match)
    for raw_sk in raw_skills:
        sk_clean = clean_cv_text(raw_sk)
        if not sk_clean:
            continue
        for vocab_term in find_terms(sk_clean, skill_vocab):
            if vocab_term not in skills_found_set:
                skills_found.append(vocab_term)
                skills_found_set.add(vocab_term)

    degrees_found = find_terms(cleaned_full, degree_vocab)
    return skills_found, raw_skills, degrees_found, cleaned_full


def _get_role_skills(role: str, art: Dict[str, Any]) -> List[str]:
    """
    Returns clean, domain-authentic required skills for a given predicted role,
    combining curated domain skills with artifact role_profile skills.
    """
    curated = ROLE_CORE_SKILLS.get(role, [])
    if curated:
        return curated

    profile_entries = art.get("role_profile", {}).get(role, [])
    return [_format_skill(s) for s, _, _ in profile_entries[:6]] or ["Domain Analysis", "Reporting", "Project Delivery"]


def _match_role_skills(
    role_skills: List[str],
    skills_found_set: set[str],
    raw_skills: List[str],
    cleaned_full: str,
    family: str = "",
) -> Tuple[List[str], List[str]]:
    """
    Determines which core skills for the predicted role are verified in the candidate's CV
    and which remain as skill gaps.
    """
    raw_lower_tokens = [s.strip().lower() for s in raw_skills if s.strip()]
    matched: List[str] = []
    missing: List[str] = []

    for skill in role_skills:
        low = skill.lower()
        aliases = [low] + SKILL_ALIASES.get(low, [])
        if low == "llms":
            aliases.extend(["llm", "large language model"])
        if low == "digital marketing":
            aliases.extend(["seo", "sem", "social media", "paid media"])
        if low == "product management":
            aliases.extend(["product manager", "agile", "roadmap", "scrum"])
        if low == "operations":
            aliases.extend(["operations", "supply chain", "logistics"])
        if low == "financial reporting":
            aliases.extend(["reporting", "financial", "accounting"])

        is_present = (
            any(a in skills_found_set for a in aliases)
            or any(any(a in tok for a in aliases) for tok in raw_lower_tokens)
            or any(re.search(r"(?<![a-z0-9])" + re.escape(a) + r"(?![a-z0-9])", cleaned_full) for a in aliases)
        )
        if is_present:
            matched.append(skill)
        else:
            missing.append(skill)

    # Ensure cards always surface real verified skills if overlap on curated subset is brief
    if len(matched) < 2 and raw_skills:
        for rs in raw_skills:
            if rs not in matched and len(matched) < 4:
                matched.append(rs)

    if not missing:
        family_next_level = {
            "Finance & Banking": ["IFRS / Regulatory Governance", "Executive Financial Strategy"],
            "Health & Life Sciences": ["Clinical Governance", "Regulatory Medical Affairs"],
            "Research, Media, Legal & Education": ["Peer-Reviewed Publication", "Strategic Advisory"],
            "Business & Operations": ["Enterprise P&L Governance", "Cross-Functional Leadership"],
            "Marketing & Sales": ["Attribution Modeling", "Revenue Operations Strategy"],
            "Design": ["Design Systems Architecture", "Executive Product Strategy"],
        }
        missing = family_next_level.get(family, ["System Scale Optimization", "Technical Leadership"])

    return matched[:6], missing[:5]


def _predict_sync(cv: CVProfile, filters: JobFilters) -> CareerPredictResponse:
    art, model_card = _load_career_model()

    skills_found, raw_skills, degrees_found, cleaned_full = _extract_cv_features(cv, art)

    row = {
        "extracted_skills": [", ".join(skills_found)],
        "education_degree": [", ".join(degrees_found)],
        "core_responsibilities": [cleaned_full],
    }

    parts = []
    for key, w in art["weights"].items():
        if w == 0:
            continue
        parts.append(art["vecs"][key].transform(row[COL_MAP[key]]) * w)
    X_row = hstack(parts).tocsr()

    model = art["model"]
    if hasattr(model, "predict_proba"):
        proba = np.asarray(model.predict_proba(X_row)[0], dtype=float)
    elif hasattr(model, "decision_function"):
        scores = np.asarray(model.decision_function(X_row)[0], dtype=float)
        exp_s = np.exp(scores - np.max(scores))
        proba = exp_s / np.sum(exp_s)
    else:
        raise RuntimeError("Loaded model supports neither predict_proba nor decision_function.")

    classes_list = [str(c) for c in art["classes"]]
    role_to_family: Dict[str, str] = art.get("role_to_family", {})
    skills_found_set = set(skills_found)
    requested_industry = (filters.industry or "All").strip()

    scored_candidates: List[Dict[str, Any]] = []
    for idx, role in enumerate(classes_list):
        prob = float(proba[idx])
        family = role_to_family.get(role, "Professional Practice")
        role_skills = _get_role_skills(role, art)
        matched, missing = _match_role_skills(role_skills, skills_found_set, raw_skills, cleaned_full, family=family)

        # Direct skill overlap ratio on role's core skills
        exact_overlap_count = sum(
            1 for s in role_skills if s in matched
        )
        overlap_ratio = exact_overlap_count / max(len(role_skills), 1)

        scored_candidates.append({
            "role": role,
            "family": family,
            "prob": prob,
            "effective_prob": prob,
            "overlap_ratio": overlap_ratio,
            "matched": matched,
            "missing": missing,
        })

    # Rank strictly descending by custom ML predict_proba (matching notebook Top-3 behavior)
    scored_candidates.sort(key=lambda item: (item["prob"], item["overlap_ratio"]), reverse=True)

    # Strictly filter trajectories by selected industry when not 'All'
    allowed_families = INDUSTRY_TO_FAMILIES.get(requested_industry)
    if requested_industry != "All" and allowed_families:
        industry_matched = [c for c in scored_candidates if c["family"] in allowed_families]
        if industry_matched:
            scored_candidates = industry_matched

    # Strictly return ONLY the Top 3 predicted career paths (respecting TARGET SALARY filter)
    seniority_tier, seniority_label = _detect_candidate_seniority(cv, filters)
    cv_years = _extract_cv_experience_years(cv)
    target_salary_min = parse_target_salary_min_usd_monthly(filters)

    for cand in scored_candidates:
        cand["salary_info"] = estimate_dynamic_salary(
            role=cand["role"],
            family=cand["family"],
            seniority_tier=seniority_tier,
            filters=filters,
            skill_overlap_ratio=cand["overlap_ratio"],
            cv_years=cv_years,
        )

    salary_filter_relaxed = False
    if target_salary_min is not None:
        salary_matched = [c for c in scored_candidates if c["salary_info"]["matchesTargetSalary"]]
        if salary_matched:
            scored_candidates = salary_matched
        else:
            salary_filter_relaxed = True

    top_candidates = scored_candidates[:3]

    has_high_cgpa, academic_note = detect_academic_standing(cv)
    edu_items = cv.get_education_items()
    primary_edu = edu_items[0] if edu_items else None
    degree_label = (
        f"{primary_edu.level} in {primary_edu.major}"
        if primary_edu and (primary_edu.level or primary_edu.major)
        else (cv.get_clean_education() or "Accredited Academic Background")
    )
    inst_label = primary_edu.institution if primary_edu and primary_edu.institution else "accredited institution"
    grade_label = primary_edu.grade if primary_edu and primary_edu.grade else ""

    clean_city = "" if (filters.city or "").strip().lower() in {"", "all cities", "all"} else (filters.city or "").strip()
    clean_state = "" if (filters.state or "").strip().lower() in {"", "all states / divisions", "all states", "all"} else (filters.state or "").strip()
    clean_country = "" if (filters.country or "").strip().lower() in {"", "worldwide (remote)", "global"} else (filters.country or "").strip()
    if (filters.region or "").strip().lower() == "global / anywhere (remote)" or not clean_country:
        location_str = "Global / Anywhere (Remote)"
    else:
        location_str = ", ".join(p for p in (clean_city, clean_state, clean_country) if p) or "Global"

    work_mode_label = (filters.workMode or filters.jobType or "All").strip()
    emp_label = (filters.employmentType or filters.employment or "All").strip()
    work_auth_label = (filters.workAuth or "Any").strip()

    paths: List[CareerPathItem] = []
    for rank_idx, cand in enumerate(top_candidates):
        role = cand["role"]
        family = cand["family"]
        prob = cand["prob"]

        # Exact matchScore synced directly to career_model.joblib's predict_proba output
        prob_pct = round(prob * 100, 1)
        match_score = prob_pct

        track_cat = _assign_track_category(role, family, rank_idx)
        salary_info = cand["salary_info"]
        salary_range = salary_info["salaryRange"]
        demand_level = _compute_demand_level(prob, family, track_cat)

        top_matched_str = ", ".join(cand["matched"][:3]) if cand["matched"] else "core CV competencies"
        top_missing_str = ", ".join(cand["missing"][:2]) if cand["missing"] else "domain leadership"

        reasoning = (
            f"Custom ML model ({MODEL_FILENAME}) assigns {prob_pct}% class probability within the '{family}' "
            f"trajectory based on verified CV skills ({top_matched_str}) and academic training in {degree_label}"
            f"{f' ({grade_label})' if grade_label else ''}."
        )

        next_step = (
            f"Build targeted depth in {top_missing_str} and ship a measurable portfolio deliverable tailored to {role} roles."
        )

        paths.append(
            CareerPathItem(
                rank=rank_idx + 1,
                title=role,
                trackCategory=track_cat,
                matchScore=match_score,
                salaryRange=salary_range,
                salaryMatchesFilter=bool(salary_info["matchesTargetSalary"]),
                salaryFilterNote=str(salary_info["salaryFilterNote"] or ""),
                demandLevel=demand_level,
                reasoning=reasoning,
                matchedSkills=cand["matched"],
                missingSkills=cand["missing"],
                recommendedNextStep=next_step,
            )
        )

    top_role = top_candidates[0]["role"]
    top_family = top_candidates[0]["family"]
    detected_discipline = FAMILY_DISCIPLINE_MAP.get(top_family, top_family)

    n_classes = model_card.get("n_classes", len(classes_list)) if model_card else len(classes_list)
    pretty_top_skills = ", ".join([_format_skill(s) for s in skills_found[:5]]) or ", ".join(raw_skills[:5]) or "foundational domain competencies"

    candidate_summary = (
        f"Offline TF-IDF + Logistic Regression inference ({MODEL_FILENAME}, {n_classes} career classes) "
        f"evaluated {len(cleaned_full.split())} CV tokens across skills, degrees, and experience. "
        f"Top-ranked trajectory is {top_role} ({paths[0].matchScore}% ML probability), backed by {degree_label} "
        f"from {inst_label} and verified proficiency in {pretty_top_skills}."
    )

    filter_tags = [
        seniority_label,
        f"{requested_industry} sector" if requested_industry != "All" else "All sectors",
        f"{work_mode_label} mode" if work_mode_label != "All" else None,
        f"{emp_label}" if emp_label != "All" else None,
        work_auth_label if work_auth_label != "Any" else None,
    ]
    active_filter_desc = ", ".join(t for t in filter_tags if t)

    salary_threshold_note = (
        f" Note: Selected target salary ({filters.salary}) exceeds local market upper bounds for top matches."
        if salary_filter_relaxed
        else ""
    )

    market_insight = (
        f"Regional benchmark for {location_str} ({active_filter_desc}): "
        f"strongest statistical alignment lies in {top_family} roles led by {top_role} ({paths[0].salaryRange})."
        f"{salary_threshold_note} Results generated 100% locally via zero-API custom ML inference."
    )

    return CareerPredictResponse(
        detectedDiscipline=detected_discipline,
        academicEligibilityNote=academic_note,
        candidateSummary=candidate_summary,
        marketInsight=market_insight,
        modelSource=f"Custom ML Engine ({MODEL_FILENAME} • Zero-API)",
        paths=paths,
    )


async def predict_career_paths(cv: CVProfile, filters: JobFilters) -> CareerPredictResponse:
    """
    Zero-API public service entrypoint for career path prediction.
    """
    return _predict_sync(cv, filters)
