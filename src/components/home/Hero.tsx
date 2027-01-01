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

/** Big, cozy pastel Willow cloud-cat buddy with mini cloud pillow, floating heart, and twinkling stars. */
function WillowBuddy() {
  return (
    <svg className="hero-buddy" viewBox="0 0 120 100" fill="none" aria-hidden="true">
      {/* Soft dreamy backdrop halo */}
      <circle cx="62" cy="52" r="38" fill="url(#buddyHalo)" />
      {/* Floating sparkles & pastel heart */}
      <path d="M18 24l2 4.6 4.6 2-4.6 2-2 4.6-2-4.6-4.6-2 4.6-2 2-4.6Z" fill="#F8D169" />
      <path d="M102 28l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5 1.5-3.3Z" fill="#B19FF7" />
      <path
        d="M96 16.5c0-2.4 2-4.2 4.3-4.2 1.5 0 2.8.8 3.5 2 .7-1.2 2-2 3.5-2 2.3 0 4.3 1.8 4.3 4.2 0 3.7-4.7 6.6-7.8 8.7-3.1-2.1-7.8-5-7.8-8.7Z"
        fill="#F69BB6"
      />
      <circle cx="24" cy="68" r="3.5" fill="#9AC8FC" opacity="0.8" />
      <circle cx="101" cy="66" r="3" fill="#8CDFB5" opacity="0.85" />

      {/* Fluffy pastel pillow cloud underneath */}
      <path
        d="M24 81c0-5.8 5.2-10.5 12-10.5 2.4 0 4.6.6 6.5 1.6 2.8-3.8 7.8-6.3 13.7-6.3 5.5 0 10.3 2.2 13.2 5.6 1.8-.6 3.7-.9 5.8-.9 7.2 0 12.8 4.7 12.8 10.5 0 5.5-5.3 9.5-12.5 9.5H36.5C29.3 90.5 24 86.5 24 81Z"
        fill="url(#cloudPillow)"
        stroke="#A4B7E2"
        strokeWidth="1.8"
      />

      {/* Little green Willow sprout on top */}
      <path d="M60 27v-8.5" stroke="#458565" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M60 20c0-5.4 3.8-8.8 9.4-8.8 0 5.4-3.8 8.8-9.4 8.8Z" fill="#7BD9AC" stroke="#458565" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M60 22c0-4.6-3.3-7.5-8.2-7.5 0 4.6 3.3 7.5 8.2 7.5Z" fill="#B9F1D5" stroke="#458565" strokeWidth="1.8" strokeLinejoin="round" />

      {/* Cute ears */}
      <path d="M39 36l-3-11.5 11.5 6" fill="#FFF8FC" stroke="#534A6C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M81 36l3-11.5-11.5 6" fill="#FFF8FC" stroke="#534A6C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39.8 33.2l-1.5-6.2 6.2 3.3" fill="#FFC5D8" />
      <path d="M80.2 33.2l1.5-6.2-6.2 3.3" fill="#FFC5D8" />

      {/* Plump dreamy cloud-cat body */}
      <path
        d="M34 49c0-12 10-21.5 26-21.5S86 37 86 49c5.6 2.3 9.2 7.4 9.2 13.4 0 8.8-7.4 16-17.6 16H42.4c-10.2 0-17.6-7.2-17.6-16 0-6 3.6-11.1 9.2-13.4Z"
        fill="url(#buddyBody)"
        stroke="#534A6C"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />

      {/* Rosy blush cheeks */}
      <ellipse cx="44" cy="58.5" rx="6" ry="3.4" fill="#F79BB8" opacity="0.72" />
      <ellipse cx="76" cy="58.5" rx="6" ry="3.4" fill="#F79BB8" opacity="0.72" />

      {/* Happy curved eyes & tiny smile */}
      <path d="M45 52.5c1.8-2.6 4.8-2.6 6.6 0" stroke="#3F3754" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M68.4 52.5c1.8-2.6 4.8-2.6 6.6 0" stroke="#3F3754" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M56.2 57.2c1.8 2.1 5.8 2.1 7.6 0" stroke="#3F3754" strokeWidth="2.2" strokeLinecap="round" />

      {/* Cute little paws hugging a glowing pastel star */}
      <path
        d="M60 61.5l1.9 4 4.4.6-3.2 3.1.8 4.4-3.9-2.1-3.9 2.1.8-4.4-3.2-3.1 4.4-.6 1.9-4Z"
        fill="#FCE07A"
        stroke="#CC9420"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <ellipse cx="50.5" cy="69" rx="4.2" ry="3" fill="#FFFDF9" stroke="#534A6C" strokeWidth="1.8" />
      <ellipse cx="69.5" cy="69" rx="4.2" ry="3" fill="#FFFDF9" stroke="#534A6C" strokeWidth="1.8" />

      <defs>
        <radialGradient id="buddyHalo" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(62 52) rotate(90) scale(38)">
          <stop stopColor="#FFDFEC" stopOpacity="0.7" />
          <stop offset="0.65" stopColor="#DCEBFF" stopOpacity="0.45" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="buddyBody" x1="28" y1="28" x2="92" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="#F5F1FF" />
          <stop offset="100%" stopColor="#E1EEFF" />
        </linearGradient>
        <linearGradient id="cloudPillow" x1="24" y1="68" x2="88" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EBF4FF" />
          <stop offset="100%" stopColor="#FCE7F1" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** 3D bubble hero card: big pastel buddy on left; larger date/place, live Manila clock & greeting on right; day progress below. */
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
        <div className="hero-buddy-wrap">
          <WillowBuddy />
        </div>
        <div className="hero-info">
          <div className="hero-meta-row">
            <span className="hero-date-pill">{datePill}</span>
            <span className="hero-loc">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              Manila
            </span>
          </div>
          <div className="hero-time" aria-label="Current time in Manila" suppressHydrationWarning>
            <span>{timeStr}</span>
            <span className="hero-ampm">{period}</span>
          </div>
          <h1 id="welcome-title" className="hero-greet" suppressHydrationWarning>
            {greet}, {name || "friend"}.
          </h1>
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
