export function OverWormChart({
  overRuns,
  target,
  title = 'Run Progression (Over by Over)',
}: {
  overRuns: number[];
  target?: number | null;
  title?: string;
}) {
  if (!overRuns || overRuns.length === 0) {
    return (
      <div className="glass-panel p-5 text-center text-xs text-slate-500">
        Run progression chart will appear after the first over ticks.
      </div>
    );
  }

  const cumulative: number[] = [];
  let sum = 0;
  for (const r of overRuns) {
    sum += r;
    cumulative.push(sum);
  }

  const maxVal = Math.max(target || 0, ...cumulative, 20);
  const w = 520;
  const h = 190;
  const pad = { top: 18, right: 16, bottom: 26, left: 38 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const xAt = (idx: number) =>
    cumulative.length === 1
      ? pad.left + innerW / 2
      : pad.left + (idx / (cumulative.length - 1)) * innerW;
  const yAt = (val: number) => pad.top + innerH - (val / maxVal) * innerH;

  const points = cumulative.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ');
  const areaPoints = `${xAt(0)},${pad.top + innerH} ${points} ${xAt(cumulative.length - 1)},${pad.top + innerH}`;

  return (
    <div className="glass-panel p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
        <span className="stat-mono text-xs text-emerald-300">{sum} runs / {overRuns.length} ov</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label={title}>
        <defs>
          <linearGradient id="wormGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad.top + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {target && (
          <line
            x1={pad.left}
            y1={yAt(target)}
            x2={w - pad.right}
            y2={yAt(target)}
            stroke="#38bdf8"
            strokeDasharray="4 4"
            strokeWidth="1.5"
          />
        )}

        <polygon points={areaPoints} fill="url(#wormGrad)" />
        <polyline fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinejoin="round" points={points} />
        {cumulative.map((v, i) => (
          <circle key={i} cx={xAt(i)} cy={yAt(v)} r="3.5" fill="#10b981" stroke="#040812" strokeWidth="1.5" />
        ))}
        {cumulative.map((_, i) => (
          <text
            key={i}
            x={xAt(i)}
            y={h - 6}
            textAnchor="middle"
            fontSize="10"
            fill="#64748b"
          >
            {i + 1}
          </text>
        ))}
      </svg>
    </div>
  );
}
