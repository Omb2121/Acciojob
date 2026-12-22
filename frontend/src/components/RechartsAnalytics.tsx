import { useReducedMotion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(7, 14, 29, 0.96)',
  border: '1px solid rgba(52, 211, 153, 0.35)',
  borderRadius: '12px',
  color: '#f1f5f9',
  fontSize: '12px',
  boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
};

export function RechartsMomentumChart({
  data,
  height = 220,
  title = 'Match Momentum Index',
}: {
  data: Array<{ over: number; runs: number; wickets: number; momentum: number }>;
  height?: number;
  title?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (!data || data.length === 0) {
    return (
      <div className="broadcast-panel p-6 text-center text-xs text-slate-400">
        Momentum graph populates once overs are recorded in MongoDB.
      </div>
    );
  }

  return (
    <div className="broadcast-panel relative overflow-hidden p-5 space-y-3">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-teal-400/70 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-white">{title}</h3>
          <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Positive = batting surge · Negative = wicket/bowling pressure
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-slate-300">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-400" />Batting +</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-rose-400" />Bowling −</span>
        </div>
      </div>

      <div className="min-w-0" style={{ width: '100%', height }}>
        <ResponsiveContainer minWidth={0}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="over" tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `O${v}`} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.25)" />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              formatter={(value, name) => {
                if (name === 'momentum') {
                  const num = Number(value ?? 0);
                  return [`${num > 0 ? '+' : ''}${num}`, 'Momentum'];
                }
                return [String(value ?? ''), String(name ?? '')];
              }}
              labelFormatter={(ov) => `Over ${ov}`}
            />
            <Bar dataKey="momentum" radius={[5, 5, 5, 5]} isAnimationActive={!prefersReduced} animationDuration={450}>
              {data.map((entry, idx) => (
                <Cell
                  key={`mom-${idx}`}
                  fill={entry.momentum >= 0 ? (entry.runs >= 11 ? '#34d399' : '#22d3ee') : '#fb7185'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function RechartsProgressionChart({
  data,
  target,
  height = 240,
  title = 'Innings Progression & Run Rate',
}: {
  data: Array<{ over: number; cumulativeRuns: number; runRate: number; runs: number; wickets: number }>;
  target?: number | null;
  height?: number;
  title?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (!data || data.length === 0) {
    return (
      <div className="broadcast-panel p-6 text-center text-xs text-slate-400">
        Innings progression chart will appear once over 1 is recorded.
      </div>
    );
  }

  return (
    <div className="broadcast-panel relative overflow-hidden p-5 space-y-3">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-teal-400/70 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-white">{title}</h3>
        <div className="flex items-center gap-3 text-[10px] text-slate-300">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" />Total Runs</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-400" />Run Rate</span>
        </div>
      </div>

      <div className="min-w-0" style={{ width: '100%', height }}>
        <ResponsiveContainer minWidth={0}>
          <ComposedChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="rcProgGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="over" tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `O${v}`} axisLine={false} tickLine={false} />
            <YAxis yAxisId="runs" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="rr" orientation="right" tick={{ fill: '#67e8f9', fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(ov) => `Over ${ov}`} />
            {target ? (
              <ReferenceLine
                yAxisId="runs"
                y={target}
                stroke="#fbbf24"
                strokeDasharray="4 4"
                label={{ value: `Target ${target}`, position: 'insideTopRight', fill: '#fde68a', fontSize: 10 }}
              />
            ) : null}
            <Area
              yAxisId="runs"
              type="monotone"
              dataKey="cumulativeRuns"
              name="Total Runs"
              stroke="#34d399"
              strokeWidth={2.5}
              fill="url(#rcProgGrad)"
              isAnimationActive={!prefersReduced}
              animationDuration={500}
            />
            <Line
              yAxisId="rr"
              type="monotone"
              dataKey="runRate"
              name="Run Rate"
              stroke="#22d3ee"
              strokeWidth={2}
              dot={{ r: 2.5, fill: '#22d3ee' }}
              isAnimationActive={!prefersReduced}
              animationDuration={500}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function RechartsPlayerImpactChart({
  batters,
  bowlers,
}: {
  batters: Array<{ name: string; runs: number; strikeRate: number; impactScore: number }>;
  bowlers: Array<{ name: string; wickets: number; economy: number; impactScore: number }>;
}) {
  const prefersReduced = useReducedMotion();
  if (batters.length === 0 && bowlers.length === 0) {
    return (
      <div className="broadcast-panel p-6 text-center text-xs text-slate-400">
        Player performance analytics will populate as deliveries are recorded.
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="broadcast-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-white">Top Batter Impact (Runs)</h3>
          <span className="text-[10px] uppercase tracking-wider text-emerald-300">Live Scorecard</span>
        </div>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <BarChart data={batters} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={88} tick={{ fill: '#e2e8f0', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="runs" name="Runs" fill="#34d399" radius={[0, 6, 6, 0]} isAnimationActive={!prefersReduced} animationDuration={450} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="broadcast-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-white">Bowler Impact Score</h3>
          <span className="text-[10px] uppercase tracking-wider text-cyan-300">Wkts + Econ</span>
        </div>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <AreaChart data={bowlers} margin={{ top: 10, right: 14, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="rcBowlGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#e2e8f0', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="impactScore" name="Impact" stroke="#22d3ee" strokeWidth={2.2} fill="url(#rcBowlGrad)" isAnimationActive={!prefersReduced} animationDuration={450} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function RechartsBucketProbChart({
  data,
}: {
  data: Array<{ label: string; modelPct: number; crowdPct: number }>;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <div className="min-w-0" style={{ width: '100%', height: 185 }}>
      <ResponsiveContainer minWidth={0}>
        <BarChart data={data} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#e2e8f0', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => `${v ?? 0}%`} />
          <Bar dataKey="modelPct" name="Model Prob" fill="#34d399" radius={[5, 5, 0, 0]} isAnimationActive={!prefersReduced} animationDuration={420} />
          <Bar dataKey="crowdPct" name="Crowd Consensus" fill="#22d3ee" radius={[5, 5, 0, 0]} isAnimationActive={!prefersReduced} animationDuration={420} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RechartsAccuracyChart({
  exact,
  adjacent,
  miss,
}: {
  exact: number;
  adjacent: number;
  miss: number;
}) {
  const prefersReduced = useReducedMotion();
  const total = exact + adjacent + miss;
  if (total === 0) {
    return (
      <div className="flex h-[150px] items-center justify-center text-xs text-slate-400">
        Accuracy chart populates after your first prediction settles.
      </div>
    );
  }
  const rows = [
    { label: 'Exact (10pt)', count: exact, fill: '#34d399' },
    { label: 'Adjacent (3pt)', count: adjacent, fill: '#22d3ee' },
    { label: 'Miss (0pt)', count: miss, fill: '#64748b' },
  ];
  return (
    <div className="min-w-0" style={{ width: '100%', height: 150 }}>
      <ResponsiveContainer minWidth={0}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" width={92} tick={{ fill: '#e2e8f0', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="count" name="Predictions" radius={[0, 6, 6, 0]} isAnimationActive={!prefersReduced} animationDuration={420}>
            {rows.map((r) => (
              <Cell key={r.label} fill={r.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
