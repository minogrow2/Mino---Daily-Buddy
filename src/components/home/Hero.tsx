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

/** Compact 3D bubble hero card: live Asia/Manila clock, pastel date pill, greeting, and live day progress bar. */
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
      <div className="hero-top">
        <div className="hero-time" aria-label="Current time in Manila" suppressHydrationWarning>
          <span>{timeStr}</span>
          <span className="hero-ampm">{period}</span>
        </div>
        <div className="hero-date-col">
          <span className="hero-date-pill">{datePill}</span>
          <span className="hero-loc">Manila</span>
        </div>
      </div>

      <h1 id="welcome-title" className="hero-greet" suppressHydrationWarning>
        {greet}, {name || "friend"}.
      </h1>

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
