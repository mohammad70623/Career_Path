import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ALL_CITIES_OPTION,
  ALL_REGIONS_OPTION,
  ALL_STATES_OPTION,
  GLOBAL_REMOTE_COUNTRY,
  GLOBAL_REMOTE_REGION,
  getCountryIndeed,
  getCountryMeta,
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
 * Blank Starter Work Experience / Projects Arrays (No hardcoded demo resumes)
 */
export const initialExperience = [];

export const initialProjects = [];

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
 * Clean starter CV template — pre-fills only the authenticated user's name & email when provided.
 */
export const createEmptyCvTemplate = (user = null) => ({
  fullName: user?.fullName || '',
  targetRole: '',
  email: user?.email || '',
  phone: '',
  location: '',
  linkedin: '',
  github: '',
  portfolio: '',
  summary: '',
  skills: '',
  experience: [],
  projects: [],
  education: [],
  certifications: '',
  rawText: ''
});

export const initialCvData = createEmptyCvTemplate();

/**
 * 10-Point Enterprise Job Filter Baseline
 */
export const initialJobFilters = {
  region: 'Asia',
  country: 'Bangladesh',
  countryIndeed: 'Bangladesh',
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
  const cvSaveTimerRef = useRef(null);
  const skipNextAutoSaveRef = useRef(false);

  // Shared app states
  const [cvData, setCvData] = useState(() => createEmptyCvTemplate(user));
  const [uploadedFile, setUploadedFile] = useState(null); // { name: string, type: string, url: string, rawText: string } | null
  const [hasSavedCv, setHasSavedCv] = useState(false);
  const [isCvHydrating, setIsCvHydrating] = useState(() => Boolean(isAuthenticated));
  const [cvSyncState, setCvSyncState] = useState({ status: 'idle', updatedAt: null });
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

  // Wrapped updater for cvData that optionally skips cache invalidation when desired
  const handleSetCvData = (updater, options = {}) => {
    const { markDirty = true, invalidateCaches = true } = options;
    if (markDirty) {
      hasUserEditedCvRef.current = true;
    } else {
      skipNextAutoSaveRef.current = true;
    }
    setCvData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (invalidateCaches) {
        invalidateCvCaches(next, uploadedFile);
      } else {
        setCvHash(computeCvFingerprint(next, uploadedFile));
        setCvVersion(Date.now());
      }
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

  // Explicit cloud save helper for immediate persistence after AI Apply/Enhance/Save clicks
  const saveCvToCloud = async (overrideCv = null, options = {}) => {
    if (!isAuthenticated || !user?.id) return null;
    if (cvSaveTimerRef.current) {
      clearTimeout(cvSaveTimerRef.current);
      cvSaveTimerRef.current = null;
    }

    const targetCv = overrideCv || cvData;
    const pdfToSend = options.cvPdfBase64 !== undefined ? options.cvPdfBase64 : cvPdfBase64;
    const fileNameToSend = options.cvFileName !== undefined ? options.cvFileName : (cvPdfName || uploadedFile?.name || '');
    const rawTextToSend = options.rawText !== undefined ? options.rawText : (targetCv?.rawText || uploadedFile?.rawText || '');

    setCvSyncState((prev) => ({ ...prev, status: 'saving' }));
    try {
      const res = await saveUserCv({
        profile: targetCv,
        cvPdfBase64: pdfToSend,
        cvFileName: fileNameToSend,
        originalFilename: fileNameToSend,
        rawText: rawTextToSend,
        sourceMode: options.sourceMode || (uploadedFile ? 'upload' : 'manual'),
        targetRegion: jobFilters?.region,
        targetSector,
        latestAnalysis: options.latestAnalysis !== undefined ? options.latestAnalysis : cvAnalysis
      });
      hasUserEditedCvRef.current = false;
      setHasSavedCv(true);
      const updatedAt = res?.updatedAt || res?.updated_at || new Date().toISOString();
      setCvSyncState({ status: 'saved', updatedAt });
      return res;
    } catch (err) {
      console.warn('[CareerContext] Cloud save error:', err?.message);
      setCvSyncState((prev) => ({ ...prev, status: 'error' }));
      return null;
    }
  };

  // One-click apply solution directly to CV section (summary, experience, projects, skills) + immediate save
  const applyCvSolution = ({ section, replacementText }) => {
    if (!section || replacementText === undefined) return;
    hasUserEditedCvRef.current = true;
    let nextCvSnapshot = null;
    setCvData((prev) => {
      let next;
      if (section === 'experience') {
        const parsed = parseExperienceFromString(replacementText);
        next = {
          ...prev,
          experience: parsed.length > 0 ? parsed : prev.experience
        };
      } else if (section === 'projects') {
        const parsed = parseProjectsFromString(replacementText);
        next = {
          ...prev,
          projects: parsed.length > 0 ? parsed : prev.projects
        };
      } else {
        next = {
          ...prev,
          [section]: replacementText
        };
      }
      nextCvSnapshot = next;
      return next;
    });
    invalidateCvCaches(nextCvSnapshot || cvData, uploadedFile);
    if (nextCvSnapshot && isAuthenticated && user?.id) {
      saveCvToCloud(nextCvSnapshot);
    }
  };

  // Add missing critical skill directly to CV skills list + persist
  const addSkillToCv = (newSkill) => {
    if (!newSkill || typeof newSkill !== 'string') return;
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    hasUserEditedCvRef.current = true;
    let nextCvSnapshot = null;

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
      nextCvSnapshot = {
        ...prev,
        skills: updatedSkills
      };
      return nextCvSnapshot;
    });
    invalidateCvCaches(nextCvSnapshot || cvData, uploadedFile);
    if (nextCvSnapshot && isAuthenticated && user?.id) {
      saveCvToCloud(nextCvSnapshot);
    }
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
    const cleanTemplate = createEmptyCvTemplate(user);
    hasUserEditedCvRef.current = true;
    setCvData(cleanTemplate);
    setUploadedFile(null);
    setUploadedCvPdf('', '');
    setCvAnalysis(null);
    setCareerTrajectories(null);
    setHasSavedCv(false);
    setCvVersion(Date.now());
  };

  // Fetch & hydrate saved CV from PostgreSQL on login/mount
  const refreshSavedCv = async () => {
    if (!isAuthenticated || !user?.id) return null;
    setIsCvHydrating(true);
    setCvSyncState((prev) => ({ ...prev, status: 'loading' }));

    try {
      const cvRes = await fetchUserCv();
      const hasPersisted = Boolean(
        cvRes?.has_saved_cv || (cvRes?.hasProfile && (cvRes?.cv_data || cvRes?.profile))
      );
      const dbProfile = cvRes?.cv_data || cvRes?.profile;

      if (hasPersisted && dbProfile) {
        const hydratedCv = {
          ...createEmptyCvTemplate(user),
          ...dbProfile,
          rawText: cvRes?.raw_text || dbProfile?.rawText || ''
        };
        hasUserEditedCvRef.current = false;
        skipNextAutoSaveRef.current = true;
        setCvData(hydratedCv);

        const dbPdf = cvRes?.cvPdfBase64 || '';
        const dbFileName = cvRes?.original_filename || cvRes?.cvFileName || '';
        setCvPdfBase64(dbPdf);
        setCvPdfName(dbFileName);
        persistCvPdfLocally(dbPdf, dbFileName);

        if (dbFileName || dbPdf) {
          setUploadedFile({
            name: dbFileName || 'Uploaded_CV.pdf',
            type: dbFileName.toLowerCase().endsWith('.docx')
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'application/pdf',
            url: dbPdf.startsWith('data:') ? dbPdf : '',
            rawText: hydratedCv.rawText || ''
          });
        } else {
          setUploadedFile(null);
        }

        if (cvRes?.latest_analysis) {
          setCvAnalysis(cvRes.latest_analysis);
        }

        setHasSavedCv(true);
        setCvSyncState({
          status: 'saved',
          updatedAt: cvRes?.updatedAt || cvRes?.updated_at || null
        });
        setCvHash(computeCvFingerprint(hydratedCv, null));
        setCvVersion(Date.now());
        return hydratedCv;
      }

      const starterCv = createEmptyCvTemplate(user);
      hasUserEditedCvRef.current = false;
      skipNextAutoSaveRef.current = true;
      setCvData(starterCv);
      setUploadedFile(null);
      setCvPdfBase64('');
      setCvPdfName('');
      persistCvPdfLocally('', '');
      setCvAnalysis(null);
      setHasSavedCv(false);
      setCvSyncState({ status: 'idle', updatedAt: null });
      setCvHash(computeCvFingerprint(starterCv, null));
      setCvVersion(Date.now());
      return starterCv;
    } catch (err) {
      console.warn('[CareerContext] Failed to hydrate CV from PostgreSQL:', err?.message);
      setCvSyncState((prev) => ({ ...prev, status: 'error' }));
      return null;
    } finally {
      setIsCvHydrating(false);
    }
  };

  // Sync CV and Job Applications from PostgreSQL upon authentication (and reset cleanly on logout)
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      if (cvSaveTimerRef.current) {
        clearTimeout(cvSaveTimerRef.current);
        cvSaveTimerRef.current = null;
      }
      lastSyncedUserIdRef.current = null;
      hasUserEditedCvRef.current = false;
      skipNextAutoSaveRef.current = true;
      const blank = createEmptyCvTemplate(null);
      setCvData(blank);
      setUploadedFile(null);
      setCvPdfBase64('');
      setCvPdfName('');
      persistCvPdfLocally('', '');
      setCvAnalysis(null);
      setCareerTrajectories(null);
      setLiveJobs([]);
      setApplications([]);
      persistApplications([]);
      setHasSavedCv(false);
      setIsCvHydrating(false);
      setCvSyncState({ status: 'idle', updatedAt: null });
      setCvHash(computeCvFingerprint(blank, null));
      return;
    }

    if (lastSyncedUserIdRef.current === user.id) {
      return;
    }
    lastSyncedUserIdRef.current = user.id;

    let active = true;
    setIsCvHydrating(true);
    setCvSyncState({ status: 'loading', updatedAt: null });
    // Clear any previous user's in-memory CV immediately while loading the signed-in account's CV
    setCvData(createEmptyCvTemplate(user));
    setUploadedFile(null);
    setCvAnalysis(null);
    setCareerTrajectories(null);
    setLiveJobs([]);

    Promise.allSettled([fetchUserCv(), fetchUserApplications()]).then(([cvRes, appsRes]) => {
      if (!active) return;

      if (cvRes.status === 'fulfilled') {
        const val = cvRes.value;
        const hasPersisted = Boolean(
          val?.has_saved_cv || (val?.hasProfile && (val?.cv_data || val?.profile))
        );
        const dbProfile = val?.cv_data || val?.profile;

        if (hasPersisted && dbProfile) {
          const hydratedCv = {
            ...createEmptyCvTemplate(user),
            ...dbProfile,
            rawText: val?.raw_text || dbProfile?.rawText || ''
          };
          hasUserEditedCvRef.current = false;
          skipNextAutoSaveRef.current = true;
          setCvData(hydratedCv);
          const dbPdf = val?.cvPdfBase64 || '';
          const dbFileName = val?.original_filename || val?.cvFileName || '';
          setCvPdfBase64(dbPdf);
          setCvPdfName(dbFileName);
          persistCvPdfLocally(dbPdf, dbFileName);

          if (dbFileName || dbPdf) {
            setUploadedFile({
              name: dbFileName || 'Uploaded_CV.pdf',
              type: dbFileName.toLowerCase().endsWith('.docx')
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : 'application/pdf',
              url: dbPdf.startsWith('data:') ? dbPdf : '',
              rawText: hydratedCv.rawText || ''
            });
          } else {
            setUploadedFile(null);
          }

          if (val?.latest_analysis) {
            setCvAnalysis(val.latest_analysis);
          }

          setHasSavedCv(true);
          setCvSyncState({
            status: 'saved',
            updatedAt: val?.updatedAt || val?.updated_at || null
          });
          setCvHash(computeCvFingerprint(hydratedCv, null));
          setCvVersion(Date.now());
        } else {
          const starterCv = createEmptyCvTemplate(user);
          hasUserEditedCvRef.current = false;
          skipNextAutoSaveRef.current = true;
          setCvData(starterCv);
          setUploadedFile(null);
          setCvPdfBase64('');
          setCvPdfName('');
          persistCvPdfLocally('', '');
          setHasSavedCv(false);
          setCvSyncState({ status: 'idle', updatedAt: null });
          setCvHash(computeCvFingerprint(starterCv, null));
          setCvVersion(Date.now());
        }
      }

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value?.applications)) {
        setApplications(appsRes.value.applications);
        persistApplications(appsRes.value.applications);
      }

      setIsCvHydrating(false);
    });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.fullName, user?.email]);

  // Debounced PostgreSQL sync (~1.5s) whenever user edits CV or uploads a PDF
  useEffect(() => {
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    if (!isAuthenticated || !user?.id || isCvHydrating || !hasUserEditedCvRef.current) {
      return;
    }

    setCvSyncState((prev) => ({ ...prev, status: 'saving' }));
    if (cvSaveTimerRef.current) {
      clearTimeout(cvSaveTimerRef.current);
    }

    cvSaveTimerRef.current = setTimeout(() => {
      saveCvToCloud(cvData);
    }, 1500);

    return () => {
      if (cvSaveTimerRef.current) {
        clearTimeout(cvSaveTimerRef.current);
      }
    };
  }, [cvData, cvPdfBase64, cvPdfName, isAuthenticated, user?.id, isCvHydrating]);

  // Helper method to update job filters with intelligent geographic cascading
  const updateFilter = (key, value) => {
    setJobFilters((prev) => {
      if (key === 'region') {
        if (value === ALL_REGIONS_OPTION) {
          return {
            ...prev,
            region: ALL_REGIONS_OPTION,
            country:
              prev.country && prev.country !== GLOBAL_REMOTE_COUNTRY
                ? prev.country
                : 'Bangladesh',
            countryIndeed: getCountryIndeed(
              prev.country && prev.country !== GLOBAL_REMOTE_COUNTRY
                ? prev.country
                : 'Bangladesh'
            ),
            state:
              prev.country && prev.country !== GLOBAL_REMOTE_COUNTRY
                ? prev.state || ALL_STATES_OPTION
                : ALL_STATES_OPTION,
            city:
              prev.country && prev.country !== GLOBAL_REMOTE_COUNTRY
                ? prev.city || ALL_CITIES_OPTION
                : ALL_CITIES_OPTION
          };
        }
        const { country, state, city } = getDefaultGeoForRegion(value);
        return {
          ...prev,
          region: value,
          country,
          countryIndeed: getCountryIndeed(country),
          state,
          city,
          jobType: value === GLOBAL_REMOTE_REGION ? 'Remote' : prev.jobType
        };
      }

      if (key === 'country') {
        const meta = getCountryMeta(value);
        return {
          ...prev,
          region:
            prev.region === ALL_REGIONS_OPTION
              ? ALL_REGIONS_OPTION
              : meta?.region || prev.region,
          country: value,
          countryIndeed: getCountryIndeed(value),
          state: ALL_STATES_OPTION,
          city: ALL_CITIES_OPTION
        };
      }

      if (key === 'state') {
        return {
          ...prev,
          state: value || ALL_STATES_OPTION,
          city: ALL_CITIES_OPTION
        };
      }

      return {
        ...prev,
        [key]: value
      };
    });
  };

  const applyLocationPreset = (preset) => {
    if (!preset) return;
    setJobFilters((prev) => ({
      ...prev,
      region: preset.region || prev.region,
      country: preset.country || prev.country,
      countryIndeed: getCountryIndeed(preset.country || prev.country),
      state: preset.state || ALL_STATES_OPTION,
      city: preset.city || ALL_CITIES_OPTION,
      ...(preset.jobType ? { jobType: preset.jobType } : {})
    }));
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
    saveCvToCloud,
    refreshSavedCv,
    hasSavedCv,
    isCvHydrating,
    cvSyncState,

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
    applyLocationPreset,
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
