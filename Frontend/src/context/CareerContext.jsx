import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  GLOBAL_LOCATIONS,
  getCountriesForRegion,
  getStatesForCountry,
  getCitiesForState,
  getDefaultGeoForRegion
} from '../data/globalLocations';
import { useAuth } from './AuthContext';
import {
  createUserApplication,
  fetchUserApplications,
  fetchUserCv,
  patchUserApplicationStatus,
  saveUserCv
} from '../services/api';

/**
 * 14 Universal Industry Sectors for Multi-Sector AI CV Analysis
 */
export const UNIVERSAL_SECTORS = [
  'IT & Software',
  'Healthcare',
  'Banking & Finance',
  'Engineering',
  'Education',
  'Legal',
  'Business & Management',
  'Research & Science',
  'Hospitality',
  'Manufacturing',
  'Marketing & Sales',
  'Agriculture & Environment',
  'Logistics & Supply Chain',
  'Design & Creative'
];

/**
 * Structured Baseline Work Experience Array
 */
export const initialExperience = [
  {
    id: 'exp-1',
    role: 'Lead Machine Learning Engineer',
    company: 'NeuralFin Intelligence Labs',
    duration: '2023 - Present',
    location: 'Dhaka, Bangladesh',
    description: `• Architected end-to-end real-time fraud risk classification platform processing 150,000+ daily financial events at sub-40ms P99 latency.
• Engineered generative synthetic anomaly pipelines utilizing contrastive loss, accelerating rare-fraud recall from 76% to 95.4%.
• Spearheaded Triton inference optimizations on Kubernetes auto-scaling clusters, achieving 34% reduction in GPU infrastructure costs.`
  },
  {
    id: 'exp-2',
    role: 'Senior AI & Data Systems Engineer',
    company: 'Quantum Analytics Asia',
    duration: '2021 - 2023',
    location: 'Dhaka, Bangladesh',
    description: `• Deployed domain-adapted conversational AI copilot and recommendation systems, enhancing client user engagement by 48%.
• Implemented automated model observability, data drift alerts, and CI/CD validation gates in PyTorch, reducing deployment downtime by 40%.`
  }
];

/**
 * Structured Baseline Key Projects Array
 */
export const initialProjects = [
  {
    id: 'proj-1',
    title: 'GuardianML — Real-Time Transaction Anomaly Detector',
    techStack: 'PyTorch, FastAPI, Redis, Kafka, Docker',
    link: 'https://github.com/mohammad-alamin/guardian-ml',
    description: `• Engineered an event-driven anomaly detector processing streaming fintech transaction logs with 99.4% precision.
• Built explainable AI dashboards using SHAP & LIME to provide audit-ready justifications for flagged transactions.`
  },
  {
    id: 'proj-2',
    title: 'NextGen Job Scraper & Scam Verifier',
    techStack: 'Python, BeautifulSoup, Tavily API, OpenAI GPT-4o, React',
    link: 'https://github.com/mohammad-alamin/job-verifier',
    description: `• Created an autonomous multi-source job intelligence crawler cross-referencing ghost postings against national company registries.
• Reduced applicant exposure to fraudulent recruitment operations by over 85% across South Asian job portals.`
  }
];

/**
 * Formats an array of structured experience objects into standard resume text blocks
 */
export const formatExperienceToString = (list) => {
  if (!Array.isArray(list)) return typeof list === 'string' ? list : '';
  return list.map((item) => {
    const header = [item.role, item.company, item.duration, item.location].filter(Boolean).join(' | ');
    const desc = item.description || '';
    return header ? `${header}\n${desc}`.trim() : desc.trim();
  }).filter(Boolean).join('\n\n');
};

/**
 * Formats an array of structured project objects into standard resume text blocks
 */
export const formatProjectsToString = (list) => {
  if (!Array.isArray(list)) return typeof list === 'string' ? list : '';
  return list.map((item) => {
    const parts = [];
    if (item.title) parts.push(item.title);
    if (item.techStack) parts.push(`Stack: ${item.techStack}`);
    if (item.link) parts.push(item.link);
    const header = parts.join(' | ');
    const desc = item.description || '';
    return header ? `${header}\n${desc}`.trim() : desc.trim();
  }).filter(Boolean).join('\n\n');
};

/**
 * Parses freeform experience string blocks into structured experience objects
 */
