import type { Locale } from "@/lib/i18n";

export type NewsletterArticle = {
  slug: string;
  title: string;
  summary: string;
};

export type NewsletterCommodity = {
  commodity: string;
  name: string;
  score: number | null;
  classification: string;
  coverage: number;
  positiveDrivers: string[];
  negativeDrivers: string[];
};

export type NewsletterDigest = {
  date: string;
  editorialNote: string;
  articles: NewsletterArticle[];
  commodities: NewsletterCommodity[];
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const copy: Partial<Record<Locale, any>> & { en: any; tr: any } = {
  en: {
    title: "Macro Metals daily note",
    editorial: "Editorial note",
    considered: "A considered note",
    dashboard: "Macro dashboard",
    analysis: "Latest analysis",
    positive: "Positive",
    pressure: "Pressure",
    unavailable: "unavailable",
    coverage: "coverage",
    visit: "Visit Macro Metals",
    open: "Open Macro Metals",
    unsubscribe: "Unsubscribe",
    reason: "You are receiving this because you subscribed to Macro Metals.",
  },
  tr: {
    title: "Macro Metals günlük notu",
    editorial: "Editoryal not",
    considered: "Özenle hazırlanmış bir not",
    dashboard: "Makro pano",
    analysis: "Son analizler",
    positive: "Pozitif",
    pressure: "Baskı",
    unavailable: "kullanılamıyor",
    coverage: "kapsam",
    visit: "Macro Metals'i ziyaret edin",
    open: "Macro Metals'i aç",
    unsubscribe: "Abonelikten çık",
    reason: "Macro Metals'e abone olduğunuz için bu e-postayı alıyorsunuz.",
  },
} as const;

Object.assign(copy, { es: copy.en });

function localizedPath(path: string, locale: Locale) {
  return locale === "en" ? path : (path === "/" ? `/${locale}` : `/${locale}${path}`);
}

function scoreLabel(commodity: NewsletterCommodity, locale: Locale) {
  const t = copy[locale === "es" ? "en" : locale];
  return commodity.score === null
    ? `${commodity.name}: ${t.unavailable}`
    : `${commodity.name}: ${commodity.score}/100 (${commodity.classification}, ${commodity.coverage}% ${t.coverage})`;
}

export function renderNewsletterText(
  digest: NewsletterDigest,
  siteUrl: string,
  unsubscribeUrl: string,
  locale: Locale = "en",
) {
  const t = copy[locale === "es" ? "en" : locale];
  const lines = [
    `${t.title} — ${digest.date}`,
    "",
    t.editorial.toLocaleUpperCase(locale),
    digest.editorialNote,
    "",
    t.dashboard.toLocaleUpperCase(locale),
    ...digest.commodities.flatMap((commodity) => [
      scoreLabel(commodity, locale),
      commodity.positiveDrivers.length ? `${t.positive}: ${commodity.positiveDrivers.join(", ")}` : "",
      commodity.negativeDrivers.length ? `${t.pressure}: ${commodity.negativeDrivers.join(", ")}` : "",
      "",
    ]),
    t.analysis.toLocaleUpperCase(locale),
    ...digest.articles.flatMap((article) => [
      article.title,
      article.summary,
      `${siteUrl}${localizedPath(`/articles/${encodeURIComponent(article.slug)}`, locale)}`,
      "",
    ]),
    `${t.visit}: ${siteUrl}${localizedPath("/", locale)}`,
    `${t.unsubscribe}: ${unsubscribeUrl}`,
  ];
  return lines.filter((line, index) => line !== "" || lines[index - 1] !== "").join("\n");
}

export function renderNewsletterHtml(
  digest: NewsletterDigest,
  siteUrl: string,
  unsubscribeUrl: string,
  locale: Locale = "en",
) {
  const t = copy[locale === "es" ? "en" : locale];
  const articleRows = digest.articles.map((article) => `
    <li style="margin:0 0 18px">
      <a href="${escapeHtml(`${siteUrl}${localizedPath(`/articles/${encodeURIComponent(article.slug)}`, locale)}`)}" style="color:#123f35;font-weight:700;text-decoration:none">${escapeHtml(article.title)}</a>
      <div style="color:#58635f;line-height:1.55;margin-top:5px">${escapeHtml(article.summary)}</div>
    </li>`).join("");
  const commodityRows = digest.commodities.map((commodity) => `
    <tr>
      <td style="border-bottom:1px solid #dfe5e2;padding:12px 0;vertical-align:top">
        <strong style="color:#123f35">${escapeHtml(commodity.name)}</strong>
      </td>
      <td style="border-bottom:1px solid #dfe5e2;padding:12px 0;text-align:right;vertical-align:top">
        <strong>${commodity.score ?? "—"}</strong>${commodity.score === null ? "" : "/100"}
      </td>
      <td style="border-bottom:1px solid #dfe5e2;padding:12px 0;text-align:right;vertical-align:top;color:#58635f">
        ${escapeHtml(commodity.classification)} · ${commodity.coverage}%
      </td>
    </tr>
    <tr>
      <td colspan="3" style="color:#58635f;font-size:13px;padding:8px 0 12px">
        ${commodity.positiveDrivers.length ? `<strong>${escapeHtml(t.positive)}:</strong> ${escapeHtml(commodity.positiveDrivers.join(", "))}` : ""}
        ${commodity.positiveDrivers.length && commodity.negativeDrivers.length ? "<br>" : ""}
        ${commodity.negativeDrivers.length ? `<strong>${escapeHtml(t.pressure)}:</strong> ${escapeHtml(commodity.negativeDrivers.join(", "))}` : ""}
      </td>
    </tr>`).join("");

  return `<!doctype html>
<html lang="${locale}">
  <body style="background:#f4f1e9;color:#1e2825;font-family:Arial,sans-serif;margin:0;padding:24px">
    <div style="background:#fff;max-width:640px;margin:0 auto;border:1px solid #dfe5e2">
      <div style="background:#123f35;color:#fff;padding:28px 32px">
        <div style="font-size:12px;letter-spacing:1.6px;text-transform:uppercase">Macro Metals</div>
        <h1 style="font-size:26px;margin:10px 0 0">${escapeHtml(t.title)}</h1>
        <div style="font-size:13px;margin-top:8px;opacity:.8">${escapeHtml(digest.date)}</div>
      </div>
      <div style="padding:30px 32px">
        <h2 style="color:#123f35;font-size:18px">${escapeHtml(t.considered)}</h2>
        <p style="line-height:1.65;white-space:pre-line">${escapeHtml(digest.editorialNote)}</p>
        <h2 style="color:#123f35;font-size:18px;margin-top:30px">${escapeHtml(t.dashboard)}</h2>
        <table style="border-collapse:collapse;width:100%">${commodityRows}</table>
        ${articleRows ? `<h2 style="color:#123f35;font-size:18px;margin-top:30px">${escapeHtml(t.analysis)}</h2><ul style="list-style:none;padding:0;margin:0">${articleRows}</ul>` : ""}
        <p style="margin:30px 0 0"><a href="${escapeHtml(`${siteUrl}${localizedPath("/", locale)}`)}" style="background:#d7a94a;color:#18221f;display:inline-block;font-weight:700;padding:12px 18px;text-decoration:none">${escapeHtml(t.open)}</a></p>
      </div>
      <div style="background:#f7f5ef;color:#6e7773;font-size:12px;line-height:1.5;padding:20px 32px">
        ${escapeHtml(t.reason)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#123f35">${escapeHtml(t.unsubscribe)}</a>.
      </div>
    </div>
  </body>
</html>`;
}
