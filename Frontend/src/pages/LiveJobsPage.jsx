import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Briefcase,
  ExternalLink,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Building2,
  ChevronDown,
  ChevronUp,
  BookmarkPlus,
  BookmarkCheck,
  RefreshCw,
  Sparkles,
  AlertOctagon,
  Eye,
  SlidersHorizontal,
  DollarSign,
  Globe,
  Zap
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCareer } from '../context/CareerContext';
import { MLFraudScannerCard } from '../components/jobs/MLFraudScannerCard';
import { JobDetailsModal } from '../components/jobs/JobDetailsModal';
import { SmartApplyModal } from '../components/jobs/SmartApplyModal';
import { searchLiveJobsWithGuard } from '../services/api';

export const LiveJobsPage = () => {
  const {
    cvData,
    jobFilters,
    updateFilter,
    resetFilters,
    liveJobs,
    setLiveJobs,
    updateLiveJobsWithTelemetry,
    saveJobToApplications,
    isJobSaved,
    scamStats,
    mlModelInfo
  } = useCareer();

  const [searchQuery, setSearchQuery] = useState('');
  const [safetyFilter, setSafetyFilter] = useState('all'); // 'all' | 'safe' | 'flagged'
  const [isFetching, setIsFetching] = useState(false);
  const [selectedJobForDetails, setSelectedJobForDetails] = useState(null);
  const [selectedJobForSmartApply, setSelectedJobForSmartApply] = useState(null);

  // High Scam Risk Warning Modal State
  const [warningModalJob, setWarningModalJob] = useState(null);

  // Initial load: Fetch live jobs broadly (useFilters = false) if list is empty
  useEffect(() => {
    if (!liveJobs || liveJobs.length === 0) {
      handleFetchLiveJobs(false);
    }
  }, []);

  // Compute live telemetry metrics
  const telemetry = useMemo(() => {
    const total = liveJobs.length;
    const safeCount = liveJobs.filter((j) => j.safetyStatus === 'safe').length;
    const flaggedCount = liveJobs.filter((j) => j.safetyStatus === 'scam' || j.safetyStatus === 'warning').length;
    const totalMatch = liveJobs.reduce((acc, curr) => acc + (curr.cvMatchScore || 80), 0);
    const avgMatch = total > 0 ? Math.round(totalMatch / total) : 92;

    return {
      total,
      safeCount,
      flaggedCount,
      avgMatch
    };
  }, [liveJobs]);

  // Filter jobs by safety status and keyword
  const filteredJobs = useMemo(() => {
    return liveJobs.filter((job) => {
      // Safety Filter
      if (safetyFilter === 'safe' && job.safetyStatus !== 'safe') return false;
      if (safetyFilter === 'flagged' && job.safetyStatus === 'safe') return false;

      // Keyword Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = job.title?.toLowerCase().includes(query);
        const matchesCompany = job.company?.toLowerCase().includes(query);
        const matchesLocation = job.location?.toLowerCase().includes(query);
        const matchesDesc = job.description?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesCompany && !matchesLocation && !matchesDesc) {
          return false;
        }
      }

      return true;
    });
  }, [liveJobs, safetyFilter, searchQuery]);

  // Re-fetch live jobs using API / Dynamic ML Generator
  const handleFetchLiveJobs = async (useFilters = false) => {
    setIsFetching(true);
    const targetLabel = useFilters
      ? `${jobFilters.industry || cvData.targetRole || 'Engineering'} in ${jobFilters.city || jobFilters.country || 'Global'}`
      : `${cvData.targetRole || 'Engineering'}`;
    const toastId = toast.loading(`Scanning live verified openings for ${targetLabel}...`, { id: 'job-fetch' });

    try {
      const results = await searchLiveJobsWithGuard(cvData, jobFilters, useFilters);
      if (Array.isArray(results) && results.length > 0) {
        if (updateLiveJobsWithTelemetry) {
          updateLiveJobsWithTelemetry(results);
        } else {
          setLiveJobs(results);
        }
        toast.success(`Discovered ${results.length} live jobs (${results.filter(j => j.safetyStatus === 'safe').length} verified safe)`, {
          id: toastId,
          icon: '✨'
        });
      } else {
        throw new Error('No jobs returned');
      }
    } catch (error) {
      console.warn('[Fetch Jobs Error]', error.message);
      toast.error('Using current verified listing cache.', { id: toastId });
    } finally {
      setIsFetching(false);
    }
  };

  const toggleSignals = (jobId) => {
    setExpandedSignalsJobId((prev) => (prev === jobId ? null : jobId));
  };

  const handleApplyClick = (job) => {
    if (job.safetyStatus === 'scam') {
      setWarningModalJob(job);
    } else {
      window.open(job.applyUrl || '#', '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirmProceedAnyway = () => {
    if (warningModalJob?.applyUrl) {
      window.open(warningModalJob.applyUrl, '_blank', 'noopener,noreferrer');
    }
    setWarningModalJob(null);
  };

  const handleSaveJob = (job) => {
    const success = saveJobToApplications(job);
    if (success) {
      toast.success(`Saved "${job.title}" to Applications tracker!`, { icon: '💼' });
    } else {
      toast('Job already saved in Applications tracker', { icon: '📌' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. TOP TELEMETRY & CONTEXT HEADER */}
      <div className="card bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="badge badge-sm font-semibold tracking-wider uppercase bg-gray-900 text-white">
                Live Jobs & ML Guard
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Scam Protection Active
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200 font-mono">
                Verified Job Feed
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
              Verified Job Board
            </h1>

            <p className="text-sm text-gray-600 max-w-3xl leading-relaxed">
  Job openings matched to your profile as a{' '}
  <strong className="text-gray-900">{cvData.targetRole || 'Software Specialist'}</strong> in{' '}
  <strong className="text-gray-900">{jobFilters.city}, {jobFilters.country}</strong>. Every listing is screened for fake employers, upfront fee scams, and suspicious links before appearing here.
</p>
          </div>

          {/* Action Button */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => handleFetchLiveJobs(false)}
              disabled={isFetching}
              className="btn btn-sm bg-gray-900 hover:bg-black text-white rounded-xl px-4 h-10 font-semibold gap-2 shadow-xs transition-all disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-emerald-400' : ''}`} />
              <span>Refresh Jobs</span>
            </button>
          </div>
        </div>

        {/* Telemetry Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-100">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
              Discovered Listings
            </p>
            <p className="text-xl font-bold text-gray-900 mt-1">
              {telemetry.total} <span className="text-xs font-normal text-gray-500">Jobs</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
            <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Safe
            </p>
            <p className="text-xl font-bold text-emerald-700 mt-1">
              {telemetry.safeCount} <span className="text-xs font-normal text-emerald-600/80">Listings</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-100">
            <p className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Scams Flagged
            </p>
            <p className="text-xl font-bold text-rose-700 mt-1">
              {telemetry.flaggedCount} <span className="text-xs font-normal text-rose-600/80">Blocked</span>
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
              Average CV Match
            </p>
            <p className="text-xl font-bold text-gray-900 mt-1">
              {telemetry.avgMatch}% <span className="text-xs font-normal text-gray-500">Fit</span>
            </p>
          </div>
        </div>
      </div>

      {/* 2. REFINEMENT & TARGETING FILTERS BAR */}
      <div className="card bg-white border border-gray-200 rounded-2xl p-5 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-gray-700" />
            <span className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              Live Search Targeting & Geographic Filters
            </span>
            <span className="text-[11px] text-gray-500 font-medium hidden md:inline">
              (Directs Tavily crawler & market salary benchmarks)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetFilters();
                handleFetchLiveJobs(false);
              }}
              disabled={isFetching}
              className="btn btn-xs btn-ghost text-gray-600 hover:text-gray-900 text-[11px] gap-1 font-semibold"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset to All</span>
            </button>

            <button
              type="button"
              onClick={() => handleFetchLiveJobs(true)}
              disabled={isFetching}
              className="btn btn-xs bg-gray-900 hover:bg-black text-white font-semibold rounded-lg px-3.5 h-7 gap-1.5 shadow-2xs transition-all disabled:opacity-60"
            >
              <Filter className="w-3 h-3 text-emerald-400" />
              <span>Apply Filters</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-gray-100">
          {/* Country */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-gray-600 block">
              Country
            </label>
            <select
              value={jobFilters.country || 'Bangladesh'}
              onChange={(e) => updateFilter('country', e.target.value)}
              className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-gray-200 bg-gray-50/50 text-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            >
              <option value="Bangladesh">Bangladesh</option>
              <option value="United States">United States</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="Germany">Germany</option>
              <option value="Canada">Canada</option>
              <option value="Singapore">Singapore</option>
              <option value="Australia">Australia</option>
              <option value="India">India</option>
              <option value="Global">Global / Remote</option>
            </select>
          </div>

          {/* City */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-gray-600 block">
              City / State
            </label>
            <input
              type="text"
              value={jobFilters.city || ''}
              onChange={(e) => updateFilter('city', e.target.value)}
              placeholder="e.g. Dhaka, New York, Berlin"
              className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-gray-200 bg-gray-50/50 text-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            />
          </div>

          {/* Industry / Sector */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-gray-600 block">
              Industry Sector
            </label>
            <select
              value={jobFilters.industry || 'IT & Software'}
              onChange={(e) => updateFilter('industry', e.target.value)}
              className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-gray-200 bg-gray-50/50 text-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            >
              <option value="All">All Sectors</option>
              <option value="IT & Software">IT & Software</option>
              <option value="Healthcare">Healthcare</option>
              <option value="Banking & Finance">Banking & Finance</option>
              <option value="Engineering">Engineering</option>
              <option value="Education">Education</option>
              <option value="Business & Management">Business & Management</option>
              <option value="Research & Science">Research & Science</option>
              <option value="Marketing & Sales">Marketing & Sales</option>
              <option value="Design & Creative">Design & Creative</option>
              <option value="Logistics & Supply Chain">Logistics & Supply Chain</option>
            </select>
          </div>

          {/* Job Type / Work Mode */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-gray-600 block">
              Work Mode / Type
            </label>
            <select
              value={jobFilters.jobType || 'All'}
              onChange={(e) => updateFilter('jobType', e.target.value)}
              className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-gray-200 bg-gray-50/50 text-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
            >
              <option value="All">All Modes</option>
              <option value="Full-time • Remote">Remote</option>
              <option value="Full-time • Hybrid">Hybrid</option>
              <option value="Full-time • On-site">On-site</option>
              <option value="Contract">Contract</option>
              <option value="Part-time">Part-time</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. SAFETY FILTER & KEYWORD CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white border border-gray-200 rounded-2xl shadow-2xs">
        {/* Safety Filter Pill Bar */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setSafetyFilter('all')}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
              safetyFilter === 'all'
                ? 'bg-gray-900 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All Listings ({liveJobs.length})
          </button>
          <button
            onClick={() => setSafetyFilter('safe')}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              safetyFilter === 'safe'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Safe ({telemetry.safeCount})
          </button>
          <button
            onClick={() => setSafetyFilter('flagged')}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              safetyFilter === 'flagged'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Flagged / Suspicious ({telemetry.flaggedCount})
          </button>
        </div>

        {/* Keyword Search Input */}
        <div className="relative min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by title, company, or stack..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 focus:outline-none focus:ring-1 focus:ring-gray-900 bg-gray-50/50"
          />
        </div>
      </div>

      {/* 3. MAIN SPLIT LAYOUT */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Verified Job Feed (col-span-7) */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-gray-500" />
              Live Discovery Feed ({filteredJobs.length})
            </h2>
            <span className="text-xs text-gray-500">
              Sorted by CV Match & Safety Score
            </span>
          </div>

          {filteredJobs.length === 0 ? (
            <div className="p-12 text-center bg-white border border-gray-200 rounded-2xl space-y-3">
              <div className="w-12 h-12 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">
                No matching jobs found
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Try switching the safety filter to "All Listings" or adjusting your search keywords.
              </p>
              <button
                onClick={() => {
                  setSafetyFilter('all');
                  setSearchQuery('');
                }}
                className="btn btn-xs btn-outline border-gray-300 text-gray-700"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            filteredJobs.map((job) => {
              const rawStatus = (job.safetyStatus || '').toLowerCase();
              const isSafe = rawStatus.includes('safe');
              const isScam = rawStatus.includes('scam') || rawStatus.includes('high') || (job.fraudProbability >= 70);
              const alreadySaved = isJobSaved(job.id);

              return (
                <div
                  key={job.id}
                  className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-sm transition-all ${
                    isScam
                      ? 'border-rose-300/80 hover:border-rose-400'
                      : isSafe
                      ? 'border-gray-200 hover:border-gray-300'
                      : 'border-amber-200 hover:border-amber-300'
                  }`}
                >
                  {/* Top Card Row */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-gray-900 leading-snug truncate" title={job.title}>
                          {job.title}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-gray-700 bg-gray-100 border border-gray-200">
                          {job.sourcePlatform || job.source || 'Direct'}
                        </span>
                        {job.domainHostname && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono text-gray-500 bg-gray-50 border border-gray-200" title={`Direct source: ${job.applyUrl}`}>
                            <Globe className="w-3 h-3 text-gray-400" />
                            {job.domainHostname}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-gray-600 flex-wrap">
                        <span className="font-semibold text-gray-900 flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-gray-400" />
                          {job.company}
                        </span>
                        <span className="flex items-center gap-1 text-gray-500">
                          <MapPin className="w-3.5 h-3.5 text-gray-400" />
                          {job.location}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-gray-50 border border-gray-200 text-gray-600 font-medium text-[11px]">
                          {job.jobType || 'Full-time'}
                        </span>
                        <span className="flex items-center gap-1 text-gray-400 text-[11px]">
                          <Clock className="w-3 h-3" />
                          {job.postedAt}
                        </span>
                      </div>
                    </div>

                    {/* Key Metrics: CV Match % & ML Safety Badges */}
                    <div className="flex sm:flex-col items-end gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-900 text-white shadow-2xs">
                        <Sparkles className="w-3 h-3 text-emerald-400" />
                        {job.cvMatchScore}% Match
                      </span>

                      {/* Safety Badge */}
                      {isSafe ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                          title={`Audited by ${job.modelSource || 'Custom ML Guard'}`}
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Verified Safe</span>
                        </span>
                      ) : isScam ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 animate-pulse"
                          title={`Audited by ${job.modelSource || 'Custom ML Guard'}`}
                        >
                          <ShieldAlert className="w-3 h-3 text-rose-600" />
                          <span>High Scam Risk</span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
                          title={`Audited by ${job.modelSource || 'Custom ML Guard'}`}
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>Caution</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Compensation & Model Tag Row */}
                  <div className="flex items-center justify-between gap-2 mt-2.5 pt-2.5 border-t border-gray-100 flex-wrap text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-gray-100 text-gray-900 font-semibold text-xs">
                      <DollarSign className="w-3.5 h-3.5 text-gray-500" />
                      {job.salary || 'Competitive Market Rate'}
                    </span>
                    <span className="text-[11px] font-mono text-gray-400">
                      {job.modelSource || 'Custom ML Guard'}
                    </span>
                  </div>

                  {/* Brief 1-Line Truncated Preview */}
                  <p className="text-sm text-slate-500 line-clamp-1 leading-relaxed mt-2" title={job.description}>
                    {job.description ? job.description.replace(/(\r\n|\n|\r)/gm, ' ') : 'Detailed job specifications available in full view.'}
                  </p>

                  {/* Action Row */}
                  <div className="flex items-center justify-between gap-2.5 mt-3 pt-3 border-t border-gray-100 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedJobForDetails(job)}
                        className="btn btn-xs rounded-lg gap-1.5 font-semibold text-gray-800 bg-gray-100 hover:bg-gray-200 border-none transition-all shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-gray-600" />
                        <span>View Full Job Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveJob(job)}
                        className={`btn btn-xs rounded-lg gap-1 font-semibold transition-all ${
                          alreadySaved
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : 'btn-outline border-gray-300 text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {alreadySaved ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5 text-gray-500" />
                            <span>Save to Applications</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleApplyClick(job)}
                        disabled={isScam}
                        className={`btn btn-xs rounded-lg gap-1 font-semibold transition-all ${
                          isScam
                            ? 'hidden'
                            : 'btn-outline border-gray-300 text-gray-700 hover:bg-gray-100'
                        }`}
                        title={`Apply directly at ${job.domainHostname || job.company}`}
                      >
                        <span>Apply at Original Source ↗</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => (isScam ? handleApplyClick(job) : setSelectedJobForSmartApply(job))}
                        className={`btn btn-xs rounded-lg gap-1.5 font-semibold transition-all ${
                          isScam
                            ? 'bg-rose-100 text-rose-600 border border-rose-200 hover:bg-rose-200'
                            : 'bg-gray-900 hover:bg-black text-white shadow-2xs'
                        }`}
                        title={isScam ? 'High Scam Risk Detected — Review Risk Signals' : 'Launch HITL Smart Apply with CV PDF & Tailored Draft'}
                      >
                        {isScam ? (
                          <>
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                            <span>High Scam Risk • Apply Blocked</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 text-emerald-400" />
                            <span>⚡ Smart Apply</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Interactive ML Fraud Scanner Panel (col-span-5) */}
        <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-600" />
              On-Demand Post Auditor
            </h2>
            <span className="text-xs text-gray-500">
              Paste Any External Job
            </span>
          </div>

          <MLFraudScannerCard />
        </div>
      </div>

      {/* 4. SAFETY WARNING MODAL FOR HIGH SCAM RISK POSTS */}
      {warningModalJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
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
                  High Scam Risk Detected ({warningModalJob.fraudProbability}%)
                </h3>
                <p className="text-xs text-gray-600">
                  ML Guard has flagged <strong>{warningModalJob.company}</strong> as an unverified or potentially fraudulent recruitment listing.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-900 space-y-2">
              <span className="font-bold block">Severe Anomalies Identified:</span>
              <ul className="list-disc pl-4 space-y-1 text-xs">
                {warningModalJob.riskSignals
                  ?.filter((s) => s.type === 'risk')
                  .map((sig, idx) => (
                    <li key={idx}>{sig.text}</li>
                  ))}
              </ul>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-600 leading-relaxed">
              <strong>Our Recommendation:</strong> Legitimate employers will never demand registration fees, starter kit payments, or direct personal correspondence exclusively to private Telegram channels before formal contracting.
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setWarningModalJob(null)}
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

      {/* 5. FULL JOB POST DETAILS MODAL / DRAWER */}
      <JobDetailsModal
        job={selectedJobForDetails}
        isOpen={Boolean(selectedJobForDetails)}
        onClose={() => setSelectedJobForDetails(null)}
        onSmartApply={(j) => {
          setSelectedJobForDetails(null);
          setSelectedJobForSmartApply(j);
        }}
      />

      {/* 6. AUTONOMOUS HITL SMART APPLY MODAL */}
      <SmartApplyModal
        job={selectedJobForSmartApply}
        isOpen={Boolean(selectedJobForSmartApply)}
        onClose={() => setSelectedJobForSmartApply(null)}
      />
    </div>
  );
};

export default LiveJobsPage;
