import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  FileCheck2,
  FileText,
  Globe,
  Lock,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Wand2,
  Zap
} from 'lucide-react';

type PreviewTabId = 'cv' | 'roles' | 'apply';
type DemoCountry = 'BD' | 'UK' | 'US';

const PREVIEW_TABS: {
  id: PreviewTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'cv', label: 'Resume Polish', icon: FileText },
  { id: 'roles', label: 'Best-Fit Roles', icon: Compass },
  { id: 'apply', label: 'One-Click Apply', icon: Send }
];

const SALARY_DEMOS: Record<
  DemoCountry,
  {
    label: string;
    city: string;
    roles: { title: string; prob: number; salary: string; tag: string }[];
  }
> = {
  BD: {
    label: 'Bangladesh',
    city: 'Dhaka',
    roles: [
      { title: 'Machine Learning Engineer', prob: 93, salary: '৳95k–৳165k/mo', tag: 'Top Match' },
      { title: 'Product Data Analyst', prob: 88, salary: '৳65k–৳115k/mo', tag: 'High Demand' },
      { title: 'Backend Software Engineer', prob: 82, salary: '৳80k–৳140k/mo', tag: 'Strong Fit' }
    ]
  },
  UK: {
    label: 'United Kingdom',
    city: 'London',
    roles: [
      { title: 'Machine Learning Engineer', prob: 93, salary: '£68k–£95k/yr', tag: 'Top Match' },
      { title: 'Product Data Analyst', prob: 88, salary: '£52k–£70k/yr', tag: 'High Demand' },
      { title: 'Backend Software Engineer', prob: 82, salary: '£58k–£82k/yr', tag: 'Strong Fit' }
    ]
  },
  US: {
    label: 'United States',
    city: 'New York',
    roles: [
      { title: 'Machine Learning Engineer', prob: 93, salary: '$142k–$192k/yr', tag: 'Top Match' },
      { title: 'Product Data Analyst', prob: 88, salary: '$105k–$138k/yr', tag: 'High Demand' },
      { title: 'Backend Software Engineer', prob: 82, salary: '$128k–$170k/yr', tag: 'Strong Fit' }
    ]
  }
};

