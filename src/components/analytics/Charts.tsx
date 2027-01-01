/* Inline SVG charts drawn in dreamy pastel 3D colors with soft area fills and crisp dots. */

const W = 540;
const L = 32; // left gutter for the scale values
const B = 22; // bottom gutter for the day labels
const T = 10; // top gutter

type Series = { name: string; values: number[]; color: string };

/** Labels show every few days at most, so a 90-day range stays legible. */
const labelStep = (n: number) => Math.max(1, Math.ceil(n / 6));

/** Bars for one or more series with rounded glossy pastel tops. */
export function BarChart({
  series,
  labels,
  label = "Bar chart",
  h = 152,
}: {
  series: Series[];
  labels: string[];
  label?: string;
  h?: number;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const n = labels.length || 1;
  const gw = (W - L) / n;
  const bw = (gw * 0.72) / series.length;
  const step = labelStep(n);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      {[0, 0.5, 1].map((f) => {
        const y = T + (h - B - T) * (1 - f);
        return (
          <g key={f}>
            <line className="grid-line" strokeDasharray={f === 0 ? undefined : "3 4"} x1={L} x2={W} y1={y} y2={y} />
            <text x={L - 6} y={y + 4} textAnchor="end">
              {Math.round(max * f)}
            </text>
          </g>
        );
      })}
      {series.map((s, si) =>
        s.values.map((v, i) => {
          const bh = ((v || 0) / max) * (h - B - T);
          const x = L + i * gw + gw * 0.14 + si * bw;
          return (
            <rect
              key={`${si}-${i}`}
              x={x}
              y={h - B - bh}
              width={Math.max(2, bw - 1)}
              height={Math.max(0, bh)}
              rx={4}
              style={{ fill: s.color }}
            >
              <title>{`${labels[i]}: ${v || 0}`}</title>
            </rect>
          );
        }),
      )}
      {labels.map((lab, i) =>
        i % step === 0 ? (
          <text key={i} x={L + i * gw + gw / 2} y={h - 5} textAnchor="middle">
            {lab}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** A pastel percentage line chart (0 to 100) with a soft translucent area fill. */
export function LineChart({
  values,
  labels,
  label = "Line chart",
  color = "#4FBA8A",
  h = 152,
}: {
  values: number[];
  labels: string[];
  label?: string;
  color?: string;
  h?: number;
}) {
  const n = values.length;
  const x = (i: number) => L + (n <= 1 ? (W - L) / 2 : (i / (n - 1)) * (W - L - 10));
  const y = (v: number) => T + (h - B - T) * (1 - Math.min(100, Math.max(0, v || 0)) / 100);
  const step = labelStep(n);
  const base = h - B;
  const linePts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const areaPts = n > 1 ? `${x(0)},${base} ${linePts} ${x(n - 1)},${base}` : "";
  const gradId = `lineArea-${label.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line className="grid-line" strokeDasharray={v === 0 ? undefined : "3 4"} x1={L} x2={W} y1={y(v)} y2={y(v)} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end">
            {v}%
          </text>
        </g>
      ))}
      {areaPts && <polygon points={areaPts} fill={`url(#${gradId})`} />}
      <polyline
        points={linePts}
        fill="none"
        stroke={color}
        strokeWidth={2.75}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={3.4} fill={color} stroke="#FFFFFF" strokeWidth={1.3}>
          <title>{`${labels[i]}: ${v}%`}</title>
        </circle>
      ))}
      {labels.map((lab, i) =>
        i % step === 0 ? (
          <text key={i} x={x(i)} y={h - 5} textAnchor="middle">
            {lab}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** Hours slept per day as a dreamy lavender line with soft area fill. */
export function SleepChart({
  values,
  labels,
  label = "Sleep in hours",
  color = "#8F7CEB",
  h = 152,
}: {
  values: (number | null)[];
  labels: string[];
  label?: string;
  color?: string;
  h?: number;
}) {
  const n = values.length;
  const max = Math.max(10, Math.ceil(Math.max(0, ...values.map((v) => v ?? 0))));
  const x = (i: number) => L + (n <= 1 ? (W - L) / 2 : (i / (n - 1)) * (W - L - 10));
  const y = (v: number) => T + (h - B - T) * (1 - Math.min(max, Math.max(0, v)) / max);
  const step = labelStep(n);
  const base = h - B;
  const pts = values.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
  const linePts = pts.map((p) => `${x(p.i)},${y(p.v)}`).join(" ");
  const areaPts = pts.length > 1 ? `${x(pts[0].i)},${base} ${linePts} ${x(pts[pts.length - 1].i)},${base}` : "";
  const hm = (v: number) => {
    const m = Math.round(v * 60);
    return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  };
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id="sleepAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, max / 2, max].map((v) => (
        <g key={v}>
          <line className="grid-line" strokeDasharray={v === 0 ? undefined : "3 4"} x1={L} x2={W} y1={y(v)} y2={y(v)} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end">
            {v}h
          </text>
        </g>
      ))}
      {areaPts && <polygon points={areaPts} fill="url(#sleepAreaGrad)" />}
      {pts.length > 1 && (
        <polyline
          points={linePts}
          fill="none"
          stroke={color}
          strokeWidth={2.75}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {pts.map((p) => (
        <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={3.6} fill={color} stroke="#FFFFFF" strokeWidth={1.3}>
          <title>{`${labels[p.i]}: ${hm(p.v)}`}</title>
        </circle>
      ))}
      {labels.map((lab, i) =>
        i % step === 0 ? (
          <text key={i} x={x(i)} y={h - 5} textAnchor="middle">
            {lab}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** The key under a chart: a colour square and a name for each series. */
export function Legend({ items }: { items: [color: string, label: string][] }) {
  return (
    <div className="row-inline ana-legend">
      {items.map(([color, name]) => (
        <span key={name} className="legend">
          <i style={{ background: color }} />
          {name}
        </span>
      ))}
    </div>
  );
}
