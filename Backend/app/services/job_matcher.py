"""
Multi-Factor Dynamic CV-to-Job Match Engine for NextJob AI.
Computes a unique, deterministic match percentage (clamped 35..98) per job listing
using 4 weighted signals:
  1. Skill & Keyword Overlap (45%)
  2. Role & Semantic TF-IDF Similarity (25%)
  3. Experience & Seniority Alignment (15%)
  4. Location, Work Mode & Filter Alignment (15%)
"""

import re
from typing import Dict, List, Optional, Tuple

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas import CVProfile, JobFilters, RawExtractedJob

# Curated technical, analytical, business, and domain keywords for weighted extraction
CANONICAL_JOB_KEYWORDS: List[str] = [
    "python", "java", "javascript", "typescript", "c++", "c#", "go", "golang", "rust", "php", "ruby", "swift", "kotlin",
    "react", "next.js", "nextjs", "vue", "angular", "html", "css", "tailwind", "node.js", "nodejs", "express",
    "fastapi", "django", "flask", "spring boot", "graphql", "rest api", "restful", "grpc", "microservices",
    "pytorch", "tensorflow", "keras", "scikit-learn", "sklearn", "xgboost", "lightgbm", "hugging face",
    "machine learning", "deep learning", "nlp", "natural language processing", "computer vision", "llm", "llms",
    "generative ai", "rag", "langchain", "langgraph", "transformers", "mlops", "kubeflow", "mlflow", "triton",
    "data science", "data engineering", "data analysis", "etl", "spark", "kafka", "airflow", "dbt", "snowflake",
    "sql", "postgresql", "mysql", "mongodb", "redis", "elasticsearch", "qdrant", "pinecone", "vector database",
    "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "terraform", "ci/cd", "github actions", "linux", "nginx",
    "power bi", "tableau", "excel", "pandas", "numpy", "statistics", "a/b testing",
    "financial modeling", "valuation", "dcf", "fintech", "risk management", "compliance", "audit", "accounting", "ifrs",
    "product management", "agile", "scrum", "jira", "figma", "ui/ux", "wireframing", "prototyping",
    "seo", "sem", "google analytics", "crm", "salesforce", "hubspot", "digital marketing",
    "clinical trials", "hipaa", "ehr", "emr", "biomedical", "autocad", "solidworks", "matlab", "plc",
    "selenium", "pytest", "cypress", "playwright", "qa testing", "automation testing",
    "cybersecurity", "penetration testing", "owasp", "supply chain", "logistics", "erp", "sap",
]

KEYWORD_ALIASES: Dict[str, List[str]] = {
    "scikit-learn": ["sklearn", "scikit learn"],
    "ci/cd": ["cicd", "ci cd", "continuous integration"],
    "rest api": ["restful", "rest apis", "api design"],
    "node.js": ["nodejs", "node js"],
    "next.js": ["nextjs", "next js"],
    "kubernetes": ["k8s"],
    "machine learning": ["ml"],
    "natural language processing": ["nlp"],
    "llm": ["llms", "large language model", "large language models"],
    "generative ai": ["genai"],
    "ui/ux": ["ui ux", "ux/ui"],
    "power bi": ["powerbi"],
    "c#": ["csharp", "c sharp"],
    "c++": ["cpp"],
    "postgres": ["postgresql"],
}

