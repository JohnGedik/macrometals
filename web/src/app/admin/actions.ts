"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSiteAdmin } from "@/lib/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const targetTypes = new Set(["article", "discussion", "reply"]);
const commodities = new Set(["gold", "silver", "copper", "oil"]);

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

export async function saveAnalystEstimateAction(formData: FormData) {
  const id = String(formData.get("estimate_id") ?? "");
  const commodity = String(formData.get("commodity") ?? "");
  const analyst = String(formData.get("analyst") ?? "").trim();
  const priceEstimate = String(formData.get("price_estimate") ?? "").trim();
  const timeFrame = String(formData.get("time_frame") ?? "").trim();
  const sortOrderValue = String(formData.get("sort_order") ?? "0");
  const sortOrder = Number(sortOrderValue);
  if ((id && !uuid.test(id)) || !commodities.has(commodity)
    || !Number.isInteger(sortOrder)) {
    redirect("/admin?section=estimates&error=invalid-estimate");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?section=estimates&error=estimate-save-failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  const values = {
    commodity,
    analyst,
    price_estimate: priceEstimate,
    time_frame: timeFrame,
    sort_order: sortOrder,
    updated_at: new Date().toISOString(),
  };
  const result = id
    ? await supabase.from("analyst_price_estimates").update(values).eq("id", id).select("id").maybeSingle()
    : await supabase.from("analyst_price_estimates").insert(values).select("id").single();
  if (result.error || !result.data) {
    console.error("Admin could not save analyst estimate", result.error?.code ?? "missing-row");
    redirect("/admin?section=estimates&error=estimate-save-failed");
  }

  revalidatePath(`/tag/${commodity}`);
  revalidatePath("/admin");
  redirect("/admin?section=estimates&notice=estimate-saved");
}

export async function deleteAnalystEstimateAction(formData: FormData) {
  const id = String(formData.get("estimate_id") ?? "");
  const commodity = String(formData.get("commodity") ?? "");
  if (!uuid.test(id) || !commodities.has(commodity)) redirect("/admin?section=estimates&error=invalid-estimate");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?section=estimates&error=estimate-save-failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  const { error, count } = await supabase.from("analyst_price_estimates")
    .delete({ count: "exact" }).eq("id", id).eq("commodity", commodity);
  if (error || count !== 1) {
    console.error("Admin could not delete analyst estimate", error?.code ?? "missing-row");
    redirect("/admin?section=estimates&error=estimate-delete-failed");
  }

  revalidatePath(`/tag/${commodity}`);
  revalidatePath("/admin");
  redirect("/admin?section=estimates&notice=estimate-deleted");
}
