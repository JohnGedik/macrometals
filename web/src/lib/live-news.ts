import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseFailureDiagnostics } from "@/lib/supabase/diagnostics";
import { SUPABASE_CONTENT_READ_TIMEOUT_MS } from "@/lib/supabase/fetch";

export const liveNewsSurfaces = ["home", "gold", "silver", "copper", "oil", "geopolitics"] as const;
export type LiveNewsSurface = (typeof liveNewsSurfaces)[number];

export type LiveNewsItem = {
  id: string;
  title: string;
  contentMarkdown: string;
  titleTr: string | null;
  contentMarkdownTr: string | null;
  surfaces: LiveNewsSurface[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

type LiveNewsRow = {
  id: string;
  title: string;
  content_markdown: string;
  title_tr: string | null;
  content_markdown_tr: string | null;
  surfaces: LiveNewsSurface[];
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export function isLiveNewsSurface(value: string): value is LiveNewsSurface {
  return (liveNewsSurfaces as readonly string[]).includes(value);
}

export function readLiveNewsSurfaces(values: string[]): LiveNewsSurface[] {
  return [...new Set(values.filter(isLiveNewsSurface))];
}

export function normalizeLiveNewsMarkdown(value: string): string {
  return value.replace(/\]\s+\(\s*(https?:\/\/[^\s)]+)\s*\)/g, "]($1)");
}

function fromRow(row: LiveNewsRow): LiveNewsItem {
  return {
    id: row.id,
    title: row.title,
    contentMarkdown: row.content_markdown,
    titleTr: row.title_tr,
    contentMarkdownTr: row.content_markdown_tr,
    surfaces: row.surfaces,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const selection = "id, title, content_markdown, title_tr, content_markdown_tr, surfaces, sort_order, created_at, updated_at";

export async function getLiveNews(surface: LiveNewsSurface): Promise<
  { status: "available"; items: LiveNewsItem[] } | { status: "unavailable" }
> {
  const startedAt = performance.now();
  try {
    const supabase = await createSupabaseServerClient({ dbTimeoutMs: SUPABASE_CONTENT_READ_TIMEOUT_MS });
    if (!supabase) {
      console.error("Could not load live news", { surface, kind: "not-configured" });
      return { status: "unavailable" };
    }
    const { data, error, status } = await supabase.from("live_news")
      .select(selection)
      .contains("surfaces", [surface])
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) {
      console.error("Could not load live news", { surface, ...supabaseFailureDiagnostics(error, status, startedAt) });
      return { status: "unavailable" };
    }
    return { status: "available", items: (data ?? []).map((row) => fromRow(row as LiveNewsRow)) };
  } catch (error) {
    console.error("Could not load live news", { surface, ...supabaseFailureDiagnostics(error, undefined, startedAt) });
    return { status: "unavailable" };
  }
}

export async function getAllLiveNews(): Promise<LiveNewsItem[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("live_news")
    .select(selection)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load live news.");
  return (data ?? []).map((row) => fromRow(row as LiveNewsRow));
}
