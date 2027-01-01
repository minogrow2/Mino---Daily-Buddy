import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NavLinks, NavList } from "./NavLinks";
import { MobileNav, MobileNavRoute } from "./MobileNav";

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20v-7" stroke="#4D8A6B" />
        <path d="M12 13c0-3.4 2.3-5.6 5.8-5.6 0 3.4-2.3 5.6-5.8 5.6Z" fill="#96D8B8" stroke="#4D8A6B" />
        <path d="M12 15.5c0-3.1-2.1-5-5.4-5 0 3.1 2.1 5 5.4 5Z" fill="#BFEAD3" stroke="#4D8A6B" />
      </svg>
    </span>
  );
}

/** The shell: a floating 3D bubble sidebar on desktop, a compact top bar and floating bottom dock on phones. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Sections">
        <Link href="/" className="brand" style={{ margin: "2px 6px 10px", fontSize: 19 }}>
          <BrandMark />
          <span>Willow</span>
        </Link>
        <nav style={{ display: "grid", gap: 1 }} aria-label="Main">
          <Suspense fallback={<NavList variant="side" path={null} />}>
            <NavLinks variant="side" />
          </Suspense>
        </nav>
        <div className="side-sep" aria-hidden="true" />
        <form action="/auth/signout" method="post" style={{ marginTop: "auto" }}>
          <button type="submit" className="side-link">
            <span className="inline-flex" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </span>
            Sign out
          </button>
        </form>
      </aside>
      <main className="main">
        <div className="topbar">
          <Link href="/" className="brand">
            <BrandMark />
            <span>Willow</span>
          </Link>
        </div>
        {children}
      </main>
      <Suspense fallback={<MobileNav path={null} />}>
        <MobileNavRoute />
      </Suspense>
    </div>
  );
}