DISPLAY_LABELS: Dict[str, str] = {
    "python": "Python", "java": "Java", "javascript": "JavaScript", "typescript": "TypeScript",
    "fastapi": "FastAPI", "django": "Django", "flask": "Flask", "react": "React",
    "next.js": "Next.js", "node.js": "Node.js", "pytorch": "PyTorch", "tensorflow": "TensorFlow",
    "scikit-learn": "Scikit-Learn", "xgboost": "XGBoost", "hugging face": "Hugging Face",
    "machine learning": "Machine Learning", "deep learning": "Deep Learning", "nlp": "NLP",
    "computer vision": "Computer Vision", "llm": "LLMs", "generative ai": "Generative AI",
    "rag": "RAG", "langchain": "LangChain", "mlops": "MLOps", "sql": "SQL",
    "postgresql": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB", "redis": "Redis",
    "qdrant": "Qdrant", "docker": "Docker", "kubernetes": "Kubernetes", "aws": "AWS",
    "azure": "Azure", "gcp": "GCP", "terraform": "Terraform", "ci/cd": "CI/CD",
    "kafka": "Kafka", "spark": "Apache Spark", "etl": "ETL", "power bi": "Power BI",
    "tableau": "Tableau", "excel": "Excel", "pandas": "Pandas", "numpy": "NumPy",
    "microservices": "Microservices", "rest api": "REST APIs", "grpc": "gRPC", "graphql": "GraphQL",
    "fintech": "FinTech", "financial modeling": "Financial Modeling", "risk management": "Risk Management",
    "compliance": "Compliance", "audit": "Audit", "accounting": "Accounting",
    "product management": "Product Management", "agile": "Agile", "scrum": "Scrum",
    "figma": "Figma", "ui/ux": "UI/UX", "seo": "SEO", "sem": "SEM", "crm": "CRM",
    "pytest": "Pytest", "playwright": "Playwright", "selenium": "Selenium", "qa testing": "QA Testing",
    "cybersecurity": "Cybersecurity", "linux": "Linux", "autocad": "AutoCAD", "matlab": "MATLAB",
    "solidworks": "SolidWorks", "supply chain": "Supply Chain", "erp": "ERP", "sap": "SAP",
    "hipaa": "HIPAA", "clinical trials": "Clinical Trials",
}


def has_meaningful_cv(cv: Optional[CVProfile]) -> bool:
    """Return True if the candidate CV has substantive profile signals to score against."""
    if cv is None:
        return False
    clean = cv.to_clean_text()
    combined = " ".join(
        clean.get(k, "")
        for k in ("targetRole", "summary", "skills", "experience", "projects", "education", "certifications", "rawText")
    ).strip()
    # Empty or generic placeholder-only profile
    if len(combined) < 12:
        return False
    if combined.lower() in {"candidate", "professional specialist", "candidate professional specialist"}:
        return False
    return True


def _format_kw(kw: str) -> str:
    low = kw.lower().strip()
    if low in DISPLAY_LABELS:
        return DISPLAY_LABELS[low]
    return kw.title() if kw.islower() else kw


def _term_in_text(term: str, text_lower: str) -> bool:
    candidates = [term.lower()] + KEYWORD_ALIASES.get(term.lower(), [])
    for cand in candidates:
        if len(cand) <= 3 and cand.isalpha():
            if re.search(r"(?<![a-z0-9])" + re.escape(cand) + r"(?![a-z0-9])", text_lower):
                return True
        else:
            if re.search(r"(?<![a-z0-9])" + re.escape(cand) + r"(?![a-z0-9])", text_lower):
                return True
    return False


def _extract_job_keywords(job_title: str, job_desc: str) -> List[Tuple[str, float]]:
    """
    Extract normalized skill/domain keywords from job title & description with weights:
    title/core mentions get 1.5x weight; body-only mentions get 1.0x weight.
    """
    title_low = (job_title or "").lower()
    desc_low = (job_desc or "").lower()
    found: List[Tuple[str, float]] = []

    for kw in CANONICAL_JOB_KEYWORDS:
        in_title = _term_in_text(kw, title_low)
        in_desc = _term_in_text(kw, desc_low)
        if in_title:
            found.append((kw, 1.5))
        elif in_desc:
            found.append((kw, 1.0))

    return found


