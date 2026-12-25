import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Database, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ErrorBanner } from '../components/StatusStates';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [favoriteTeam, setFavoriteTeam] = useState('IND');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dbMode, setDbMode] = useState<string | null>(null);

  const { login, signup } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  useEffect(() => {
    let active = true;
    apiRequest<{ dbMode?: string }>('/api/health')
      .then((h) => {
        if (active && h?.dbMode) setDbMode(h.dbMode);
      })
      .catch(() => {
        // ignore health probe error on auth screen
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email.trim(), password)
          : await signup({ username: username.trim(), email: email.trim(), password, favoriteTeam });
      if (user.role === 'admin' && !safeNext) {
        navigate('/admin');
      } else {
        navigate(safeNext || '/live');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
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
              ? 'Access over predictions, live fan chat, and your standings.'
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
              Running in <strong>in-memory demo DB</strong> mode. Fan accounts reset whenever the backend restarts—use <strong>Sign Up</strong> to create a fresh account anytime.
            </span>
          </div>
        )}

        {error && (
          <div className="space-y-2">
            <ErrorBanner message={error} />
            {mode === 'login' && /invalid email or password/i.test(error) && (
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(null); }}
                className="w-full rounded-xl border border-emerald-400/35 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                New here or server restarted? Create this account →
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
                <UserIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="auth-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="CricketAce"
                  className="input-field pl-10"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-medium text-slate-300">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-2.5 text-slate-400 transition hover:text-slate-200"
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
                <option value="IND">IND — India Strikers</option>
                <option value="AUS">AUS — Australia Titans</option>
                <option value="ENG">ENG — Neutral Fan</option>
              </select>
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'Sign In' : 'Create Fan Account'}
          </button>
        </form>

        <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3 text-[11px] text-slate-400">
          <strong className="text-slate-200">Security note:</strong> Admin privileges cannot be requested during signup. Server-seeded admin credentials are configured via environment variables (<code className="text-emerald-300">ADMIN_EMAIL</code> / <code className="text-emerald-300">ADMIN_PASSWORD</code>).
        </div>
      </div>
    </div>
  );
}