const CV_HIGHLIGHTS = [
  { name: 'Clear Impact & Numbers', score: 96 },
  { name: 'Job Keyword Match', score: 94 },
  { name: 'Role Fit', score: 92 },
  { name: 'Easy to Scan', score: 95 }
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Create Your Free Account',
    description: 'Sign up with Google or email in seconds — no complex setup required.',
    icon: UserCheck,
    badge: 'Takes 30 seconds'
  },
  {
    step: '02',
    title: 'Upload & Upgrade Your CV',
    description: 'Fix weak phrasing, match any job description, and download a clean PDF.',
    icon: Sparkles,
    badge: 'Instant score & polish'
  },
  {
    step: '03',
    title: 'Apply With Confidence',
    description:
      'Pick verified jobs that fit your goals and send applications directly from your inbox.',
    icon: Send,
    badge: 'Saved in your Gmail'
  }
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<PreviewTabId>('cv');
  const [isPaused, setIsPaused] = useState(false);
  const [cvOptimized, setCvOptimized] = useState(true);
  const [bentoFixed, setBentoFixed] = useState(false);
  const [demoCountry, setDemoCountry] = useState<DemoCountry>('UK');

  // Auto-cycle preview tabs cleanly until hovered or clicked
  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveTab((prev) => {
        const next = prev === 'cv' ? 'roles' : prev === 'roles' ? 'apply' : 'cv';
        if (next === 'cv') {
          setCvOptimized(false);
        }
        return next;
      });
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  // Animate 75 -> 94 resume score transition when Resume Polish tab activates
  useEffect(() => {
    if (activeTab !== 'cv' || cvOptimized) return;
    const id = window.setTimeout(() => setCvOptimized(true), 420);
    return () => window.clearTimeout(id);
  }, [activeTab, cvOptimized]);

  const displayedScore = cvOptimized ? 94 : 75;
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (displayedScore / 100) * ringCircumference;

  const activeSalarySet = SALARY_DEMOS[demoCountry];

  const handleSignupRedirect = () => {
    navigate('/login?mode=signup');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] selection:bg-[#059669]/15 selection:text-[#0F172A]">
      {/* 1. Sticky Glassmorphic Top Navbar */}
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="h-9 w-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-xs group-hover:scale-[1.03] transition-transform">
              <Sparkles className="w-4 h-4 text-[#059669]" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-[#0F172A]">NextJob</span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-900/8 text-[#0F172A] border border-slate-200">
                PRO
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-8 text-xs font-semibold text-slate-600">
            <a href="#resume-builder" className="hover:text-[#0F172A] transition-colors">
              Resume Builder
            </a>
            <a href="#career-match" className="hover:text-[#0F172A] transition-colors">
              Career Match
            </a>
            <a href="#safe-jobs" className="hover:text-[#0F172A] transition-colors">
              Safe Jobs
            </a>
            <a href="#how-it-works" className="hover:text-[#0F172A] transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/login"
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/login?mode=signup"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all"
            >
              <span>Start Free</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white via-[#F8FAFC] to-[#F8FAFC]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(15, 23, 42, 0.08) 1px, transparent 0)',
            backgroundSize: '28px 28px'
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 w-[520px] h-[520px] rounded-full bg-emerald-500/8 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-[#059669] animate-pulse" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-700">
                  Smarter Job Search &bull; Built for Real Results
                </span>
              </div>

              <div className="space-y-4">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.1]">
                  Turn Your Resume Into Real Interviews &mdash; Automatically.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Spot what&rsquo;s holding your CV back, discover verified jobs that fit your
                  strengths, and apply straight from your own Gmail in one click.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <Link
                  to="/login?mode=signup"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold shadow-sm hover:shadow transition-all"
                >
                  <span>Create Free Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-[#0F172A] border border-slate-300 text-sm font-semibold shadow-2xs transition-all"
                >
                  <span>Sign In</span>
                </Link>
              </div>

              {/* Trust Strip */}
              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#059669]" />
                  Sends from your own Gmail
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
                  Filters out fake jobs
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F172A]" />
                  Free to get started
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Product Preview Card */}
            <div
              className="lg:col-span-6 relative"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              {/* Floating Top-Right Verification Pill */}
              <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-white/95 backdrop-blur-md border border-emerald-200 shadow-md absolute -top-4 -right-2 z-20 animate-float-slow">
                <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#059669] flex items-center justify-center">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Safe Jobs
                  </p>
                  <p className="text-[11px] font-semibold text-slate-700">Verified Employers</p>
                </div>
              </div>

              {/* Floating Bottom-Left Gmail Pill */}
              <div className="hidden sm:flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#0F172A]/95 backdrop-blur-md text-white border border-slate-700 shadow-lg absolute -bottom-4 -left-3 z-20 animate-float-delayed">
                <span className="w-2 h-2 rounded-full bg-[#059669]" />
                <span className="text-[11px] font-medium">
                  Gmail Ready <span className="text-slate-400">&bull;</span> Sent from your inbox
                </span>
              </div>

              {/* Main Interactive Preview Card */}
              <div className="rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
                {/* Window Chrome + Tabs */}
                <div className="bg-slate-50/90 border-b border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                      nextjob.pro
                    </span>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
                    {PREVIEW_TABS.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            if (tab.id === 'cv') setCvOptimized(false);
                            setActiveTab(tab.id);
                            setIsPaused(true);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-white text-[#0F172A] shadow-2xs'
                              : 'text-slate-600 hover:text-[#0F172A]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Preview Body */}
                <div className="p-5 sm:p-6 min-h-[375px] flex flex-col justify-between bg-white">
                  {activeTab === 'cv' && (
                    <div key="tab-cv" className="space-y-4 animate-fade-slide">
                      <div className="flex items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            <Wand2 className="w-3 h-3" />
                            Resume Polish
                          </span>
                          <h3 className="text-base font-bold text-[#0F172A]">
                            75 &rarr; 94 Resume Score
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed max-w-xs">
                            Weak bullet points rewritten into clear, interview-winning achievements
                            in one click.
                          </p>
                        </div>

                        {/* Animated SVG Score Ring */}
                        <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                          <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                            <circle
                              cx="48"
                              cy="48"
                              r={ringRadius}
                              fill="none"
                              stroke="#E2E8F0"
                              strokeWidth="8"
                            />
                            <circle
                              cx="48"
                              cy="48"
                              r={ringRadius}
                              fill="none"
                              stroke="#059669"
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringOffset}
                              className="transition-all duration-1000 ease-out"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                              {displayedScore}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">Score</span>
                          </div>
                        </div>
                      </div>

                      {/* Score Improvement Pill & Interactive Rewrite Toggle */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                              75
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                              94 Resume Score
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setCvOptimized((prev) => !prev)}
                            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#0F172A] text-white hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {cvOptimized ? 'See Before' : 'Polish Now'}
                          </button>
                        </div>

                        <div className="text-xs leading-relaxed rounded-lg bg-white border border-slate-200 p-2.5">
                          {cvOptimized ? (
                            <p className="text-slate-700">
                              <span className="font-semibold text-[#059669]">After: </span>
                              &ldquo;Redesigned customer onboarding flow, cutting setup time in half
                              and lifting weekly signups by{' '}
                              <span className="font-semibold text-[#0F172A]">34%</span>.&rdquo;
                            </p>
                          ) : (
                            <p className="text-slate-500">
                              <span className="font-semibold text-amber-700">Before: </span>
                              &ldquo;Worked on customer onboarding tools and helped fix bugs.&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {CV_HIGHLIGHTS.map((item) => (
                          <div
                            key={item.name}
                            className="rounded-xl border border-slate-200/80 px-3 py-2 flex items-center justify-between"
                          >
                            <span className="text-[11px] font-medium text-slate-600 truncate">
                              {item.name}
                            </span>
                            <span className="text-xs font-bold text-[#059669] tabular-nums">
                              {cvOptimized ? item.score : item.score - 18}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'roles' && (
                    <div key="tab-roles" className="space-y-4 animate-fade-slide">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0F172A] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                            <Compass className="w-3 h-3 text-[#059669]" />
                            Best-Fit Roles
                          </span>
                          <h3 className="text-base font-bold text-[#0F172A]">
                            Roles Matched to Your Strengths
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            See which roles fit your background best &mdash; with real salary ranges
                            across 195+ countries.
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg shrink-0">
                          {activeSalarySet.city}, {activeSalarySet.label}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {activeSalarySet.roles.map((role, idx) => (
                          <div
                            key={role.title}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 rounded-md bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                  #{idx + 1}
                                </span>
                                <span className="text-xs font-bold text-[#0F172A] truncate">
                                  {role.title} &bull; {role.salary}
                                </span>
                              </div>
                              <span className="text-xs font-bold text-[#059669] tabular-nums shrink-0">
                                {role.prob}% fit
                              </span>
                            </div>

                            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#0F172A] to-[#059669] transition-all duration-700"
                                style={{ width: `${role.prob}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-slate-600">
                              <span>Estimated local pay</span>
                              <span className="text-emerald-700 font-semibold">{role.tag}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'apply' && (
                    <div key="tab-apply" className="space-y-4 animate-fade-slide">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            <Send className="w-3 h-3" />
                            One-Click Apply
                          </span>
                          <h3 className="text-base font-bold text-[#0F172A]">
                            Safe Jobs &amp; Instant Gmail Apply
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            Skip fake listings and send tailored applications straight from your
                            inbox.
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified Employer
                        </span>
                      </div>

                      {/* Verified Opening + Sent from Gmail Card */}
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#0F172A]">
                              Machine Learning Engineer &bull; Vertex Systems
                            </p>
                            <p className="text-[11px] text-slate-600">
                              London, UK (Hybrid) &bull; Real company website &amp; recruiter verified
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-1 rounded-md shrink-0">
                            <ShieldCheck className="w-3 h-3" />
                            Verified Employer
                          </span>
                        </div>

                        <div className="rounded-lg bg-white border border-emerald-200/80 p-2.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="w-4 h-4 text-[#059669] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-[#0F172A] truncate">
                                Sent from your Gmail
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                Tailored PDF resume attached &bull; Visible in your Sent folder
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-[#059669] px-2 py-0.5 rounded bg-emerald-50 shrink-0">
                            Delivered
                          </span>
                        </div>
                      </div>

                      {/* Blocked Fake Listing Card */}
                      <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-rose-900">
                            Remote Data Clerk ($450/day Telegram)
                          </p>
                          <p className="text-[11px] text-rose-700">
                            Flagged red flags: asks for an upfront fee and uses unverified chat links
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-800 bg-rose-100 px-2 py-1 rounded-md shrink-0">
                          <ShieldAlert className="w-3 h-3" />
                          Blocked
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Preview Footer Bar */}
                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium text-slate-500">
                      Interactive preview &bull; Ready to use with your own CV
                    </span>
                    <button
                      type="button"
                      onClick={handleSignupRedirect}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0F172A] hover:text-[#059669] transition-colors cursor-pointer"
                    >
                      <span>Try It Free</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Core Features Bento Grid */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#059669]">
            Everything In One Place
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            Four tools that take the stress out of job hunting.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            From polishing your first draft to sending verified applications, every tool works
            together in one clean, calm workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card 01: AI Resume Builder & Instant Polish */}
          <div
            id="resume-builder"
            className="lg:col-span-7 scroll-mt-24 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-slate-100 text-[#0F172A]">
                  01 &bull; Resume Builder
                </span>
                <button
                  type="button"
                  onClick={() => setBentoFixed((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>{bentoFixed ? 'Showing Polished CV' : 'Preview 1-Click Polish'}</span>
                </button>
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                AI Resume Builder &amp; Instant Polish
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload your existing CV or build one from scratch. Get an honest score, see missing
                keywords for any job description, and rewrite weak sections with one click.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#059669]" />
                  Job Description Keyword Match
                </span>
                <span className="font-bold text-[#059669] tabular-nums">
                  {bentoFixed ? '94 / 100 (+19 pts)' : '75 / 100 (Before Polish)'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-white border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Skills Found For Role
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {['Python', 'SQL', 'React', 'Product Analytics', 'Docker'].map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    1-Click Improvement
                  </p>
                  <p className="mt-2 text-[11px] text-slate-700 font-medium leading-relaxed">
                    {bentoFixed
                      ? 'Rewrote 4 experience bullets with clearer results, measurable outcomes, and cleaner phrasing.'
                      : '3 vague lines spotted. Click Preview 1-Click Polish above to see the instant upgrade.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">
                Supports PDF &amp; Word uploads plus clean PDF export
              </span>
              <button
                type="button"
                onClick={handleSignupRedirect}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] hover:text-[#059669] transition-colors cursor-pointer"
              >
                <span>Polish My Resume</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 02: Personalized Career & Salary Explorer */}
          <div
            id="career-match"
            className="lg:col-span-5 scroll-mt-24 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-slate-100 text-[#0F172A]">
                  02 &bull; Career Match
                </span>
                <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                  {(['BD', 'UK', 'US'] as DemoCountry[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setDemoCountry(code)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                        demoCountry === code
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">
                Personalized Career &amp; Salary Explorer
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Not sure which roles fit you best? Explore top career paths tailored to your skills
                and compare realistic salary ranges by city and country.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#059669]" />
                  {activeSalarySet.city}, {activeSalarySet.label}
                </span>
                <span>Typical Local Pay</span>
              </div>
              {activeSalarySet.roles.slice(0, 2).map((role) => (
                <div
                  key={role.title}
                  className="rounded-lg bg-white border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate">{role.title}</p>
                    <p className="text-[11px] font-semibold text-[#059669]">{role.salary}</p>
                  </div>
                  <span className="text-xs font-bold text-[#0F172A] bg-slate-100 px-2 py-1 rounded-md tabular-nums shrink-0">
                    {role.prob}% fit
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">
                Real pay benchmarks in 195+ countries
              </span>
              <button
                type="button"
                onClick={handleSignupRedirect}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] hover:text-[#059669] transition-colors cursor-pointer"
              >
                <span>See My Best Roles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 03: Fake & Ghost-Job Protection */}
          <div
            id="safe-jobs"
            className="lg:col-span-5 scroll-mt-24 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                  03 &bull; Safe Jobs
                </span>
                <span className="text-[11px] font-bold text-slate-600">Automatic Safety Check</span>
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">Fake &amp; Ghost-Job Protection</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Stop wasting energy on scam posts or expired listings. Every job is automatically
                checked for red flags before you ever hit apply.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
              <div className="rounded-lg bg-white border border-emerald-200 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate">
                      Senior Software Engineer
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      Real company site &amp; transparent pay range
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  Verified Employer
                </span>
              </div>

              <div className="rounded-lg bg-white border border-rose-200 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-rose-900 truncate">
                      Quick Cash Form Filler
                    </p>
                    <p className="text-[11px] text-rose-700 truncate">
                      Red flags: upfront payment &amp; unverified chat link
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 shrink-0">
                  Flagged
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">
                Protects your time &amp; personal details
              </span>
              <button
                type="button"
                onClick={handleSignupRedirect}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] hover:text-[#059669] transition-colors cursor-pointer"
              >
                <span>Browse Safe Jobs</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 04: Send Straight From Your Gmail */}
          <div
            id="direct-apply"
            className="lg:col-span-7 scroll-mt-24 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between gap-6"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-slate-100 text-[#0F172A]">
                  04 &bull; One-Click Apply
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]">
                  <Lock className="w-3 h-3" />
                  Your Own Gmail
                </span>
              </div>
              <h3 className="text-xl font-bold text-[#0F172A]">Send Straight From Your Gmail</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Applications go out directly from your own Gmail address with your tailored PDF
                resume attached &mdash; plus smart form-filling for company career portals.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                    <Mail className="w-4 h-4 text-[#059669]" />
                    Sent From Your Gmail
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                    1-Click
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Hiring managers receive your real email, and every application + attached PDF
                  stays saved right inside your Gmail Sent folder.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 pt-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Connects securely with Google</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                    <Zap className="w-4 h-4 text-[#0F172A]" />
                    Smart Portal Form-Fill
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded">
                    Fast Fill
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Automatically fills your contact details, background, and tailored PDF resume on
                  company career pages so you never re-type everything.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 pt-1">
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                  <span>You always review before sending</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-medium text-slate-500">
                Every application is automatically saved to your tracker
              </span>
              <button
                type="button"
                onClick={handleSignupRedirect}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] hover:text-[#059669] transition-colors cursor-pointer"
              >
                <span>Connect Gmail &amp; Start</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Simple 3-Step Timeline */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-y border-slate-200 bg-white py-16 sm:py-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#059669]">
              How It Works
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
              From upload to application in under 3 minutes.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  onClick={handleSignupRedirect}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSignupRedirect();
                    }
                  }}
                  className="group rounded-2xl border border-slate-200 bg-[#F8FAFC] hover:bg-white p-6 sm:p-7 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all cursor-pointer flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                        <Icon className="w-5 h-5 text-[#059669]" />
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-400">
                        STEP {item.step}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-lg font-bold text-[#0F172A]">{item.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200/80 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="text-[#059669]">{item.badge}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F172A] group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Bottom Conversion Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="relative overflow-hidden rounded-3xl bg-[#0F172A] text-white px-6 py-12 sm:px-12 sm:py-16 shadow-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[#059669]/20 blur-3xl"
          />
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-400">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Start Free Today</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
                Your next career move shouldn&rsquo;t feel like a full-time job.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Join job seekers using NextJob PRO to build stronger resumes, avoid scam listings,
                and apply faster.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                to="/login?mode=signup"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#059669] hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm transition-all"
              >
                <span>Get Started Free</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl border border-slate-700 hover:border-slate-500 bg-slate-800/60 text-sm font-semibold text-white transition-all"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-[#0F172A] text-white flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-[#059669]" />
            </div>
            <span className="font-bold text-[#0F172A]">NextJob PRO</span>
            <span className="text-slate-300">&bull;</span>
            <span>Smart Resumes &amp; Safe Job Applications</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-medium">
            <a href="#resume-builder" className="hover:text-[#0F172A] transition-colors">
              Resume Builder
            </a>
            <a href="#safe-jobs" className="hover:text-[#0F172A] transition-colors">
              Safe Jobs
            </a>
            <a href="#how-it-works" className="hover:text-[#0F172A] transition-colors">
              How It Works
            </a>
            <Link to="/login" className="hover:text-[#0F172A] transition-colors">
              Sign In
            </Link>
            <Link to="/login?mode=signup" className="font-semibold text-[#059669] hover:underline">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
