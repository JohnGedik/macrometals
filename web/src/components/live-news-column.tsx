import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getLiveNews, normalizeLiveNewsMarkdown, type LiveNewsSurface } from "@/lib/live-news";
import type { Locale } from "@/lib/i18n";

const copy = {
  en: { title: "Live News", empty: "No live news is currently available for this section.", unavailable: "Live news is temporarily unavailable. Please try again later." },
  tr: { title: "Canlı Haberler", empty: "Bu bölüm için şu anda canlı haber bulunmuyor.", unavailable: "Canlı haberlere şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyin." },
  es: { title: "Noticias en directo", empty: "No hay noticias disponibles para esta sección en este momento.", unavailable: "Las noticias no están disponibles temporalmente. Inténtalo de nuevo más tarde." },
} as const;

export async function LiveNewsColumn({ surface, locale, limit }: { surface: LiveNewsSurface; locale: Locale; limit?: number }) {
  const result = await getLiveNews(surface);
  const items = result.status === "available" ? result.items : [];
  const visibleItems = limit === undefined ? items : items.slice(0, limit);
  const t = copy[locale];
  return <aside className="live-news-column" aria-labelledby={`live-news-${surface}-title`}>
    <div className="live-news-heading">
      <span className="live-news-dot" aria-hidden="true" />
      <h2 id={`live-news-${surface}-title`}>{t.title}</h2>
    </div>
    {visibleItems.length > 0 ? <div className="live-news-list">
      {visibleItems.map((item) => <article className="live-news-item" key={item.id}>
        <time dateTime={item.updatedAt}>{new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US", {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC",
        }).format(new Date(item.updatedAt))} UTC</time>
        <h3>{locale === "tr" ? item.titleTr || item.title : item.title}</h3>
        <div className="live-news-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{normalizeLiveNewsMarkdown(
          locale === "tr" ? item.contentMarkdownTr || item.contentMarkdown : item.contentMarkdown
        )}</ReactMarkdown></div>
      </article>)}
    </div> : <p className="live-news-empty">{result.status === "unavailable" ? t.unavailable : t.empty}</p>}
  </aside>;
}
