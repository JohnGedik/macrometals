import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createFetchWithTimeout } from "@/lib/supabase/fetch";

export async function createSupabaseServerClient({ dbTimeoutMs = 2_500 }: { dbTimeoutMs?: number } = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    db: { timeout: dbTimeoutMs, retry: false },
    global: { fetch: createFetchWithTimeout(dbTimeoutMs + 500) },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server components cannot write cookies; proxy.ts refreshes them.
        }
      },
    },
  });
}