import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  UserPlus
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import {
  checkAuthEmail,
  loginUser,
  registerUser,
  resendOtpCode,
  verifyOtpCode
} from '../services/api';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SEC = 60;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASS =
  'w-full py-2.5 rounded-xl bg-base-100 border border-base-300 text-sm text-primary placeholder:text-base-content/40 outline-none focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 transition-all';

const getPasswordStrength = (pw) => {
  if (!pw) return { label: '', tone: 'text-base-content/50', score: 0 };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak — use at least 6 characters', tone: 'text-error', score };
  if (score === 2) return { label: 'Fair — add numbers or symbols', tone: 'text-warning', score };
  return { label: 'Strong password', tone: 'text-accent', score };
};

export const AuthPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, deviceToken, completeAuthSession } = useAuth();

  // Stage: 'email' | 'password' | 'otp'
  const [stage, setStage] = useState('email');
  // authMode: 'login' | 'register'
  const [authMode, setAuthMode] = useState('login');
  // discoveryStatus: null | 'found' | 'new'
  const [discoveryStatus, setDiscoveryStatus] = useState(null);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP states
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [otpPurpose, setOtpPurpose] = useState('login'); // 'register' | 'login'
  const [cooldown, setCooldown] = useState(0);
  const [devNotice, setDevNotice] = useState('');

  // UI states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const otpRefs = useRef([]);

  const redirectTarget = location.state?.from?.pathname || '/';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTarget]);

  // 60-second resend cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  // Auto-focus first OTP input when entering Stage 3
  useEffect(() => {
    if (stage === 'otp') {
      setTimeout(() => otpRefs.current[0]?.focus(), 60);
    }
  }, [stage]);

  const resetToEmailStage = () => {
    setStage('email');
    setDiscoveryStatus(null);
    setPassword('');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setErrorMsg('');
    setDevNotice('');
  };

  const enterDirectMode = (targetMode) => {
    setErrorMsg('');
    setDevNotice('');
    setPassword('');
    setDiscoveryStatus(null);
    setAuthMode(targetMode);
    setStage('password');
  };

  const switchStage2Mode = (targetMode) => {
    setErrorMsg('');
    setPassword('');
    setDiscoveryStatus(null);
    setAuthMode(targetMode);
  };

  // Stage 1: Smart Email Discovery
  const handleEmailDiscovery = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await checkAuthEmail(cleanEmail);
      const exists = Boolean(res.exists);
      setEmail(res.email || cleanEmail);
      setAuthMode(exists ? 'login' : 'register');
      setDiscoveryStatus(exists ? 'found' : 'new');
      setPassword('');
      setStage('password');
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Unable to verify email right now.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Unable to verify email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 2: Sign Up or Sign In
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (authMode === 'register') {
      if (!fullName.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await registerUser({
          fullName: fullName.trim(),
          email: cleanEmail,
          password
        });
        setEmail(cleanEmail);
        setOtpPurpose(res.purpose || 'register');
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setCooldown(RESEND_COOLDOWN_SEC);
        setDevNotice(res.devNotice || '');
        setStage('otp');
        toast.success('6-digit verification code sent to your email.');
      } catch (err) {
        const detail = err?.response?.data?.detail || err.message || 'Registration failed.';
        setErrorMsg(typeof detail === 'string' ? detail : 'Registration failed.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await loginUser({
        email: cleanEmail,
        password,
        deviceToken
      });
      setEmail(cleanEmail);

      if (res.requiresOtp === false && res.access_token) {
        completeAuthSession(res);
        toast.success(`Welcome back, ${res.user?.fullName || 'Candidate'}!`);
        navigate(redirectTarget, { replace: true });
        return;
      }

      setOtpPurpose(res.purpose || 'login');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setCooldown(RESEND_COOLDOWN_SEC);
      setDevNotice(res.devNotice || '');
      setStage('otp');
      toast.success(res.message || 'Enter the 6-digit code sent to your email.');
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Sign in failed.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Invalid credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stage 3: OTP Submission
  const submitOtpCode = async (code) => {
    if (!code || code.length !== OTP_LENGTH) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await verifyOtpCode({
        email: email.trim().toLowerCase(),
        otp: code,
        purpose: otpPurpose
      });
      completeAuthSession(res);
      toast.success(
        otpPurpose === 'register'
          ? 'Email verified! Your browser is now trusted for 7 days.'
          : 'Signed in cleanly! This browser is trusted for 7 days.'
      );
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Invalid verification code.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Verification failed.');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpSubmit = (e) => {
    e.preventDefault();
    submitOtpCode(otpDigits.join(''));
  };

  const handleOtpChange = (index, rawVal) => {
    const cleaned = rawVal.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, OTP_LENGTH).split('');
      const next = Array(OTP_LENGTH).fill('');
      pasted.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
      otpRefs.current[focusIdx]?.focus();
      if (pasted.length === OTP_LENGTH) {
        submitOtpCode(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    setErrorMsg('');

    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d !== '')) {
      submitOtpCode(next.join(''));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const text = e.clipboardData?.getData('text') || '';
    const digits = text.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH).fill('');
    digits.split('').forEach((d, idx) => {
      next[idx] = d;
    });
    setOtpDigits(next);
    const focusIdx = Math.min(digits.length, OTP_LENGTH - 1);
    otpRefs.current[focusIdx]?.focus();
    if (digits.length === OTP_LENGTH) {
      submitOtpCode(next.join(''));
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await resendOtpCode({
        email: email.trim().toLowerCase(),
        purpose: otpPurpose
      });
      setCooldown(RESEND_COOLDOWN_SEC);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setDevNotice(res.devNotice || '');
      toast.success('A fresh 6-digit verification code has been sent.');
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      const retrySec = err?.response?.data?.retryAfterSeconds;
      if (retrySec) {
        setCooldown(retrySec);
      }
      const detail = err?.response?.data?.detail || err.message || 'Could not resend code.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Resend failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const pwStrength = getPasswordStrength(password);
  const effectiveFlow = stage === 'otp' ? otpPurpose : authMode;
  const stepTwoLabel = effectiveFlow === 'register' ? '2. CREATE ACCOUNT' : '2. SIGN IN';
  const stepThreeLabel = effectiveFlow === 'register' ? '3. VERIFY EMAIL' : '3. VERIFY (IF NEW DEVICE)';

  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary text-primary-content shadow-sm mx-auto">
            <Sparkles className="w-6 h-6 text-accent" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <span className="text-2xl font-bold tracking-tight text-primary">NextJob</span>
            <span className="badge badge-sm bg-primary/10 text-primary border-none font-semibold">
              PRO
            </span>
          </div>
          <p className="text-xs font-medium uppercase tracking-widest text-base-content/50">
            AI Career Intelligence &amp; Verified Applications
          </p>
        </div>

        {/* Main Luxury Card */}
        <div className="card bg-base-100 border border-base-300 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
          {/* Dynamic 3-Step Progress Stepper */}
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-base-content/45 border-b border-base-300 pb-3">
            <span className={stage === 'email' ? 'text-primary font-bold' : 'text-accent'}>
              1. EMAIL
            </span>
            <span className="text-base-content/25">&rarr;</span>
            <span
              className={
                stage === 'password'
                  ? 'text-primary font-bold'
                  : stage === 'otp'
                  ? 'text-accent'
                  : ''
              }
            >
              {stepTwoLabel}
            </span>
            <span className="text-base-content/25">&rarr;</span>
            <span className={stage === 'otp' ? 'text-primary font-bold' : ''}>
              {stepThreeLabel}
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-error/30 bg-error/8 px-3.5 py-2.5 text-xs font-medium text-error">
              {errorMsg}
            </div>
          )}

          {/* STAGE 1: EMAIL DISCOVERY + DIRECT MODE SWITCHERS */}
          {stage === 'email' && (
            <div className="space-y-5">
              <form onSubmit={handleEmailDiscovery} className="space-y-5">
                <div className="space-y-1">
                  <h1 className="text-xl font-bold text-primary tracking-tight">
                    Sign in or create your account
                  </h1>
                  <p className="text-sm text-base-content/65">
                    Enter your email address and we&rsquo;ll route you to sign in or set up your workspace.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      autoFocus
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`${INPUT_CLASS} pl-10 pr-4`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary w-full rounded-xl font-semibold gap-2"
                >
                  {isSubmitting ? (
                    <span className="loading loading-spinner loading-sm" />
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Clean Divider & Explicit Mode Quick-Switch Footer */}
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-base-300" />
                <span className="mx-3 text-[11px] font-medium uppercase tracking-wider text-base-content/45">
                  or choose directly
                </span>
                <div className="flex-grow border-t border-base-300" />
              </div>

              <div className="space-y-2 text-center text-xs text-base-content/70 bg-base-200/70 border border-base-300 rounded-xl p-3.5">
                <p>
                  New to NextJob?{' '}
                  <button
                    type="button"
                    onClick={() => enterDirectMode('register')}
                    className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create an account</span>
                  </button>
                </p>
                <p>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => enterDirectMode('login')}
                    className="font-semibold text-primary hover:underline"
                  >
                    Sign in directly
                  </button>
                </p>
              </div>
            </div>
          )}

          {/* STAGE 2: SIGN IN OR CREATE ACCOUNT */}
          {stage === 'password' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-5">
              {/* Discovery Status Pill or Back to Discovery */}
              {discoveryStatus === 'found' && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Account found &mdash; enter password to sign in</span>
                </div>
              )}

              {discoveryStatus === 'new' && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>New email &mdash; complete your profile to create an account</span>
                </div>
              )}

              {discoveryStatus ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-base-200 border border-base-300 px-3.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-base-content/50 shrink-0" />
                    <span className="text-xs font-semibold text-primary truncate">{email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={resetToEmailStage}
                    className="text-xs font-semibold text-emerald-700 hover:underline shrink-0"
                  >
                    Change email
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={resetToEmailStage}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/60 hover:text-primary"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to email check</span>
                </button>
              )}

              {authMode === 'register' ? (
                <div className="space-y-1">
                  <h1 className="text-xl font-bold text-primary tracking-tight">
                    Create your NextJob account
                  </h1>
                  <p className="text-sm text-base-content/65">
                    Set up your profile to sync your CV, career paths, and Smart Apply history.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <h1 className="text-xl font-bold text-primary tracking-tight">
                    Welcome back
                  </h1>
                  <p className="text-sm text-base-content/65">
                    Sign in to access your synced CV and job applications workspace.
                  </p>
                </div>
              )}

              {/* Editable Email field when entered directly via quick-switch footer */}
              {!discoveryStatus && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      autoFocus={!email}
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`${INPUT_CLASS} pl-10 pr-4`}
                    />
                  </div>
                </div>
              )}

              {authMode === 'register' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus={Boolean(discoveryStatus || email)}
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Mohammad Al-Amin"
                      className={`${INPUT_CLASS} pl-10 pr-4`}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoFocus={authMode === 'login' && Boolean(discoveryStatus || email)}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authMode === 'login'
                        ? 'Enter your password'
                        : 'Create a strong password (min 6 chars)'
                    }
                    className={`${INPUT_CLASS} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-primary"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {authMode === 'register' && password && (
                  <p className={`text-[11px] font-medium ${pwStrength.tone}`}>
                    {pwStrength.label}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn btn-primary w-full rounded-xl font-semibold gap-2"
              >
                {isSubmitting ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <>
                    <span>{authMode === 'login' ? 'Sign In' : 'Create Account & Send Code'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Seamless Stage 2 Mode Toggle */}
              <div className="pt-3 border-t border-base-300 text-center text-xs text-base-content/65">
                {authMode === 'login' ? (
                  <p>
                    New here?{' '}
                    <button
                      type="button"
                      onClick={() => switchStage2Mode('register')}
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                ) : (
                  <p>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchStage2Mode('login')}
                      className="font-semibold text-primary hover:underline"
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </form>
          )}

          {/* STAGE 3: 6-DIGIT EMAIL OTP VERIFICATION */}
          {stage === 'otp' && (
            <form onSubmit={handleOtpSubmit} className="space-y-5">
              <button
                type="button"
                onClick={() => setStage('password')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/60 hover:text-primary"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/10 text-accent text-[11px] font-semibold">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Email Security Verification</span>
                </div>
                <h1 className="text-xl font-bold text-primary tracking-tight">
                  Enter your 6-digit code
                </h1>
                <p className="text-sm text-base-content/65 leading-relaxed">
                  We sent a verification code to{' '}
                  <strong className="text-primary">{email}</strong>. Once verified, this browser stays trusted for 7 days.
                </p>
              </div>

              {devNotice && (
                <div className="rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-[11px] font-medium text-amber-900">
                  {devNotice}
                </div>
              )}

              {/* 6 Individual Digit Inputs */}
              <div className="flex items-center justify-between gap-2" onPaste={handleOtpPaste}>
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-bold font-mono rounded-xl border border-base-300 bg-base-100 text-primary outline-none focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20 transition-all"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={isSubmitting || otpDigits.some((d) => !d)}
                className="btn btn-primary w-full rounded-xl font-semibold gap-2"
              >
                {isSubmitting ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verify &amp; Continue</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-base-300 text-xs">
                <button
                  type="button"
                  onClick={resetToEmailStage}
                  className="text-base-content/60 hover:text-primary font-medium"
                >
                  Use different email
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || isSubmitting}
                  onClick={handleResendOtp}
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    cooldown > 0
                      ? 'text-base-content/40 cursor-not-allowed'
                      : 'text-emerald-700 hover:underline'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend Code'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Security Trust Footer */}
        <div className="flex items-center justify-center gap-2 text-xs text-base-content/55">
          <ShieldCheck className="w-4 h-4 text-accent" />
          <span>Encrypted Neon PostgreSQL session &bull; 7-day trusted device protection</span>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