export const parseExperienceFromString = (text) => {
  if (Array.isArray(text)) return text;
  if (!text || typeof text !== 'string') return [];
  const blocks = text.trim().split(/\n\s*\n+/).filter(Boolean);
  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const headerLine = lines[0] || '';
    const parts = headerLine.split('|').map((p) => p.trim());
    return {
      id: `exp-${Date.now()}-${idx}`,
      role: parts[0] || '',
      company: parts[1] || '',
      duration: parts[2] || '',
      location: parts[3] || '',
      description: lines.slice(1).join('\n')
    };
  });
};

/**
 * Parses freeform projects string blocks into structured project objects
 */
export const parseProjectsFromString = (text) => {
  if (Array.isArray(text)) return text;
  if (!text || typeof text !== 'string') return [];
  const blocks = text.trim().split(/\n\s*\n+/).filter(Boolean);
  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const headerLine = lines[0] || '';
    const parts = headerLine.split('|').map((p) => p.trim());
    const title = parts[0] || '';
    let techStack = '';
    let link = '';
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i];
      if (part.toLowerCase().startsWith('stack:')) {
        techStack = part.replace(/^stack:\s*/i, '').trim();
      } else if (part.startsWith('http') || part.includes('github') || part.includes('.com')) {
        link = part.trim();
      } else if (!techStack) {
        techStack = part.trim();
      }
    }
    return {
      id: `proj-${Date.now()}-${idx}`,
      title,
      techStack,
      link,
      description: lines.slice(1).join('\n')
    };
  });
};

/**
 * Professional Baseline CV Data Schema with Multi-Level Education Support
 */
export const initialCvData = {
  fullName: 'Mohammad Al-Amin',
  targetRole: 'Senior AI / Machine Learning Engineer',
  email: 'mohammad.alamin.ai@example.com',
  phone: '+880 1712 345678',
  location: 'Dhaka, Bangladesh',
  linkedin: 'https://linkedin.com/in/mohammad-alamin-ai',
  github: 'https://github.com/mohammad-alamin',
  portfolio: 'https://alamin-ai.dev',
  summary:
    'Results-driven Machine Learning Engineer with 3+ years of experience designing, fine-tuning, and deploying high-throughput neural architectures, real-time fraud detection systems, and LLM-powered enterprise workflows. Proficient in PyTorch, distributed training, FastAPI microservices, and end-to-end MLOps pipelines.',
  skills:
    'Python, PyTorch, TensorFlow, FastAPI, Scikit-Learn, Hugging Face Transformers, Docker, Kubernetes, AWS SageMaker, PostgreSQL, LangChain, Vector DBs (Qdrant)',
  experience: initialExperience,
  projects: initialProjects,
  education: [
    {
      id: 'edu-1',
      level: "B.Sc. / Bachelor's (Honours)",
      major: 'Computer Science and Engineering',
      institution: 'Leading University',
      year: '2020 - 2024',
      grade: 'CGPA: 3.88 / 4.00'
    },
    {
      id: 'edu-2',
      level: 'HSC / Alim / Equivalent',
      major: 'Science',
      institution: 'Sylhet Govt. College',
      year: '2019',
      grade: 'GPA: 5.00 / 5.00'
    },
    {
      id: 'edu-3',
      level: 'SSC / Dakhil / Equivalent',
      major: 'Science',
      institution: 'Sylhet Govt. Pilot High School',
      year: '2017',
      grade: 'GPA: 5.00 / 5.00'
    }
  ],
  certifications: `AWS Certified Machine Learning – Specialty (2024)
DeepLearning.AI — Deep Learning & Generative AI Specialization (2023)
Stanford Online — Machine Learning Systems Engineering (2023)`,
  rawText: ''
};

/**
 * 10-Point Enterprise Job Filter Baseline
 */
export const initialJobFilters = {
  region: 'Asia',
  country: 'Bangladesh',
  state: 'Dhaka Division',
  city: 'Dhaka',
  jobType: 'All',
  employment: 'All',
  experience: 'All',
  industry: 'IT & Software',
  salary: 'Any Salary',
  workAuth: 'Any'
};

/**
 * Authentic Baseline Discovered Jobs for Live Jobs & ML Guard Feed (Initialized empty - 100% dynamic per candidate CV)
 */
export const initialLiveJobs = [];

/**
 * Baseline Audit & Scan History for ML Fraud Guard (Initialized empty - 100% dynamic per candidate CV)
 */
