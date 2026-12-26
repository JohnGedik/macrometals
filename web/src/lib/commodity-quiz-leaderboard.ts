import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseFailureDiagnostics } from "@/lib/supabase/diagnostics";

export type CommodityQuizLeader = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  points: number;
  perfect_days: number;
  active_streak: number;
};

function isCommodityQuizLeader(value: unknown): value is CommodityQuizLeader {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.username === "string"
    && (row.display_name === null || typeof row.display_name === "string")
    && (row.avatar_url === null || typeof row.avatar_url === "string")
    && typeof row.points === "number"
    && typeof row.perfect_days === "number"
    && typeof row.active_streak === "number";
}

export async function loadCommodityQuizLeaderboard(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<{ leaders: CommodityQuizLeader[]; signedIn: boolean }> {
  if (!supabase) return { leaders: [], signedIn: false };
  const startedAt = performance.now();
  const [leaderboard, auth] = await Promise.all([
    (async () => {
      const result = await supabase.rpc("get_commodity_quiz_leaderboard").returns<CommodityQuizLeader[]>();
      if (result.error) {
        console.error("Could not load Commodity Brain leaderboard", supabaseFailureDiagnostics(result.error, result.status, startedAt));
      }
      return result;
    })(),
    supabase.auth.getUser(),
  ]);
  const data: unknown = leaderboard.data;
  return {
    leaders: Array.isArray(data) ? data.filter(isCommodityQuizLeader) : [],
    signedIn: Boolean(auth.data.user && !auth.error),
  };
}
