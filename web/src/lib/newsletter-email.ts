import type { Locale } from "@/lib/i18n";
import type { Nodes } from "mdast";
import { toString } from "mdast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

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

const marketPulseParser = unified().use(remarkParse).use(remarkGfm);

function marketPulseNodeHtml(node: Nodes): string {
  const children = () => "children" in node ? node.children.map(marketPulseNodeHtml).join("") : "";
  switch (node.type) {
    case "root":
      return children();
    case "text":
    case "html":
      return escapeHtml(node.value);
    case "heading":
      return `<h3 style="color:#123f35;font-size:15px;margin:16px 0 6px">${children()}</h3>`;
    case "paragraph":
      return `<p style="line-height:1.65;margin:8px 0">${children()}</p>`;
    case "strong":
      return `<strong>${children()}</strong>`;
    case "emphasis":
      return `<em>${children()}</em>`;
    case "delete":
      return `<del>${children()}</del>`;
    case "inlineCode":
      return `<code>${escapeHtml(node.value)}</code>`;
    case "code":
      return `<pre style="white-space:pre-wrap"><code>${escapeHtml(node.value)}</code></pre>`;
    case "break":
      return "<br>";
    case "thematicBreak":
      return "<hr>";
    case "blockquote":
      return `<blockquote style="margin:8px 0;padding-left:18px;border-left:3px solid #dfe5e2">${children()}</blockquote>`;
    case "list": {
      const tag = node.ordered ? "ol" : "ul";
      const start = node.ordered && node.start !== null && node.start !== undefined ? ` start="${node.start}"` : "";
      return `<${tag}${start} style="margin:8px 0;padding-left:18px">${children()}</${tag}>`;
    }
    case "listItem":
      return `<li style="margin:4px 0">${node.children.map((child) =>
        child.type === "paragraph" ? child.children.map(marketPulseNodeHtml).join("") : marketPulseNodeHtml(child)).join("")}</li>`;
    case "link":
      return /^https?:\/\//i.test(node.url)
        ? `<a href="${escapeHtml(node.url)}" style="color:#123f35;text-decoration:underline">${children()}</a>`
        : children();
    case "image":
      return /^https?:\/\//i.test(node.url)
        ? `<img src="${escapeHtml(node.url)}" alt="${escapeHtml(node.alt ?? "")}" width="18" height="18" style="width:18px;height:18px;vertical-align:-3px;border:0;margin-right:4px" />`
        : escapeHtml(node.alt ?? "");
    case "table": {
      const rowHtml = (row: (typeof node.children)[number], header: boolean) => {
        const tag = header ? "th" : "td";
        const cells = Array.from({ length: node.align?.length ?? row.children.length }, (_, index) => {
          const cell = row.children[index];
          const alignment = node.align?.[index] ?? "left";
          const style = `border:1px solid #dfe5e2;padding:8px 10px;text-align:${alignment};${header ? "background:#f7f5ef;color:#123f35" : "vertical-align:top"}`;
          return `<${tag}${header ? ' scope="col"' : ""} style="${style}">${cell ? cell.children.map(marketPulseNodeHtml).join("") : ""}</${tag}>`;
        }).join("");
        return `<tr>${cells}</tr>`;
      };
      const [header, ...rows] = node.children;
      return `<table style="border-collapse:collapse;width:100%;margin:12px 0"><thead>${header ? rowHtml(header, true) : ""}</thead><tbody>${rows.map((row) => rowHtml(row, false)).join("")}</tbody></table>`;
    }
    case "definition":
      return "";
    default:
      return escapeHtml(toString(node));
  }
}

function marketPulseHtml(markdown: string | undefined, fallback: string): string {
  return marketPulseNodeHtml(marketPulseParser.parse(marketPulseMarkdown(markdown, fallback)));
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
