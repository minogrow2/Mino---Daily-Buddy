"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BOTTOM_NAV, ICONS, NAV, NavList } from "./NavLinks";

const isActive = (path: string | null, href: string) => path !== null && (href === "/" ? path === "/" : path.startsWith(href));

/** Phone bar: the four shortcuts, then More, which opens every section in a sheet (as the legacy app did). */
export function MobileNav({ path }: { path: string | null }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const moreActive = NAV.some((n) => !BOTTOM_NAV.includes(n) && isActive(path, n.href));

  return (
    <>
      <nav className="bottom-nav" aria-label="Main (mobile)">
        <NavList variant="bottom" path={path} />
        <button
          type="button"
          className="nav-btn"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-current={moreActive ? "page" : undefined}
          onClick={() => setOpen(true)}
        >
          <span className="ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
              <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
              <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
              <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
            </svg>
          </span>
          More
        </button>
      </nav>
      {open && (
        <>
          <div className="sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="All pages">
            <div className="card-head">
              <div>
                <h2>All pages</h2>
              </div>
              <button type="button" className="wbtn ghost small" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <div className="more-grid">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={isActive(path, n.href) ? "page" : undefined}>
                  <span aria-hidden="true" className="inline-flex">
                    {ICONS[n.icon]}
                  </span>
                  {n.label}
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Reads the route in its own Suspense boundary, as the sidebar links do. */
export function MobileNavRoute() {
  return <MobileNav path={usePathname()} />;
}
