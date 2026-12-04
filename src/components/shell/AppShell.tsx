import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NavLinks, NavList } from "./NavLinks";
import { MobileNav, MobileNavRoute } from "./MobileNav";

/** The shell: a sidebar on wide screens, a compact brand bar and bottom nav on phones. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Sections">
        <Link href="/" className="brand" style={{ display: "block", margin: "6px 10px 18px" }}>
          Willow
        </Link>
        <nav style={{ display: "grid", gap: 4 }} aria-label="Main">
          <Suspense fallback={<NavList variant="side" path={null} />}>
            <NavLinks variant="side" />
          </Suspense>
        </nav>
        <form action="/auth/signout" method="post" style={{ marginTop: "auto" }}>
          <button type="submit" className="side-link" style={{ width: "100%", background: "none", border: 0, textAlign: "left" }}>
            Sign out
          </button>
        </form>
      </aside>
      <main className="main">
        <div className="topbar">
          <Link href="/" className="brand">
            Willow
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
