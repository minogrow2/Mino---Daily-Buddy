// Willow’s replies. Only a signed-in person can ask; the reply uses the server’s key, never the browser’s.
// Google AI Studio (Gemini) is used when GEMINI_API_KEY is set; otherwise Anthropic when ANTHROPIC_API_KEY is set.
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MINO_RULES } from "@/lib/willow/constants";

const ANTHROPIC_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MAX_TURNS = 12;

type Turn = { role: "user" | "assistant"; content: string };
type Reply = { ok: true; text: string } | { ok: false; status: number; error: string };

async function askAnthropic(key: string, system: string, messages: Turn[]): Promise<Reply> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 400, system, messages }),
  });
  if (res.status === 429) return { ok: false, status: 429, error: "rate_limited" };
  if (!res.ok) return { ok: false, status: 502, error: "failed" };
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (json.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("")
    .trim();
  return text ? { ok: true, text } : { ok: false, status: 502, error: "failed" };
}

async function askGemini(key: string, system: string, messages: Turn[]): Promise<Reply> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      // Room for the model's own reasoning tokens as well as the reply.
      generationConfig: { maxOutputTokens: 800 },
    }),
  });
  if (res.status === 429) return { ok: false, status: 429, error: "rate_limited" };
  if (!res.ok) return { ok: false, status: 502, error: "failed" };
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  return text ? { ok: true, text } : { ok: false, status: 502, error: "failed" };
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "failed" }, { status: 401 });

  const geminiKey = process.env.GEMINI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!geminiKey && !anthropicKey) return NextResponse.json({ error: "not_configured" }, { status: 503 });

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
  const reply = geminiKey ? await askGemini(geminiKey, system, messages) : await askAnthropic(anthropicKey!, system, messages);
  if (!reply.ok) return NextResponse.json({ error: reply.error }, { status: reply.status });
  return NextResponse.json({ text: reply.text });
}
