import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send,
  Mail,
  Globe,
  Paperclip,
  Briefcase,
  MapPin,
  Clock,
  ExternalLink,
  CheckCircle2,
  FileText,
  ChevronDown,
  ChevronUp,
  Copy,
  Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCareer } from '../context/CareerContext';

const STATUS_FILTER_OPTIONS = [
  { id: 'all', label: 'All Applications' },
  { id: 'email', label: 'Email Sent' },
  { id: 'portal', label: 'Portal Applied' },
  { id: 'interview', label: 'Interviewing' },
  { id: 'draft', label: 'Saved / Drafts' }
];

const STATUS_BADGE_MAP = {
  'Applied • Email Sent': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Applied • Email Drafted': 'bg-amber-50 text-amber-700 border-amber-200',
  'Applied • Portal': 'bg-blue-50 text-blue-700 border-blue-200',
  Interview: 'bg-purple-50 text-purple-700 border-purple-200',
  Offer: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Draft: 'bg-gray-100 text-gray-700 border-gray-200'
};

export const ApplicationsPage = () => {
  const navigate = useNavigate();
  const { applications = [], updateApplicationStatus } = useCareer();

  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedAppId, setExpandedAppId] = useState(null);

  const metrics = useMemo(() => {
    const total = applications.length;
    const emailCount = applications.filter((a) => a.method === 'email' || (a.status || '').includes('Email')).length;
    const portalCount = applications.filter((a) => a.method === 'portal' || (a.status || '').includes('Portal')).length;
    const draftCount = applications.filter((a) => (a.status || '') === 'Draft' || a.method === 'saved').length;
    return { total, emailCount, portalCount, draftCount };
  }, [applications]);

  const filteredApps = useMemo(() => {
    return applications.filter((app) => {
      const st = (app.status || '').toLowerCase();
      if (statusFilter === 'email') return app.method === 'email' || st.includes('email');
      if (statusFilter === 'portal') return app.method === 'portal' || st.includes('portal');
      if (statusFilter === 'interview') return st.includes('interview') || st.includes('offer');
      if (statusFilter === 'draft') return st === 'draft' || app.method === 'saved';
      return true;
    });
  }, [applications, statusFilter]);

  const formatDate = (isoStr, fallbackDate) => {
    if (!isoStr) return fallbackDate || 'Today';
    try {
      return new Date(isoStr).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return fallbackDate || isoStr;
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="card bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="badge badge-sm font-semibold tracking-wider uppercase bg-gray-900 text-white">
                Applications Tracker
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                HITL Dispatch Synced
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Job Applications &amp; Dispatch History
            </h1>
            <p className="text-sm text-gray-600">
              Track every Direct Email and Official Career Portal submission, attached CV PDF, and tailored cover letter.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/jobs')}
            className="btn btn-sm bg-gray-900 hover:bg-black text-white rounded-xl px-4 h-10 font-semibold gap-2 self-start md:self-auto"
          >
            <Briefcase className="w-4 h-4 text-emerald-400" />
            <span>Discover &amp; Smart Apply Jobs</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-100">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Logged</p>
            <p className="text-xl font-bold text-gray-900 mt-1">{metrics.total}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
            <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Email Dispatched</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">{metrics.emailCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100">
            <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Portal Submitted</p>
            <p className="text-xl font-bold text-blue-700 mt-1">{metrics.portalCount}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Saved / Drafts</p>
            <p className="text-xl font-bold text-gray-800 mt-1">{metrics.draftCount}</p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 p-3 bg-white border border-gray-200 rounded-2xl shadow-2xs">
        {STATUS_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setStatusFilter(opt.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              statusFilter === opt.id
                ? 'bg-gray-900 text-white shadow-2xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Applications List */}
      {filteredApps.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center space-y-3 shadow-2xs">
          <div className="w-12 h-12 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
            <Send className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-gray-900">No applications logged in this view yet</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Click &ldquo;⚡ Smart Apply&rdquo; on any verified opening in Live Jobs &amp; ML Guard to synthesize a tailored application and log it here automatically.
          </p>
          <button
            type="button"
            onClick={() => navigate('/jobs')}
            className="btn btn-xs bg-gray-900 hover:bg-black text-white rounded-lg px-4"
          >
            Browse Live Jobs
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredApps.map((app) => {
            const isEmail = app.method === 'email' || (app.status || '').includes('Email');
            const isPortal = app.method === 'portal' || (app.status || '').includes('Portal');
            const isExpanded = expandedAppId === app.id;
            const badgeStyle = STATUS_BADGE_MAP[app.status] || 'bg-gray-100 text-gray-700 border-gray-200';

            return (
              <div
                key={app.id}
                className="bg-white border border-gray-200 rounded-2xl p-5 shadow-2xs space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeStyle}`}>
                        {isEmail ? <Mail className="w-3 h-3" /> : isPortal ? <Globe className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                        <span>{app.status}</span>
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                        {isEmail ? 'Email Sent' : isPortal ? 'Portal Applied' : 'Saved'}
                      </span>

                      {app.matchScore && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-gray-900 text-white">
                          <Sparkles className="w-3 h-3 text-emerald-400" />
                          {app.matchScore}% Match
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-gray-900">
                      {app.title} <span className="font-normal text-gray-500">•</span> {app.company}
                    </h2>

                    <div className="flex items-center gap-4 text-xs text-gray-500 flex-wrap">
                      {app.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-gray-400" />
                          {app.location}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        {formatDate(app.appliedAt, app.appliedDate)}
                      </span>
                      {app.attachedFileName && (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          <Paperclip className="w-3 h-3" />
                          {app.attachedFileName}
                        </span>
                      )}
                      {app.sentTo && (
                        <span className="text-[11px] text-gray-600">
                          Target: <strong className="text-gray-900">{app.sentTo}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <select
                      value={app.status || 'Draft'}
                      onChange={(e) => {
                        updateApplicationStatus?.(app.id, e.target.value);
                        toast.success(`Updated status to ${e.target.value}`);
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-gray-800 font-semibold focus:outline-none focus:ring-1 focus:ring-gray-900"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Applied • Email Sent">Applied • Email Sent</option>
                      <option value="Applied • Email Drafted">Applied • Email Drafted</option>
                      <option value="Applied • Portal">Applied • Portal</option>
                      <option value="Interview">Interview</option>
                      <option value="Offer">Offer</option>
                    </select>

                    {(app.emailBody || app.coverLetter) && (
                      <button
                        type="button"
                        onClick={() => setExpandedAppId(isExpanded ? null : app.id)}
                        className="btn btn-xs btn-outline border-gray-300 text-gray-700 hover:bg-gray-100 rounded-lg gap-1"
                      >
                        <FileText className="w-3 h-3" />
                        <span>{isExpanded ? 'Hide Draft' : 'View Draft'}</span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    )}

                    {app.applyUrl && (
                      <a
                        href={app.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-xs bg-gray-900 hover:bg-black text-white rounded-lg gap-1"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {app.emailBody && (
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                            Sent Email Draft
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(app.emailBody);
                              toast.success('Email body copied!');
                            }}
                            className="text-[11px] font-semibold text-gray-600 hover:text-gray-900 flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <p className="text-xs text-gray-600 whitespace-pre-line leading-relaxed">{app.emailBody}</p>
                      </div>
                    )}
                    {app.coverLetter && (
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                            Tailored Cover Letter
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(app.coverLetter);
                              toast.success('Cover letter copied!');
                            }}
                            className="text-[11px] font-semibold text-gray-600 hover:text-gray-900 flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <p className="text-xs text-gray-600 whitespace-pre-line leading-relaxed">{app.coverLetter}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ApplicationsPage;
