import { useState } from 'react';
import { Bot, CheckCircle2, Database, Loader2, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { apiRequest } from '../lib/api';
import { ErrorBanner } from '../components/StatusStates';
import type { AskResponse } from '../types';

const SAMPLE_QUESTIONS = [
  'What is the current score and run rate?',
  'Who is the top scorer and leading wicket-taker?',
  'Compare the top two batters by runs and strike rate.',
  'How has the scoring momentum shifted across overs?',
  'What strategy should the bowling team consider next over?',
  'How many extras have been bowled so far?',
  'What is tomorrow’s weather forecast and Virat Kohli’s net worth?',
];

export function AskPage() {
  const { matchId, match } = useMatch();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AskResponse[]>([]);

  async function askQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AskResponse>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [res, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to ask Krikbuzz AI');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-semibold text-emerald-300">
          <Database className="h-3 w-3" />
          Backend-Computed MongoDB Truth
        </div>
        <h1 className="font-display type-page font-bold text-white">Ask Krikbuzz AI</h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Every observed fact is calculated directly from persisted ball-by-ball records in MongoDB (seq #1–#{match?.lastSeq || 0}). Analytical commentary is labeled separately from raw database facts, and unsupported off-match questions are cleanly refused.
        </p>
      </div>

      {/* Prompt bar */}
      <div className="broadcast-panel relative overflow-hidden p-5 space-y-4">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/80 to-emerald-400/80" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about score, CRR, extras, boundaries, top batters, bowlers, or recent overs..."
            aria-label="Ask the match a question"
            className="input-field flex-1"
          />
          <button type="submit" disabled={loading || !question.trim()} className="btn-primary shrink-0">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Ask Match
          </button>
        </form>

        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Prompts (includes an out-of-scope guardrail test)
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => askQuestion(q)}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-left text-xs text-slate-300 transition hover:border-emerald-400/40 hover:text-emerald-200 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Answer feed */}
      <div className="space-y-4">
        {history.length === 0 ? (
          <div className="glass-panel p-10 text-center space-y-2">
            <Bot className="mx-auto h-8 w-8 text-emerald-400/70" />
            <p className="text-sm font-medium text-slate-300">Ask anything about the live match data</p>
            <p className="text-xs text-slate-500">
              AI never invents scores or player career stats — unsupported prompts return a clear refusal.
            </p>
          </div>
        ) : (
          history.map((item, idx) => (
            <article
              key={`${idx}-${item.question}`}
              className={`glass-panel p-5 space-y-3 border ${
                item.refused ? 'border-amber-500/35 bg-amber-950/15' : 'border-emerald-500/25'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white">“{item.question}”</p>
                {item.refused ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Refused (Unsupported)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {item.source === 'gemini' ? <Sparkles className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {item.source === 'gemini' ? 'Grounded Gemini' : 'Verified DB Facts'}
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-slate-200">{item.answer}</p>

              {!item.refused && (
                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                  <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-semibold uppercase tracking-wider text-emerald-300">
                    Observed Facts: MongoDB Snapshot
                  </span>
                  <span className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 font-semibold uppercase tracking-wider text-cyan-300">
                    {item.source === 'gemini' ? 'Narrative: Gemini AI (Grounded)' : 'Narrative: Deterministic Template'}
                  </span>
                </div>
              )}

              {item.facts && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <FactMini label="Score" value={item.facts.score} />
                  <FactMini label="Overs" value={item.facts.overs} />
                  <FactMini label="CRR" value={item.facts.runRate.toFixed(2)} />
                  <FactMini label="Extras" value={String(item.facts.extras.total)} />
                </div>
              )}

              {(item.citations.length > 0 || item.evidence) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {item.evidence && (
                    <span className="stat-mono rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                      Evidence: {item.evidence.totalBallsAnalyzed} balls analyzed (inn {item.evidence.innings})
                    </span>
                  )}
                  {item.citations.map((c) => (
                    <span
                      key={c}
                      className="stat-mono rounded-md border border-white/10 bg-stadium-950/60 px-2 py-0.5 text-[10px] text-slate-400"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}

function FactMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-stadium-950/60 px-3 py-2">
      <span className="block text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
      <span className="stat-mono text-sm font-bold text-emerald-300">{value}</span>
    </div>
  );
}
