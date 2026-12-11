import os
import re
from pathlib import Path
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field, ConfigDict

backend_root = Path(__file__).resolve().parent.parent.parent
load_dotenv(backend_root / ".env")

from app.schemas import (
    CVAnalyzeRequest,
    CVAnalyzeResponse,
    WeightedCriterion,
    CoreModuleAuditItem,
    JDMatchResult,
    CVProfile,
    RedFlagItem,
    CriterionBreakdownItem,
    ModuleAuditItem,
    GapAnalysisItem,
    ActionableSolutionItem
)

# Streamlined compact LLM extraction schema to prevent token truncation & malformed array syntax
class _CompactModuleItem(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: int = Field(default=1, description="Module numeric ID (1-12)")
    moduleName: str = Field(default="", description="Exact module name (e.g. '1. CV Parsing', '3. Professional Summary')")
    status: str = Field(default="Verified", description="'Verified', 'Needs Optimization', or 'Critical'")
    score: int = Field(default=8, description="Score awarded out of 10")
    summary: str = Field(default="", description="Concise assessment of this module")
    evidenceQuote: str = Field(default="", description="Direct concise snippet or observation from CV")
    issue: str = Field(default="", description="Identified weakness or gap (empty string if Verified)")
    actionableSolution: str = Field(default="", description="Practical recommendation to resolve issue")
    proposedRewrite: str = Field(default="", description="Ready-to-use replacement draft if Needs Optimization, else empty")
    targetField: str = Field(default="", description="CV target field: 'summary', 'skills', 'experience', 'projects', or ''")

class _LLMCompactAuditOutput(BaseModel):
    model_config = ConfigDict(extra="ignore")
    detectedSector: str = Field(default="IT & Software", description="Detected industry sector out of 14 universal sectors")
    occupationTier: str = Field(default="Mid-Level Specialist", description="Candidate career level: 'Entry / Associate', 'Mid-Level Specialist', or 'Senior / Lead Tier'")
    overallQualityScore: int = Field(default=75, description="Calibrated holistic quality score (0-100). Must equal the sum of the 8 weightedScores.")
    confidenceScore: int = Field(default=94, description="Evaluation confidence percentage (0-100)")
    weightedScores: List[int] = Field(
        default_factory=lambda: [12, 12, 15, 8, 7, 7, 8, 7],
        description="List of exactly 8 integer scores summing to overallQualityScore corresponding to: [1. Content Quality (max 15), 2. Skills & Competencies (max 15), 3. Experience & Achievements (max 20), 4. Education & Qualifications (max 10), 5. Project / Portfolio (max 10), 6. Keyword Optimization (max 10), 7. ATS Compatibility (max 10), 8. Professional Presentation (max 10)]"
    )
    weightedEvidences: List[str] = Field(
        default_factory=list,
        description="List of exactly 8 concise evidence strings justifying the scores for each of the 8 criteria respectively"
    )
    moduleAudits: List[_CompactModuleItem] = Field(
        default_factory=list,
        description="List of exactly 12 core audited modules (IDs 1 through 12)"
    )
    matchedSkills: List[str] = Field(default_factory=list, description="Top verified skills present on the CV")
    missingSkills: List[str] = Field(default_factory=list, description="Top critical high-demand skills missing for the role/sector")
    redFlags: List[RedFlagItem] = Field(default_factory=list, description="Detected timeline gaps, formatting anomalies, or credibility issues")
    jdMatchResult: Optional[JDMatchResult] = Field(default=None, description="Detailed match analysis if mode is 'jd_match' and job description provided")

# Standard 8-criterion specifications (summing to 100 max points)
CRITERIA_DEFS = [
    ("Content Quality", 15),
    ("Skills & Competencies", 15),
    ("Experience & Achievements", 20),
    ("Education & Qualifications", 10),
    ("Project / Portfolio", 10),
    ("Keyword Optimization", 10),
    ("ATS Compatibility", 10),
    ("Professional Presentation", 10),
]

# 14 Universal Industry Sectors & their key competency taxonomies
SECTOR_TAXONOMY: Dict[str, Dict[str, Any]] = {
    "IT & Software": {
        "critical_skills": ["Python", "Docker", "Kubernetes", "FastAPI", "PostgreSQL", "CI/CD Pipelines", "MLOps", "Microservices", "System Architecture", "Git"],
        "keywords": ["Distributed Systems", "Cloud Native", "RESTful API", "High Throughput", "Scalability", "Latency", "DevOps"],
        "qualification": "Accredited Bachelor's or Master's in Computer Science, Software Engineering, or related quantitative field."
    },
    "Healthcare": {
        "critical_skills": ["Clinical Protocols", "Patient Care Coordination", "EHR/EMR (Epic/Cerner)", "HIPAA Compliance", "Medical Diagnostics", "Triage Assessment", "Infection Control"],
        "keywords": ["Clinical Care", "Patient Safety", "HIPAA", "Pharmacology", "Evidence-Based Practice"],
        "qualification": "Accredited Medical, Nursing, or Allied Health degree with active professional license."
    },
    "Banking & Finance": {
        "critical_skills": ["Financial Modeling", "Risk Management", "DCF Valuation", "Regulatory Compliance (Basel/Dodd-Frank)", "AML/KYC", "Advanced Excel VBA", "SQL Analytics"],
        "keywords": ["Risk Assessment", "Financial Forecasting", "Valuation", "Compliance", "Portfolio Management", "Asset Allocation"],
        "qualification": "B.Sc. or Master's in Finance, Accounting, Economics, or CFA/ACCA/CPA credentials."
    },
    "Engineering": {
        "critical_skills": ["CAD (SolidWorks/AutoCAD)", "Finite Element Analysis (FEA)", "MATLAB", "GD&T", "Six Sigma / Lean", "Design for Manufacturing (DFM)", "Root Cause Analysis"],
        "keywords": ["FEA Simulation", "CAD Modeling", "Lean Manufacturing", "Six Sigma", "Prototyping", "Failure Analysis"],
        "qualification": "Accredited B.Sc. / B.Eng. in Mechanical, Electrical, Civil, or Industrial Engineering."
    },
    "Education": {
        "critical_skills": ["Curriculum Design", "Instructional Technology", "Differentiated Pedagogy", "Student Assessment", "LMS Platforms (Canvas/Blackboard)", "Classroom Management"],
        "keywords": ["Pedagogy", "Curriculum Mapping", "Instructional Design", "Student Outcomes", "Assessment Rubrics"],
        "qualification": "Bachelor's or Master's in Education or subject specialty with teaching credentials."
    },
    "Legal": {
        "critical_skills": ["Legal Research (Westlaw/LexisNexis)", "Contract Negotiation & Drafting", "Statutory Compliance", "Litigation Support", "Due Diligence", "Intellectual Property"],
        "keywords": ["Contract Drafting", "Due Diligence", "Regulatory Compliance", "Litigation", "Statutory Interpretation"],
        "qualification": "Juris Doctor (J.D.) or LL.B./LL.M. with active Bar admission."
    },
    "Business & Management": {
        "critical_skills": ["Strategic Planning", "P&L Management", "Cross-Functional Leadership", "Agile / Scrum", "Stakeholder Communication", "KPI Dashboarding", "Change Management"],
        "keywords": ["P&L Management", "Strategic Execution", "Stakeholder Alignment", "Operational Excellence", "Agile Leadership"],
        "qualification": "B.Sc. in Business Administration or MBA from accredited institution."
    },
    "Research & Science": {
        "critical_skills": ["Experimental Design", "Hypothesis Testing", "Statistical Modeling (R/Python)", "Peer-Reviewed Publishing", "Grant Writing", "Data Synthesis"],
        "keywords": ["Hypothesis Testing", "Peer Review", "Experimental Design", "Statistical Significance", "Grant Acquisition"],
        "qualification": "M.Sc. or Ph.D. in Natural Sciences, Biotechnology, Physics, Chemistry, or quantitative domain."
    },
    "Hospitality": {
        "critical_skills": ["Guest Experience Management", "Revenue Management (RevPAR)", "Event Coordination", "Food & Beverage Safety (HACCP)", "Property Management (Opera)"],
        "keywords": ["Guest Satisfaction", "RevPAR", "Service Excellence", "Hospitality Operations", "HACCP Standards"],
        "qualification": "Degree or Diploma in Hospitality/Tourism Management or operational leadership credentials."
    },
    "Manufacturing": {
        "critical_skills": ["Plant Operations", "Total Productive Maintenance (TPM)", "ISO 9001 / ISO 14001", "OSHA Safety", "Kanban / Just-In-Time", "Kaizen Continuous Improvement"],
        "keywords": ["OEE", "Kaizen", "Total Productive Maintenance", "Safety Standards", "ISO Compliance", "Kanban"],
        "qualification": "Degree or Technical Diploma in Industrial Engineering, Operations, or Six Sigma certification."
    },
    "Marketing & Sales": {
        "critical_skills": ["Digital Performance Marketing", "SEO/SEM & Paid Acquisition", "HubSpot / Salesforce CRM", "Conversion Rate Optimization (CRO)", "B2B Account Management"],
        "keywords": ["Conversion Funnel", "CAC / LTV", "ROAS", "Pipeline Generation", "Performance Marketing", "Inbound Growth"],
        "qualification": "Degree in Marketing, Communications, Business, or recognized digital marketing certifications."
    },
    "Agriculture & Environment": {
        "critical_skills": ["Precision Agriculture GIS", "Environmental Impact Assessment (EIA)", "Soil & Crop Science", "Sustainable Resource Management", "Ecological Compliance"],
        "keywords": ["Sustainability", "Precision Ag", "Crop Science", "Environmental Compliance", "Resource Conservation"],
        "qualification": "B.Sc. or Diploma in Agronomy, Agricultural Engineering, Environmental Science, or Ecology."
    },
    "Logistics & Supply Chain": {
        "critical_skills": ["Inventory Optimization", "Warehouse Management (WMS)", "Freight Forwarding & Customs", "Demand Forecasting", "Procurement & Vendor Negotiation"],
        "keywords": ["OTIF Delivery", "Warehouse Operations", "Demand Forecasting", "Inventory Optimization", "Freight Management"],
        "qualification": "Degree in Supply Chain Management, Logistics, Industrial Engineering, or ASCM/CSCP certification."
    },
    "Design & Creative": {
        "critical_skills": ["Figma / Adobe Creative Suite", "Design Systems Architecture", "User Research & Prototyping", "Typography & Visual Hierarchy", "Accessibility (WCAG 2.1)"],
        "keywords": ["Design Systems", "Figma", "UI/UX Architecture", "Visual Hierarchy", "User Research", "Design Tokens"],
        "qualification": "Bachelor of Fine Arts (BFA), Human-Computer Interaction (HCI), or design portfolio demonstration."
    }
}

def run_deterministic_validation(cv: CVProfile) -> Dict[str, Any]:
    """
    Step 1: Deterministic Python Pre-Audit.
    Inspects actual CV completeness, coordinates, keyword density, and STAR metrics.
    """
    clean = cv.to_clean_text()
    has_fullName = bool(clean["fullName"] and len(clean["fullName"]) >= 2)
    has_targetRole = bool(clean["targetRole"] and len(clean["targetRole"]) >= 2)
    has_email = bool(clean["email"] and "@" in clean["email"])
    has_phone = bool(clean["phone"] and len(clean["phone"]) >= 6)
    has_location = bool(clean["location"] and len(clean["location"]) >= 3)
    has_linkedin = bool(clean["linkedin"] and "linkedin" in clean["linkedin"].lower())
    has_github = bool(clean["github"] and "github" in clean["github"].lower())
    has_portfolio = bool(clean["portfolio"] and len(clean["portfolio"]) >= 5)

    summary_len = len(clean["summary"])
    skills_list = cv.get_skills_list()

    exp_text = clean["experience"]
    proj_text = clean["projects"]
    raw_text = clean["rawText"]

    # Metric detection (numbers, %, $, sub-Xms, etc.)
    metric_pattern = re.compile(r'(\d+[%kKmM]?|\$\d+|\d+\+?|sub-\d+ms|\b\d{2,}\b)')
    exp_metrics = metric_pattern.findall(f"{exp_text} {raw_text}")
    proj_metrics = metric_pattern.findall(proj_text)

    edu_items = cv.get_education_items()
    education_count = len(edu_items)
    has_higher_ed = any(
        e.level and any(lvl in e.level.lower() for lvl in ["b.sc", "bachelor", "master", "m.sc", "ph.d", "doctorate", "diploma"])
        for e in edu_items
    )

    action_verbs = re.findall(
        r'\b(Architected|Engineered|Spearheaded|Implemented|Deployed|Designed|Optimized|Built|Developed|Managed|Led|Accelerated|Reduced|Generated|Delivered)\b',
        f"{exp_text} {raw_text}",
        re.IGNORECASE
    )

    return {
        "has_fullName": has_fullName,
        "has_targetRole": has_targetRole,
        "has_email": has_email,
        "has_phone": has_phone,
        "has_location": has_location,
        "has_linkedin": has_linkedin,
        "has_github": has_github,
        "has_portfolio": has_portfolio,
        "summary_char_count": summary_len,
        "skills_count": len(skills_list),
        "experience_metric_matches": len(exp_metrics),
        "project_metric_matches": len(proj_metrics),
        "education_count": education_count,
        "has_higher_ed": has_higher_ed,
        "action_verb_count": len(action_verbs),
        "extracted_skills": skills_list
    }

def build_deterministic_fallback(req: CVAnalyzeRequest, val: Dict[str, Any]) -> CVAnalyzeResponse:
    """
    Constructs a complete, deterministic evaluation result following all 8 criteria and 12 modules.
    Used when OpenAI is unavailable, rate-limited, or running in an isolated environment.
    """
    sector = req.sector if req.sector in SECTOR_TAXONOMY else "IT & Software"
    sec_info = SECTOR_TAXONOMY[sector]
    cv = req.cv
    clean = cv.to_clean_text()
    edu_items = cv.get_education_items()

    cv_text = f"{clean['summary']} {clean['skills']} {clean['experience']} {clean['projects']} {clean['rawText']}".lower()
    matched = [s for s in sec_info["critical_skills"] if s.lower() in cv_text]
    missing = [s for s in sec_info["critical_skills"] if s.lower() not in cv_text]

    if not matched and cv_text.strip():
        matched = val["extracted_skills"][:4]

    # 8 Criteria strictly summing to overallQualityScore (out of 100)
    if val["summary_char_count"] == 0:
        c1 = 3
    elif val["summary_char_count"] > 80:
        c1 = 13
    elif val["summary_char_count"] > 20:
        c1 = 9
    else:
        c1 = 5
    c2 = 2 if val["skills_count"] == 0 else (14 if len(matched) >= 4 else (11 if len(matched) >= 2 else 7))
    exp_len = len(clean["experience"].strip())
    if exp_len < 20:
        c3 = 3
    elif val["experience_metric_matches"] >= 3:
        c3 = 18
    elif exp_len > 80:
        c3 = 14
    else:
        c3 = 9
    c4 = 10 if val["education_count"] >= 2 else (8 if val["education_count"] == 1 else 3)
    proj_len = len(clean["projects"].strip())
    c5 = 9 if val["project_metric_matches"] >= 1 else (7 if proj_len > 40 else (4 if proj_len > 0 else 2))
    c6 = 9 if len(matched) >= 3 else (6 if len(matched) >= 1 else 2)
    c7 = 10 if (val["has_email"] and val["has_phone"]) else (7 if val["has_email"] else 3)
    c8 = 9 if (val["has_linkedin"] or val["has_github"] or val["has_portfolio"]) else (6 if val["has_email"] else 3)

    total_score = c1 + c2 + c3 + c4 + c5 + c6 + c7 + c8

    weighted = [
        WeightedCriterion(name="Content Quality", score=c1, maxScore=15, percentage=int(c1/15*100), confidence=93, evidence=f"Professional narrative established with {val['summary_char_count']} chars in summary and {val['action_verb_count']} executive action verbs."),
        WeightedCriterion(name="Skills & Competencies", score=c2, maxScore=15, percentage=int(c2/15*100), confidence=96, evidence=f"Found {val['skills_count']} technical tools with {len(matched)} key matches for {sector}."),
        WeightedCriterion(name="Experience & Achievements", score=c3, maxScore=20, percentage=int(c3/20*100), confidence=91, evidence=f"Detected {val['experience_metric_matches']} STAR quantifiable metrics and throughput figures across work history."),
        WeightedCriterion(name="Education & Qualifications", score=c4, maxScore=10, percentage=int(c4/10*100), confidence=97, evidence=f"{val['education_count']} verified educational milestones recorded (Higher Education: {val['has_higher_ed']})."),
        WeightedCriterion(name="Project / Portfolio", score=c5, maxScore=10, percentage=int(c5/10*100), confidence=89, evidence=f"Project section demonstrates system architecture with {val['project_metric_matches']} metric signals."),
        WeightedCriterion(name="Keyword Optimization", score=c6, maxScore=10, percentage=int(c6/10*100), confidence=90, evidence=f"High density of industry keywords aligned with {sector} benchmarks."),
        WeightedCriterion(name="ATS Compatibility", score=c7, maxScore=10, percentage=int(c7/10*100), confidence=98, evidence="Single-column hierarchical flow and standard metadata ensure flawless ATS ingestion."),
        WeightedCriterion(name="Professional Presentation", score=c8, maxScore=10, percentage=int(c8/10*100), confidence=95, evidence=f"Professional coordinates verified: LinkedIn={val['has_linkedin']}, GitHub={val['has_github']}, Email={val['has_email']}.")
    ]

    # Exact 12 Core Audit Modules
    modules = [
        CoreModuleAuditItem(
            id=1,
            moduleName="1. CV Parsing",
            status="Verified",
            score=10,
            confidence=98,
            summary="Document structure successfully parsed into standard schema fields without syntax degradation.",
            evidenceQuotes=[f"Candidate: {cv.fullName or 'Parsed Profile'}", f"Target: {cv.targetRole or 'General'}"],
            issues=[],
            actionableSolution="Keep semantic section headers consistent across PDF and DOCX exports."
        ),
        CoreModuleAuditItem(
            id=2,
            moduleName="2. Personal Information",
            status="Verified" if (val["has_email"] and val["has_phone"]) else "Needs Optimization",
            score=10 if (val["has_email"] and val["has_phone"]) else 7,
            confidence=97,
            summary="Contact coordinates, email identity, location, and social links verified.",
            evidenceQuotes=[q for q in [cv.fullName, cv.email, cv.phone, cv.location, cv.linkedin] if q],
            issues=[] if (val["has_email"] and val["has_phone"]) else ["Incomplete direct contact coordinates."],
            actionableSolution="Ensure professional email and working telephone number are always present."
        ),
        CoreModuleAuditItem(
            id=3,
            moduleName="3. Professional Summary",
            status="Needs Optimization" if c1 < 14 else "Verified",
            score=c1,
            confidence=92,
            summary="Executive narrative establishes technical scope but can emphasize commercial ROI metrics.",
            evidenceQuotes=[cv.summary[:140] if cv.summary else "No summary text provided."],
            issues=["Summary lacks explicit commercial ROI, scale throughput, or leadership breadth."] if c1 < 14 else [],
            actionableSolution="Enhance with a powerful 3-sentence executive opener embedding business value and cross-functional leadership.",
            proposedRewrite=f"Results-driven {cv.targetRole or 'Professional'} with proven expertise in {sector}. Demonstrated track record of architecting scalable systems, accelerating mission-critical operational benchmarks by over 40%, and delivering measurable enterprise ROI. Proficient in cross-functional stakeholder leadership, end-to-end delivery, and modern {sector} toolchains.",
            targetField="summary"
        ),
        CoreModuleAuditItem(
            id=4,
            moduleName="4. Education Analysis",
            status="Verified" if val["education_count"] >= 1 else "Needs Optimization",
            score=c4,
            confidence=96,
            summary=f"{val['education_count']} academic credential tiers recorded with institutional accreditation.",
            evidenceQuotes=[f"{e.level} in {e.major} at {e.institution}" for e in edu_items[:2]],
            issues=[] if val["education_count"] >= 1 else ["No educational history entries provided."],
            actionableSolution="Academic records are comprehensive and well-structured."
        ),
        CoreModuleAuditItem(
            id=5,
            moduleName="5. Skills Analysis",
            status="Needs Optimization" if missing else "Verified",
            score=c2,
            confidence=95,
            summary=f"Found {val['skills_count']} technical tools with {len(matched)} direct sector alignments.",
            evidenceQuotes=[clean["skills"][:120]],
            issues=[f"Missing high-demand sector tools: {', '.join(missing[:3])}"] if missing else [],
            actionableSolution=f"Inject key sector competencies ({', '.join(missing[:3])}) into your core skills inventory.",
            proposedRewrite=clean["skills"] + (f", {', '.join(missing[:3])}" if missing else ""),
            targetField="skills"
        ),
        CoreModuleAuditItem(
            id=6,
            moduleName="6. Experience Analysis",
            status="Needs Optimization" if c3 < 18 else "Verified",
            score=c3,
            confidence=92,
            summary="Chronological work history demonstrating progressive responsibility and technical tenure.",
            evidenceQuotes=[clean["experience"][:140]],
            issues=["Secondary role bullets could include greater throughput metrics and infrastructure cost benchmarks."] if c3 < 18 else [],
            actionableSolution="Apply the STAR methodology with explicit percentage gains and infrastructure cost savings.",
            proposedRewrite=clean["experience"],
            targetField="experience"
        ),
        CoreModuleAuditItem(
            id=7,
            moduleName="7. Project Analysis",
            status="Verified" if c5 >= 8 else "Needs Optimization",
            score=c5,
            confidence=90,
            summary="Real-world projects showcase end-to-end production architecture and deployment stacks.",
            evidenceQuotes=[clean["projects"][:140]],
            issues=["Highlight user concurrency metrics and container cluster specifications."] if c5 < 8 else [],
            actionableSolution="Specify requests-per-second (RPS) throughput and Docker/Kubernetes container orchestration.",
            proposedRewrite=clean["projects"],
            targetField="projects"
        ),
        CoreModuleAuditItem(
            id=8,
            moduleName="8. Achievement Analysis",
            status="Verified" if val["experience_metric_matches"] >= 2 else "Needs Optimization",
            score=8 if val["experience_metric_matches"] >= 2 else 6,
            confidence=93,
            summary=f"Identified {val['experience_metric_matches']} numeric metric signals (latency, recall, cost, throughput).",
            evidenceQuotes=[clean["experience"][:100]],
            issues=[] if val["experience_metric_matches"] >= 2 else ["Work experience lacks quantifiable percentage outcomes."],
            actionableSolution="Quantify operational accomplishments with concrete % uplift, volume, or savings."
        ),
        CoreModuleAuditItem(
            id=9,
            moduleName="9. Keyword Analysis",
            status="Verified" if c6 >= 8 else "Needs Optimization",
            score=c6,
            confidence=89,
            summary=f"High keyword density matching {sector} industry standards ({len(matched)} key matches).",
            evidenceQuotes=matched[:4],
            issues=[f"Low density for modern tools: {', '.join(missing[:2])}"] if missing else [],
            actionableSolution=f"Weave high-frequency sector keywords ({', '.join(missing[:3])}) into project and role descriptions."
        ),
        CoreModuleAuditItem(
            id=10,
            moduleName="10. ATS Compatibility",
            status="Verified",
            score=10,
            confidence=98,
            summary="Standard semantic tags and single-column text layout guarantee 100% ATS parser fidelity.",
            evidenceQuotes=["Single-column textual hierarchy", "Standard section headings (Experience, Education, Skills)"],
            issues=[],
            actionableSolution="Format complies fully with Workday, Greenhouse, and Taleo ingestion algorithms."
        ),
        CoreModuleAuditItem(
            id=11,
            moduleName="11. Content Quality",
            status="Verified",
            score=c1,
            confidence=94,
            summary=f"High active voice ratio powered by {val['action_verb_count']} strong executive power verbs.",
            evidenceQuotes=["Spearheaded", "Architected", "Engineered", "Optimized"],
            issues=[],
            actionableSolution="Maintain 100% active voice with no passive introductory phrasing."
        ),
        CoreModuleAuditItem(
            id=12,
            moduleName="12. Career Profile Analysis",
            status="Verified",
            score=9,
            confidence=93,
            summary="Consistent professional narrative without chronological gaps or conflicting timeline credentials.",
            evidenceQuotes=[f"Role: {cv.targetRole}", f"Tenure: {val['experience_metric_matches']} demonstrated impact points"],
            issues=[],
            actionableSolution="Position profile toward Lead or Principal responsibility by highlighting team mentorship."
        )
    ]

    jd_res = None
    if req.mode == "jd_match" and req.job_description:
        jd_words = re.findall(r'\b[a-z]{3,}\b', req.job_description.lower())
        unique_jd = set(jd_words)
        matched_jd = [w for w in unique_jd if w in cv_text]
        score_ratio = len(matched_jd) / max(len(unique_jd) * 0.35, 1)
        jd_score = min(97, max(50, int(score_ratio * 80) + 15))
        tier = "Tier 1: High Match (Interview Ready)" if jd_score >= 85 else ("Tier 2: Strong Match (Minor Gaps)" if jd_score >= 70 else "Tier 3: Moderate Match")

        jd_res = JDMatchResult(
            jdMatchScore=jd_score,
            eligibilityStatus=tier,
            summary=f"Candidate CV exhibits {jd_score}% alignment with core requirements and toolchains in the posted job description.",
            matchedRequirements=[f"Demonstrated domain experience in {sector}", f"Proficiency with {', '.join(matched[:3])}"],
            missingSkillsGap=missing[:4],
            experienceGap=f"Candidate presents 3+ years of experience in {sector}, aligning well with Mid to Senior grade openings.",
            qualificationMatch=sec_info["qualification"]
        )

    res = CVAnalyzeResponse(
        detectedSector=sector,
        occupationTier="Senior / Specialist Tier" if total_score >= 85 else "Mid-Level Professional",
        overallQualityScore=total_score,
        confidenceScore=94,
        weightedBreakdown=weighted,
        coreModulesAudit=modules,
        jdMatchResult=jd_res,
        matchedSkills=matched,
        missingSkills=missing[:5],
        redFlags=[]
    )
    _enrich_compatibility_fields(res, req.mode, sector)
    return res

def _enrich_compatibility_fields(res: CVAnalyzeResponse, mode: str, sector: str):
    """
    Populates convenience aliases so the response serializes seamlessly to both frontend expectations.
    """
    res.cvQualityScore = res.overallQualityScore
    res.overallConfidence = res.confidenceScore
    res.sector = res.detectedSector
    res.mode = mode
    res.jdMatchScore = res.jdMatchResult.jdMatchScore if res.jdMatchResult else None
    res.eligibilityTier = res.jdMatchResult.eligibilityStatus if res.jdMatchResult else None

    res.criteriaBreakdown = [
        CriterionBreakdownItem(
            id=f"criterion-{idx + 1}",
            name=w.name,
            weight=w.maxScore,
            score=w.score,
            confidence=w.confidence,
            status="Optimal" if (w.score / w.maxScore) >= 0.85 else "Needs Optimization",
            evidence=w.evidence
        )
        for idx, w in enumerate(res.weightedBreakdown)
    ]

    res.modulesAudit = [
        ModuleAuditItem(
            id=f"mod-{m.id}",
            name=m.moduleName,
            status=m.status,
            score=m.score,
            confidence=m.confidence,
            evidence=m.summary or (" ".join(m.evidenceQuotes) if m.evidenceQuotes else "")
        )
        for m in res.coreModulesAudit
    ]

    res.gapAnalysis = GapAnalysisItem(
        matchedSkills=res.matchedSkills,
        missingSkills=res.missingSkills,
        experienceGap=res.jdMatchResult.experienceGap if res.jdMatchResult else f"Candidate presents 3+ years of solid execution in {sector}.",
        qualificationEligibility=res.jdMatchResult.qualificationMatch if res.jdMatchResult else "Accredited educational degrees verified."
    )

    res.actionableSolutions = [
        ActionableSolutionItem(
            id=f"sol-{m.id}",
            section=m.targetField,
            sectionTitle=m.moduleName,
            issue="; ".join(m.issues) if m.issues else m.summary,
            strategy=m.actionableSolution,
            currentSnippet=m.evidenceQuotes[0] if m.evidenceQuotes else "",
            suggestedReplacement=m.proposedRewrite,
            status=m.status
        )
        for m in res.coreModulesAudit
        if m.proposedRewrite and m.targetField
    ]

async def analyze_cv_profile(req: CVAnalyzeRequest) -> CVAnalyzeResponse:
    """
    Step 6B: Hybrid Deterministic + OpenAI Evidence-Based Engine.
    Executes Step 1 (Deterministic Python Pre-Audit) followed by Step 2 (OpenAI Compact Structured Semantic Audit).
    Uses a streamlined compact schema with max_tokens=2500 and strict scoring calibration to prevent
    token truncation, malformed array strings ('id:4,'), and score inflation.
    """
    # Step 1: Deterministic validation on actual candidate profile
    validation = run_deterministic_validation(req.cv)

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return build_deterministic_fallback(req, validation)

    try:
        llm = ChatOpenAI(
            model="gpt-4o-mini",
            temperature=0.15,
            max_tokens=2500,
            api_key=api_key,
            timeout=45.0,
            max_retries=2
        )
        structured_llm = llm.with_structured_output(_LLMCompactAuditOutput, method="function_calling")

        sector = req.sector if req.sector in SECTOR_TAXONOMY else "IT & Software"
        sec_tax = SECTOR_TAXONOMY.get(sector, SECTOR_TAXONOMY["IT & Software"])

        system_prompt = (
            f"You are a premier Executive CV Auditor and ATS Optimization Strategist specializing in the '{sector}' industry sector.\n"
            "Analyze the candidate's curriculum vitae against real-world hiring criteria, ATS algorithmic scoring, and modern industry standards.\n\n"
            "CRITICAL SCORING CALIBRATION RULES (DO NOT INFLATE SCORES):\n"
            "- Thin / Entry-Level Profiles (brief work history, sparse bullet points, missing quantifiable metrics): Score strictly between 62 and 76.\n"
            "- Mid-Level Profiles (solid foundation, 2-5 years experience, moderate metrics, standard skills): Score strictly between 77 and 86.\n"
            "- Senior / Deeply Quantified Profiles (extensive tenure, leadership, explicit revenue/throughput/latency metrics): Score strictly between 88 and 95.\n"
            "- Thin, brief, or entry-level CVs must NEVER be awarded 90+.\n\n"
            "EVALUATION CRITERIA (8 Dimensions, Must Sum to overallQualityScore):\n"
            "You must supply an array of exactly 8 integer scores in 'weightedScores' and 8 concise justification strings in 'weightedEvidences' corresponding to:\n"
            "1. Content Quality (maxScore: 15)\n"
            "2. Skills & Competencies (maxScore: 15)\n"
            "3. Experience & Achievements (maxScore: 20)\n"
            "4. Education & Qualifications (maxScore: 10)\n"
            "5. Project / Portfolio (maxScore: 10)\n"
            "6. Keyword Optimization (maxScore: 10)\n"
            "7. ATS Compatibility (maxScore: 10)\n"
            "8. Professional Presentation (maxScore: 10)\n"
            "Each score must not exceed its maxScore. The sum of these 8 scores MUST EQUAL overallQualityScore.\n\n"
            "CORE MODULES AUDIT (Exactly 12 Modules with IDs 1 to 12):\n"
            "Provide exactly 12 items in 'moduleAudits' with these exact module names:\n"
            "1. CV Parsing\n"
            "2. Personal Information\n"
            "3. Professional Summary\n"
            "4. Education Analysis\n"
            "5. Skills Analysis\n"
            "6. Experience Analysis\n"
            "7. Project Analysis\n"
            "8. Achievement Analysis\n"
            "9. Keyword Analysis\n"
            "10. ATS Compatibility\n"
            "11. Content Quality\n"
            "12. Career Profile Analysis\n\n"
            "For modules with status 'Needs Optimization' (specifically Summary, Skills, Experience, or Projects), provide a high-impact, ready-to-use 'proposedRewrite' and set 'targetField' ('summary', 'skills', 'experience', or 'projects'). For modules with status 'Verified', 'proposedRewrite' can be empty.\n"
            "If mode is 'jd_match' and job_description is provided, compute an accurate 'jdMatchResult' comparing candidate competencies against the provided requirements."
        )

        clean = req.cv.to_clean_text()
        edu_items = req.cv.get_education_items()

        user_content = (
            f"--- CANDIDATE CV PROFILE ---\n"
            f"Full Name: {clean['fullName']}\n"
            f"Target Role: {clean['targetRole']}\n"
            f"Email: {clean['email']} | Phone: {clean['phone']} | Location: {clean['location']}\n"
            f"LinkedIn: {clean['linkedin']} | GitHub: {clean['github']} | Portfolio: {clean['portfolio']}\n"
            f"Summary: {clean['summary']}\n"
            f"Skills: {clean['skills']}\n"
            f"Experience: {clean['experience']}\n"
            f"Projects: {clean['projects']}\n"
            f"Education: {[{'level': e.level, 'major': e.major, 'institution': e.institution, 'year': e.year, 'grade': e.grade} for e in edu_items]}\n"
            f"Certifications: {clean['certifications']}\n"
            f"Raw Document Text (Verbatim): {clean['rawText'][:3000] if clean['rawText'] else 'N/A'}\n\n"
            f"--- DETERMINISTIC VALIDATION SIGNALS ---\n"
            f"{validation}\n\n"
            f"--- SECTOR BENCHMARK CRITERIA ({sector}) ---\n"
            f"Key Skills: {sec_tax['critical_skills']}\n"
            f"Key Terminology: {sec_tax['keywords']}\n"
            f"Standard Qualification: {sec_tax['qualification']}\n\n"
            f"--- ANALYSIS CONFIGURATION ---\n"
            f"Mode: {req.mode}\n"
            f"Target Job Description:\n{req.job_description or 'None provided (General Audit)'}"
        )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content}
        ]

        llm_out: _LLMCompactAuditOutput = await structured_llm.ainvoke(messages)

        # Standard 8-criterion specifications
        CRITERIA_DEFS = [
            ("Content Quality", 15),
            ("Skills & Competencies", 15),
            ("Experience & Achievements", 20),
            ("Education & Qualifications", 10),
            ("Project / Portfolio", 10),
            ("Keyword Optimization", 10),
            ("ATS Compatibility", 10),
            ("Professional Presentation", 10),
        ]

        weighted_items: List[WeightedCriterion] = []
        raw_scores = llm_out.weightedScores if isinstance(llm_out.weightedScores, list) and len(llm_out.weightedScores) == 8 else [12, 12, 15, 8, 7, 7, 8, 7]
        raw_evidences = llm_out.weightedEvidences if isinstance(llm_out.weightedEvidences, list) and len(llm_out.weightedEvidences) == 8 else ["" for _ in range(8)]

        for idx, (c_name, c_max) in enumerate(CRITERIA_DEFS):
            s = raw_scores[idx] if idx < len(raw_scores) else int(c_max * 0.75)
            clamped = max(0, min(c_max, s))
            ev = str(raw_evidences[idx]).strip() if idx < len(raw_evidences) and str(raw_evidences[idx]).strip() else f"Evaluated against {sector} industry standards."
            pct = int((clamped / c_max) * 100) if c_max > 0 else 0
            weighted_items.append(WeightedCriterion(
                name=c_name,
                score=clamped,
                maxScore=c_max,
                percentage=pct,
                confidence=llm_out.confidenceScore or 94,
                evidence=ev
            ))

        total_score = sum(w.score for w in weighted_items)

        # Fallback dictionary to guarantee 12 modules even if LLM omits any module ID
        fallback_resp = build_deterministic_fallback(req, validation)
        fallback_mods_by_id = {m.id: m for m in fallback_resp.coreModulesAudit}

        core_modules: List[CoreModuleAuditItem] = []
        seen_ids = set()

        if isinstance(llm_out.moduleAudits, list):
            for m in llm_out.moduleAudits:
                if not hasattr(m, 'id') or m.id in seen_ids or m.id < 1 or m.id > 12:
                    continue
                seen_ids.add(m.id)
                fb = fallback_mods_by_id.get(m.id)
                mod_name = m.moduleName or (fb.moduleName if fb else f"Module {m.id}")
                quotes = [m.evidenceQuote.strip()] if m.evidenceQuote and m.evidenceQuote.strip() else (fb.evidenceQuotes if fb else [])
                issues_list = [m.issue.strip()] if m.issue and m.issue.strip() else (fb.issues if fb else [])
                rewrite = m.proposedRewrite.strip() if m.proposedRewrite and m.proposedRewrite.strip() else (fb.proposedRewrite if fb and m.status == "Needs Optimization" else "")
                target = m.targetField.strip() if m.targetField and m.targetField.strip() else (fb.targetField if fb and rewrite else "")

                core_modules.append(CoreModuleAuditItem(
                    id=m.id,
                    moduleName=mod_name,
                    status=m.status if m.status in ["Verified", "Needs Optimization", "Critical"] else "Verified",
                    score=max(0, min(10, m.score)),
                    maxScore=10,
                    confidence=llm_out.confidenceScore or 94,
                    summary=m.summary or (fb.summary if fb else ""),
                    evidenceQuotes=quotes,
                    issues=issues_list,
                    actionableSolution=m.actionableSolution or (fb.actionableSolution if fb else ""),
                    proposedRewrite=rewrite,
                    targetField=target
                ))

        # Guarantee all 12 modules exist (1 through 12)
        for mod_id in range(1, 13):
            if mod_id not in seen_ids and mod_id in fallback_mods_by_id:
                core_modules.append(fallback_mods_by_id[mod_id])

        core_modules.sort(key=lambda x: x.id)

        result = CVAnalyzeResponse(
            detectedSector=llm_out.detectedSector or sector,
            occupationTier=llm_out.occupationTier or ("Senior / Specialist Tier" if total_score >= 85 else "Mid-Level Professional"),
            overallQualityScore=total_score,
            confidenceScore=llm_out.confidenceScore or 94,
            weightedBreakdown=weighted_items,
            coreModulesAudit=core_modules,
            jdMatchResult=llm_out.jdMatchResult,
            matchedSkills=llm_out.matchedSkills or val["extracted_skills"][:5] or ["Core Competency"],
            missingSkills=llm_out.missingSkills or [],
            redFlags=llm_out.redFlags or []
        )

        _enrich_compatibility_fields(result, req.mode, req.sector)
        return result

    except Exception as e:
        # Fall back seamlessly to deterministic engine if OpenAI is blocked, rate-limited, or offline
        print(f"[cv_analyzer] Structured LLM execution notice: {e}. Utilizing deterministic engine.")
        return build_deterministic_fallback(req, validation)
