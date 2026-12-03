"use server";

import { revalidatePath } from "next/cache";
import { commodityQuizDate, scoreCommodityQuiz } from "@/lib/commodity-quiz";
import { loadCommodityQuizLeaderboard, type CommodityQuizLeader } from "@/lib/commodity-quiz-leaderboard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/ensure-profile";

type Result =
  | { ok: true; score: number; leaders: CommodityQuizLeader[] }
  | { ok: false; error: "auth" | "invalid" | "failed" };

export async function saveCommodityQuizResult(quizDate: string, answers: number[]): Promise<Result> {
  if (quizDate !== commodityQuizDate() || !Array.isArray(answers) ||
      answers.length !== 3 || answers.some((answer) => !Number.isInteger(answer) || answer < 0 || answer > 3)) {
    return { ok: false, error: "invalid" };
  }
  const score = scoreCommodityQuiz(quizDate, answers);
  if (score === null) return { ok: false, error: "invalid" };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "failed" };
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (!user || authError) return { ok: false, error: "auth" };
  if (!await ensureProfile(supabase, user.id)) return { ok: false, error: "failed" };

  const { data: existing, error: existingError } = await supabase
    .from("commodity_quiz_results")
    .select("score")
    .match({ user_id: user.id, quiz_date: quizDate })
    .maybeSingle();
  if (existingError) {
    console.error("Could not check Commodity Brain result", existingError.code);
    return { ok: false, error: "failed" };
  }

  if (!existing || score > existing.score) {
    const { error } = await supabase.from("commodity_quiz_results").upsert(
      { user_id: user.id, quiz_date: quizDate, score },
      { onConflict: "user_id,quiz_date" },
    );
    if (error) {
      console.error("Could not save Commodity Brain result", error.code);
      return { ok: false, error: "failed" };
    }
  }

  const leaderboard = await loadCommodityQuizLeaderboard(supabase);
  revalidatePath("/");
  return { ok: true, score: Math.max(score, existing?.score ?? 0), leaders: leaderboard.leaders };
}
