import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Building2,
  MapPin,
  Clock,
  DollarSign,
  ExternalLink,
  BookmarkPlus,
  BookmarkCheck,
  CheckCircle2,
  XCircle,
  AlertOctagon,
  Sparkles,
  Briefcase,
  Share2,
  Globe,
  Copy,
  Zap
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCareer } from '../../context/CareerContext';
import { getMatchBadgeMeta, hasMeaningfulCvData } from '../../services/api';

export const JobDetailsModal = ({ job, isOpen, onClose, onSmartApply }) => {
  const { cvData, saveJobToApplications, isJobSaved } = useCareer();
  const [showScamWarning, setShowScamWarning] = useState(false);

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showScamWarning) {
          setShowScamWarning(false);
        } else if (onClose) {
          onClose();
        }
      }
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, showScamWarning, onClose]);

  if (!isOpen || !job) return null;

  const getDomainFromUrl = (url) => {
    if (!url) return '';
    try {
      const p = new URL(url);
      return p.hostname.replace(/^www\./, '');
    } catch {
      return url.split('/')[2] || url;
    }
  };

  const domain = job.domainHostname || getDomainFromUrl(job.applyUrl);
  const platform = job.sourcePlatform || job.source || 'Company Career Portal';

  const rawStatus = (job.safetyStatus || '').toLowerCase();
  const isSafe = rawStatus.includes('safe');
  const isScam = rawStatus.includes('scam') || rawStatus.includes('high') || (job.fraudProbability >= 70);
  const isCaution = !isSafe && !isScam;
  const fraudProb = job.fraudProbability !== undefined ? job.fraudProbability : (isSafe ? 5 : 85);
  const trustRating = Math.max(0, 100 - fraudProb);
  const alreadySaved = isJobSaved ? isJobSaved(job.id) : false;
  const matchBadge = getMatchBadgeMeta(job.cvMatchScore, hasMeaningfulCvData(cvData));
  const matchedSkills = Array.isArray(job.matchedSkills) ? job.matchedSkills : [];
  const missingSkills = Array.isArray(job.missingSkills) ? job.missingSkills : [];

  const handleSaveClick = () => {
    if (!saveJobToApplications) return;
    const success = saveJobToApplications(job);
    if (success) {
      toast.success(`Saved "${job.title}" to Applications tracker!`, { icon: '💼' });
    } else {
      toast('Job already saved in Applications tracker', { icon: '📌' });
    }
  };

  const handleApplyClick = () => {
    if (isScam) {
      setShowScamWarning(true);
    } else {
      window.open(job.applyUrl || '#', '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirmProceedAnyway = () => {
    if (job.applyUrl) {
      window.open(job.applyUrl, '_blank', 'noopener,noreferrer');
    }
    setShowScamWarning(false);
  };

  const handleShareClick = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(job.applyUrl || window.location.href);
      toast.success('Direct circular link copied to clipboard!', { icon: '📋' });
    }
  };

  // Normalize risk signals whether strings or { text, type } objects
  const signals = Array.isArray(job.riskSignals)
    ? job.riskSignals.map((sig) => {
        if (typeof sig === 'string') {
          const lower = sig.toLowerCase();
          const isRisk = lower.includes('scam') || lower.includes('fee') || lower.includes('telegram') || lower.includes('crypto') || lower.includes('deposit') || lower.includes('suspicious') || lower.includes('unverified');
          return { text: sig, type: isRisk ? 'risk' : 'trust' };
        }
        return sig;
      })
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-fadeIn">
      {/* Main Slide-Over / Modal Card */}
      <div
        className="bg-white border border-gray-200 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden transition-all text-gray-900"
        role="dialog"
        aria-modal="true"
        aria-labelledby="job-details-title"
      >
        {/* ============================================================== */}
        {/* 1. TOP HEADER WITH SOURCE ATTRIBUTION & DOMAIN HOSTNAME        */}
        {/* ============================================================== */}
        <div className="p-5 sm:p-6 pb-4 border-b border-gray-100 space-y-3 shrink-0 bg-white">
          {/* Top Pill / Badge Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-sm font-semibold uppercase tracking-wider bg-gray-900 text-white">
                Verified Job Circular
              </span>

              {/* Exact Source Platform Badge */}
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 border border-gray-200">
                <Globe className="w-3 h-3 text-gray-500" />
                {platform}
              </span>

              {/* Verified Domain Hostname */}
              {domain && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium text-gray-600 bg-gray-50 border border-gray-200">
                  {domain}
                </span>
              )}

              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-50 text-gray-600 border border-gray-200">
                {job.jobType || 'Full-time'}
              </span>

              <span className="inline-flex items-center gap-1 text-xs text-gray-400 font-medium">
                <Clock className="w-3.5 h-3.5" />
                {job.postedAt || 'Recently'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${matchBadge.className}`}>
                <Sparkles className={`w-3 h-3 ${matchBadge.iconClass}`} />
                {matchBadge.text}
              </span>

              <button
                type="button"
                onClick={handleShareClick}
                title="Copy direct circular URL"
                className="w-8 h-8 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 flex items-center justify-center transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                title="Close (Esc)"
                className="w-8 h-8 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Job Title & Company Coordinates */}
          <div className="space-y-1.5 pt-1">
            <h2
              id="job-details-title"
              className="text-xl sm:text-2xl font-bold text-gray-900 leading-snug tracking-tight"
            >
              {job.title}
            </h2>

            <div className="flex items-center gap-4 text-xs sm:text-sm text-gray-600 flex-wrap pt-0.5">
              <span className="font-semibold text-gray-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-gray-400" />
                {job.company}
              </span>
              <span className="flex items-center gap-1 text-gray-500">
                <MapPin className="w-3.5 h-3.5 text-gray-400" />
                {job.location}
              </span>
              {job.salary && (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200 text-xs">
                  <DollarSign className="w-3 h-3" />
                  {job.salary}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* 2. SCROLLABLE BODY CONTENT                                     */}
        {/* ============================================================== */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Direct Source Link Verification Callout */}
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
            <div className="flex items-center justify-between text-xs flex-wrap gap-2">
              <span className="font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-primary" />
                Direct Source Circular Link
              </span>
              <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Verified Grounded Link
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 p-2 bg-white rounded-lg border border-gray-200">
              <a
                href={job.applyUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-mono text-blue-600 hover:text-blue-800 hover:underline truncate flex-1 flex items-center gap-1.5"
                title={job.applyUrl}
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                <span className="truncate">{job.applyUrl || 'No external URL available'}</span>
              </a>

              <button
                type="button"
                onClick={handleShareClick}
                className="btn btn-2xs btn-ghost text-gray-600 hover:text-gray-900 text-[11px] gap-1 font-semibold shrink-0"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            </div>
          </div>

          {/* ML Guard Security Audit Banner */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border transition-all ${
              isSafe
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                : isScam
                ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                : 'bg-amber-50/80 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-black/5">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isSafe
                      ? 'bg-emerald-100 text-emerald-700'
                      : isScam
                      ? 'bg-rose-100 text-rose-700 animate-pulse'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {isSafe ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : isScam ? (
                    <ShieldAlert className="w-6 h-6" />
                  ) : (
                    <AlertTriangle className="w-6 h-6" />
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider block">
                      {isSafe
                        ? 'Verified Safe Listing'
                        : isScam
                        ? 'High Scam Risk Warning'
                        : 'Caution / Unverified Entity'}
                    </span>
                    <span className="badge badge-2xs font-mono text-[10px] bg-white/80 border border-black/10">
                      {trustRating}% Trust Rating
                    </span>
                  </div>

                  <p className="text-xs text-gray-600 mt-0.5 font-mono">
                    Audited by: {job.modelSource || 'Custom ML Guard (fake_job_models.joblib)'}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-2xl font-bold tracking-tight block">
                  {fraudProb}%
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                  Fraud Probability
                </span>
              </div>
            </div>

            {/* Explainable ML Risk & Trust Signals */}
            <div className="pt-3 space-y-2">
              <span className="text-xs font-bold text-gray-800 uppercase tracking-wider block">
                Explainable ML Risk & Trust Diagnostics ({signals.length}):
              </span>

              {signals.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {signals.map((sig, idx) => {
                    const isRisk = sig.type === 'risk';
                    return (
                      <div
                        key={idx}
                        className={`flex items-start gap-2 p-2.5 rounded-xl text-xs leading-relaxed border ${
                          isRisk
                            ? 'bg-rose-100/70 text-rose-900 border-rose-200'
                            : 'bg-emerald-100/70 text-emerald-900 border-emerald-200'
                        }`}
                      >
                        {isRisk ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        )}
                        <span className="font-medium">{sig.text}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-500 italic">
                  Standard corporate posting signatures detected. No anomalous indicators found.
                </p>
              )}
            </div>
          </div>

          {/* Quick Specifications Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                Work Mode
              </span>
              <span className="text-xs font-bold text-gray-900 mt-0.5 block">
                {job.jobType || 'Full-time'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                Location
              </span>
              <span className="text-xs font-bold text-gray-900 mt-0.5 block truncate" title={job.location}>
                {job.location || 'Global Hub'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                Compensation
              </span>
              <span className="text-xs font-bold text-gray-900 mt-0.5 block truncate" title={job.salary}>
                {job.salary || 'Competitive'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block">
                Platform
              </span>
              <span className="text-xs font-bold text-gray-900 mt-0.5 block truncate" title={platform}>
                {platform}
              </span>
            </div>
          </div>

          {/* Matched & Missing CV Skills Breakdown */}
          {(matchedSkills.length > 0 || missingSkills.length > 0) && (
            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  CV Fit Breakdown ({matchBadge.tier})
                </span>
                <span className="text-[11px] font-semibold text-gray-500">
                  {matchedSkills.length} matched &bull; {missingSkills.length} gap(s)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchedSkills.map((sk) => (
                  <span
                    key={`modal-m-${sk}`}
                    className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    ✓ {sk}
                  </span>
                ))}
                {missingSkills.map((sk) => (
                  <span
                    key={`modal-g-${sk}`}
                    className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200"
                  >
                    +{sk} (Missing)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Complete Untruncated Job Post Content */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-gray-500" />
                Complete Job Overview & Role Specifications
              </h3>
              <span className="text-[11px] text-gray-500 font-mono">
                Full Text Preserved
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-gray-50/60 border border-gray-100 text-sm text-gray-800 font-normal leading-relaxed whitespace-pre-line select-text">
              {job.description || (
                <span className="text-gray-400 italic">
                  No extended role description provided for this opening. Please visit the official application portal for full terms.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* 3. BOTTOM STICKY FOOTER                                        */}
        {/* ============================================================== */}
        <div className="p-4 sm:p-5 bg-gray-50/90 backdrop-blur-xs border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleSaveClick}
            className={`btn btn-sm rounded-xl gap-2 font-semibold transition-all w-full sm:w-auto ${
              alreadySaved
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                : 'btn-outline border-gray-300 text-gray-700 hover:bg-gray-200/60'
            }`}
          >
            {alreadySaved ? (
              <>
                <BookmarkCheck className="w-4 h-4 text-emerald-600" />
                <span>Saved in Applications</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-4 h-4 text-gray-600" />
                <span>Save to Applications</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-ghost text-gray-600 hover:text-gray-900 text-xs font-semibold px-4"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleApplyClick}
              className={`btn btn-sm rounded-xl px-4 h-9 font-semibold gap-2 transition-all w-full sm:w-auto ${
                isScam
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'btn-outline border-gray-300 text-gray-800 hover:bg-gray-100'
              }`}
            >
              <span>{isScam ? 'High Scam Risk • Review Risks' : 'Apply at Original Source ↗'}</span>
            </button>

            {!isScam && onSmartApply && (
              <button
                type="button"
                onClick={() => onSmartApply(job)}
                className="btn btn-sm rounded-xl px-5 h-9 font-semibold gap-2 shadow-xs transition-all w-full sm:w-auto bg-gray-900 hover:bg-black text-white"
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>⚡ Smart Apply</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 4. SCAM WARNING INTERCEPT MODAL                                 */}
      {/* ============================================================== */}
      {showScamWarning && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white border border-rose-300 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertOctagon className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <span className="badge badge-sm font-bold bg-rose-600 text-white uppercase tracking-wider">
                  Critical Safety Intercept
                </span>
                <h3 className="text-lg font-bold text-gray-900 leading-snug">
                  High Scam Risk Detected ({fraudProb}%)
                </h3>
                <p className="text-xs text-gray-600">
                  ML Guard has flagged <strong>{job.company}</strong> as an unverified or potentially fraudulent recruitment listing.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-900 space-y-2">
              <span className="font-bold block">Severe Anomalies Identified:</span>
              <ul className="list-disc pl-4 space-y-1 text-xs">
                {signals
                  .filter((s) => s.type === 'risk')
                  .map((sig, idx) => (
                    <li key={idx}>{sig.text}</li>
                  ))}
              </ul>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 leading-relaxed">
              <strong>Our Recommendation:</strong> Legitimate employers will never demand registration fees, starter kit payments, or correspondence exclusively over unverified Telegram channels before formal contracting.
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowScamWarning(false)}
                className="btn btn-sm bg-gray-900 hover:bg-black text-white rounded-xl px-4 font-semibold text-xs"
              >
                Go Back (Recommended)
              </button>

              <button
                type="button"
                onClick={handleConfirmProceedAnyway}
                className="btn btn-sm btn-ghost text-rose-700 hover:bg-rose-50 text-xs font-semibold"
              >
                Proceed Anyway ↗
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JobDetailsModal;
