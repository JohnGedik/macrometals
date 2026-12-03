"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/ensure-profile";
import { readArticleTranslations } from "@/lib/article-translations";
import type { Locale } from "@/lib/i18n";

const allowedLanguages = new Set(["en", "tr"]);
const tagSlug = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function articleSlug(value: string) {
  return tagSlug(value).slice(0, 100) || "community-article";
}

type TranslationSource = {
  title: string;
  summary: string;
  content: string;
};

function readResponseText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const response = payload as {
    output_text?: unknown;
    output?: Array<{ content?: Array<{ type?: unknown; text?: unknown }> }>;
  };
  if (typeof response.output_text === "string") return response.output_text;
  const text = response.output?.flatMap((item) => item.content ?? [])
    .filter((item) => item.type === "output_text" && typeof item.text === "string")
    .map((item) => item.text)
    .join("");
  return text || null;
}

export async function translateArticleAction(sourceLanguage: Locale, source: TranslationSource) {
  if (sourceLanguage !== "en" && sourceLanguage !== "tr") return { error: "invalid" as const };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "translation" as const };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" as const };

  const title = source.title.trim();
  const summary = source.summary.trim();
  const content = source.content.trim();
  if (!title || title.length > 140 || !summary || summary.length > 300 || !content || content.length > 100000) {
    return { error: "invalid" as const };
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    console.error("Article translation is not configured");
    return { error: "translation" as const };
  }

  const targetLanguage = sourceLanguage === "en" ? "tr" : "en";
  const sourceName = sourceLanguage === "en" ? "English" : "Turkish";
  const targetName = targetLanguage === "en" ? "English" : "Turkish";

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_TRANSLATION_MODEL?.trim() || "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text: `Translate the article from ${sourceName} to ${targetName}. Preserve Markdown formatting, links, headings, lists, code, numbers, names, URLs, and the author's meaning and tone. Return natural editorial ${targetName}; do not explain the translation. Keep the title within 140 characters, the summary within 300 characters, and the content within 100000 characters.`,
              },
            ],
          },
          {
            role: "user",
            content: [{ type: "input_text", text: JSON.stringify({ title, summary, content }) }],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "article_translation",
            strict: true,
            schema: {
              type: "object",
              properties: {
                title: { type: "string", maxLength: 140 },
                summary: { type: "string", maxLength: 300 },
                content: { type: "string", maxLength: 100000 },
              },
              required: ["title", "summary", "content"],
              additionalProperties: false,
            },
          },
        },
        max_output_tokens: 30000,
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      console.error("Article translation request failed", response.status);
      return { error: "translation" as const };
    }

    const responseText = readResponseText(await response.json());
    if (!responseText) return { error: "translation" as const };
    const translated = JSON.parse(responseText) as Partial<TranslationSource>;
    if (typeof translated.title !== "string" || typeof translated.summary !== "string"
      || typeof translated.content !== "string") {
      return { error: "translation" as const };
    }
    const result = {
      title: translated.title.trim(),
      summary: translated.summary.trim(),
      content: translated.content.trim(),
    };
    if (!result.title || result.title.length > 140 || !result.summary
      || result.summary.length > 300 || !result.content || result.content.length > 100000) {
      return { error: "translation" as const };
    }
    return { translation: result, targetLanguage };
  } catch (error) {
    console.error("Article translation failed", error instanceof Error ? error.message : "Unknown error");
    return { error: "translation" as const };
  }
}

