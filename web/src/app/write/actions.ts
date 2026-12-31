"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/ensure-profile";
import { readArticleTranslations } from "@/lib/article-translations";
import { articleTitleText } from "@/lib/article-title";
import { ARTICLE_IMAGE_MAX_BYTES, ARTICLE_IMAGE_TYPES } from "@/lib/article-image-options";
import { optimizeImage } from "@/lib/image-processing";

const allowedLanguages = new Set(["en", "tr", "es"]);
const tagSlug = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function articleSlug(value: string) {
  return tagSlug(value).slice(0, 100) || "community-article";
}

export async function saveArticleAction(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    console.error("Article publishing is not configured");
    return { error: "save" as const };
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" as const };

  const { english, turkish, spanish, translations } = readArticleTranslations(formData);
  const title = english.title;
  const summary = english.summary;
  const content = english.content;
  const categorySlug = String(formData.get("category") ?? "");
  const image = String(formData.get("featured_image") ?? "").trim();
  const imageFile = formData.get("featured_image_file");
  const tags = [...new Set(String(formData.get("tags") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 8);
  const articleId = String(formData.get("article_id") ?? "");
  const intent = String(formData.get("intent") ?? "draft");
  const published = intent === "publish";

  if (!articleTitleText(title) || title.length > 140 || !summary || summary.length > 300 || !content || content.length > 100000
    || translations.some((translation) => translation.title.length > 140
      || (translation.title && !articleTitleText(translation.title))
      || translation.summary.length > 300 || translation.content.length > 100000
      || !allowedLanguages.has(translation.language)) || tags.some((tag) => tag.length > 40)) {
    return { error: "invalid" as const };
  }
  if (image && (!/^https?:\/\//i.test(image) || image.length > 2048)) return { error: "invalid" as const };
  if (imageFile instanceof File && imageFile.size > 0
    && (!ARTICLE_IMAGE_TYPES.includes(imageFile.type) || imageFile.size > ARTICLE_IMAGE_MAX_BYTES)) {
    return { error: "imageInvalid" as const };
  }

  if (!await ensureProfile(supabase, user.id)) return { error: "profile" as const };

  let publishedAt: string | null = null;
  let existingSlug: string | null = null;
  if (articleId) {
    const { data: existingArticle, error } = await supabase.from("articles")
      .select("published_at, slug").eq("id", articleId).eq("author_id", user.id).maybeSingle();
    if (error || !existingArticle) {
      console.error("Could not load article for update", error?.code);
      return { error: "save" as const };
    }
    publishedAt = existingArticle.published_at;
    existingSlug = existingArticle.slug;
  }

  const plainTitle = articleTitleText(title);
  let slug = existingSlug ?? articleSlug(plainTitle);
  const suffix = user.id.slice(0, 6);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data: collision, error } = await supabase.from("articles").select("id").eq("slug", slug).maybeSingle();
    if (error) {
      console.error("Could not check article slug", error.code);
      return { error: "save" as const };
    }
    if (!collision || collision.id === articleId) break;
    slug = `${articleSlug(plainTitle).slice(0, 92)}-${suffix}${attempt ? `-${attempt}` : ""}`;
  }

  const { data: category, error: categoryError } = await supabase.from("categories").select("id").eq("slug", categorySlug).maybeSingle();
  if (categoryError) {
    console.error("Could not load article category", categoryError.code);
    return { error: "save" as const };
  }
  if (!category) return { error: "invalid" as const };

  let uploadedPath: string | null = null;
  let featuredImage = image || null;
  if (imageFile instanceof File && imageFile.size > 0) {
    let optimized: Buffer;
    try {
      optimized = await optimizeImage(Buffer.from(await imageFile.arrayBuffer()), 1600, "article");
    } catch (error) {
      console.error("Could not process article image", error);
      return { error: "imageInvalid" as const };
    }
    if (optimized.length > ARTICLE_IMAGE_MAX_BYTES) {
      console.error("Optimized article image exceeds the storage limit");
      return { error: "imageInvalid" as const };
    }

    uploadedPath = `${user.id}/${crypto.randomUUID()}.webp`;
    const bucket = supabase.storage.from("article-images");
    const { error } = await bucket.upload(uploadedPath, optimized, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) {
      console.error("Could not upload article image", error.message);
      return { error: "imageUpload" as const };
    }
    featuredImage = bucket.getPublicUrl(uploadedPath).data.publicUrl;
  }

  const values = {
    author_id: user.id,
    slug,
    title,
    summary,
    body: content,
    content_markdown: content,
    content_html: null,
    cover_image: featuredImage,
    featured_image: featuredImage,
    language: "en",
    category_id: category.id,
    published,
    published_at: published ? publishedAt ?? new Date().toISOString() : null,
  };

  let savedId = articleId;
  if (articleId) {
    const { data, error } = await supabase.from("articles").update(values).eq("id", articleId).eq("author_id", user.id).select("id").maybeSingle();
    if (error || !data) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from("article-images").remove([uploadedPath]);
        if (cleanupError) console.error("Could not remove unused article image", cleanupError.message);
      }
      if (error?.message === "DAILY_ARTICLE_PUBLISH_LIMIT") return { error: "limit" as const };
      console.error("Could not update article", error?.code);
      return { error: "save" as const };
    }
    savedId = data.id;
  } else {
    const { data, error } = await supabase.from("articles").insert(values).select("id").single();
    if (error || !data) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from("article-images").remove([uploadedPath]);
        if (cleanupError) console.error("Could not remove unused article image", cleanupError.message);
      }
      if (error?.message === "DAILY_ARTICLE_PUBLISH_LIMIT") return { error: "limit" as const };
      console.error("Could not create article", error?.code);
      return { error: "save" as const };
    }
    savedId = data.id;
  }

  updateTag("articles");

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
  for (const translation of [turkish, spanish]) {
    if (!translation.title && !translation.summary && !translation.content) {
      const { error: deleteTranslationError } = await supabase.from("article_translations")
        .delete().eq("article_id", savedId).eq("language", translation.language);
      if (deleteTranslationError) {
        console.error("Could not remove article translation", deleteTranslationError.code);
        return { error: "save" as const };
      }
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
  updateTag("articles");
  revalidatePath("/");
  revalidatePath("/community");
  revalidatePath("/profile");
  redirect("/profile?deleted=1");
}
