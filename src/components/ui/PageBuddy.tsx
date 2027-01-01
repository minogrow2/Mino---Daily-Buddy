"use client";

/** Small, dreamy pastel SVG buddies for page headers (matching Home's Willow cloud-cat aesthetic). */
export function PageBuddy({
  kind,
}: {
  kind: "calendar" | "history" | "mood" | "journal" | "analytics" | "goals" | "metime" | "savings" | "screen" | "techlab" | "library" | "settings";
}) {
  if (kind === "goals") {
    return (
      <span className="page-buddy tone-mint" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <defs>
            <linearGradient id="pbGoalPot" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFE6F0" />
              <stop offset="100%" stopColor="#FFF2C6" />
            </linearGradient>
          </defs>
          <path d="M14 18l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5Z" fill="#FAD46B" />
          <circle cx="71" cy="20" r="3" fill="#9BC8FB" />
          {/* Sprout leaves */}
          <path d="M42 35V22" stroke="#4D8A6B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M42 26c0-6.5 4.8-10.5 12-10.5 0 6.5-4.8 10.5-12 10.5Z" fill="#95E0BE" stroke="#4D8A6B" strokeWidth="2" />
          <path d="M42 30c0-6-4.2-9.5-11-9.5 0 6 4.2 9.5 11 9.5Z" fill="#BFEAD3" stroke="#4D8A6B" strokeWidth="2" />
          {/* Cute pastel planter buddy */}
          <rect x="20" y="34" width="44" height="34" rx="14" fill="url(#pbGoalPot)" stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="34" cy="50" r="2.8" fill="#3B3252" />
          <circle cx="35" cy="49" r="1" fill="#FFFFFF" />
          <circle cx="50" cy="50" r="2.8" fill="#3B3252" />
          <circle cx="51" cy="49" r="1" fill="#FFFFFF" />
          <ellipse cx="28" cy="54" rx="3.8" ry="2.2" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="56" cy="54" rx="3.8" ry="2.2" fill="#F48BB0" opacity="0.65" />
          <path d="M38.5 54c1.6 2.1 5.4 2.1 7 0" stroke="#3B3252" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "metime") {
    return (
      <span className="page-buddy tone-blush" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <circle cx="42" cy="42" r="22" fill="#FFF2B8" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M42 10v6M42 68v6M10 42h6M68 42h6M19 19l4.5 4.5M60.5 60.5 65 65M19 65l4.5-4.5M60.5 23.5 65 19" stroke="#F8C858" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="35" cy="41" r="2.6" fill="#3B3252" />
          <circle cx="49" cy="41" r="2.6" fill="#3B3252" />
          <ellipse cx="30" cy="45.5" rx="3.5" ry="2" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="54" cy="45.5" rx="3.5" ry="2" fill="#F48BB0" opacity="0.65" />
          <path d="M39 46c1.5 1.9 4.5 1.9 6 0" stroke="#3B3252" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "savings") {
    return (
      <span className="page-buddy tone-mint" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <circle cx="67" cy="18" r="3" fill="#FAD46B" />
          <rect x="16" y="24" width="52" height="40" rx="16" fill="#DFF9EC" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="31" y="16" width="22" height="8" rx="4" fill="#FAD46B" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="34" cy="44" r="2.7" fill="#3B3252" />
          <circle cx="50" cy="44" r="2.7" fill="#3B3252" />
          <ellipse cx="28" cy="48.5" rx="3.6" ry="2.1" fill="#F48BB0" opacity="0.6" />
          <ellipse cx="56" cy="48.5" rx="3.6" ry="2.1" fill="#F48BB0" opacity="0.6" />
          <path d="M39 48.5c1.5 2 4.5 2 6 0" stroke="#3B3252" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "screen") {
    return (
      <span className="page-buddy tone-sky" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <rect x="24" y="14" width="36" height="56" rx="12" fill="#E2F0FF" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="35" y="61" width="14" height="3.5" rx="1.75" fill="#9BC8FB" />
          <circle cx="36" cy="39" r="2.6" fill="#3B3252" />
          <circle cx="48" cy="39" r="2.6" fill="#3B3252" />
          <ellipse cx="31.5" cy="43.5" rx="3.2" ry="1.8" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="52.5" cy="43.5" rx="3.2" ry="1.8" fill="#F48BB0" opacity="0.65" />
          <path d="M39.5 44c1.3 1.8 3.7 1.8 5 0" stroke="#3B3252" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "techlab") {
    return (
      <span className="page-buddy tone-lavender" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <path d="M32 13v7M52 13v7M32 64v7M52 64v7M13 32h7M13 52h7M64 32h7M64 52h7" stroke="#B7A4F9" strokeWidth="3" strokeLinecap="round" />
          <rect x="20" y="20" width="44" height="44" rx="14" fill="#ECE6FF" stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="34" cy="41" r="2.8" fill="#3B3252" />
          <circle cx="50" cy="41" r="2.8" fill="#3B3252" />
          <ellipse cx="29" cy="46" rx="3.4" ry="2" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="55" cy="46" rx="3.4" ry="2" fill="#F48BB0" opacity="0.65" />
          <path d="M39 46c1.5 2 4.5 2 6 0" stroke="#3B3252" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "library" || kind === "settings") {
    return (
      <span className={`page-buddy ${kind === "library" ? "tone-blush" : "tone-sky"}`} aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <rect x="16" y="20" width="52" height="46" rx="16" fill={kind === "library" ? "#FFF2C9" : "#E4F1FF"} stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="34" cy="43" r="2.8" fill="#3B3252" />
          <circle cx="50" cy="43" r="2.8" fill="#3B3252" />
          <ellipse cx="28" cy="47.5" rx="3.6" ry="2.1" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="56" cy="47.5" rx="3.6" ry="2.1" fill="#F48BB0" opacity="0.65" />
          <path d="M39 47.5c1.5 2 4.5 2 6 0" stroke="#3B3252" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "calendar") {
    return (
      <span className="page-buddy tone-sky" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <defs>
            <linearGradient id="pbCalBody" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#EAF2FF" />
            </linearGradient>
            <linearGradient id="pbCalTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFB8D0" />
              <stop offset="100%" stopColor="#C4B5FD" />
            </linearGradient>
          </defs>
          <path d="M13 18l1.6 3.6 3.6 1.6-3.6 1.6L13 28.4l-1.6-3.6-3.6-1.6 3.6-1.6Z" fill="#FAD46B" />
          <circle cx="72" cy="18" r="3.2" fill="#95E0BE" />
          <circle cx="75" cy="64" r="2.6" fill="#F8A8C4" />
          <rect x="16" y="20" width="52" height="48" rx="16" fill="url(#pbCalBody)" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M16 34a14 14 0 0 1 14-14h24a14 14 0 0 1 14 14v3H16v-3Z" fill="url(#pbCalTop)" />
          <rect x="28" y="13" width="6.5" height="13" rx="3.2" fill="#FFFDF6" stroke="#C4B5FD" strokeWidth="2" />
          <rect x="49.5" y="13" width="6.5" height="13" rx="3.2" fill="#FFFDF6" stroke="#F8A8C4" strokeWidth="2" />
          <circle cx="33" cy="49" r="3" fill="#3B3252" />
          <circle cx="34" cy="48" r="1" fill="#FFFFFF" />
          <circle cx="51" cy="49" r="3" fill="#3B3252" />
          <circle cx="52" cy="48" r="1" fill="#FFFFFF" />
          <ellipse cx="26.5" cy="53.5" rx="4.2" ry="2.4" fill="#F8A8C4" opacity="0.65" />
          <ellipse cx="57.5" cy="53.5" rx="4.2" ry="2.4" fill="#F8A8C4" opacity="0.65" />
          <path d="M38.5 53c1.8 2.4 5.2 2.4 7 0" stroke="#3B3252" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "history") {
    return (
      <span className="page-buddy tone-lavender" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <defs>
            <linearGradient id="pbBook" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E6DCFF" />
              <stop offset="100%" stopColor="#FFD8E8" />
            </linearGradient>
            <linearGradient id="pbPage" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FFF7E4" />
            </linearGradient>
          </defs>
          <path d="M70 14l1.5 3.4 3.4 1.5-3.4 1.5L70 23.8l-1.5-3.4-3.4-1.5 3.4-1.5Z" fill="#FAD46B" />
          <circle cx="14" cy="24" r="3" fill="#9BC8FB" />
          <rect x="18" y="18" width="48" height="50" rx="14" fill="url(#pbBook)" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="26" y="23" width="35" height="40" rx="10" fill="url(#pbPage)" />
          <path d="M47 18h8v14l-4-3.2L47 32V18Z" fill="#95E0BE" />
          <circle cx="37" cy="45" r="2.8" fill="#3B3252" />
          <circle cx="38" cy="44" r="1" fill="#FFFFFF" />
          <circle cx="51" cy="45" r="2.8" fill="#3B3252" />
          <circle cx="52" cy="44" r="1" fill="#FFFFFF" />
          <ellipse cx="32" cy="49.5" rx="3.8" ry="2.2" fill="#F8A8C4" opacity="0.65" />
          <ellipse cx="56" cy="49.5" rx="3.8" ry="2.2" fill="#F8A8C4" opacity="0.65" />
          <path d="M41 49c1.6 2.1 4.4 2.1 6 0" stroke="#3B3252" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "journal") {
    return (
      <span className="page-buddy tone-blush" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <defs>
            <linearGradient id="pbJrn" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFE5F0" />
              <stop offset="100%" stopColor="#FFF2C9" />
            </linearGradient>
          </defs>
          <path d="M13 17l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5Z" fill="#BFAEFD" />
          <circle cx="71" cy="21" r="3" fill="#95E0BE" />
          <rect x="17" y="18" width="46" height="50" rx="14" fill="url(#pbJrn)" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M26 31h24M26 39h18" stroke="#E4A8C0" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
          {/* Cute little pastel pencil resting at side */}
          <path d="M56 44 68 32a3.5 3.5 0 0 1 5 5L61 49l-6.5 1.5Z" fill="#9BC8FB" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          {/* Kawaii face */}
          <circle cx="33" cy="51" r="2.8" fill="#3B3252" />
          <circle cx="34" cy="50" r="1" fill="#FFFFFF" />
          <circle cx="47" cy="51" r="2.8" fill="#3B3252" />
          <circle cx="48" cy="50" r="1" fill="#FFFFFF" />
          <ellipse cx="27.5" cy="55" rx="3.8" ry="2.2" fill="#F48BB0" opacity="0.65" />
          <ellipse cx="52.5" cy="55" rx="3.8" ry="2.2" fill="#F48BB0" opacity="0.65" />
          <path d="M37 54.8c1.6 2 4.4 2 6 0" stroke="#3B3252" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (kind === "analytics") {
    return (
      <span className="page-buddy tone-mint" aria-hidden="true">
        <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
          <defs>
            <linearGradient id="pbAna" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E6FAF0" />
              <stop offset="100%" stopColor="#E2F0FF" />
            </linearGradient>
          </defs>
          <path d="M69 14l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5Z" fill="#FAD46B" />
          <circle cx="14" cy="22" r="2.8" fill="#F8A8C4" />
          <rect x="15" y="19" width="54" height="48" rx="16" fill="url(#pbAna)" stroke="#FFFFFF" strokeWidth="3" />
          {/* Cute pastel mini bars */}
          <rect x="24" y="45" width="8" height="14" rx="4" fill="#9BC8FB" />
          <rect x="38" y="37" width="8" height="22" rx="4" fill="#C4B5FD" />
          <rect x="52" y="29" width="8" height="30" rx="4" fill="#F8A8C4" />
          {/* Happy face */}
          <circle cx="34" cy="31" r="2.3" fill="#3B3252" />
          <circle cx="44" cy="31" r="2.3" fill="#3B3252" />
          <path d="M37 34.5c1.1 1.4 2.9 1.4 4 0" stroke="#3B3252" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  return (
    <span className="page-buddy tone-blush" aria-hidden="true">
      <svg viewBox="0 0 84 84" width="40" height="40" fill="none">
        <defs>
          <linearGradient id="pbMood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF6CE" />
            <stop offset="55%" stopColor="#FFDCEB" />
            <stop offset="100%" stopColor="#DDD2FF" />
          </linearGradient>
        </defs>
        <path d="M14 20l1.6 3.5 3.5 1.6-3.5 1.6L14 30.2l-1.6-3.5-3.5-1.6 3.5-1.6Z" fill="#9BC8FB" />
        <path d="M68 20c0-2 2.2-3.2 3.8-1.6 1.6-1.6 3.8-.4 3.8 1.6 0 2.6-3.8 5-3.8 5S68 22.6 68 20Z" fill="#F48BB0" />
        <path
          d="M24 62h36c9.5 0 15-6.2 15-14.5 0-7.4-5.4-13.2-12.5-14C60.5 23.2 52 17 42 17c-10.2 0-18.5 6.8-20.4 16.5C14.8 34.4 9.5 40.2 9.5 47.5 9.5 55.8 15 62 24 62Z"
          fill="url(#pbMood)"
          stroke="#FFFFFF"
          strokeWidth="3"
        />
        <path d="M42 17v-5" stroke="#5E9E7E" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M42 13c0-3.5 2.8-5.5 6.5-5.5 0 3.5-2.8 5.5-6.5 5.5Z" fill="#9BE3BF" stroke="#5E9E7E" strokeWidth="1.6" />
        <path d="M29 44c1.6-2.8 5.4-2.8 7 0" stroke="#3B3252" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M48 44c1.6-2.8 5.4-2.8 7 0" stroke="#3B3252" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="26" cy="49.5" rx="4.5" ry="2.5" fill="#F48BB0" opacity="0.65" />
        <ellipse cx="58" cy="49.5" rx="4.5" ry="2.5" fill="#F48BB0" opacity="0.65" />
        <path d="M38.5 49c1.8 2.5 5.2 2.5 7 0" stroke="#3B3252" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}
