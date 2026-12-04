"use client";

import { useId } from "react";
import { fmtUsd, round2, type ReplayedTrade } from "@/lib/trading/mnq";

export type BuddyMood = "happy" | "calm" | "worried" | "sleepy";

/** Cute mascot reacting to current buffer health and position tier. */
export function BuddySvg({ mood, color }: { mood: BuddyMood; color: string }) {
  return (
    <svg className="h-14 w-13 flex-none" viewBox="0 0 56 60" aria-hidden="true">
      <path d="M10 52 V26 Q10 4 28 4 Q46 4 46 26 V52 Q46 56 42 56 H14 Q10 56 10 52 Z" fill={color} />
      <rect x="10" y="44" width="36" height="7" fill="var(--fg)" opacity="0.1" />
      <circle cx="16.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <circle cx="39.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <g stroke="var(--fg)" strokeWidth="1.9" strokeLinecap="round" fill="none">
        {mood === "happy" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M23 34 Q28 39 33 34" />
          </>
        )}
        {mood === "calm" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 35 Q28 36.5 32 35" />
          </>
        )}
        {mood === "worried" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 37 Q28 33.5 32 37" />
          </>
        )}
        {mood === "sleepy" && (
          <>
            <path d="M18.5 28 Q21 30.5 23.5 28" />
            <path d="M32.5 28 Q35 30.5 37.5 28" />
            <path d="M24 34.5 Q28 37.5 32 34.5" />
          </>
        )}
      </g>
    </svg>
  );
}

/** Balance line graph with trailing loss floor, profit target, and optional zoomed view. */
export function BalanceSvg({
  trades,
  bal,
  floorNow,
  tgtNow,
  start,
  zoom,
  wide = false,
}: {
  trades: ReplayedTrade[];
  bal: number;
  floorNow: number;
  tgtNow: number;
  start: number;
  zoom: boolean;
  wide?: boolean;
}) {
  const clipId = useId();
  const W = wide ? 520 : 400;
  const H = wide ? 220 : 224;
  const L = wide ? 12 : 10;
  const R = wide ? 78 : 74;
  const T = 18;
  const B = wide ? 24 : 26;
  const pw = W - L - R;
  const ph = H - T - B;
  const n = trades.length;
  const bals: number[] = [];
  const fl: number[] = [];
  const tg: number[] = [];
  if (n) {
    bals.push(round2(trades[0].bal - trades[0].pnl));
    trades.forEach((t) => {
      bals.push(t.bal);
      fl.push(t.floor);
      tg.push(t.target);
    });
  } else {
    bals.push(bal);
  }
  const xMax = Math.max(n, 10);
  let lo: number;
  let hi: number;
  if (zoom) {
    const all = [...bals, bal];
    const bl = Math.min(...all);
    const bh = Math.max(...all);
    const pad = Math.max(80, Math.max(bh - bl, 300) * 0.3);
    lo = bl - pad;
    hi = bh + pad;
  } else {
    const aLo = Math.min(...bals, ...fl, floorNow, start);
    const aHi = Math.max(...bals, ...tg, tgtNow, start);
    const p = Math.max(100, (aHi - aLo) * 0.08);
    lo = aLo - p;
    hi = aHi + p;
  }

  const X = (i: number) => L + (pw * i) / xMax;
  const Y = (v: number) => T + ph * (1 - (v - lo) / (hi - lo));

  const stepPath = (levels: number[], cur: number) => {
    const pts: [number, number][] = [];
    for (let i = 1; i <= n; i++) {
      pts.push([i - 1, levels[i - 1]]);
      pts.push([i, levels[i - 1]]);
    }
    pts.push([n, cur]);
    pts.push([xMax, cur]);
    return pts.map((q, k) => `${k ? "L" : "M"}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join(" ");
  };

  const floorPath = stepPath(fl, floorNow);
  const tgtPath = stepPath(tg, tgtNow);
  const zonePath = `${floorPath} L${X(xMax).toFixed(1)} ${T + ph} L${X(0).toFixed(1)} ${T + ph} Z`;
  const curvePath = bals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");

  const lx = W - R + 8;
  const rawLabels: [number, string, string][] = [
    [tgtNow, "Target", "var(--good)"],
    [start, "Start", "var(--muted)"],
    [floorNow, "Limit", "var(--rose)"],
  ];
  const labels: { y: number; nm: string; val: string; color: string }[] = [];
  let topCount = 0;
  let botCount = 0;
  for (const [v, name, color] of rawLabels) {
    let y: number;
    let nm = name;
    if (v >= lo && v <= hi) y = Y(v) - 2;
    else if (v > hi) {
      y = T + 10 + topCount * 28;
      nm = `↑ ${name}`;
      topCount += 1;
    } else {
      y = T + ph - 16 - botCount * 28;
      nm = `↓ ${name}`;
      botCount += 1;
    }
    labels.push({ y, nm, val: fmtUsd(v), color });
  }

  const last = bals[bals.length - 1];
  const ex = X(n);
  const ey = Y(last);
  const right = n / xMax > 0.7;
  const maxDots = wide ? 80 : 60;

  return (
    <svg className="block h-auto w-full" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Account balance curve with loss limit and profit target">
      <defs>
        <clipPath id={clipId}>
          <rect x={L} y={T} width={pw} height={ph} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d={zonePath} fill="var(--rose)" opacity="0.1" />
        {start >= lo && start <= hi && (
          <path d={`M${L} ${Y(start).toFixed(1)} H${W - R}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="3 5" />
        )}
        <path d={tgtPath} fill="none" stroke="var(--good)" strokeWidth="2" strokeDasharray="7 5" />
        <path d={floorPath} fill="none" stroke="var(--rose)" strokeWidth="2" />
        {n > 0 && <path d={curvePath} fill="none" stroke="var(--sage-deep)" strokeWidth={wide ? "2.8" : "2.6"} strokeLinecap="round" strokeLinejoin="round" />}
        {n > 0 &&
          n <= maxDots &&
          bals.slice(1).map((v, idx) => (
            <circle key={idx} cx={X(idx + 1).toFixed(1)} cy={Y(v).toFixed(1)} r={wide ? "3.2" : "3"} fill="var(--sage-deep)">
              <title>{`Trade ${idx + 1}: ${fmtUsd(v)}`}</title>
            </circle>
          ))}
      </g>
      {labels.map((lb) => (
        <text key={lb.nm} x={lx} y={lb.y.toFixed(1)} fill={lb.color} fontSize={wide ? "11.5" : "11"} fontWeight="700">
          <tspan x={lx}>{lb.nm}</tspan>
          <tspan x={lx} dy={wide ? "13" : "12"}>{lb.val}</tspan>
        </text>
      ))}
      <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r={wide ? "5.5" : "5"} fill="var(--sage-deep)" stroke="var(--surface)" strokeWidth="2.5" />
      <text
        x={(right ? ex - 9 : ex + 9).toFixed(1)}
        y={Math.max(T + 8, ey - 10).toFixed(1)}
        textAnchor={right ? "end" : "start"}
        fill="var(--fg)"
        fontSize={wide ? "12" : "11.5"}
        fontWeight="700"
      >
        {fmtUsd(last)}
      </text>
      <text x={L} y={H - 5} fill="var(--muted)" fontSize="11" fontWeight="600">Start</text>
      <text x={W - R} y={H - 5} textAnchor="end" fill="var(--muted)" fontSize="11" fontWeight="600">Trade {xMax}</text>
    </svg>
  );
}
