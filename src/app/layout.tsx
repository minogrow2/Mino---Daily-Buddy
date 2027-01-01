import type { Metadata } from "next";
import "@fontsource-variable/fredoka";
import "@fontsource-variable/outfit";
import "@fontsource-variable/dm-sans";
import "./willow.css";
import "./globals.css";
import "./willow-settings.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { LOOK_BOOT_SCRIPT } from "@/components/theme/look";
import { AgentationOverlay } from "@/components/dev/AgentationOverlay";

export const metadata: Metadata = {
  title: "Willow — Daily Buddy",
  description: "A personal life journal and productivity companion.",
};

const showAgentation = process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_BOOT_SCRIPT }} />
        {/* Opens the database connection while the page's code is still loading. */}
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col">
        <div id="scene" aria-hidden="true" />
        <ThemeProvider>
          {children}
          {showAgentation && <AgentationOverlay />}
        </ThemeProvider>
      </body>
    </html>
  );
}
