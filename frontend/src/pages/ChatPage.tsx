import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { ApiError, apiRequest } from '../lib/api';
import type { ChatMessage } from '../types';

export function ChatPage() {
  const { user } = useAuth();
  const { chatMessages, appendChatMessage, matchId, wsStatus } = useMatch();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState<number>(5);
  const [notice, setNotice] = useState<{ status: '422' | '429' | 'err'; text: string } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setNotice(null);

    try {
      const res = await apiRequest<{ message: ChatMessage; rateLimit?: { remaining: number } }>(
        `/api/matches/${matchId}/chat`,
        {
          method: 'POST',
          body: JSON.stringify({ text: trimmed }),
        }
      );
      appendChatMessage(res.message);
      if (typeof res.rateLimit?.remaining === 'number') setRemaining(res.rateLimit.remaining);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setNotice({ status: '422', text: `HTTP 422 Blocked: ${err.message}` });
        } else if (err.status === 429) {
          setNotice({ status: '429', text: `HTTP 429 Rate Limit: ${err.message}` });
        } else if (err.status === 503) {
          setNotice({ status: 'err', text: `HTTP 503 Safety Hold: ${err.message}` });
        } else {
          setNotice({ status: 'err', text: err.message });
        }
      } else {
        setNotice({ status: 'err', text: 'Failed to send message.' });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Realtime Fan Chat</h1>
          <p className="text-xs text-slate-400">
            Rate-limited to <strong className="text-white">5 messages / 10 seconds</strong> • Abusive content blocked with <strong className="text-rose-300">HTTP 422</strong>
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            AI Guard Active
          </span>
          <span className="stat-mono rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-300">
            WS: {wsStatus}
          </span>
        </div>
      </div>

      <div className="broadcast-panel relative flex flex-col overflow-hidden h-[calc(100vh-230px)] min-h-[420px] max-h-[600px]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400/60 via-emerald-400/80 to-transparent" />
        <div className="flex items-center justify-between border-b border-white/10 bg-stadium-850/70 px-5 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-200 font-semibold">
            <MessageSquare className="h-4 w-4 text-emerald-400" />
            Stadium Lounge • #{matchId}
          </div>
          <span className="stat-mono text-slate-400">{chatMessages.length} messages</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3" role="log" aria-live="polite">
          {chatMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
              No fan chat yet. Say hello and cheer for your team!
            </div>
          ) : (
            chatMessages.map((m) => {
              const mine = user?.id === m.userId;
              const initials = m.username.slice(0, 2).toUpperCase();
              return (
                <div key={m.id} className={`flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                      m.role === 'admin'
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                        : mine
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                    }`}
                  >
                    {initials}
                  </div>
                  <div className={`flex flex-col max-w-[78%] ${mine ? 'items-end' : 'items-start'}`}>
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-200">{m.username}</span>
                      {m.role === 'admin' && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                          Admin
                        </span>
                      )}
                      <span className="stat-mono text-[10px] text-slate-400">
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        mine
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-50'
                          : 'bg-stadium-950/80 border border-white/10 text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-white/10 bg-stadium-950/70 p-4 space-y-2.5">
          {notice && (
            <div
              role="alert"
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                notice.status === '422'
                  ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                  : 'border-amber-500/45 bg-amber-500/15 text-amber-200'
              }`}
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{notice.text}</span>
            </div>
          )}

          {!user ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400">Sign in to post messages in the live stadium lounge.</span>
              <Link to="/auth" className="btn-primary !py-2 !text-xs">Sign In</Link>
            </div>
          ) : (
            <form onSubmit={handleSend} className="flex items-center gap-2.5">
              <input
                type="text"
                maxLength={400}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Send a message (max 5 per 10s, respectful cricket banter)..."
                aria-label="Chat message"
                className="input-field flex-1"
              />
              <button type="submit" disabled={sending || !text.trim()} className="btn-primary shrink-0">
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          )}
          {user && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>Moderated before save & broadcast — blocked messages never reach other fans.</span>
              <span className="stat-mono font-semibold text-slate-300">Window quota: {remaining}/5</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
