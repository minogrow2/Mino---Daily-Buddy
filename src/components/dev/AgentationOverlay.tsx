"use client";

import dynamic from "next/dynamic";

const Agentation = dynamic(() => import("agentation").then((m) => m.Agentation), { ssr: false });

/** Client-only visual feedback toolbar, mounted exclusively in local dev and Vercel Preview deployments. */
export function AgentationOverlay() {
  return <Agentation />;
}