export const initialFraudScanHistory = [];

/**
 * Computes a dynamic CV fingerprint hash to instantly detect edits or uploads
 */
export const computeCvFingerprint = (cv, file) => {
  if (!cv) return 'empty';
  const name = (cv.fullName || '').trim().toLowerCase();
  const role = (cv.targetRole || '').trim().toLowerCase();
  const skills = typeof cv.skills === 'string' ? cv.skills.trim().toLowerCase() : JSON.stringify(cv.skills || []);
  const exp = typeof cv.experience === 'string' ? cv.experience.slice(0, 100) : JSON.stringify(cv.experience || []).slice(0, 100);
  const fileName = file?.name || '';
  const fileSample = (file?.rawText || '').slice(0, 200);
  return `${name}|${role}|${skills}|${exp}|${fileName}|${fileSample}`;
};

export const CareerContext = createContext(null);

export const CareerProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const hasUserEditedCvRef = useRef(false);
  const lastSyncedUserIdRef = useRef(null);

  // Shared app states
  const [cvData, setCvData] = useState(initialCvData);
  const [uploadedFile, setUploadedFile] = useState(null); // { name: string, type: string, url: string, rawText: string } | null
  const [careerTrajectories, setCareerTrajectories] = useState(null);
  const [jobFilters, setJobFilters] = useState(initialJobFilters);
  const [selectedJob, setSelectedJob] = useState(null);
  const [roadmapSteps, setRoadmapSteps] = useState([]);

  // Uploaded PDF CV Base64 & filename persistence for automatic Smart Apply attachment
  const [cvPdfBase64, setCvPdfBase64] = useState(() => {
    try {
      return localStorage.getItem('nextjob_cv_pdf_base64') || '';
    } catch {
      return '';
    }
  });
  const [cvPdfName, setCvPdfName] = useState(() => {
    try {
      return localStorage.getItem('nextjob_cv_pdf_name') || '';
    } catch {
      return '';
    }
  });

  const persistCvPdfLocally = (cleanB64, cleanName) => {
    try {
      if (cleanB64 && cleanB64.length < 2.5 * 1024 * 1024) {
        localStorage.setItem('nextjob_cv_pdf_base64', cleanB64);
        localStorage.setItem('nextjob_cv_pdf_name', cleanName);
      } else {
        localStorage.removeItem('nextjob_cv_pdf_base64');
        if (!cleanB64) {
          localStorage.removeItem('nextjob_cv_pdf_name');
        } else {
          localStorage.setItem('nextjob_cv_pdf_name', cleanName);
        }
      }
    } catch (err) {
      console.warn('[CareerContext] PDF localStorage quota notice:', err);
    }
  };

  const setUploadedCvPdf = (base64Str = '', fileName = '') => {
    const cleanB64 = typeof base64Str === 'string' ? base64Str : '';
    const cleanName = typeof fileName === 'string' ? fileName : '';
    hasUserEditedCvRef.current = true;
    setCvPdfBase64(cleanB64);
    setCvPdfName(cleanName);
    persistCvPdfLocally(cleanB64, cleanName);
  };

  // Autonomous HITL Smart Applications Tracker (persisted in localStorage)
  const [applications, setApplications] = useState(() => {
    try {
      const saved = localStorage.getItem('nextjob_applications');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const persistApplications = (list) => {
    try {
      localStorage.setItem('nextjob_applications', JSON.stringify(list));
    } catch (err) {
      console.warn('[CareerContext] Failed to persist applications:', err);
    }
  };

  // Live Jobs & Custom ML Scam Guard States
  const mlModelInfo = {
    modelName: 'Custom ML Guard',
    artifactFile: 'fake_job_models.joblib',
    metadataFile: 'metadata (2).json',
    ensemble: 'LogisticRegression (90%) + XGBoost (10%)',
    accuracy: '98.5%',
    rocAuc: '0.991',
    prAuc: '0.901',
    threshold: 0.831,
    status: 'Active (Online)'
  };

  const [liveJobs, setLiveJobs] = useState([]);
  const [fraudScanHistory, setFraudScanHistory] = useState([]);
  const [scamStats, setScamStats] = useState({
    verifiedCount: 0,
    blockedCount: 0,
    totalScanned: 0
  });

  // Dynamic CV Versioning & Fingerprint to automatically invalidate stale caches
  const [cvHash, setCvHash] = useState(() => computeCvFingerprint(initialCvData, null));
  const [cvVersion, setCvVersion] = useState(Date.now());

  // Invalidate stale career trajectories, jobs, audits, and caches
  const invalidateCvCaches = (newCv = cvData, newFile = uploadedFile) => {
    setCareerTrajectories(null);
    setCvAnalysis(null);
    setLiveJobs([]);
    setFraudScanHistory([]);
    setScamStats({ verifiedCount: 0, blockedCount: 0, totalScanned: 0 });
    setRoadmapsByRole({});
    try {
      localStorage.removeItem('career_scam_stats');
      localStorage.removeItem('career_fraud_scan_history');
      localStorage.removeItem('career_analysis_cache');
      localStorage.removeItem('career_live_jobs');
      localStorage.removeItem('career_completed_milestones');
    } catch (e) {
      console.warn('[CareerContext] Storage cleanup error:', e);
    }
    const newFingerprint = computeCvFingerprint(newCv, newFile);
    setCvHash(newFingerprint);
    setCvVersion(Date.now());
  };

  // Wrapped updater for uploadedFile that triggers cache invalidation
  const handleSetUploadedFile = (file) => {
    setUploadedFile(file);
    invalidateCvCaches(cvData, file);
  };

  // Wrapped updater for cvData that triggers cache invalidation
  const handleSetCvData = (updater) => {
    hasUserEditedCvRef.current = true;
    setCvData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      invalidateCvCaches(next, uploadedFile);
      return next;
    });
  };

  // Update live jobs and synchronize global ML Guard telemetry
  const updateLiveJobsWithTelemetry = (newJobs) => {
    if (!Array.isArray(newJobs)) return;
    setLiveJobs(newJobs);
    const safeCount = newJobs.filter((j) => j.safetyStatus === 'safe').length;
    const blockedCount = newJobs.filter((j) => j.safetyStatus === 'scam' || j.safetyStatus === 'warning').length;
    setScamStats((prev) => {
      const updated = {
        ...prev,
        verifiedCount: safeCount,
        blockedCount: Math.max(prev.blockedCount, blockedCount),
        totalScanned: Math.max(prev.totalScanned, newJobs.length + fraudScanHistory.length)
      };
      try {
        localStorage.setItem('career_scam_stats', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Log or update a Smart Apply or manual job application in CareerContext + localStorage
  const addApplication = (entry) => {
    if (!entry) return null;
    const nowIso = new Date().toISOString();
    const record = {
      id: entry.id || `app-${Date.now()}`,
      jobId: entry.jobId || entry.id || `job-${Date.now()}`,
      title: entry.title || 'Target Role',
      company: entry.company || 'Employer',
      location: entry.location || '',
      salary: entry.salary || '',
      method: entry.method || 'portal', // 'email' | 'portal' | 'saved'
      status: entry.status || 'Applied • Portal',
      appliedAt: entry.appliedAt || nowIso,
      appliedDate: entry.appliedDate || nowIso.split('T')[0],
      sentTo: entry.sentTo || '',
      sentFrom: entry.sentFrom || '',
      attachedFileName: entry.attachedFileName || cvPdfName || '',
      applyUrl: entry.applyUrl || '',
      source: entry.source || 'Live Jobs',
      matchScore: entry.matchScore || 85,
      subject: entry.subject || '',
      emailBody: entry.emailBody || '',
      coverLetter: entry.coverLetter || ''
    };

    setApplications((prev) => {
      const existingIdx = prev.findIndex(
        (a) =>
          (record.jobId && a.jobId === record.jobId) ||
          (a.title?.toLowerCase() === record.title?.toLowerCase() &&
            a.company?.toLowerCase() === record.company?.toLowerCase())
      );
      let next;
      if (existingIdx >= 0) {
        next = [...prev];
        next[existingIdx] = { ...next[existingIdx], ...record, id: next[existingIdx].id };
      } else {
        next = [record, ...prev];
      }
      persistApplications(next);
      return next;
    });

    if (isAuthenticated && user?.id) {
      createUserApplication(record)
        .then((res) => {
          const savedApp = res?.application;
          if (!savedApp) return;
          setApplications((prev) => {
            const next = prev.map((a) =>
              a.id === record.id ||
              (a.title?.toLowerCase() === savedApp.title?.toLowerCase() &&
                a.company?.toLowerCase() === savedApp.company?.toLowerCase())
                ? { ...a, ...savedApp }
                : a
            );
            persistApplications(next);
            return next;
          });
        })
        .catch((err) => {
          console.warn('[CareerContext] Failed to sync application to Neon:', err?.message);
        });
    }
    return record;
  };

  const updateApplicationStatus = (id, status) => {
    if (!id || !status) return;
    setApplications((prev) => {
      const next = prev.map((app) => (app.id === id ? { ...app, status } : app));
      persistApplications(next);
      return next;
    });

    if (isAuthenticated && user?.id && /^\d+$/.test(String(id))) {
      patchUserApplicationStatus(id, status).catch((err) => {
        console.warn('[CareerContext] Failed to update application status in Neon:', err?.message);
      });
    }
  };

  // Save a job directly into the Applications Tracker
  const saveJobToApplications = (job) => {
    if (!job) return false;
    const alreadySaved = applications.some(
      (app) => app.jobId === job.id || (app.title === job.title && app.company === job.company)
    );
    if (alreadySaved) {
      return false;
    }

    addApplication({
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary,
      method: 'saved',
      status: 'Draft',
      source: job.source || 'Live Jobs',
      applyUrl: job.applyUrl || '',
      matchScore: job.cvMatchScore || 85
    });
    return true;
  };

  const isJobSaved = (jobId) => {
    return applications.some((app) => app.jobId === jobId);
  };

  // Add a newly verified fraud scan result & sync telemetry to localStorage
  const addFraudScanResult = (result) => {
    if (!result) return;
    setFraudScanHistory((prev) => {
      const updated = [result, ...prev];
      try {
        localStorage.setItem('career_fraud_scan_history', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setScamStats((prev) => {
      const isBlocked = result.safetyStatus === 'scam' || result.safetyStatus === 'warning';
      const isSafe = result.safetyStatus === 'safe';
      const updated = {
        totalScanned: prev.totalScanned + 1,
        blockedCount: isBlocked ? prev.blockedCount + 1 : prev.blockedCount,
        verifiedCount: isSafe ? prev.verifiedCount + 1 : prev.verifiedCount
      };
      try {
        localStorage.setItem('career_scam_stats', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Universal Multi-Sector AI CV Analysis & Optimization states
  const [cvAnalysis, setCvAnalysis] = useState(null);
  const [analysisMode, setAnalysisMode] = useState('general'); // 'general' | 'jd_match'
  const [targetSector, setTargetSector] = useState('IT & Software');
  const [jobDescriptionText, setJobDescriptionText] = useState('');


  // Helper method to safely update any top-level key of cvData
  const updateCvField = (field, value) => {
    hasUserEditedCvRef.current = true;
    setCvData((prev) => ({
      ...prev,
      [field]: value
    }));
    invalidateCvCaches();
  };

  // One-click apply solution directly to CV section (summary, experience, projects, skills)
  const applyCvSolution = ({ section, replacementText }) => {
    if (!section || replacementText === undefined) return;
    hasUserEditedCvRef.current = true;
    setCvData((prev) => {
      if (section === 'experience') {
        const parsed = parseExperienceFromString(replacementText);
        return {
          ...prev,
          experience: parsed.length > 0 ? parsed : prev.experience
        };
      }
      if (section === 'projects') {
        const parsed = parseProjectsFromString(replacementText);
        return {
          ...prev,
          projects: parsed.length > 0 ? parsed : prev.projects
        };
      }
      return {
        ...prev,
        [section]: replacementText
      };
    });
    invalidateCvCaches();
  };

  // Add missing critical skill directly to CV skills list
  const addSkillToCv = (newSkill) => {
    if (!newSkill || typeof newSkill !== 'string') return;
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    hasUserEditedCvRef.current = true;

    setCvData((prev) => {
      const currentSkills = typeof prev.skills === 'string'
        ? prev.skills.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(prev.skills)
        ? [...prev.skills]
        : [];

      // Avoid case-insensitive duplicate
      const alreadyExists = currentSkills.some(
        (s) => s.toLowerCase() === trimmed.toLowerCase()
      );
      if (alreadyExists) return prev;

      const updatedSkills = [...currentSkills, trimmed].join(', ');
      return {
        ...prev,
        skills: updatedSkills
      };
    });
    invalidateCvCaches();
  };

  // Skill Gap & Interactive Learning Roadmap States
  const [selectedRoadmapPath, setSelectedRoadmapPath] = useState(null);
  const [roadmapsByRole, setRoadmapsByRole] = useState({});

  // Persistent Completed Milestones across roadmaps (persisted in localStorage)
  const [completedMilestones, setCompletedMilestones] = useState(() => {
    try {
      const saved = localStorage.getItem('career_completed_milestones');
      return saved ? JSON.parse(saved) : {};
    } catch (err) {
      console.warn('[CareerContext] Failed to parse completedMilestones from localStorage:', err);
      return {};
    }
  });

  const toggleMilestone = (milestoneId) => {
    if (!milestoneId) return;
    setCompletedMilestones((prev) => {
      const updated = {
        ...prev,
        [milestoneId]: !prev[milestoneId]
      };
      try {
        localStorage.setItem('career_completed_milestones', JSON.stringify(updated));
      } catch (err) {
        console.warn('[CareerContext] Failed to save completedMilestones to localStorage:', err);
      }
      return updated;
    });
  };

  // Sync learned skill directly into CV skills with user feedback toast
  const syncSkillToCV = (skillName, options = {}) => {
    if (!skillName || typeof skillName !== 'string') return false;
    const trimmed = skillName.trim();
    if (!trimmed) return false;

    const { preserveRoadmap = false, customToast = null } = options;
    let alreadyExists = false;
    hasUserEditedCvRef.current = true;

    setCvData((prev) => {
      const currentSkills = typeof prev.skills === 'string'
        ? prev.skills.split(',').map((s) => s.trim()).filter(Boolean)
        : Array.isArray(prev.skills)
        ? [...prev.skills]
        : [];

      if (currentSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
        alreadyExists = true;
        return prev;
      }

      const updatedSkills = [...currentSkills, trimmed].join(', ');
      const nextCv = {
        ...prev,
        skills: updatedSkills
      };
      if (preserveRoadmap) {
        setCvHash(computeCvFingerprint(nextCv, uploadedFile));
        setCvAnalysis(null);
      }
      return nextCv;
    });

    if (alreadyExists) {
      if (!preserveRoadmap) {
        toast(`"${trimmed}" is already present in your CV skills.`, { icon: 'ℹ️' });
      }
      return false;
    } else {
      toast.success(customToast || `Added ${trimmed} to your Verified CV Profile`, { icon: '🚀' });
      if (!preserveRoadmap) {
        invalidateCvCaches();
      }
      return true;
    }
  };

  const resetCvData = () => {
    hasUserEditedCvRef.current = true;
    setCvData(initialCvData);
    setUploadedFile(null);
    setUploadedCvPdf('', '');
    setCvAnalysis(null);
    setCareerTrajectories(null);
    setCvVersion(Date.now());
  };

  // Sync CV and Job Applications from Neon PostgreSQL upon authentication
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      lastSyncedUserIdRef.current = null;
      return;
    }
    if (lastSyncedUserIdRef.current === user.id) {
      return;
    }
    lastSyncedUserIdRef.current = user.id;

    let active = true;
    Promise.allSettled([fetchUserCv(), fetchUserApplications()]).then(([cvRes, appsRes]) => {
      if (!active) return;

      if (cvRes.status === 'fulfilled' && cvRes.value?.hasProfile && cvRes.value?.profile) {
        const dbProfile = cvRes.value.profile;
        hasUserEditedCvRef.current = false;
        setCvData(dbProfile);
        const dbPdf = cvRes.value.cvPdfBase64 || '';
        const dbFileName = cvRes.value.cvFileName || '';
        setCvPdfBase64(dbPdf);
        setCvPdfName(dbFileName);
        persistCvPdfLocally(dbPdf, dbFileName);
        setCvHash(computeCvFingerprint(dbProfile, null));
        setCvVersion(Date.now());
      } else if (cvRes.status === 'fulfilled' && !cvRes.value?.hasProfile) {
        // Pre-fill new user profile name/email cleanly if still at sample defaults
        setCvData((prev) => ({
          ...prev,
          fullName: user.fullName || prev.fullName,
          email: user.email || prev.email
        }));
      }

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value?.applications)) {
        setApplications(appsRes.value.applications);
        persistApplications(appsRes.value.applications);
      }
    });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.fullName, user?.email]);

  // Debounced Neon PostgreSQL sync when user edits CV or uploads a new PDF
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !hasUserEditedCvRef.current) {
      return;
    }
    const timer = setTimeout(() => {
      saveUserCv({
        profile: cvData,
        cvPdfBase64,
        cvFileName: cvPdfName
      }).catch((err) => {
        console.warn('[CareerContext] Failed to sync CV to Neon:', err?.message);
      });
    }, 700);

    return () => clearTimeout(timer);
  }, [cvData, cvPdfBase64, cvPdfName, isAuthenticated, user?.id]);

  // Helper method to update job filters with intelligent geographic cascading
  const updateFilter = (key, value) => {
    setJobFilters((prev) => {
      if (key === 'region') {
        const { country, state, city } = getDefaultGeoForRegion(value);
        return {
          ...prev,
          region: value,
          country,
          state,
          city
        };
      }

      if (key === 'country') {
        const states = getStatesForCountry(prev.region, value);
        const newState = states[0] || '';
        const cities = getCitiesForState(prev.region, value, newState);
        const newCity = cities[0] || '';
        return {
          ...prev,
          country: value,
          state: newState,
          city: newCity
        };
      }

      if (key === 'state') {
        const cities = getCitiesForState(prev.region, prev.country, value);
        const newCity = cities[0] || '';
        return {
          ...prev,
          state: value,
          city: newCity
        };
      }

      return {
        ...prev,
        [key]: value
      };
    });
  };

  const resetFilters = () => {
    setJobFilters(initialJobFilters);
  };

  const value = {
    // Complete CV State & handlers
    cvData,
    setCvData: handleSetCvData,
    rawSetCvData: setCvData,
    updateCvField,
    applyCvSolution,
    addSkillToCv,
    resetCvData,

    // Dynamic CV Versioning, Fingerprint & Cache Invalidation
    cvHash,
    cvVersion,
    setCvVersion,
    invalidateCvCaches,

    // Uploaded Original Document & Base64 PDF State
    uploadedFile,
    setUploadedFile: handleSetUploadedFile,
    rawSetUploadedFile: setUploadedFile,
    cvPdfBase64,
    cvPdfName,
    setUploadedCvPdf,

    // Dynamic Career Trajectories (with careerPaths alias)
    careerTrajectories,
    setCareerTrajectories,
    careerPaths: careerTrajectories,
    setCareerPaths: setCareerTrajectories,

    // Dynamic Multi-Entry Experience & Project Formatters
    formatExperienceToString,
    formatProjectsToString,
    parseExperienceFromString,
    parseProjectsFromString,

    // Universal Multi-Sector AI CV Analysis & Optimization State
    cvAnalysis,
    setCvAnalysis,
    analysisMode,
    setAnalysisMode,
    targetSector,
    setTargetSector,
    jobDescriptionText,
    setJobDescriptionText,

    // Enterprise 10-Point Job Filters
    jobFilters,
    setJobFilters,
    updateFilter,
    resetFilters,

    // Backward-compatibility aliases for existing components
    selectedRegion: jobFilters.region,
    selectedCountry: jobFilters.country,
    setSelectedRegion: (r) => updateFilter('region', r),
    setSelectedCountry: (c) => updateFilter('country', c),

    // Job selection & Radar
    selectedJob,
    setSelectedJob,

    // Roadmap & Steps
    roadmapSteps,
    setRoadmapSteps,

    // Skill Gap & Interactive Learning Roadmap
    selectedRoadmapPath,
    setSelectedRoadmapPath,
    roadmapsByRole,
    setRoadmapsByRole,
    completedMilestones,
    setCompletedMilestones,
    toggleMilestone,
    syncSkillToCV,

    // Live Jobs & ML Scam Guard
    mlModelInfo,
    liveJobs,
    setLiveJobs,
    updateLiveJobsWithTelemetry,
    fraudScanHistory,
    setFraudScanHistory,
    scamStats,
    setScamStats,
    saveJobToApplications,
    isJobSaved,
    addFraudScanResult,

    // Autonomous HITL Applications Tracker
    applications,
    setApplications,
    addApplication,
    updateApplicationStatus,
    applicationDrafts: applications,
    setApplicationDrafts: setApplications
  };

  return (
    <CareerContext.Provider value={value}>
      {children}
    </CareerContext.Provider>
  );
};

export const useCareerContext = () => {
  const context = useContext(CareerContext);
  if (!context) {
    throw new Error('useCareerContext must be used within a CareerProvider');
  }
  return context;
};

// Ergonomic alias
export const useCareer = useCareerContext;

export default CareerContext;
