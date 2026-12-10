import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Trash2,
  User as UserIcon
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { updateSmtpSettings } from '../services/api';

export const SettingsPage = () => {
  const { user, setUser, hasTrustedDeviceSession, trustedUntil } = useAuth();

  const [smtpEmail, setSmtpEmail] = useState('');
  const [smtpAppPassword, setSmtpAppPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setSmtpEmail(user?.smtpEmail || user?.email || '');
  }, [user?.smtpEmail, user?.email]);

  const formatDate = (isoStr) => {
    if (!isoStr) return 'Active';
    try {
      return new Date(isoStr).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoStr;
    }
  };

  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    if (!smtpEmail.trim() || !smtpEmail.includes('@')) {
      toast.error('Please enter a valid Gmail address.');
      return;
    }
    if (!user?.smtpConfigured && !smtpAppPassword.trim()) {
      toast.error('Please enter your 16-digit Gmail App Password.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateSmtpSettings({
        smtpEmail: smtpEmail.trim(),
        smtpAppPassword: smtpAppPassword.trim()
      });
      if (res?.user) {
        setUser((prev) => ({ ...prev, ...res.user }));
      }
      setSmtpAppPassword('');
      toast.success('Personal Gmail sender settings encrypted & saved!');
    } catch (err) {
      const detail = err?.response?.data?.detail || err.message || 'Failed to save SMTP settings.';
      toast.error(typeof detail === 'string' ? detail : 'Failed to save SMTP settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearSmtp = async () => {
    setIsSaving(true);
    try {
      const res = await updateSmtpSettings({ smtpEmail: '', smtpAppPassword: '' });
      if (res?.user) {
        setUser((prev) => ({ ...prev, ...res.user }));
      }
      setSmtpEmail(user?.email || '');
      setSmtpAppPassword('');
      toast.success('Personal SMTP credentials cleared. Smart Apply will use system defaults.');
    } catch (err) {
      toast.error(err?.response?.data?.detail || err.message || 'Failed to clear SMTP settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="card bg-base-100 border border-base-300 rounded-2xl p-6 shadow-sm space-y-2">
        <div className="flex items-center gap-2">
          <span className="badge badge-sm font-semibold tracking-wider uppercase bg-primary text-primary-content">
            Account &amp; Dispatch
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25">
            <ShieldCheck className="w-3.5 h-3.5" />
            Fernet Encrypted Storage
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-primary">
          Settings &amp; Personal Sender Email
        </h1>
        <p className="text-sm text-base-content/65">
          Manage your verified NextJob AI session and configure your personal Gmail SMTP credentials for Smart Apply email dispatch.
        </p>
      </div>

      {/* Account & Trusted Device Summary */}
      <div className="card bg-base-100 border border-base-300 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-primary text-primary-content flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5 text-accent" />
            </div>
            <div>
              <h2 className="text-base font-bold text-primary">{user?.fullName || 'Candidate'}</h2>
              <p className="text-xs text-base-content/65">{user?.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Email Verified
            </span>
            {hasTrustedDeviceSession && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-base-200 text-primary border border-base-300">
                <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                Trusted until {formatDate(trustedUntil)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Personal Gmail Sender Settings */}
      <div className="card bg-base-100 border border-base-300 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-base-300 pb-4">
          <div>
            <h2 className="text-lg font-bold text-primary">
              Personal Gmail SMTP for Smart Apply
            </h2>
            <p className="text-xs text-base-content/65 mt-0.5">
              When configured, Direct Email job applications are sent directly from your own Gmail address instead of the fallback server account.
            </p>
          </div>
          {user?.smtpConfigured ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Configured &amp; Encrypted
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-base-200 text-base-content/65 border border-base-300 shrink-0">
              Using System Fallback
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSmtp} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                Gmail Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={smtpEmail}
                  onChange={(e) => setSmtpEmail(e.target.value)}
                  placeholder="your.name@gmail.com"
                  className="input input-bordered w-full pl-10 rounded-xl bg-base-100 border-base-300 focus:border-primary text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-base-content/70">
                16-Digit Gmail App Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-base-content/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={smtpAppPassword}
                  onChange={(e) => setSmtpAppPassword(e.target.value)}
                  placeholder={
                    user?.smtpConfigured
                      ? 'Saved securely (enter new 16-digit key to rotate)'
                      : 'abcd efgh ijkl mnop'
                  }
                  className="input input-bordered w-full pl-10 pr-10 rounded-xl bg-base-100 border-base-300 focus:border-primary text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide app password' : 'Show app password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-primary"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-base-200 border border-base-300 p-4 space-y-1.5 text-xs text-base-content/70">
            <div className="flex items-center gap-1.5 font-semibold text-primary">
              <Lock className="w-3.5 h-3.5 text-accent" />
              <span>How to generate a Google App Password</span>
            </div>
            <p className="leading-relaxed">
              1. Enable 2-Step Verification on your Google Account. 2. Open{' '}
              <span className="font-mono text-primary">Google Account &rarr; Security &rarr; App passwords</span>.
              3. Generate a 16-character password for &ldquo;NextJob AI&rdquo; and paste it above. It is encrypted with Fernet before storage in Neon PostgreSQL.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {user?.smtpConfigured ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleClearSmtp}
                className="btn btn-sm btn-ghost text-error hover:bg-error/10 rounded-xl gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear Saved SMTP</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="btn btn-primary btn-sm rounded-xl px-5 h-10 font-semibold gap-2"
            >
              {isSaving ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Save className="w-4 h-4 text-accent" />
              )}
              <span>Save Sender Settings</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SettingsPage;
