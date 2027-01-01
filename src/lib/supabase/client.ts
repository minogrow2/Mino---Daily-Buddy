import { createBrowserClient } from "@supabase/ssr";

function makeClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}

let cachedClient: ReturnType<typeof makeClient> | null = null;

/** Singleton Supabase client for Client Components. Uses only the public (publishable) key. */
export function createClient() {
  if (typeof window === "undefined") return makeClient();
  if (!cachedClient) cachedClient = makeClient();
  return cachedClient;
}
