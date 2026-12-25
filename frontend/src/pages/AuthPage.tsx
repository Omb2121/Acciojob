import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ErrorBanner } from '../components/StatusStates';
import type { User } from '../types';

interface PendingChallenge {
  challengeId: string;
  matchCode: string;
  expiresAt: string;
  deliveryChannel: 'resend' | 'direct-link';
  emailSent: boolean;
  deliveryNote: string;
  approvalUrl: string | null;
  pollSecret: string;
}

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [requirePhone2FA, setRequirePhone2FA] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [favoriteTeam, setFavoriteTeam] = useState('IND');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dbMode, setDbMode] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<PendingChallenge | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [copiedLink, setCopiedLink] = useState(false);

  const { login, signup, setSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  const finishAuth = (user: User) => {
    if (user.role === 'admin' && !safeNext) {
      navigate('/admin');
    } else {
      navigate(safeNext || '/live');
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest<{ dbMode?: string }>('/api/health')
      .then((h) => {
        if (active && h?.dbMode) setDbMode(h.dbMode);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Poll backend every 1.5s while waiting for phone "Yes, it's me" approval
  useEffect(() => {
    if (!challenge) return;
    let active = true;

    const countdown = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((new Date(challenge.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
    }, 500);

    const poll = window.setInterval(async () => {
      try {
        const res = await apiRequest<{ status: string; token?: string; user?: User }>(
          '/api/auth/login/2fa/claim',
          {
            method: 'POST',
            body: JSON.stringify({
              challengeId: challenge.challengeId,
              pollSecret: challenge.pollSecret,
            }),
          }
        );
        if (!active) return;
        if (res.status === 'approved' && res.token && res.user) {
          window.clearInterval(poll);
          window.clearInterval(countdown);
          setSession(res.token, res.user);
          finishAuth(res.user);
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Approval request failed.';
        if (/denied|expired|longer valid|redeemed/i.test(msg)) {
          window.clearInterval(poll);
          window.clearInterval(countdown);
          setChallenge(null);
          setError(msg);
        }
      }
    }, 1500);

    return () => {
      active = false;
      window.clearInterval(poll);
      window.clearInterval(countdown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const user = await signup({
          username: username.trim(),
          email: email.trim(),
          password,
          favoriteTeam,
        });
        finishAuth(user);
        return;
      }

      if (requirePhone2FA) {
        const data = await apiRequest<PendingChallenge>('/api/auth/login/2fa/start', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
            frontendOrigin: window.location.origin,
          }),
        });
        setSecondsLeft(Math.max(0, Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / 1000)));
        setChallenge(data);
        return;
      }

      const user = await login(email.trim(), password);
      finishAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, '0');

  // ── 2FA PHONE APPROVAL WAITING SCREEN ──
  if (challenge) {
    return (
      <div className="mx-auto max-w-md py-6 sm:py-10">
        <div className="broadcast-panel relative overflow-hidden p-6 sm:p-8 space-y-5 text-center">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-400" />

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
            <Smartphone className="h-6 w-6" />
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-white">Confirm Sign-In on Your Phone</h1>
            <p className="text-xs text-slate-300">
              {challenge.emailSent
                ? `Approval email sent to ${email}. Open it on your phone and tap "Yes, it's me".`
                : `Scan this QR code with your phone camera (or open the approval link below) and tap "Yes, it's me".`}
            </p>
          </div>

          {/* 2-Digit Matching Code */}
          <div className="rounded-2xl border border-cyan-400/35 bg-[#040812]/80 p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
              Security Match Code
            </span>
            <div className="stat-mono text-5xl font-extrabold tracking-[0.2em] text-white">
              {challenge.matchCode}
            </div>
          </div>

          {/* Honest Email vs QR/Direct Approval UI */}
          {challenge.approvalUrl && (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-[#040812]/65 p-4">
              <div className="mx-auto w-fit rounded-xl bg-white p-3">
                <QRCodeSVG value={challenge.approvalUrl} size={156} />
              </div>

              <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[10px] text-amber-200 leading-snug">
                {challenge.deliveryNote}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <a
                  href={challenge.approvalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Approval Prompt
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(challenge.approvalUrl!);
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 1800);
                    } catch {
                      // ignore clipboard restriction
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          )}

          {/* Live Polling Status */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-300 stat-mono">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            <span>Waiting for approval… ({mm}:{ss})</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setChallenge(null);
              setError(null);
            }}
            className="btn-secondary w-full justify-center"
          >
            Cancel &amp; Use Different Method
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="broadcast-panel relative overflow-hidden p-6 sm:p-8 space-y-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/85 to-cyan-400/70" />
        <div className="space-y-1.5 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display type-page font-bold text-white">
            {mode === 'login' ? 'Sign in to Stadium' : 'Create Fan Account'}
          </h1>
          <p className="text-xs text-slate-400">
            {mode === 'login'
              ? 'Protected with optional cross-device "Yes, it\'s me" phone approval.'
              : 'Public signup always assigns the fan role server-side.'}
          </p>
        </div>

        {/* Toggle */}
        <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-stadium-950/70 p-1">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-emerald-500 text-stadium-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(null); }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'signup' ? 'bg-emerald-500 text-stadium-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {dbMode === 'in-memory' && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>
              Running in <strong>in-memory demo DB</strong> mode. Fan accounts reset whenever the backend restarts—use <strong>Sign Up</strong> to create a fresh account (or attach MongoDB Atlas for permanent accounts).
            </span>
          </div>
        )}

        {error && (
          <div className="space-y-2">
            <ErrorBanner message={error} />
            {mode === 'login' && /invalid email or password|not found|in-memory/i.test(error) && (
              <button
                type="button"
                onClick={() => {
                  if (!username && email.includes('@')) {
                    setUsername(email.split('@')[0].slice(0, 20));
                  }
                  setMode('signup');
                  setError(null);
                }}
                className="w-full rounded-xl border border-emerald-400/35 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                Account missing after restart? Create &ldquo;{email || 'this account'}&rdquo; now →
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-username" className="text-xs font-medium text-slate-300">
                Username
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="auth-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="CricketFan99"
                  className="input-field !pl-10"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-medium text-slate-300">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field !pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field !pl-10 !pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-team" className="text-xs font-medium text-slate-300">
                Favorite Team
              </label>
              <select
                id="auth-team"
                value={favoriteTeam}
                onChange={(e) => setFavoriteTeam(e.target.value)}
                className="input-field"
              >
                <option value="IND">India (IND)</option>
                <option value="AUS">Australia (AUS)</option>
                <option value="ENG">England (ENG)</option>
                <option value="SA">South Africa (SA)</option>
                <option value="NZ">New Zealand (NZ)</option>
              </select>
            </div>
          )}

          {mode === 'login' && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#040812]/60 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-slate-200">
                <Smartphone className="h-4 w-4 text-cyan-300" />
                <span>Require &ldquo;Yes, it&apos;s me&rdquo; Phone Approval (2FA)</span>
              </span>
              <input
                type="checkbox"
                checked={requirePhone2FA}
                onChange={(e) => setRequirePhone2FA(e.target.checked)}
                className="h-4 w-4 accent-emerald-400 cursor-pointer"
              />
            </label>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full justify-center">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {mode === 'login'
              ? requirePhone2FA
                ? 'Continue to Phone Approval'
                : 'Sign In'
              : 'Create Fan Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
