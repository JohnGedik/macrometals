import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleCard } from "@/components/article-card";
import { Avatar } from "@/components/avatar";
import { getArticles } from "@/lib/articles";
import { getLocale } from "@/lib/locale";
import { messages } from "@/lib/i18n";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { JsonLd } from "@/components/json-ld";
import { absoluteUrl, compactMetadataText, localePath, localizedAlternates } from "@/lib/seo";

type RouteProps = { params: Promise<{ username: string }> };

async function getPublicProfile(username: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.from("profiles")
    .select("id, slug, username, display_name, bio, avatar_url, created_at")
    .ilike("username", username).maybeSingle();
  return data;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { username } = await params;
  const profile = await getPublicProfile(username);
  const locale = await getLocale();
  const articles = profile ? await getArticles(locale) : [];
  const displayName = profile?.display_name?.trim().toLocaleLowerCase(locale === "tr" ? "tr-TR" : "en-US");
  const editorialArticle = articles.find((article) =>
    !article.authorId && article.author.displayName.trim().toLocaleLowerCase(locale === "tr" ? "tr-TR" : "en-US") === displayName
  );
  if (profile && editorialArticle) return {
    title: {
      absolute: compactMetadataText(
        `${profile!.display_name ?? profile!.username} — ${locale === "tr" ? "makro analist" : "macro analyst"} | Macro Metals Monitor`,
        60,
      ),
    },
    description: compactMetadataText(editorialArticle.author.bio, 155),
    alternates: localizedAlternates(`/author/${editorialArticle.author.slug}`, locale),
  };
  return profile ? {
    title: {
      absolute: compactMetadataText(
        `${profile.display_name ?? profile.username} — ${locale === "tr" ? "okuyucu profili" : "reader profile"} | Macro Metals Monitor`,
        60,
      ),
    },
    description: compactMetadataText(profile.bio ?? (locale === "tr" ? "Macro Metals Monitor topluluğunda okuyucu profili." : "Reader profile on Macro Metals Monitor."), 155),
    alternates: localizedAlternates(`/profile/${profile.username}`, locale),
  } : { title: "Profile not found", robots: { index: false, follow: false } };
}

export default async function PublicProfilePage({ params }: RouteProps) {
  const { username } = await params;
  const locale = await getLocale();
  const t = messages[locale].profile;
  const profile = await getPublicProfile(username);
  if (!profile) notFound();
  const editorialArticle = (await getArticles(locale)).find((article) =>
    !article.authorId && article.author.displayName.trim().toLocaleLowerCase() === (profile.display_name ?? "").trim().toLocaleLowerCase()
  );
  if (editorialArticle) permanentRedirect(localePath(`/author/${editorialArticle.author.slug}`, locale));
  const profileJsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      name: profile.display_name ?? profile.username,
      description: profile.bio,
      image: profile.avatar_url,
      url: absoluteUrl(localePath(`/profile/${profile.username}`, locale)),
    },
  };

  const articles = (await getArticles(locale)).filter((article) => article.authorId === profile.id);
  const votesReceived = articles.reduce((total, article) => total + (article.upvotes ?? 0) + (article.downvotes ?? 0), 0);
  const joined = new Date(profile.created_at).toLocaleDateString(locale === "tr" ? "tr-TR" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <section className="author-page content-width">
      <JsonLd value={profileJsonLd} />
      <div className="section-kicker"><span className="eyebrow">{t.publicProfile}</span><span className="kicker-line" /></div>
      <div className="author-profile"><Avatar name={profile.display_name ?? profile.username} imageUrl={profile.avatar_url} size="large" /><div><p className="eyebrow">@{profile.username}</p><h1>{profile.display_name ?? profile.username}</h1><p>{profile.bio}</p></div></div>
      <dl className="community-profile-stats">
        <div><dt>{t.joined}</dt><dd>{joined}</dd></div>
        <div><dt>{t.articleCount}</dt><dd>{articles.length}</dd></div>
        <div><dt>{t.votesReceived}</dt><dd>{votesReceived}</dd></div>
      </dl>
      <div className="section-heading"><div><p className="eyebrow">{messages[locale].author.fromDesk}</p><h2>{messages[locale].author.articlesBy.replace("{name}", profile.display_name ?? profile.username)}</h2></div></div>
      {articles.length ? <div className="article-grid">{articles.map((article, index) => <ArticleCard key={article.id} article={article} index={index + 1} locale={locale} />)}</div> : <p className="empty-state">{messages[locale].author.empty}</p>}
    </section>
  );
}
