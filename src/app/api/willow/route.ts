// Willow’s replies. Only a signed-in person can ask; the reply uses the server’s keys, never the browser’s.
// The Hermes agent answers its owner (HERMES_OWNER_USER_ID) when configured; everything else uses Anthropic.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MINO_RULES } from "@/lib/willow/constants";
import { logSummary } from "@/lib/willow/log-summary";

// The owner made this agent their Daily Buddy; inside Willow it also goes by Willow.
const DAILY_BUDDY =
  "The person has assigned you as their Daily Buddy, the same Daily Buddy persona they use on Discord. In Willow you may be called Willow or Daily Buddy. You can read their records below. Use them to answer questions about their moods, habits, activities, tasks, trading documents and trades, wishlist and library. You cannot change anything in Willow.";

const MODEL = "claude-haiku-5-5";
const MAX_TURNS = 12;
const HERMES_TIMEOUT_MS = 50_000;

export const maxDuration = 60;

type Turn = { role: "user" | "assistant"; content: string };

// Hermes can use its own tools, so only the one account that owns it may reach it.
function hermesFor(userId: string) {
  const url = process.env.HERMES_API_URL?.replace(/\/+$/, "");
  const key = process.env.HERMES_API_KEY;
  if (!url?.startsWith("https://") || !key || userId !== process.env.HERMES_OWNER_USER_ID) return null;
  return { url, key };
}

async function askHermes({ url, key }: { url: string; key: string }, system: string, messages: Turn[]) {
  try {
    const res = await fetch(`${url}/v1/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "hermes-agent", messages: [{ role: "system", content: system }, ...messages], stream: false }),
      redirect: "error",
      signal: AbortSignal.timeout(HERMES_TIMEOUT_MS),
    });
    if (res.status === 429) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (!res.ok) return NextResponse.json({ error: "failed" }, { status: 502 });
    const json = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) return NextResponse.json({ error: "failed" }, { status: 502 });
    return NextResponse.json({ text });
  } catch {
    // Offline, timed out, or not a valid reply.
    return NextResponse.json({ error: "failed" }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "failed" }, { status: 401 });

  const key = process.env.ANTHROPIC_API_KEY;
  const hermes = hermesFor(user.id);
  if (!hermes && !key) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const body = (await req.json().catch(() => null)) as { messages?: unknown; context?: unknown } | null;
  const context = typeof body?.context === "string" ? body.context.slice(0, 6000) : "";
  const messages = Array.isArray(body?.messages)
    ? (body.messages as Turn[])
        .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
        .slice(-MAX_TURNS)
    : [];
  if (!messages.length || messages[0].role !== "user") return NextResponse.json({ error: "failed" }, { status: 400 });

  const system = `${MINO_RULES}\n\nContext about the person: ${context}`;
  // Only the owner's own Hermes gets the wider log summary.
  if (hermes) return askHermes(hermes, `${system}\n\n${DAILY_BUDDY}\n\n${await logSummary(supabase)}`, messages);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 400,
      system,
      messages,
    }),
  });
  if (res.status === 429) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  if (!res.ok) return NextResponse.json({ error: "failed" }, { status: 502 });

  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (json.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("")
    .trim();
  if (!text) return NextResponse.json({ error: "failed" }, { status: 502 });
  return NextResponse.json({ text });
}
