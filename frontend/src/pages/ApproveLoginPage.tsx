import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

interface ApprovalDetails {
  challengeId: string;
  email: string;
  username: string;
  matchCode: string;
  status: 'pending' | 'approved' | 'denied' | 'expired' | 'consumed';
  ipAddress: string;
  userAgent: string;
  expiresAt: string;
}

export function ApproveLoginPage() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id') || '';
  const secret = searchParams.get('secret') || '';

  const [details, setDetails] = useState<ApprovalDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultStatus, setResultStatus] = useState<'approved' | 'denied' | null>(null);

  useEffect(() => {
    if (!id || !secret) {
      setError('Invalid sign-in approval link. Missing challenge ID or secret token.');
      setLoading(false);
      return;
    }

    let active = true;
    apiRequest<ApprovalDetails>(
      `/api/auth/login/2fa/details?id=${encodeURIComponent(id)}&secret=${encodeURIComponent(secret)}`
    )
      .then((data) => {
        if (!active) return;
        setDetails(data);
        if (data.status === 'approved' || data.status === 'denied') {
          setResultStatus(data.status);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load sign-in approval request.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, secret]);

  async function respond(decision: 'approve' | 'deny') {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ status: 'approved' | 'denied' }>('/api/auth/login/2fa/respond', {
        method: 'POST',
        body: JSON.stringify({ challengeId: id, secret, decision }),
      });
      setResultStatus(res.status);
      setDetails((prev) => (prev ? { ...prev, status: res.status } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit your decision.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-[#040812] p-4 sm:p-6 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-emerald-400/25 bg-gradient-to-b from-[#071326] to-[#050c19] p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 text-[#040812] shadow-glow-sm">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            KRIK<span className="text-emerald-400">BUZZ</span>{' '}
            <span className="text-xs uppercase tracking-[0.18em] text-cyan-300">2FA</span>
          </span>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-emerald-400" />
            <p className="text-xs text-slate-400">Verifying sign-in request...</p>
          </div>
        ) : error && !details ? (
          <div className="text-center space-y-4">
            <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" />
            <h1 className="font-display text-lg font-bold text-white">Invalid Approval Link</h1>
            <p className="text-xs text-rose-200">{error}</p>
            <Link to="/auth" className="btn-secondary inline-flex w-full justify-center">
              Return to Sign In
            </Link>
          </div>
        ) : resultStatus === 'approved' ? (
          <div className="text-center space-y-4 py-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/50">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white">Sign-In Approved!</h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              You confirmed it was you for <strong className="text-emerald-300">{details?.email}</strong>. You can return to your laptop — Krikbuzz Live is signing you in right now.
            </p>
            <Link to="/live" className="btn-primary w-full justify-center">
              Open Live Stadium Here
            </Link>
          </div>
        ) : resultStatus === 'denied' ? (
          <div className="text-center space-y-4 py-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/50">
              <XCircle className="h-8 w-8" />
            </div>
            <h1 className="font-display text-2xl font-bold text-white">Sign-In Blocked</h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              The sign-in attempt was denied and no session token was issued.
            </p>
          </div>
        ) : details?.status === 'expired' || details?.status === 'consumed' ? (
          <div className="text-center space-y-4 py-4">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
            <h1 className="font-display text-xl font-bold text-white">
              Request {details.status === 'expired' ? 'Expired' : 'Already Used'}
            </h1>
            <p className="text-xs text-slate-400">
              Please start a fresh sign-in from your device to receive a new confirmation prompt.
            </p>
            <Link to="/auth" className="btn-secondary inline-flex w-full justify-center">
              Go to Sign In
            </Link>
          </div>
        ) : details ? (
          <div className="space-y-5">
            <div className="text-center space-y-1.5">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                <Smartphone className="h-6 w-6" />
              </div>
              <h1 className="font-display text-xl font-bold text-white">Are you trying to sign in?</h1>
              <p className="text-xs text-slate-400">
                Confirm the security code matches your login screen.
              </p>
            </div>

            {/* Security Match Code */}
            <div className="rounded-2xl border border-cyan-400/35 bg-[#040812]/80 p-5 text-center space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                Matching Security Code
              </span>
              <div className="stat-mono text-5xl font-extrabold tracking-[0.18em] text-white">
                {details.matchCode}
              </div>
            </div>

            {/* Request Metadata */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Account</span>
                <span className="font-semibold text-white truncate">{details.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">User</span>
                <span className="font-semibold text-emerald-300">{details.username}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">IP Address</span>
                <span className="stat-mono text-slate-200">{details.ipAddress}</span>
              </div>
              <div className="border-t border-white/5 pt-2 text-[11px] text-slate-400 line-clamp-2">
                {details.userAgent}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            {/* Giant Mobile-Friendly Approve / Deny Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => respond('approve')}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-5 text-sm font-extrabold uppercase tracking-wider text-[#040812] shadow-glow transition hover:brightness-110 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
                Yes, it&apos;s me — Approve
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => respond('deny')}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/50 bg-rose-500/15 px-5 text-xs font-bold uppercase tracking-wider text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                No, deny sign-in
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