export async function saveArticleAction(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    console.error("Article publishing is not configured");
    return { error: "save" as const };
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" as const };

  const { english, turkish, translations } = readArticleTranslations(formData);
  const title = english.title;
  const summary = english.summary;
  const content = english.content;
  const categorySlug = String(formData.get("category") ?? "");
  const image = String(formData.get("featured_image") ?? "").trim();
  const tags = [...new Set(String(formData.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 8);
  const articleId = String(formData.get("article_id") ?? "");
  const intent = String(formData.get("intent") ?? "draft");
  const published = intent === "publish";

  if (!title || title.length > 140 || !summary || summary.length > 300 || !content || content.length > 100000
    || translations.some((translation) => translation.title.length > 140
      || translation.summary.length > 300 || translation.content.length > 100000
      || !allowedLanguages.has(translation.language)) || tags.some((tag) => tag.length > 40)) {
    return { error: "invalid" as const };
  }
  if (image && (!/^https?:\/\//i.test(image) || image.length > 2048)) return { error: "invalid" as const };

  if (!await ensureProfile(supabase, user.id)) return { error: "profile" as const };

  let publishedAt: string | null = null;
  if (articleId) {
    const { data: existingArticle, error } = await supabase.from("articles")
      .select("published_at").eq("id", articleId).eq("author_id", user.id).maybeSingle();
    if (error || !existingArticle) {
      console.error("Could not load article for update", error?.code);
      return { error: "save" as const };
    }
    publishedAt = existingArticle.published_at;
  }

  let slug = articleSlug(title);
  const suffix = user.id.slice(0, 6);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data: collision, error } = await supabase.from("articles").select("id").eq("slug", slug).maybeSingle();
    if (error) {
      console.error("Could not check article slug", error.code);
      return { error: "save" as const };
    }
    if (!collision || collision.id === articleId) break;
    slug = `${articleSlug(title).slice(0, 92)}-${suffix}${attempt ? `-${attempt}` : ""}`;
  }

  const { data: category, error: categoryError } = await supabase.from("categories").select("id").eq("slug", categorySlug).maybeSingle();
  if (categoryError) {
    console.error("Could not load article category", categoryError.code);
    return { error: "save" as const };
  }
  if (!category) return { error: "invalid" as const };

  const values = {
    author_id: user.id,
    slug,
    title,
    summary,
    body: content,
    content_markdown: content,
    content_html: null,
    cover_image: image || null,
    featured_image: image || null,
    language: "en",
    category_id: category.id,
    published,
    published_at: published ? publishedAt ?? new Date().toISOString() : null,
  };

  let savedId = articleId;
  if (articleId) {
    const { data, error } = await supabase.from("articles").update(values).eq("id", articleId).eq("author_id", user.id).select("id").maybeSingle();
    if (error || !data) {
      if (error?.message === "DAILY_ARTICLE_PUBLISH_LIMIT") return { error: "limit" as const };
      console.error("Could not update article", error?.code);
      return { error: "save" as const };
    }
    savedId = data.id;
  } else {
    const { data, error } = await supabase.from("articles").insert(values).select("id").single();
    if (error || !data) {
      if (error?.message === "DAILY_ARTICLE_PUBLISH_LIMIT") return { error: "limit" as const };
      console.error("Could not create article", error?.code);
      return { error: "save" as const };
    }
    savedId = data.id;
  }

  const translationRows = translations.map((translation) => ({
    article_id: savedId,
    language: translation.language,
    title: translation.title,
    summary: translation.summary,
    body: translation.content,
    content_markdown: translation.content,
  }));
  const { error: translationsError } = await supabase.from("article_translations")
    .upsert(translationRows, { onConflict: "article_id,language" });
  if (translationsError) {
    console.error("Could not save article translations", translationsError.code);
    return { error: "save" as const };
  }
  if (!turkish.title && !turkish.summary && !turkish.content) {
    const { error: deleteTranslationError } = await supabase.from("article_translations")
      .delete().eq("article_id", savedId).eq("language", "tr");
    if (deleteTranslationError) {
      console.error("Could not remove article translation", deleteTranslationError.code);
      return { error: "save" as const };
    }
  }

  await supabase.from("article_tags").delete().eq("article_id", savedId);
  const tagSlugs = tags.map(tagSlug).filter(Boolean);
  if (tagSlugs.length) {
    const { data: existingTags } = await supabase.from("tags").select("id, slug").in("slug", tagSlugs);
    const existing = existingTags ?? [];
    const existingSlugs = new Set(existing.map((tag) => tag.slug));
    const missingTags = tags.flatMap((name) => {
      const tag = tagSlug(name);
      return tag && !existingSlugs.has(tag) ? [{ name, slug: tag }] : [];
    });
    if (missingTags.length) await supabase.from("tags").insert(missingTags);
    const { data: allTags } = await supabase.from("tags").select("id").in("slug", tagSlugs);
    if (allTags?.length) await supabase.from("article_tags").insert(allTags.map((tag) => ({ article_id: savedId, tag_id: tag.id })));
  }

  revalidatePath("/");
  revalidatePath("/community");
  revalidatePath("/profile");
  revalidatePath(`/articles/${slug}`);
  return { redirectTo: published ? `/articles/${slug}` : `/write/${slug}?saved=1` };
}

export async function deleteArticleAction(formData: FormData) {
  const articleId = String(formData.get("article_id") ?? "");
  const supabase = await createSupabaseServerClient();
  if (!supabase || !articleId) redirect("/profile");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("articles").delete().eq("id", articleId).eq("author_id", user.id);
  if (error) redirect("/profile?error=delete");
  revalidatePath("/");
  revalidatePath("/community");
  revalidatePath("/profile");
  redirect("/profile?deleted=1");
}
