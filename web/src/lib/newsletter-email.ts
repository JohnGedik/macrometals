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
  executiveSummary: string[];
};

export type NewsletterDigest = {
  date: string;
  editorialNote: string;
  marketPulseMarkdown?: string;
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

const copy = {
  en: {
    title: "Macro Metals daily note",
    editorial: "Editorial note",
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
  es: {
    title: "Nota diaria de Macro Metals",
    editorial: "Nota editorial",
    dashboard: "Panel macro",
    analysis: "Últimos análisis",
    positive: "Positivo",
    pressure: "Presión",
    unavailable: "no disponible",
    coverage: "cobertura",
    visit: "Visitar Macro Metals",
    open: "Abrir Macro Metals",
    unsubscribe: "Cancelar suscripción",
    reason: "Recibes este correo porque te suscribiste a Macro Metals.",
  },
} as const;

function localizedPath(path: string, locale: Locale) {
  return locale === "en" ? path : (path === "/" ? `/${locale}` : `/${locale}${path}`);
}

function scoreLabel(commodity: NewsletterCommodity, locale: Locale) {
  const t = copy[locale];
  return commodity.score === null
    ? `${commodity.name}: ${t.unavailable}`
    : `${commodity.name}: ${commodity.score}/100 (${commodity.classification}, ${commodity.coverage}% ${t.coverage})`;
}

function marketPulseMarkdown(markdown: string | undefined, fallback: string): string {
  return (markdown ?? "").trim() || fallback;
}

function marketPulseText(markdown: string | undefined, fallback: string): string {
  return marketPulseMarkdown(markdown, fallback)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^=+\s*$/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function inlineMarketPulseHtml(value: string): string {
  let rendered = escapeHtml(value);
  rendered = rendered.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (_match, alt, url) =>
    `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" width="18" height="18" style="width:18px;height:18px;vertical-align:-3px;border:0;margin-right:4px" />`
  );
  rendered = rendered.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_match, label, url) =>
    `<a href="${escapeHtml(url)}" style="color:#123f35;text-decoration:underline">${escapeHtml(label)}</a>`
  );
  rendered = rendered.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  rendered = rendered.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
  return rendered;
}

function marketPulseHtml(markdown: string | undefined, fallback: string): string {
  const body = marketPulseMarkdown(markdown, fallback);
  const lines = body.split(/\r?\n/);
  const html: string[] = [];
  let list: string[] = [];

  const flushList = () => {
    if (list.length) html.push(`<ul style="margin:8px 0;padding-left:18px">${list.map((item) => `<li style="margin:4px 0">${inlineMarketPulseHtml(item)}</li>`).join("")}</ul>`);
    list = [];
  };

  for (let index = 0; index < lines.length; index++) {
    const trimmed = lines[index].trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    const heading = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      flushList();
      html.push(`<h3 style="color:#123f35;font-size:15px;margin:16px 0 6px">${escapeHtml(heading[1])}</h3>`);
      continue;
    }
    if (index + 1 < lines.length && /^=+\s*$/.test(lines[index + 1])) {
      flushList();
      html.push(`<h3 style="color:#123f35;font-size:15px;margin:16px 0 6px">${escapeHtml(trimmed)}</h3>`);
      index++;
      continue;
    }
    const bullet = trimmed.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      list.push(bullet[1]);
      continue;
    }
    flushList();
    html.push(`<p style="line-height:1.65;margin:8px 0">${inlineMarketPulseHtml(trimmed)}</p>`);
  }
  flushList();
  return html.join("");
}

export function renderNewsletterText(
  digest: NewsletterDigest,
  siteUrl: string,
  unsubscribeUrl: string,
  locale: Locale = "en",
) {
  const t = copy[locale];
  const lines = [
    `${t.title} — ${digest.date}`,
    "",
    marketPulseText(digest.marketPulseMarkdown, digest.editorialNote),
    "",
    t.dashboard.toLocaleUpperCase(locale),
    ...digest.commodities.flatMap((commodity) => [
      scoreLabel(commodity, locale),
      commodity.positiveDrivers.length ? `${t.positive}: ${commodity.positiveDrivers.join(", ")}` : "",
      commodity.negativeDrivers.length ? `${t.pressure}: ${commodity.negativeDrivers.join(", ")}` : "",
      "",
      ...commodity.executiveSummary.map((line) => `• ${line}`),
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
  const t = copy[locale];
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
        <ul style="margin:16px 0 0;padding-left:18px">
          ${commodity.executiveSummary.map((line) => `<li style="margin:4px 0">${escapeHtml(line)}</li>`).join("")}
        </ul>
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
        ${marketPulseHtml(digest.marketPulseMarkdown, digest.editorialNote)}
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
