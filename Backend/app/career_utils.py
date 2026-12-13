"""Portable inference module for the CV-Based Career Path Predictor.
Uses custom TF-IDF + Logistic Regression artifacts without external AI APIs.
"""
import os
import re
import joblib
import numpy as np
from scipy.sparse import hstack

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_SAVED_MODEL_FILE = os.path.join(os.path.dirname(_THIS_DIR), "saved_models", "career_model.joblib")
MODEL_FILE = _SAVED_MODEL_FILE if os.path.exists(_SAVED_MODEL_FILE) else os.path.join(_THIS_DIR, "career_model.joblib")
COL_MAP = {"skills": "extracted_skills", "edu": "education_degree", "resp": "core_responsibilities"}

SKILL_ALIASES = {
    "llm": ["large language model"],
    "nlp": ["natural language processing"],
    "natural language processing": ["nlp"],
    "aws": ["amazon web services"],
    "gcp": ["google cloud"],
    "ci/cd": ["cicd", "continuous integration"],
    "ui/ux": ["ui ux", "user experience"],
    "power bi": ["powerbi"],
    "rag": ["retrieval augmented generation", "retrieval-augmented generation"],
    "seo": ["search engine optimization"],
    "sem": ["search engine marketing"],
    "hr": ["human resources"],
    "crm": ["customer relationship management"],
    "erp": ["enterprise resource planning"],
    "qa testing": ["quality assurance"],
}

def comma_tokenizer(text):
    """Tokenizer used by the skills and degree vectorizers."""
    return [t.strip() for t in text.split(",") if t.strip()]

_ARTIFACTS = None

def load_artifacts(path=MODEL_FILE):
    global _ARTIFACTS
    if _ARTIFACTS is None:
        _ARTIFACTS = joblib.load(path)
    return _ARTIFACTS

def read_cv_file(path):
    """Extract plain text from a PDF, DOCX, or TXT file."""
    path = str(path)
    low = path.lower()
    if low.endswith(".pdf"):
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            return "\n".join((page.extract_text() or "") for page in pdf.pages)
    if low.endswith(".docx"):
        import docx
        doc = docx.Document(path)
        parts = [p.text for p in doc.paragraphs]
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    parts.append(cell.text)
        return "\n".join(parts)
    if low.endswith(".txt"):
        with open(path, encoding="utf-8", errors="ignore") as f:
            return f.read()
    raise ValueError("Unsupported file format. Please upload PDF, DOCX, or TXT.")

def clean_cv_text(text):
    text = text.lower()
    text = re.sub(r"https?://\S+|www\.\S+", " ", text)
    text = re.sub(r"\S+@\S+\.\S+", " ", text)
    text = re.sub(r"\+?\d[\d\s\-()]{7,}\d", " ", text)
    text = re.sub(r"[^a-z0-9+#/.\-\s]", " ", text)  # Preserves hyphens (e.g., scikit-learn)
    return re.sub(r"\s+", " ", text).strip()

def term_in_text(term, text):
    plural = "" if len(term) <= 3 else "(?:s|es)?"
    pattern = r"(?<![a-z0-9])" + re.escape(term.lower()) + plural + r"(?![a-z0-9])"
    return re.search(pattern, text) is not None

def find_terms(text, vocab):
    """Match vocabulary terms in CV text with plural and alias support."""
    found = []
    for term in vocab:
        names = [term] + SKILL_ALIASES.get(term, [])
        if any(term_in_text(n, text) for n in names):
            found.append(term)
    return found

def find_stated_roles(text, role_names, max_roles=2):
    """Detect exact role titles explicitly mentioned in the CV (separate from ML prediction)."""
    hits = []
    for role in role_names:
        pat = r"(?<![a-z0-9])" + r"[\s/\-]+".join(re.escape(w) for w in role.lower().split()) + r"(?![a-z0-9])"
        match = re.search(pat, text)
        if match:
            hits.append((match.start(), role))
    return [r for _, r in sorted(hits)][:max_roles]

def predict_cv_text(raw_text, top_n=3, model_path=MODEL_FILE):
    art = load_artifacts(model_path)
    text = clean_cv_text(raw_text)
    n_words = len(text.split())

    skills_found = find_terms(text, art["skill_vocab"])
    degrees_found = find_terms(text, art["degree_vocab"])

    row = {
        "extracted_skills": [", ".join(skills_found)],
        "education_degree": [", ".join(degrees_found)],
        "core_responsibilities": [text],
    }

    parts = []
    for key, w in art["weights"].items():
        if w == 0:
            continue
        parts.append(art["vecs"][key].transform(row[COL_MAP[key]]) * w)
    X_row = hstack(parts).tocsr()

    proba = art["model"].predict_proba(X_row)[0]
    classes_list = list(art["classes"])

    def describe_role(role):
        idx = classes_list.index(role)
        profile = art["role_profile"].get(role, [])
        return {
            "role": role,
            "prob": float(proba[idx]),
            "rank": int((proba > proba[idx]).sum()) + 1,
            "family": art["role_to_family"].get(role, "-"),
            "have": [s for s, _, _ in profile if s in skills_found],
            "missing": [s for s, _, _ in profile if s not in skills_found],
        }

    results = [describe_role(classes_list[i]) for i in np.argsort(-proba)[:top_n]]
    stated = [describe_role(r) for r in find_stated_roles(text, classes_list)]

    fam_prob = {}
    for cls, p in zip(art["classes"], proba):
        fam = art["role_to_family"].get(cls, "-")
        fam_prob[fam] = fam_prob.get(fam, 0.0) + float(p)
    family_probs = sorted(fam_prob.items(), key=lambda kv: -kv[1])[:3]

    return {
        "n_words": n_words,
        "skills_found": skills_found,
        "degrees_found": degrees_found,
        "results": results,
        "stated": stated,
        "family_probs": family_probs,
    }
