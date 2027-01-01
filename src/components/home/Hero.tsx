"use client";

import { useEffect, useState } from "react";
import { fmtDay } from "@/lib/dates";

const CLOCK_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
const MANILA_24 = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function manilaTimeInfo(d: Date) {
  const parts = CLOCK_PARTS.formatToParts(d);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "12";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = (parts.find((p) => p.type === "dayPeriod")?.value ?? "AM").toUpperCase();

  const hm = MANILA_24.formatToParts(d);
  const h24 = Number(hm.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(hm.find((p) => p.type === "minute")?.value ?? 0);
  const pct = Math.min(100, Math.max(0, Math.round(((h24 * 60 + m) / 1440) * 100)));

  return { timeStr: `${hour}:${minute}`, period, h24, pct };
}

/** Cozy pastel Willow cloud-cat buddy inspired by the dreamy reference characters. */
function WillowBuddy() {
  return (
    <svg className="hero-buddy" viewBox="0 0 88 68" fill="none" aria-hidden="true">
      {/* Soft pastel sparkles */}
      <path d="M13 18l1.6 3.6L18.2 23l-3.6 1.4L13 28l-1.6-3.6L7.8 23l3.6-1.4L13 18Z" fill="#F8D169" />
      <circle cx="77" cy="18" r="3" fill="#B19FF7" opacity="0.85" />
      <circle cx="19" cy="48" r="2.5" fill="#F398B2" opacity="0.8" />
      {/* Soft lavender-blue cushion shadow */}
      <ellipse cx="47" cy="60" rx="26" ry="5" fill="#C9DDFB" opacity="0.55" />
      {/* Little sprout on head */}
      <path d="M47 17v-6" stroke="#4D8A6B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M47 12c0-4 2.8-6.5 7-6.5 0 4-2.8 6.5-7 6.5Z" fill="#8CDFB5" stroke="#4D8A6B" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M47 13.5c0-3.5-2.5-5.6-6.2-5.6 0 3.5 2.5 5.6 6.2 5.6Z" fill="#BCEFD5" stroke="#4D8A6B" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Plump dreamy cloud-cat body */}
      <path
        d="M27 33c0-8.8 7.5-15.5 20-15.5S67 24.2 67 33c4.2 1.8 7 5.7 7 10.2 0 6.8-5.7 12.3-13.4 12.3H33.4C25.7 55.5 20 50 20 43.2c0-4.5 2.8-8.4 7-10.2Z"
        fill="url(#buddyBody)"
        stroke="#5D5475"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Cute little ears */}
      <path d="M31 23l-2-8 8 4.2" fill="#FFF7FB" stroke="#5D5475" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M63 23l2-8-8 4.2" fill="#FFF7FB" stroke="#5D5475" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M31.5 21l-1-4.5 4.5 2.5" fill="#FFD1E0" />
      <path d="M62.5 21l1-4.5-4.5 2.5" fill="#FFD1E0" />
      {/* Rosy blush cheeks */}
      <ellipse cx="35.5" cy="40.5" rx="4.2" ry="2.4" fill="#F8A8C0" opacity="0.75" />
      <ellipse cx="58.5" cy="40.5" rx="4.2" ry="2.4" fill="#F8A8C0" opacity="0.75" />
      {/* Happy curved eyes & tiny smile */}
      <path d="M36.5 36.2c1.2-1.8 3.2-1.8 4.4 0" stroke="#453E59" strokeWidth="2" strokeLinecap="round" />
      <path d="M53.1 36.2c1.2-1.8 3.2-1.8 4.4 0" stroke="#453E59" strokeWidth="2" strokeLinecap="round" />
      <path d="M44.5 39.5c1.2 1.5 3.8 1.5 5 0" stroke="#453E59" strokeWidth="1.9" strokeLinecap="round" />
      {/* Tiny pastel star held on belly */}
      <path d="M47 44.5l1.3 2.8 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4L47 44.5Z" fill="#F8D169" stroke="#C59328" strokeWidth="1.1" strokeLinejoin="round" />
      <defs>
        <linearGradient id="buddyBody" x1="22" y1="18" x2="72" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F5F1FF" />
          <stop offset="100%" stopColor="#E4F0FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Compact 3D bubble hero card: tightly grouped Manila clock & greeting, pastel date pill + buddy, and live day progress bar. */
export function Hero({ today, name }: { today: string; name: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { timeStr, period, h24, pct } = manilaTimeInfo(now);
  const greet = h24 < 5 ? "Still up?" : h24 < 12 ? "Good morning" : h24 < 18 ? "Good afternoon" : "Good evening";
  const datePill = `${fmtDay(today, { month: "short", day: "2-digit" })} · ${fmtDay(today, { weekday: "short" })}`;

  return (
    <section className="card hero-card bento-hero" id="welcome" aria-labelledby="welcome-title">
      <div className="hero-main-row">
        <div className="hero-left">
          <div className="hero-time" aria-label="Current time in Manila" suppressHydrationWarning>
            <span>{timeStr}</span>
            <span className="hero-ampm">{period}</span>
          </div>
          <h1 id="welcome-title" className="hero-greet" suppressHydrationWarning>
            {greet}, {name || "friend"}.
          </h1>
        </div>
        <div className="hero-right">
          <div className="hero-meta-row">
            <span className="hero-date-pill">{datePill}</span>
            <span className="hero-loc">Manila</span>
          </div>
          <WillowBuddy />
        </div>
      </div>

      <div className="hero-progress" aria-label={`Day progress ${pct}%`}>
        <div className="hero-progress-head">
          <span>Day progress</span>
          <span className="num" suppressHydrationWarning>
            {pct}%
          </span>
        </div>
        <div className="hero-track">
          <div className="hero-fill" style={{ width: `${pct}%` }} suppressHydrationWarning />
          <span className="hero-thumb" style={{ left: `clamp(10px, ${pct}%, calc(100% - 10px))` }} aria-hidden="true" suppressHydrationWarning />
        </div>
      </div>
    </section>
  );
}
