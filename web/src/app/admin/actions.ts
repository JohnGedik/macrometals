"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { isSiteAdmin } from "@/lib/admin";
import { liveNewsSurfaces, readLiveNewsSurfaces } from "@/lib/live-news";
import { SITE_SECTION_MAX_LENGTH } from "@/lib/site-section";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const targetTypes = new Set(["article", "discussion", "reply"]);
const commodities = new Set(["gold", "silver", "copper", "oil"]);

function targetTable(type: string) {
  if (type === "article") return "articles";
  if (type === "discussion") return "discussion_posts";
  return "discussion_replies";
}

export async function saveSiteSectionAction(formData: FormData) {
  const key = String(formData.get("key") ?? "").trim();
  const contentMarkdown = String(formData.get("content_markdown") ?? "").trim();
  const contentMarkdownTr = String(formData.get("content_markdown_tr") ?? "").trim();
  const contentMarkdownEs = String(formData.get("content_markdown_es") ?? "").trim();
  if (!["home-intro"].includes(key) || contentMarkdown.length > SITE_SECTION_MAX_LENGTH
    || contentMarkdownTr.length > SITE_SECTION_MAX_LENGTH || contentMarkdownEs.length > SITE_SECTION_MAX_LENGTH) {
    redirect("/admin?section=site-sections&error=invalid-section");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?section=site-sections&error=section-save-failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  const values = {
    key,
    content_markdown: contentMarkdown,
    content_markdown_tr: contentMarkdownTr,
    content_markdown_es: contentMarkdownEs,
    updated_at: new Date().toISOString(),
  };
  const result = await supabase.from("site_sections").upsert(values, { onConflict: "key" }).select("key").maybeSingle();
  if (result.error || !result.data) {
    console.error("Admin could not save site section", result.error?.code ?? "missing-row");
    redirect("/admin?section=site-sections&error=section-save-failed");
  }
  revalidatePath("/");
  revalidatePath("/admin");
  redirect("/admin?section=site-sections&notice=section-saved");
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
    if (targetType === "article") updateTag("articles");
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

export async function saveLiveNewsAction(formData: FormData) {
  const id = String(formData.get("news_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const contentMarkdown = String(formData.get("content_markdown") ?? "").trim();
  const titleTr = String(formData.get("title_tr") ?? "").trim();
  const contentMarkdownTr = String(formData.get("content_markdown_tr") ?? "").trim();
  const surfaces = readLiveNewsSurfaces(formData.getAll("surfaces").map(String));
  const sortOrder = Number(String(formData.get("sort_order") ?? "0"));
  if ((id && !uuid.test(id)) || title.length < 1 || title.length > 140
    || contentMarkdown.length < 1 || contentMarkdown.length > 12000
    || titleTr.length > 140 || contentMarkdownTr.length > 12000
    || surfaces.length < 1 || !Number.isInteger(sortOrder)) {
    redirect("/admin?section=live-news&error=invalid-news");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?section=live-news&error=news-save-failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  const values = {
    title,
    content_markdown: contentMarkdown,
    title_tr: titleTr || null,
    content_markdown_tr: contentMarkdownTr || null,
    surfaces,
    sort_order: sortOrder,
    updated_at: new Date().toISOString(),
  };
  const result = id
    ? await supabase.from("live_news").update(values).eq("id", id).select("id").maybeSingle()
    : await supabase.from("live_news").insert(values).select("id").single();
  if (result.error || !result.data) {
    console.error("Admin could not save live news", result.error?.code ?? "missing-row");
    redirect("/admin?section=live-news&error=news-save-failed");
  }

  for (const surface of liveNewsSurfaces) {
    revalidatePath(surface === "home" ? "/" : surface === "geopolitics" ? "/geopolitics" : `/tag/${surface}`);
  }
  revalidatePath("/admin");
  redirect("/admin?section=live-news&notice=news-saved");
}

export async function deleteLiveNewsAction(formData: FormData) {
  const id = String(formData.get("news_id") ?? "");
  if (!uuid.test(id)) redirect("/admin?section=live-news&error=invalid-news");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin?section=live-news&error=news-delete-failed");
  const { data: { user } } = await supabase.auth.getUser();
  if (!isSiteAdmin(user)) redirect("/");

  const { data, error } = await supabase.from("live_news").delete().eq("id", id).select("surfaces").single();
  if (error || !data) {
    console.error("Admin could not delete live news", error?.code ?? "missing-row");
    redirect("/admin?section=live-news&error=news-delete-failed");
  }

  for (const surface of liveNewsSurfaces) {
    revalidatePath(surface === "home" ? "/" : surface === "geopolitics" ? "/geopolitics" : `/tag/${surface}`);
  }
  revalidatePath("/admin");
  redirect("/admin?section=live-news&notice=news-deleted");
}
