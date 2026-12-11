import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  getGoogleAuthUrl,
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
  const {
    isAuthenticated,
    deviceToken,
    completeAuthSession,
    refreshUser,
    requestPasswordReset,
    resetPassword
  } = useAuth();

  const isInitialSignup = (() => {
    const params = new URLSearchParams(location.search);
    if (params.get('google_token') || params.get('google_error')) return false;
    return params.get('mode') === 'signup' || location.pathname === '/register';
  })();

  // Stage: 'email' | 'password' | 'otp' | 'forgot' | 'reset'
  const [stage, setStage] = useState(isInitialSignup ? 'password' : 'email');
  // authMode: 'login' | 'register'
  const [authMode, setAuthMode] = useState(isInitialSignup ? 'register' : 'login');
  // discoveryStatus: null | 'found' | 'new'
  const [discoveryStatus, setDiscoveryStatus] = useState(null);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Password reset states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // OTP states
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [otpPurpose, setOtpPurpose] = useState('login'); // 'register' | 'login' | 'reset_password'
  const [cooldown, setCooldown] = useState(0);
  const [devNotice, setDevNotice] = useState('');

  // UI states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const otpRefs = useRef([]);
  const newPasswordRef = useRef(null);

  const redirectTarget = location.state?.from?.pathname || '/';

  // Sync ?mode=signup / ?mode=signin / /register query changes
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('google_token') || params.get('google_error')) return;
    const modeParam = params.get('mode');
    if (modeParam === 'signup' || location.pathname === '/register') {
      setErrorMsg('');
      setDevNotice('');
      setDiscoveryStatus(null);
      setAuthMode('register');
      setStage('password');
    } else if (modeParam === 'signin') {
      setErrorMsg('');
      setDevNotice('');
      setDiscoveryStatus(null);
      setAuthMode('login');
      setStage('email');
    }
  }, [location.search, location.pathname]);

  // Handle Google OAuth 2.0 callback query params (?google_token=...&device_token=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const googleToken = params.get('google_token');
    const googleDeviceToken = params.get('device_token') || '';
    const googleError = params.get('google_error');

    if (googleError) {
      const readableError =
        googleError === 'account_deactivated'
          ? 'This account has been deactivated.'
          : `Google sign-in could not be completed (${googleError}).`;
      setErrorMsg(readableError);
      navigate('/login', { replace: true });
      return;
    }

    if (!googleToken) return;

    let active = true;
    setIsGoogleLoading(true);
    completeAuthSession({
      access_token: googleToken,
      device_token: googleDeviceToken
    });

    refreshUser()
      .then((loadedUser) => {
        if (!active) return;
        if (loadedUser) {
          toast.success(
            loadedUser.role === 'admin'
              ? `Welcome back, ${loadedUser.fullName || 'Administrator'}!`
              : `Signed in with Google as ${loadedUser.fullName || loadedUser.email}`
          );
          navigate('/', { replace: true });
        } else {
          setErrorMsg('Google session could not be verified. Please sign in again.');
          navigate('/login', { replace: true });
        }
      })
      .catch(() => {
        if (active) {
          setErrorMsg('Failed to complete Google sign-in.');
          navigate('/login', { replace: true });
        }
      })
      .finally(() => {
        if (active) setIsGoogleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location.search, completeAuthSession, refreshUser, navigate]);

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

  // Auto-focus first OTP input when entering OTP or Password Reset verification
  useEffect(() => {
    if (stage === 'otp' || stage === 'reset') {
      setTimeout(() => otpRefs.current[0]?.focus(), 60);
    }
  }, [stage]);

  const resetToEmailStage = () => {
    setStage('email');
    setDiscoveryStatus(null);
    setPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setErrorMsg('');
    setDevNotice('');
  };

  const enterForgotPasswordMode = () => {
    setErrorMsg('');
    setDevNotice('');
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setStage('forgot');
  };

  const backToSignIn = () => {
    setErrorMsg('');
    setDevNotice('');
    setPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setAuthMode('login');
    setStage('password');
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

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setIsGoogleLoading(true);
    try {
      const res = await getGoogleAuthUrl();
      if (!res?.authUrl) {
        throw new Error('Google OAuth URL was not returned by the server.');
      }
      window.location.href = res.authUrl;
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Unable to start Google sign-in.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Google sign-in unavailable.');
      setIsGoogleLoading(false);
    }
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
        if (stage === 'reset') {
          setTimeout(() => newPasswordRef.current?.focus(), 30);
        } else {
          submitOtpCode(next.join(''));
        }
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
      if (stage === 'reset') {
        setTimeout(() => newPasswordRef.current?.focus(), 30);
      } else {
        submitOtpCode(next.join(''));
      }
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
      if (stage === 'reset') {
        setTimeout(() => newPasswordRef.current?.focus(), 30);
      } else {
        submitOtpCode(next.join(''));
      }
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const activePurpose = stage === 'reset' ? 'reset_password' : otpPurpose;
      const res = await resendOtpCode({
        email: email.trim().toLowerCase(),
        purpose: activePurpose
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

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await requestPasswordReset(cleanEmail);
      setEmail(res?.email || cleanEmail);
      setOtpPurpose('reset_password');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setNewPassword('');
      setConfirmPassword('');
      setCooldown(RESEND_COOLDOWN_SEC);
      setStage('reset');
      toast.success('If an account exists, a 6-digit reset code has been sent to your email.');
    } catch (err) {
      const retrySec = err?.response?.data?.retryAfterSeconds;
      if (retrySec) {
        setCooldown(retrySec);
      }
      const detail = err?.response?.data?.detail || err.message || 'Could not send reset code.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Failed to send reset code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    const code = otpDigits.join('');

    if (!code || code.length !== OTP_LENGTH) {
      setErrorMsg('Please enter all 6 digits of your reset verification code.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please verify both password fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPassword({
        email: cleanEmail,
        otp: code,
        newPassword
      });
      toast.success('Password reset successfully! This browser is now trusted for 7 days.');
      navigate('/', { replace: true });
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Password reset failed.';
      setErrorMsg(typeof detail === 'string' ? detail : 'Password reset failed.');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderOtpInputs = () => (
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
  );

  const renderGoogleButton = () => (
    <button
      type="button"
      onClick={handleGoogleSignIn}
      disabled={isGoogleLoading || isSubmitting}
      className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-base-100 hover:bg-base-200/70 border border-base-300 text-sm font-semibold text-primary shadow-2xs transition-all cursor-pointer disabled:opacity-60"
    >
      {isGoogleLoading ? (
        <span className="loading loading-spinner loading-sm" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>Continue with Google</span>
    </button>
  );

  const pwStrength = getPasswordStrength(password);
  const newPwStrength = getPasswordStrength(newPassword);
  const passwordsMismatch = Boolean(confirmPassword && newPassword !== confirmPassword);
  const isRecoveryFlow = stage === 'forgot' || stage === 'reset';
  const effectiveFlow = stage === 'otp' ? otpPurpose : authMode;
  const stepTwoLabel = isRecoveryFlow
    ? '2. RESET CODE'
    : effectiveFlow === 'register'
    ? '2. CREATE ACCOUNT'
    : '2. SIGN IN';
  const stepThreeLabel = isRecoveryFlow
    ? '3. NEW PASSWORD'
    : effectiveFlow === 'register'
    ? '3. VERIFY EMAIL'
    : '3. VERIFY (IF NEW DEVICE)';

  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/65 hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Overview</span>
          </Link>
        </div>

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
                stage === 'password' || stage === 'forgot'
                  ? 'text-primary font-bold'
                  : stage === 'otp' || stage === 'reset'
                  ? 'text-accent'
                  : ''
              }
            >
              {stepTwoLabel}
            </span>
            <span className="text-base-content/25">&rarr;</span>
            <span className={stage === 'otp' || stage === 'reset' ? 'text-primary font-bold' : ''}>
              {stepThreeLabel}
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-error/30 bg-error/8 px-3.5 py-2.5 text-xs font-medium text-error">
              {errorMsg}
            </div>
          )}

          {/* STAGE 1: GOOGLE OAUTH + EMAIL DISCOVERY + DIRECT MODE SWITCHERS */}
          {stage === 'email' && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-primary tracking-tight">
                  Sign in or create your account
                </h1>
                <p className="text-sm text-base-content/65">
                  Connect Google for one-click Direct Gmail Apply, or continue with email verification.
                </p>
              </div>

              {renderGoogleButton()}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-base-300" />
                <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-base-content/45">
                  OR CONTINUE WITH EMAIL
                </span>
                <div className="flex-grow border-t border-base-300" />
              </div>

              <form onSubmit={handleEmailDiscovery} className="space-y-4">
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
                  disabled={isSubmitting || isGoogleLoading}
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
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h1 className="text-xl font-bold text-primary tracking-tight">
                      Create your NextJob account
                    </h1>
                    <p className="text-sm text-base-content/65">
                      Set up your profile to sync your CV, career paths, and Smart Apply history.
                    </p>
                  </div>
                  {!discoveryStatus && (
                    <>
                      {renderGoogleButton()}
                      <div className="relative flex items-center py-0.5">
                        <div className="flex-grow border-t border-base-300" />
                        <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-base-content/45">
                          OR REGISTER WITH EMAIL
                        </span>
                        <div className="flex-grow border-t border-base-300" />
                      </div>
                    </>
                  )}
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
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                    Password
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={enterForgotPasswordMode}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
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
              {renderOtpInputs()}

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

          {/* FORGOT PASSWORD: REQUEST 6-DIGIT RESET CODE */}
          {stage === 'forgot' && (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-5">
              <button
                type="button"
                onClick={backToSignIn}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/60 hover:text-primary"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/10 text-accent text-[11px] font-semibold">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Account Recovery</span>
                </div>
                <h1 className="text-xl font-bold text-primary tracking-tight">
                  Reset Password
                </h1>
                <p className="text-sm text-base-content/65 leading-relaxed">
                  Confirm your account email and we&rsquo;ll send a 6-digit verification code to reset your password.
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
                    <span>Send 6-Digit Reset Code</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="pt-3 border-t border-base-300 text-center text-xs text-base-content/65">
                <button
                  type="button"
                  onClick={backToSignIn}
                  className="font-semibold text-primary hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* VERIFY RESET CODE & SET NEW PASSWORD */}
          {stage === 'reset' && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-5">
              <button
                type="button"
                onClick={backToSignIn}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/60 hover:text-primary"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/10 text-accent text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify &amp; Set New Password</span>
                </div>
                <h1 className="text-xl font-bold text-primary tracking-tight">
                  Create a new password
                </h1>
                <p className="text-sm text-base-content/65 leading-relaxed">
                  Enter the 6-digit code sent to{' '}
                  <strong className="text-primary">{email}</strong> and choose a new password.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                    6-Digit Reset Code
                  </label>
                  <button
                    type="button"
                    disabled={cooldown > 0 || isSubmitting}
                    onClick={handleResendOtp}
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      cooldown > 0
                        ? 'text-base-content/40 cursor-not-allowed'
                        : 'text-emerald-700 hover:underline'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend Code'}</span>
                  </button>
                </div>
                {renderOtpInputs()}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={newPasswordRef}
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Create a strong password (min 6 chars)"
                    className={`${INPUT_CLASS} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-primary"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {newPassword && (
                  <p className={`text-[11px] font-medium ${newPwStrength.tone}`}>
                    {newPwStrength.label}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70 block">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className={`${INPUT_CLASS} pl-10 pr-10 ${
                      passwordsMismatch ? 'border-error focus:border-error focus:ring-error/20' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-primary"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordsMismatch && (
                  <p className="text-[11px] font-medium text-error">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  otpDigits.some((d) => !d) ||
                  newPassword.length < 6 ||
                  newPassword !== confirmPassword
                }
                className="btn btn-primary w-full rounded-xl font-semibold gap-2"
              >
                {isSubmitting ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Reset Password &amp; Sign In</span>
                  </>
                )}
              </button>

              <div className="pt-2 border-t border-base-300 text-center text-xs text-base-content/65">
                <button
                  type="button"
                  onClick={backToSignIn}
                  className="font-semibold text-primary hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Security Trust Footer */}
        <div className="flex items-center justify-center gap-2 text-xs text-base-content/55">

        </div>
      </div>
    </div>
  );
};

export default AuthPage;
