import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SUPABASE_CONTENT_READ_TIMEOUT_MS } from "@/lib/supabase/fetch";
import type { Locale } from "@/lib/i18n";
import { hideExpiredTopSectionGreeting } from "@/lib/new-year";

export const SITE_SECTION_MAX_LENGTH = 5200;

export type SiteSection = {
  key: string;
  contentMarkdown: string;
  contentMarkdownTr: string;
  contentMarkdownEs: string;
  updatedAt: string;
};

export async function getSiteSection(key: string): Promise<SiteSection | null> {
  try {
    const supabase = await createSupabaseServerClient({ dbTimeoutMs: SUPABASE_CONTENT_READ_TIMEOUT_MS });
    if (!supabase) return null;
    const { data, error } = await supabase.from("site_sections")
      .select("key, content_markdown, content_markdown_tr, content_markdown_es, updated_at")
      .eq("key", key)
      .maybeSingle();
    if (error || !data) return null;
    return {
      key: data.key,
      contentMarkdown: data.content_markdown ?? "",
      contentMarkdownTr: data.content_markdown_tr ?? "",
      contentMarkdownEs: data.content_markdown_es ?? "",
      updatedAt: data.updated_at,
    };
  } catch {
    return null;
  }
}

export function getSiteSectionMarkdown(section: SiteSection | null, locale: Locale, now = Date.now()): string {
  if (!section) return "";
  const markdown = locale === "tr" ? section.contentMarkdownTr || section.contentMarkdown
    : locale === "es" ? section.contentMarkdownEs || section.contentMarkdown
      : section.contentMarkdown;
  return section.key === "home-intro" ? hideExpiredTopSectionGreeting(markdown, now) : markdown;
}
