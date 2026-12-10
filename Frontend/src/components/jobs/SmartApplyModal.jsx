import React, { useEffect, useState } from 'react';
import {
  X,
  Zap,
  Mail,
  Globe,
  FileText,
  Paperclip,
  Send,
  Copy,
  Download,
  ExternalLink,
  CheckCircle2,
  Loader2,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  ClipboardCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useCareer } from '../../context/CareerContext';
import {
  analyzeSmartApply,
  executeSmartApplySend,
  triggerPortalAutofill
} from '../../services/api';

const ANALYSIS_STEPS = [
  'Analyzing circular requirements',
  'Detecting application method',
  'Drafting tailored email & cover letter',
  'Attaching CV PDF'
];

const downloadBase64Pdf = (base64Data, fileName = 'Candidate_CV.pdf') => {
  if (!base64Data) return;
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const byteChars = atob(cleanB64);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNums);
  const blob = new Blob([byteArray], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const formatApiError = (err) => {
  const detail = err?.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const loc = Array.isArray(d?.loc) ? d.loc.join('.') : '';
        return loc ? `${loc}: ${d?.msg || 'Validation error'}` : (d?.msg || JSON.stringify(d));
      })
      .join(' | ');
  }
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return err?.message || 'Unexpected application error';
};

export const SmartApplyModal = ({ job, isOpen, onClose }) => {
  const { user } = useAuth();
  const {
    cvData,
    uploadedFile,
    cvPdfBase64,
    cvPdfName,
    addApplication
  } = useCareer();

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [applicationMode, setApplicationMode] = useState('portal'); // 'email' | 'portal'
  const [detectedMode, setDetectedMode] = useState('portal');
  const [portalPlatform, setPortalPlatform] = useState('Company Career Portal');
  const [apiErrorBanner, setApiErrorBanner] = useState('');

  // Editable HITL draft states
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPassword, setSenderPassword] = useState('');
  const [showCustomSender, setShowCustomSender] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [portalAnswers, setPortalAnswers] = useState([]);
  const [alignmentHighlights, setAlignmentHighlights] = useState([]);

  // Dispatch & Playwright Auto-Fill states
  const [isSending, setIsSending] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [autofillResult, setAutofillResult] = useState(null);

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  // Run analysis whenever modal opens for a job
  useEffect(() => {
    if (!isOpen || !job) return;
    let active = true;
    setDispatchResult(null);
    setAutofillResult(null);
    setApiErrorBanner('');
    setIsAnalyzing(true);
    setStepIndex(0);

    const stepInterval = setInterval(() => {
      setStepIndex((prev) => (prev < ANALYSIS_STEPS.length - 1 ? prev + 1 : prev));
    }, 450);

    analyzeSmartApply(cvData, job, uploadedFile)
      .then((res) => {
        if (!active || !res) return;
        const mode = res.applicationMode === 'email' ? 'email' : 'portal';
        setDetectedMode(mode);
        setApplicationMode(mode);
        setPortalPlatform(res.portalPlatform || job.sourcePlatform || 'Company Career Portal');
        setToEmail(res.detectedEmail || '');
        setSubject(res.subject || `Application for ${job.title} – ${cvData?.fullName || 'Candidate'}`);
        setEmailBody(res.emailBody || '');
        setCoverLetter(res.coverLetter || '');
        setPortalAnswers(Array.isArray(res.portalFormAnswers) ? res.portalFormAnswers : []);
        setAlignmentHighlights(Array.isArray(res.alignmentHighlights) ? res.alignmentHighlights : []);
      })
      .catch((err) => {
        if (!active) return;
        const readableErr = formatApiError(err);
        setApiErrorBanner(readableErr);
        toast.error(`Could not prepare Smart Apply draft: ${readableErr}`);
      })
      .finally(() => {
        clearInterval(stepInterval);
        if (active) {
          setStepIndex(ANALYSIS_STEPS.length - 1);
          setIsAnalyzing(false);
        }
      });

    return () => {
      active = false;
      clearInterval(stepInterval);
    };
  }, [isOpen, job?.id]);

  if (!isOpen || !job) return null;

  const fallbackPdfName = `${(cvData?.fullName || 'Candidate').replace(/\s+/g, '_')}_Resume.pdf`;
  const activePdfLabel = cvPdfName || fallbackPdfName;

  const handleCopyText = (text, label = 'Copied to clipboard!') => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    toast.success(label, { icon: '📋' });
  };

  const handleDownloadCoverLetterTxt = () => {
    const blob = new Blob([coverLetter || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(cvData?.fullName || 'Candidate').replace(/\s+/g, '_')}_Cover_Letter.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Cover letter downloaded!');
  };

  const handleDownloadAttachedPdf = async () => {
    if (cvPdfBase64) {
      downloadBase64Pdf(cvPdfBase64, activePdfLabel);
      toast.success(`Downloaded ${activePdfLabel}`);
      return;
    }
    try {
      const res = await executeSmartApplySend({
        toEmail: '',
        subject,
        emailBody,
        coverLetter,
        cvData,
        uploadedFile,
        cvPdfBase64: '',
        cvFileName: activePdfLabel,
        job
      });
      if (res?.generatedPdfBase64) {
        downloadBase64Pdf(res.generatedPdfBase64, res.attachedFileName || activePdfLabel);
        toast.success(`Downloaded ${res.attachedFileName || activePdfLabel}`);
      }
    } catch (err) {
      toast.error(`Could not generate PDF: ${err.message}`);
    }
  };

  const handleApproveAndSendEmail = async () => {
    if (!toEmail || !toEmail.includes('@')) {
      toast.error('Please enter a valid recruiter/HR email address.');
      return;
    }

    setIsSending(true);
    const toastId = toast.loading(`Preparing & dispatching application to ${toEmail}...`, { id: 'smart-apply-send' });

    try {
      const res = await executeSmartApplySend({
        toEmail: toEmail.trim(),
        subject,
        emailBody,
        coverLetter,
        cvData,
        uploadedFile,
        cvPdfBase64,
        cvFileName: activePdfLabel,
        job,
        senderEmail: senderEmail.trim(),
        senderPassword: senderPassword.trim(),
        replyToEmail: senderEmail.trim() || cvData?.email || ''
      });

      setDispatchResult(res);

      if (res.status === 'sent') {
        toast.success(
          `Sent from ${res.sentFrom} to ${res.sentTo} with ${res.attachedFileName}`,
          { id: toastId, duration: 5000 }
        );
        addApplication?.({
          jobId: job.id,
          title: job.title,
          company: job.company,
          location: job.location,
          salary: job.salary,
          method: 'email',
          status: 'Applied • Email Sent',
          appliedAt: res.sentAt || new Date().toISOString(),
          sentTo: res.sentTo,
          sentFrom: res.sentFrom,
          attachedFileName: res.attachedFileName,
          applyUrl: job.applyUrl || '',
          source: job.sourcePlatform || job.source || 'Direct Email',
          matchScore: job.cvMatchScore || 85,
          subject,
          emailBody,
          coverLetter
        });
      } else {
        // Graceful fallback_ready: download CV PDF, copy email body, open Gmail compose
        if (res.generatedPdfBase64) {
          downloadBase64Pdf(res.generatedPdfBase64, res.attachedFileName || activePdfLabel);
        } else if (cvPdfBase64) {
          downloadBase64Pdf(cvPdfBase64, activePdfLabel);
        }
        navigator.clipboard?.writeText(emailBody || '');
        const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
          toEmail.trim()
        )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(emailBody)}`;
        window.open(gmailUrl, '_blank', 'noopener,noreferrer');

        toast.success(
          `CV PDF downloaded & Gmail compose opened for ${toEmail.trim()}!`,
          { id: toastId, duration: 5000 }
        );

        addApplication?.({
          jobId: job.id,
          title: job.title,
          company: job.company,
          location: job.location,
          salary: job.salary,
          method: 'email',
          status: 'Applied • Email Drafted',
          appliedAt: res.sentAt || new Date().toISOString(),
          sentTo: toEmail.trim(),
          sentFrom: res.sentFrom || cvData?.email || 'Gmail Compose',
          attachedFileName: res.attachedFileName || activePdfLabel,
          applyUrl: job.applyUrl || '',
          source: 'Direct Email',
          matchScore: job.cvMatchScore || 85,
          subject,
          emailBody,
          coverLetter
        });
      }
    } catch (error) {
      const readableErr = formatApiError(error);
      setApiErrorBanner(readableErr);
      toast.error(`Dispatch error: ${readableErr}`, { id: toastId });
    } finally {
      setIsSending(false);
    }
  };

  const handleMarkPortalSubmitted = () => {
    addApplication?.({
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary,
      method: 'portal',
      status: 'Applied • Portal',
      appliedAt: new Date().toISOString(),
      sentTo: job.domainHostname || job.company,
      attachedFileName: activePdfLabel,
      applyUrl: job.applyUrl || '',
      source: portalPlatform || job.sourcePlatform || 'Career Portal',
      matchScore: job.cvMatchScore || 85,
      subject,
      emailBody,
      coverLetter
    });
    toast.success(`Logged "${job.title}" as Applied • Portal in Applications!`, { icon: '✅' });
    onClose?.();
  };

  const handleOneClickCopyAndOpen = async ({ autoTriggered = false } = {}) => {
    try {
      if (coverLetter) {
        navigator.clipboard?.writeText(coverLetter);
      }
      await handleDownloadAttachedPdf();
      if (job.applyUrl) {
        window.open(job.applyUrl, '_blank', 'noopener,noreferrer');
      }
      addApplication?.({
        jobId: job.id,
        title: job.title,
        company: job.company,
        location: job.location,
        salary: job.salary,
        method: 'portal',
        status: 'Applied • Portal',
        appliedAt: new Date().toISOString(),
        sentTo: job.domainHostname || job.company,
        attachedFileName: activePdfLabel,
        applyUrl: job.applyUrl || '',
        source: portalPlatform || job.sourcePlatform || 'Career Portal',
        matchScore: job.cvMatchScore || 85,
        subject,
        emailBody,
        coverLetter
      });
      toast.success(
        autoTriggered
          ? 'Cover letter copied, CV PDF downloaded, and portal opened in your browser!'
          : 'Cover letter copied, CV PDF downloaded, portal opened & logged as Applied • Portal!',
        { icon: '⚡', duration: 4500 }
      );
    } catch (err) {
      toast.error(`Fallback portal open notice: ${formatApiError(err)}`);
    }
  };

  const handleAutoFillPortal = async () => {
    if (!job.applyUrl) {
      toast.error('No direct portal URL available on this listing.');
      return;
    }

    setIsAutoFilling(true);
    setAutofillResult(null);
    const toastId = toast.loading('Launching HITL Chromium browser & auto-filling portal form...', {
      id: 'portal-autofill'
    });

    try {
      const res = await triggerPortalAutofill({
        applyUrl: job.applyUrl,
        cvData,
        uploadedFile,
        coverLetter,
        cvPdfBase64,
        cvFileName: activePdfLabel
      });

      setAutofillResult(res);

      if (res?.status === 'browser_opened') {
        const filledLabel = (res.filledFields || []).length > 0
          ? res.filledFields.join(', ')
          : 'Browser opened';
        toast.success(
          `Portal opened! Auto-filled: ${filledLabel}${res.attachedCv ? ' (CV PDF attached)' : ''}`,
          { id: toastId, duration: 6000 }
        );
      } else if (res?.status === 'social_post_opened') {
        if (coverLetter) {
          navigator.clipboard?.writeText(coverLetter);
        }
        await handleDownloadAttachedPdf();
        toast.success(
          res.message || 'Job announcement opened. Cover Letter copied and CV PDF downloaded!',
          { id: toastId, icon: '📌', duration: 6000 }
        );
      } else if (res?.status === 'open_in_user_browser') {
        toast(res.message || 'Opening directly in your main browser with Cover Letter copied & CV PDF ready...', {
          id: toastId,
          icon: '🌐',
          duration: 5000
        });
        await handleOneClickCopyAndOpen({ autoTriggered: true });
      } else {
        toast('Playwright Chromium unavailable — switching to 1-Click Copy & Open Portal!', {
          id: toastId,
          icon: '⚡',
          duration: 4000
        });
        await handleOneClickCopyAndOpen({ autoTriggered: true });
      }
    } catch (error) {
      toast('Browser auto-fill unavailable — switching to 1-Click Copy & Open Portal!', {
        id: toastId,
        icon: '⚡',
        duration: 4000
      });
      await handleOneClickCopyAndOpen({ autoTriggered: true });
    } finally {
      setIsAutoFilling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div
        className="bg-white border border-gray-200 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden text-gray-900"
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-apply-title"
      >
        {/* HEADER */}
        <div className="p-5 sm:p-6 pb-4 border-b border-gray-100 flex items-start justify-between gap-4 shrink-0 bg-white">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-gray-900 text-white">
                <Zap className="w-3 h-3 text-emerald-400" />
                HITL Smart Apply
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3 h-3" />
                Human Approval Required Before Dispatch
              </span>
            </div>
            <h2 id="smart-apply-title" className="text-lg sm:text-xl font-bold text-gray-900 leading-snug">
              {job.title} <span className="font-normal text-gray-500">at</span> {job.company}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-ghost btn-circle text-gray-400 hover:text-gray-900 hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-gray-50/40">
          {isAnalyzing ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 space-y-5 text-center shadow-2xs">
              <Loader2 className="w-9 h-9 animate-spin text-gray-900 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-gray-900">
                  Preparing Tailored Application Package...
                </h3>
                <p className="text-xs text-gray-500">
                  Matching {cvData?.fullName || 'your CV'} against {job.company}&apos;s job circular
                </p>
              </div>
              <div className="max-w-md mx-auto space-y-2 text-left">
                {ANALYSIS_STEPS.map((label, idx) => {
                  const done = idx < stepIndex;
                  const current = idx === stepIndex;
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs ${
                        done
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                          : current
                          ? 'bg-gray-900 text-white border-gray-900 font-semibold'
                          : 'bg-gray-50 border-gray-200 text-gray-400'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : current ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0" />
                      )}
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {/* Application Method Banner & Interactive Mode Switcher */}
              <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    detectedMode === 'email' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-800 border border-gray-200'
                  }`}>
                    {detectedMode === 'email' ? <Mail className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-gray-900 block">
                      {detectedMode === 'email'
                        ? `Direct Email Detected (${toEmail})`
                        : `Portal Form Detected (${portalPlatform})`}
                    </span>
                    <p className="text-[11px] text-gray-500">
                      {detectedMode === 'email'
                        ? 'Recruiter email extracted from circular. Review draft below before dispatching.'
                        : 'Apply on the official portal using your tailored Cover Letter & Q&A, or switch to Email if you have an HR address.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setApplicationMode('email')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      applicationMode === 'email'
                        ? 'bg-gray-900 text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Draft</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplicationMode('portal')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      applicationMode === 'portal'
                        ? 'bg-gray-900 text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Cover Letter &amp; Portal</span>
                  </button>
                </div>
              </div>

              {apiErrorBanner && (
                <div className="rounded-xl p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{apiErrorBanner}</span>
                </div>
              )}

              {/* Compact Matched Skill Chips (Max 5-6) */}
              {alignmentHighlights.length > 0 && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-1.5 flex-wrap text-[11px]">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800 mr-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Matched Skills:
                  </span>
                  {alignmentHighlights.slice(0, 6).map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800 font-semibold shadow-2xs"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              {/* Dispatch Confirmation Banner */}
              {dispatchResult && (
                <div className={`rounded-2xl p-4 border text-xs space-y-1.5 ${
                  dispatchResult.status === 'sent'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}>
                  <div className="flex items-center gap-2 font-bold">
                    {dispatchResult.status === 'sent' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600" />
                    )}
                    <span>
                      {dispatchResult.status === 'sent'
                        ? `Sent from ${dispatchResult.sentFrom} to ${dispatchResult.sentTo} with ${dispatchResult.attachedFileName}`
                        : 'Fallback Dispatch Ready (PDF Downloaded & Gmail Compose Opened)'}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">{dispatchResult.message}</p>
                </div>
              )}

              {/* TAB 1: TAILORED EMAIL DRAFT */}
              {applicationMode === 'email' && (
                <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-2xs">
                  {/* From Badge + Optional Multi-User Override */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-gray-500 uppercase tracking-wider text-[11px]">From:</span>
                      <span className="px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-800 font-semibold border border-gray-200">
                        {senderEmail || (user?.smtpConfigured ? `${user.smtpEmail} (Personal SMTP)` : 'Configured Gmail SMTP')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCustomSender(!showCustomSender)}
                      className="text-[11px] font-semibold text-gray-600 hover:text-gray-900 underline self-start sm:self-auto"
                    >
                      {showCustomSender ? 'Hide Custom Sender' : 'Use Different Sender Account'}
                    </button>
                  </div>

                  {showCustomSender && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-600 block">
                          Sender Gmail / SMTP Email
                        </label>
                        <input
                          type="email"
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                          placeholder="your.email@gmail.com"
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-gray-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-600 block">
                          SMTP App Password
                        </label>
                        <input
                          type="password"
                          value={senderPassword}
                          onChange={(e) => setSenderPassword(e.target.value)}
                          placeholder="Optional per-user App Password"
                          className="w-full text-xs px-3 py-1.5 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-1 focus:ring-gray-900"
                        />
                      </div>
                    </div>
                  )}

                  {/* To & Subject */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-gray-600 uppercase tracking-wider block">
                        To (Recruiter / HR Email)
                      </label>
                      <input
                        type="email"
                        value={toEmail}
                        onChange={(e) => setToEmail(e.target.value)}
                        placeholder="hr@company.com"
                        className="w-full text-xs px-3 py-2 rounded-xl border border-gray-200 bg-gray-50/60 focus:bg-white focus:outline-none focus:ring-1 focus:ring-gray-900 font-medium"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-gray-600 uppercase tracking-wider block">
                        Email Subject
                      </label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-gray-200 bg-gray-50/60 focus:bg-white focus:outline-none focus:ring-1 focus:ring-gray-900 font-medium"
                      />
                    </div>
                  </div>

                  {/* Email Body */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                        Tailored Email Body (Editable)
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCopyText(emailBody, 'Email body copied!')}
                        className="text-[11px] font-semibold text-gray-600 hover:text-gray-900 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Body</span>
                      </button>
                    </div>
                    <textarea
                      rows={8}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="w-full text-xs leading-relaxed p-3 rounded-xl border border-gray-200 bg-gray-50/60 focus:bg-white focus:outline-none focus:ring-1 focus:ring-gray-900"
                    />
                  </div>

                  {/* Verified Attachment Card */}
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-emerald-900">
                      <Paperclip className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div>
                        <span className="font-bold block">
                          📎 {activePdfLabel} • PDF Ready &amp; Auto-Attached
                        </span>
                        <span className="text-[11px] text-emerald-700">
                          {cvPdfBase64
                            ? 'Using your exact uploaded PDF CV from My CV.'
                            : 'Auto-generating formatted single-page PDF resume from your CV profile.'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadAttachedPdf}
                      className="btn btn-xs btn-outline border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-lg gap-1 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>Preview PDF</span>
                    </button>
                  </div>

                  {/* Email CTA */}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleApproveAndSendEmail}
                      disabled={isSending}
                      className="btn btn-sm bg-gray-900 hover:bg-black text-white rounded-xl px-5 h-10 font-semibold gap-2 shadow-xs"
                    >
                      {isSending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                          <span>Dispatching Email...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4 text-emerald-400" />
                          <span>Approve &amp; Send Email with CV PDF</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: COVER LETTER & PORTAL QUICK-FILL */}
              {applicationMode === 'portal' && (
                <div className="space-y-4">
                  {/* Cover Letter Card */}
                  <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                        Tailored Cover Letter (Editable)
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyText(coverLetter, 'Cover letter copied!')}
                          className="btn btn-xs btn-outline border-gray-300 text-gray-700 hover:bg-gray-100 rounded-lg gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Cover Letter</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCoverLetterTxt}
                          className="btn btn-xs btn-outline border-gray-300 text-gray-700 hover:bg-gray-100 rounded-lg gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download Cover Letter (.txt)</span>
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={9}
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      className="w-full text-xs leading-relaxed p-3 rounded-xl border border-gray-200 bg-gray-50/60 focus:bg-white focus:outline-none focus:ring-1 focus:ring-gray-900"
                    />
                  </div>

                  {/* Quick-Copy Portal Screening Answers */}
                  {portalAnswers.length > 0 && (
                    <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3 shadow-2xs">
                      <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                        Quick-Copy Portal Screening Answers
                      </h3>
                      <div className="space-y-2.5">
                        {portalAnswers.map((qa, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-gray-900">{qa.question}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(qa.answer, 'Answer copied!')}
                                className="btn btn-xs btn-ghost text-gray-600 hover:text-gray-900 gap-1 shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </button>
                            </div>
                            <p className="text-xs text-gray-600 leading-relaxed">{qa.answer}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Playwright HITL Auto-Fill Status Banner */}
                  {(autofillResult?.status === 'browser_opened' || autofillResult?.status === 'social_post_opened') && (
                    <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 space-y-2.5 text-xs text-emerald-950 shadow-2xs">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 font-bold text-emerald-900">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {autofillResult.status === 'social_post_opened'
                                ? 'Social Job Post Opened — Cover Letter Copied & CV PDF Downloaded'
                                : 'Google Chrome Opened for Human-in-the-Loop Review'}
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-800 leading-relaxed">
                            {autofillResult.message}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap pt-1">
                            {(autofillResult.filledFields || []).map((f, fIdx) => (
                              <span key={fIdx} className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-800">
                                ✓ {f}
                              </span>
                            ))}
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              autofillResult.attachedCv
                                ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                                : 'bg-amber-50 border-amber-200 text-amber-800'
                            }`}>
                              {autofillResult.attachedCv ? `📎 ${activePdfLabel} Attached` : `📎 ${activePdfLabel} Ready`}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleMarkPortalSubmitted}
                          className="btn btn-sm bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl px-4 font-semibold gap-1.5 text-xs shrink-0"
                        >
                          <ClipboardCheck className="w-4 h-4" />
                          <span>Confirm Once Submitted in Browser</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Portal Action Buttons (Primary HITL Auto-Fill + Secondary 1-Click Fallback) */}
                  <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3 shadow-2xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={handleAutoFillPortal}
                        disabled={isAutoFilling || !job.applyUrl}
                        className="btn btn-sm bg-gray-900 hover:bg-black text-white rounded-xl h-10 font-semibold gap-2 text-xs shadow-xs w-full"
                      >
                        {isAutoFilling ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                            <span>Auto-Filling Portal Form...</span>
                          </>
                        ) : (
                          <span>🤖 Auto-Fill Portal Form (HITL)</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOneClickCopyAndOpen({ autoTriggered: false })}
                        className="btn btn-sm btn-outline border-gray-300 text-gray-800 hover:bg-gray-100 rounded-xl h-10 font-semibold gap-2 text-xs w-full"
                      >
                        <span>⚡ 1-Click Copy Cover Letter &amp; Open Link</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={handleDownloadAttachedPdf}
                        className="btn btn-xs btn-ghost text-gray-600 hover:text-gray-900 gap-1.5 text-[11px] font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Attached CV PDF ({activePdfLabel})</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleMarkPortalSubmitted}
                        className="btn btn-xs btn-outline border-emerald-300 text-emerald-800 hover:bg-emerald-50 rounded-lg px-3 font-semibold gap-1 text-[11px]"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Confirm Once Submitted in Browser</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SmartApplyModal;
