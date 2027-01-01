"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <form onSubmit={onSubmit} className="card w-full max-w-sm" style={{ padding: "28px 26px", display: "grid", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="brand-mark" style={{ width: 36, height: 36, borderRadius: 12 }} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20v-7" stroke="#4D8A6B" />
              <path d="M12 13c0-3.4 2.3-5.6 5.8-5.6 0 3.4-2.3 5.6-5.8 5.6Z" fill="#96D8B8" stroke="#4D8A6B" />
              <path d="M12 15.5c0-3.1-2.1-5-5.4-5 0 3.1 2.1 5 5.4 5Z" fill="#BFEAD3" stroke="#4D8A6B" />
            </svg>
          </span>
          <div>
            <h1 style={{ fontSize: 26, lineHeight: 1.1 }}>Willow</h1>
            <p className="small muted">Sign in</p>
          </div>
        </div>
        <label style={{ display: "grid", gap: 6, fontSize: 13.5, fontWeight: 500 }}>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="winput"
          />
        </label>
        <label style={{ display: "grid", gap: 6, fontSize: 13.5, fontWeight: 500 }}>
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="winput"
          />
        </label>
        {error && (
          <p role="alert" className="err">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="wbtn primary" style={{ width: "100%", marginTop: 4, minHeight: 44 }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