def _infer_cv_experience_level(cv: CVProfile) -> Tuple[int, int]:
    """
    Return (level_0_to_4, inferred_years) from CV profile.
    Levels: 0=Intern/Entry(0-1y), 1=Junior(1-2y), 2=Mid(2-5y), 3=Senior(5-8y), 4=Lead/Principal(8+y).
    """
    clean = cv.to_clean_text()
    role_text = (clean.get("targetRole") or "").lower()
    summary_text = (clean.get("summary") or "").lower()
    exp_text = (clean.get("experience") or "").lower()
    combined = f"{role_text}\n{summary_text}\n{exp_text}"

    yr_matches = [int(y) for y in re.findall(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", combined)]
    years: Optional[int] = max(yr_matches) if yr_matches else None

    if years is None and exp_text.strip():
        exp_years = [int(y) for y in re.findall(r"\b(19\d{2}|20[0-3]\d)\b", exp_text)]
        if "present" in exp_text or "current" in exp_text:
            exp_years.append(2026)
        if len(exp_years) >= 2:
            years = max(0, max(exp_years) - min(exp_years))

    if years is None:
        if any(k in combined for k in ("principal", "director", "staff", "vp ", "chief", "head of")):
            years = 8
        elif any(k in combined for k in ("senior", "sr.", "lead ")):
            years = 5
        elif any(k in combined for k in ("intern", "fresh graduate", "fresher", "student")):
            years = 0
        elif any(k in combined for k in ("junior", "entry")):
            years = 1
        elif exp_text.strip():
            years = 3
        else:
            years = 1

    if years <= 1:
        return 0, years
    if years == 2:
        return 1, years
    if years <= 5:
        return 2, years
    if years <= 7:
        return 3, years
    return 4, years


def _infer_job_experience_level(job_title: str, job_desc: str, job_type: str) -> Optional[int]:
    """
    Parse required seniority level (0..4) from job title & description.
    Returns None if no seniority or years requirement is specified.
    """
    title_low = (job_title or "").lower()
    desc_low = (job_desc or "").lower()
    blob = f"{title_low}\n{desc_low}\n{(job_type or '').lower()}"

    # Check explicit year ranges like "7-9+ years", "5+ years", "3 to 5 years"
    range_matches = re.findall(
        r"\b(\d{1,2})\s*(?:[-–to]+\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b",
        blob,
    )
    if range_matches:
        req_years = max(int(y) for y in range_matches)
        if req_years >= 8:
            return 4
        if req_years >= 5:
            return 3
        if req_years >= 2:
            return 2
        return 0 if req_years == 0 else 1

    if any(k in title_low for k in ("principal", "staff ", "director", "vp ", "head of", "chief")):
        return 4
    if any(k in title_low for k in ("senior", "sr.", "lead ")):
        return 3
    if any(k in title_low or k in (job_type or "").lower() for k in ("intern", "internship", "trainee")):
        return 0
    if any(k in title_low for k in ("junior", "jr.", "entry", "associate", "graduate", "fresher")):
        return 1
    if "no experience" in blob or "no prior experience" in blob:
        return 0
    if "mid-level" in blob or "mid level" in blob or "intermediate" in blob:
        return 2
    return None


def _compute_skill_overlap_score(
    cv: CVProfile,
    cv_full_lower: str,
    job_title: str,
    job_desc: str,
) -> Tuple[float, List[str], List[str]]:
    """Factor 1 (45% weight -> 0..45 pts): weighted CV-vs-Job skill overlap."""
    raw_cv_skills = [s.strip() for s in cv.get_skills_list() if s.strip()]
    job_keywords = _extract_job_keywords(job_title, job_desc)

    matched: List[str] = []
    missing: List[str] = []

    if job_keywords:
        total_weight = sum(w for _, w in job_keywords)
        matched_weight = 0.0
        for kw, weight in job_keywords:
            in_cv_list = any(
                kw in sk.lower() or any(al in sk.lower() for al in KEYWORD_ALIASES.get(kw, []))
                for sk in raw_cv_skills
            )
            in_cv_text = _term_in_text(kw, cv_full_lower)
            if in_cv_list or in_cv_text:
                matched_weight += weight
                pretty = _format_kw(kw)
                if pretty not in matched:
                    matched.append(pretty)
            else:
                pretty = _format_kw(kw)
                if pretty not in missing:
                    missing.append(pretty)

        ratio = matched_weight / max(total_weight, 1e-6)
        domain_bonus = 6.0 if matched_weight > 0 else 0.0
        pts = min(45.0, 45.0 * ratio + domain_bonus)
        return pts, matched[:8], missing[:6]

    # Fallback token overlap when a job circular lacks canonical tech keywords (e.g. generic/non-tech)
    job_tokens = {
        tok for tok in re.findall(r"\b[a-z]{3,}\b", f"{job_title} {job_desc}".lower())
        if tok not in {"and", "the", "for", "with", "from", "that", "this", "will", "your", "are", "you"}
    }
    cv_skill_hits = [sk for sk in raw_cv_skills if sk.lower() in f"{job_title} {job_desc}".lower()]
    if cv_skill_hits:
        matched = cv_skill_hits[:5]
    if not job_tokens:
        return 12.0, matched, []
    cv_tokens = set(re.findall(r"\b[a-z]{3,}\b", cv_full_lower))
    overlap = len(job_tokens & cv_tokens) / max(min(len(job_tokens), 25), 1)
    return min(45.0, 45.0 * overlap), matched, []


def _compute_semantic_tfidf_score(cv: CVProfile, cv_full_text: str, job_title: str, job_desc: str) -> float:
    """Factor 2 (25% weight -> 0..25 pts): TF-IDF cosine similarity + target role alignment."""
    clean = cv.to_clean_text()
    target_role = (clean.get("targetRole") or "").strip()
    cv_doc = f"{target_role} {target_role} {clean.get('skills', '')} {cv_full_text}".strip()
    job_doc = f"{job_title} {job_title} {job_desc}".strip()

    if not cv_doc or not job_doc:
        return 5.0

    try:
        vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=3000)
        tfidf = vec.fit_transform([cv_doc, job_doc])
        sim = float(cosine_similarity(tfidf[0:1], tfidf[1:2])[0][0])
    except Exception:
        sim = 0.15

    # Role title word alignment boost
    role_words = {
        w for w in re.findall(r"\b[a-z0-9]+\b", target_role.lower())
        if w not in {"senior", "junior", "lead", "principal", "and", "the", "of"}
    }
    title_words = set(re.findall(r"\b[a-z0-9]+\b", (job_title or "").lower()))
    if "ml" in role_words:
        role_words.update({"machine", "learning"})
    elif {"machine", "learning"}.issubset(role_words):
        role_words.add("ml")
    if "ai" in role_words:
        role_words.update({"artificial", "intelligence"})
    elif {"artificial", "intelligence"}.issubset(role_words):
        role_words.add("ai")
    if "ml" in title_words:
        title_words.update({"machine", "learning"})
    elif {"machine", "learning"}.issubset(title_words):
        title_words.add("ml")
    if "ai" in title_words:
        title_words.update({"artificial", "intelligence"})
    elif {"artificial", "intelligence"}.issubset(title_words):
        title_words.add("ai")
    role_overlap = len(role_words & title_words) / max(len(role_words), 1) if role_words else 0.0

    blended = min(1.0, (sim * 1.95) + (0.35 * role_overlap))
    return round(25.0 * blended, 2)


def _compute_experience_alignment_score(cv: CVProfile, job_title: str, job_desc: str, job_type: str) -> float:
    """Factor 3 (15% weight -> 0..15 pts): exact match=15, 1-level gap=7, 2+ level gap=2."""
    cand_level, _ = _infer_cv_experience_level(cv)
    job_level = _infer_job_experience_level(job_title, job_desc, job_type)
    if job_level is None:
        return 12.0
    gap = abs(cand_level - job_level)
    if gap == 0:
        return 15.0
    if gap == 1:
        return 7.0
    return 2.0


def _compute_filter_alignment_score(job: RawExtractedJob, filters: JobFilters) -> float:
    """Factor 4 (15% weight -> 0..15 pts): location (7), work mode (4), employment type (4)."""
    job_loc = (job.location or "").lower()
    job_type_blob = f"{job.jobType or ''} {job.title or ''} {job.description or ''}".lower()

    # Location alignment (7 pts)
    region_low = (filters.region or "").strip().lower()
    country_low = (filters.country or "").strip().lower()
    city_low = (filters.city or "").strip().lower()

    loc_pts = 5.0
    if region_low == "global / anywhere (remote)" or country_low in {"", "worldwide (remote)", "global"}:
        loc_pts = 7.0 if "remote" in job_loc or "remote" in (job.jobType or "").lower() else 3.0
    elif city_low and city_low not in {"all cities", "all"}:
        if city_low in job_loc:
            loc_pts = 7.0
        elif country_low and country_low in job_loc:
            loc_pts = 4.5
        else:
            loc_pts = 1.5
    elif country_low:
        loc_pts = 7.0 if country_low in job_loc else 2.0

    # Work mode alignment (4 pts)
    mode = (getattr(filters, "workMode", "") or filters.jobType or "All").strip().lower()
    if mode in {"", "all"}:
        mode_pts = 4.0
    elif "remote" in mode:
        mode_pts = 4.0 if "remote" in job_type_blob or "remote" in job_loc else 1.0
    elif "hybrid" in mode:
        mode_pts = 4.0 if "hybrid" in job_type_blob else 1.5
    elif "on-site" in mode or "onsite" in mode:
        mode_pts = 4.0 if ("on-site" in job_type_blob or "onsite" in job_type_blob or "remote" not in (job.jobType or "").lower()) else 1.0
    else:
        mode_pts = 3.0

    # Employment type alignment (4 pts)
    emp = (getattr(filters, "employmentType", "") or filters.employment or "All").strip().lower()
    if emp in {"", "all"}:
        emp_pts = 4.0
    elif emp in job_type_blob:
        emp_pts = 4.0
    else:
        emp_pts = 1.0

    return loc_pts + mode_pts + emp_pts


def compute_job_cv_match(
    cv: Optional[CVProfile],
    job: RawExtractedJob,
    filters: Optional[JobFilters] = None,
) -> Dict[str, object]:
    """
    Compute deterministic per-job CV match percentage (clamped 35..98), matchedSkills,
    and missingSkills. Returns cvMatchScore=None when no meaningful CV is loaded.
    """
    if not has_meaningful_cv(cv):
        return {
            "cvMatchScore": None,
            "matchedSkills": [],
            "missingSkills": [],
        }

    assert cv is not None
    active_filters = filters or JobFilters()
    clean = cv.to_clean_text()
    cv_full_text = "\n".join(
        clean.get(k, "")
        for k in ("targetRole", "summary", "skills", "experience", "projects", "education", "certifications", "rawText")
        if clean.get(k)
    )
    cv_full_lower = cv_full_text.lower()

    skill_pts, matched_skills, missing_skills = _compute_skill_overlap_score(
        cv=cv,
        cv_full_lower=cv_full_lower,
        job_title=job.title,
        job_desc=job.description,
    )
    semantic_pts = _compute_semantic_tfidf_score(
        cv=cv,
        cv_full_text=cv_full_text,
        job_title=job.title,
        job_desc=job.description,
    )
    exp_pts = _compute_experience_alignment_score(
        cv=cv,
        job_title=job.title,
        job_desc=job.description,
        job_type=job.jobType,
    )
    filter_pts = _compute_filter_alignment_score(job=job, filters=active_filters)

    raw_total = skill_pts + semantic_pts + exp_pts + filter_pts
    clamped = max(35, min(98, int(round(raw_total))))

    return {
        "cvMatchScore": clamped,
        "matchedSkills": matched_skills,
        "missingSkills": missing_skills,
    }
