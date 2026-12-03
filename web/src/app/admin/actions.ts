"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSiteAdmin } from "@/lib/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const targetTypes = new Set(["article", "discussion", "reply"]);

function targetTable(type: string) {
  if (type === "article") return "articles";
  if (type === "discussion") return "discussion_posts";
  return "discussion_replies";
}

export async function moderateReportAction(formData: FormData) {
  const reportId = String(formData.get("report_id") ?? "");
  const targetType = String(formData.get("target_type") ?? "");
  const targetId = String(formData.get("target_id") ?? "");
  const action = String(formData.get("moderation_action") ?? "");
  if (!uuid.test(reportId) || !uuid.test(targetId) || !targetTypes.has(targetType)
    || !["dismiss", "remove"].includes(action)) {
    redirect("/admin?error=invalid");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?error=failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  if (action === "remove") {
    const { error } = await supabase.from(targetTable(targetType)).delete().eq("id", targetId);
    if (error) {
      console.error("Admin could not remove reported content", error.code);
      redirect("/admin?error=failed");
    }
  }

  const { error } = await supabase.from("community_reports").update({
    resolution: action === "remove" ? "content_removed" : "dismissed",
    resolved_at: new Date().toISOString(),
    resolved_by: user!.id,
  }).eq("id", reportId).eq("resolution", "pending");
  if (error) {
    console.error("Admin could not resolve content report", error.code);
    redirect("/admin?error=failed");
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/community");
  revalidatePath("/community/topics");
  if (targetType === "article") revalidatePath("/articles");
  redirect("/admin?notice=resolved");
}
