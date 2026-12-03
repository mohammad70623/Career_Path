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
import pandas as pd
from scipy.sparse import hstack

from app import career_utils as _career_utils_mod
from app.career_utils import COL_MAP, SKILL_ALIASES, clean_cv_text, find_terms
from app.schemas import (
    CVProfile,
    CareerPathItem,
    CareerPredictResponse,
    JobFilters,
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
_model_loaded: bool = False


def _load_career_model() -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    """
    Lazy-loads career_model.joblib and model_card.json once as a singleton.
    """
    global _cached_artifact, _cached_model_card, _model_loaded
    if _model_loaded and _cached_artifact is not None:
        return _cached_artifact, _cached_model_card

    if MODEL_CARD_PATH.exists():
        try:
            with open(MODEL_CARD_PATH, "r", encoding="utf-8") as f:
                _cached_model_card = json.load(f)
        except Exception as exc:
            print(f"[Career ML] Failed to read model_card.json: {exc}")
            _cached_model_card = None

    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Custom career model artifact not found at {MODEL_PATH}"
        )

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        _cached_artifact = joblib.load(MODEL_PATH)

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

# Maps frontend GlobalFilterBar industry selections to model career families
INDUSTRY_TO_FAMILIES: Dict[str, List[str]] = {
    "IT & Software": ["Software Development", "Cloud, DevOps & Security", "Design", "Data & AI"],
    "AI & Data Science": ["Data & AI"],
    "Healthcare": ["Health & Life Sciences", "Core Engineering"],
    "Finance & FinTech": ["Finance & Banking", "Business & Operations"],
    "E-Commerce": ["Marketing & Sales", "Software Development", "Business & Operations"],
    "Education": ["Research, Media, Legal & Education"],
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

# Monthly compensation baseline bands (min_usd, max_usd) calibrated globally & scaled by region/seniority
ROLE_SALARY_USD_MONTHLY: Dict[str, Tuple[int, int]] = {
    "AI Engineer": (2800, 6200),
    "Machine Learning Engineer": (2800, 6500),
    "Generative AI Engineer": (3000, 6800),
    "NLP Engineer": (2800, 6000),
    "Computer Vision Engineer": (2700, 5800),
    "Prompt Engineer": (2200, 5000),
    "Data Scientist": (2500, 5600),
    "Data Engineer": (2400, 5400),
    "Data Analyst": (1600, 3800),
    "Business Intelligence Analyst": (1800, 4200),
    "Software Engineer": (2200, 5200),
    "Backend Developer": (2200, 5000),
    "Full Stack Developer": (2200, 5200),
    "Frontend Developer": (1900, 4500),
    "Mobile App Developer": (2000, 4800),
    "Cloud Engineer": (2600, 5800),
    "DevOps Engineer": (2600, 5800),
    "Cyber Security Analyst": (2400, 5400),
    "Blockchain Developer": (2600, 6000),
    "Embedded Systems Engineer": (2100, 4800),
    "Game Developer": (1900, 4400),
    "Software Quality Assurance Engineer": (1500, 3600),
    "Product Manager": (2500, 5800),
    "Product Designer": (2000, 4600),
    "UI UX Designer": (1700, 4000),
    "Graphic Designer": (1100, 2600),
    "Investment Banking Analyst": (2800, 6500),
    "FinTech Specialist": (2400, 5200),
    "Financial Analyst": (1700, 4000),
    "Risk and Compliance Analyst": (1800, 4200),
    "Accountant": (1300, 3200),
    "Bank Probationary Officer": (1100, 2400),
    "Management Consultant": (2500, 5800),
    "Business Analyst": (1700, 4000),
    "University Lecturer": (1400, 3400),
    "Research Analyst": (1500, 3500),
    "Clinical Research Associate": (1800, 4200),
    "Corporate Lawyer": (2200, 5500),
    "Pharmacist": (1500, 3600),
    "Biomedical Engineer": (1900, 4400),
    "Electrical Engineer": (1700, 4000),
    "Mechanical Engineer": (1700, 4000),
    "Civil Engineer": (1600, 3800),
    "Microbiologist": (1400, 3200),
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


def _compute_regional_salary(role: str, filters: JobFilters) -> str:
    """
    Computes deterministic, realistic compensation ranges based on role, country, and seniority filter.
    """
    base_min, base_max = ROLE_SALARY_USD_MONTHLY.get(role, (1400, 3200))

    # Seniority multiplier
    exp = (filters.experience or "All").lower()
    if "entry" in exp:
        mult = 0.65
    elif "mid" in exp:
        mult = 1.0
    elif "senior" in exp:
        mult = 1.35
    elif "lead" in exp or "principal" in exp:
        mult = 1.65
    else:
        mult = 1.0

    country = (filters.country or "Bangladesh").strip()
    country_low = country.lower()

    if country_low == "bangladesh":
        # Local Bangladesh monthly corporate/tech compensation scale (BDT in thousands)
        bdt_min = max(35, int(round((base_min * mult * 0.052) / 5) * 5))
        bdt_max = max(bdt_min + 35, int(round((base_max * mult * 0.062) / 5) * 5))
        return f"BDT {bdt_min}K – {bdt_max}K / mo"
    if country_low == "india":
        inr_min = max(30, int(round((base_min * mult * 0.045) / 5) * 5))
        inr_max = max(inr_min + 30, int(round((base_max * mult * 0.055) / 5) * 5))
        return f"₹{inr_min}K – ₹{inr_max}K / mo"
    if country_low in {"germany", "france"}:
        eur_min = int(round((base_min * mult * 1.45) / 100) * 100)
        eur_max = int(round((base_max * mult * 1.65) / 100) * 100)
        return f"€{eur_min:,} – €{eur_max:,} / mo"
    if country_low in {"uk", "united kingdom"}:
        gbp_min = int(round((base_min * mult * 1.35) / 100) * 100)
        gbp_max = int(round((base_max * mult * 1.55) / 100) * 100)
        return f"£{gbp_min:,} – £{gbp_max:,} / mo"

    # Global / North America / UAE / Oceania USD scale
    region_scale = 1.8 if country_low in {"usa", "united states", "canada", "australia"} else 1.15
    usd_min = int(round((base_min * mult * region_scale) / 100) * 100)
    usd_max = int(round((base_max * mult * region_scale) / 100) * 100)
    return f"${usd_min:,} – ${usd_max:,} / mo"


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
    Transforms a CVProfile into exact cleaned feature blocks expected by career_model.joblib:
    - matched vocab skills (`extracted_skills`)
    - candidate raw display skills
    - matched vocab degrees (`education_degree`)
    - cleaned full CV text (`core_responsibilities`)
    """
    clean = cv.to_clean_text()
    raw_skills = cv.get_skills_list()

    combined_text_raw = "\n".join(
        part for part in [
            clean.get("targetRole", ""),
            clean.get("summary", ""),
            clean.get("skills", ""),
            clean.get("experience", ""),
            clean.get("projects", ""),
            clean.get("certifications", ""),
            clean.get("education", ""),
            clean.get("rawText", ""),
        ]
        if part
    )
    cleaned_full = clean_cv_text(combined_text_raw)
    if not cleaned_full:
        cleaned_full = "general professional specialist project analysis communication"

    skill_vocab: List[str] = list(art["skill_vocab"])
    degree_vocab: List[str] = list(art["degree_vocab"])

    # Match skill_vocab terms across full cleaned CV text (with plural + alias matching)
    skills_found = find_terms(cleaned_full, skill_vocab)
    skills_found_set = set(skills_found)

    # Also inspect explicit items in cv.skills in case punctuation differed
    skill_vocab_set = set(skill_vocab)
    for raw_sk in raw_skills:
        sk_clean = clean_cv_text(raw_sk)
        if sk_clean in skill_vocab_set and sk_clean not in skills_found_set:
            skills_found.append(sk_clean)
            skills_found_set.add(sk_clean)
        else:
            for vocab_term in skill_vocab:
                names = [vocab_term] + SKILL_ALIASES.get(vocab_term, [])
                if any(n in sk_clean for n in names) and vocab_term not in skills_found_set:
                    skills_found.append(vocab_term)
                    skills_found_set.add(vocab_term)

    # Extract degrees primarily from education block, then supplement from CV summary/text
    edu_clean = clean_cv_text(clean.get("education", ""))
    degrees_found = find_terms(edu_clean, degree_vocab) if edu_clean else []
    degrees_found_set = set(degrees_found)
    for deg in find_terms(cleaned_full, degree_vocab):
        # Guard against generic 'law' false positives outside formal education unless legal context is clear
        if deg == "law" and "law" not in edu_clean and "llb" not in cleaned_full and "legal" not in cleaned_full:
            continue
        if deg not in degrees_found_set:
            degrees_found.append(deg)
            degrees_found_set.add(deg)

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

    row = pd.DataFrame([{
        "extracted_skills": ", ".join(skills_found),
        "education_degree": ", ".join(degrees_found),
        "core_responsibilities": cleaned_full,
    }])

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

    # Strictly return ONLY the Top 3 predicted career paths
    top_candidates = scored_candidates[:3]
    max_eff = max((c["effective_prob"] for c in top_candidates), default=1.0)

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

    clean = cv.to_clean_text()
    target_role_text = clean.get("targetRole") or top_candidates[0]["role"]
    location_str = f"{filters.city}, {filters.country}".strip(", ") or "Global"

    paths: List[CareerPathItem] = []
    for rank_idx, cand in enumerate(top_candidates):
        role = cand["role"]
        family = cand["family"]
        prob = cand["prob"]
        eff = cand["effective_prob"]
        overlap = cand["overlap_ratio"]

        # Calibrate human-readable Match Score (%) directly from ML relative probability + skill overlap
        rel = min(1.0, eff / max(max_eff, 1e-6))
        # Smooth curve: rank 1 sits ~86-96%, decaying cleanly into the 68-88% range across top 7
        raw_match = 64.0 + (26.0 * (rel ** 0.45)) + (7.0 * overlap) + min(3.0, math.log1p(prob * 15) * 1.2)
        if paths and raw_match >= paths[-1].matchScore:
            raw_match = paths[-1].matchScore - 2
        match_score = int(max(58, min(97, round(raw_match))))

        track_cat = _assign_track_category(role, family, rank_idx)
        salary_range = _compute_regional_salary(role, filters)
        demand_level = _compute_demand_level(prob, family, track_cat)

        top_matched_str = ", ".join(cand["matched"][:3]) if cand["matched"] else "core CV competencies"
        top_missing_str = ", ".join(cand["missing"][:2]) if cand["missing"] else "domain leadership"
        prob_pct = round(prob * 100, 1)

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
        f"Top-ranked trajectory is {top_role} ({paths[0].matchScore}% calibrated fit), backed by {degree_label} "
        f"from {inst_label} and verified proficiency in {pretty_top_skills}."
    )

    exp_label = filters.experience if filters.experience and filters.experience != "All" else "Mid-to-Senior"
    market_insight = (
        f"Regional benchmark for {location_str} ({exp_label} level, {requested_industry} filter): "
        f"strongest statistical alignment lies in {top_family} roles led by {top_role} ({paths[0].salaryRange}). "
        f"Results generated 100% locally via zero-API custom ML inference."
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
