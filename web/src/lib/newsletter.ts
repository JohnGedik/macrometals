import "server-only";

import { createAdminClient } from "@supabase/server/core";
import { getArticles } from "@/lib/articles";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import { renderNewsletterHtml, renderNewsletterText, type NewsletterDigest } from "@/lib/newsletter-email";
import type { Locale } from "@/lib/i18n";
import { getSiteUrl, localePath } from "@/lib/seo";
import { getSiteSection, getSiteSectionMarkdown } from "@/lib/site-section";
import { getCommodityHeaderData } from "@/lib/indicators";
import type { CommodityConfiguration } from "@/lib/commodity-score";
import { buildCommodityExecutiveSummary } from "@/lib/macro-summary";

const commodities = ["gold", "silver", "copper", "oil"] as const;
const resendBatchSize = 100;
const newsletterTemplateVersion = "20261230-markdown-pulse-v2";

type Subscriber = {
  email: string;
  preferred_language: Locale;
  unsubscribe_token: string;
};

export function parseTestRecipients(value: string | undefined): Subscriber[] {
  return (value ?? "")
    .split(/[,;\n]/)
    .map((entry) => entry.trim())
    .map((entry) => {
      const match = entry.match(/^([^:=|]+(?:@[^:=|]+)?)(?:[:=|](en|tr|es))?$/i);
      if (!match) return null;
      const email = match[1].trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
      const preferredLanguage = (match[2]?.toLowerCase() ?? "en") as Locale;
      return {
        email,
        preferred_language: preferredLanguage,
        unsubscribe_token: "00000000-0000-4000-8000-000000000000",
      };
    })
    .filter((subscriber): subscriber is Subscriber => subscriber !== null)
    .filter((subscriber, index, subscribers) =>
      subscribers.findIndex((candidate) =>
        candidate.email === subscriber.email
        && candidate.preferred_language === subscriber.preferred_language
      ) === index
    );
}

function normalizeSubscriberLocale(value: unknown): Locale {
  return value === "tr" || value === "es" ? value : "en";
}

export type NewsletterDeliveryStatus = {
  mode: "test" | "live";
  configured: {
    resendApiKey: boolean;
    fromEmail: boolean;
    cronSecret: boolean;
    testRecipient: boolean;
  };
  activeSubscribers: number;
  testRecipientConfigured: boolean;
};

export async function getNewsletterDeliveryStatus(): Promise<NewsletterDeliveryStatus> {
  const mode = process.env.NEWSLETTER_DELIVERY_MODE === "live" ? "live" : "test";
  let activeSubscribers = 0;
  if (mode === "live") {
    const { data, error } = await createAdminClient()
      .from("newsletter_subscribers")
      .select("preferred_language")
      .is("unsubscribed_at", null);
    if (!error) activeSubscribers = data?.length ?? 0;
  }
  return {
    mode,
    configured: {
      resendApiKey: Boolean(process.env.RESEND_API_KEY?.trim()),
      fromEmail: Boolean(process.env.NEWSLETTER_FROM_EMAIL?.trim()),
      cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
      testRecipient: Boolean(process.env.NEWSLETTER_TEST_RECIPIENT?.trim()),
    },
    activeSubscribers,
    testRecipientConfigured: Boolean(process.env.NEWSLETTER_TEST_RECIPIENT?.trim()),
  };
}

export async function buildNewsletterDigest(
  date = new Date().toISOString().slice(0, 10),
  locale: Locale = "en",
  getHeader: (config: CommodityConfiguration) => ReturnType<typeof getCommodityHeaderData> = getCommodityHeaderData,
): Promise<NewsletterDigest> {
  const [articles, section, ...models] = await Promise.all([
    getArticles(locale).then((items) => items.slice(0, 3)),
    getSiteSection("home-intro"),
    ...commodities.map((commodity) => getCachedCommodityModel(commodity, locale)),
  ]);
  const commodityRows = await Promise.all(models.map(async (model) => {
    const header = model.summary.score === null ? null : await getHeader(model.config);
    const executive = buildCommodityExecutiveSummary(model, header, locale);
    return {
      commodity: model.config.commodity,
      name: model.config.name[locale],
      score: model.summary.score,
      classification: model.summary.classification,
      coverage: model.summary.coverage,
      positiveDrivers: model.summary.positiveDrivers.map((driver) => driver.name),
      negativeDrivers: model.summary.negativeDrivers.map((driver) => driver.name),
      executiveSummary: executive.kind === "withheld"
        ? [executive.message] : [executive.lead, ...executive.details, executive.result.summary],
    };
  }));
  const available = commodityRows.filter((commodity) => commodity.score !== null);
  const leaders = available
      .toSorted((left, right) => Math.abs(right.score! - 50) - Math.abs(left.score! - 50))
      .slice(0, 2)
      .map((commodity) => `${commodity.name.toLocaleLowerCase(locale)} ${commodity.score}/100`);
  const generatedNote = available.length
    ? locale === "tr"
      ? `Bugünkü panoya ${leaders.join(" ve ")} yön veriyor. Puanlar yalnızca uygun ve yeterince güncel kaynak verileri yansıtır; mevcut olmayan girdiler örneklerle değiştirilmez.`
      : `Today's dashboard is led by ${leaders.join(" and ")}. Scores reflect only eligible, sufficiently fresh source data; unavailable inputs are not replaced with samples.`
    : locale === "tr"
      ? "Makro panolar şu anda yayımlanabilir bir puan için yeterli, uygun ve güncel girdiye sahip değil."
      : "The macro dashboards do not currently have enough eligible, sufficiently fresh inputs for a publishable score.";
  const editorialNote = locale === "tr"
    ? process.env.NEWSLETTER_EDITORIAL_NOTE_TR?.trim()
    : locale === "es"
      ? process.env.NEWSLETTER_EDITORIAL_NOTE_ES?.trim()
      : process.env.NEWSLETTER_EDITORIAL_NOTE?.trim();
  const spanishGeneratedNote = locale === "es"
    ? available.length
      ? `El panel de hoy está liderado por ${leaders.join(" y ")}. Las puntuaciones reflejan únicamente datos elegibles y suficientemente recientes; los datos no disponibles no se sustituyen con muestras.`
      : "Los paneles macro no tienen actualmente suficientes datos elegibles y suficientemente recientes para una puntuación publicada."
    : "";

  return {
    date,
    editorialNote: editorialNote || (spanishGeneratedNote || generatedNote),
    marketPulseMarkdown: getSiteSectionMarkdown(section, locale),
    articles: articles.map(({ slug, title, summary }) => ({ slug, title, summary })),
    commodities: commodityRows,
  };
}

async function sendBatch(messages: unknown[], idempotencyKey: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  const response = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(messages),
  });
  if (!response.ok) {
    throw new Error(`Resend rejected newsletter batch (${response.status}): ${await response.text()}`);
  }
}

export async function sendDailyNewsletter(date = new Date().toISOString().slice(0, 10)) {
  const from = process.env.NEWSLETTER_FROM_EMAIL;
  if (!from) throw new Error("NEWSLETTER_FROM_EMAIL is not configured");
  const testMode = process.env.NEWSLETTER_DELIVERY_MODE === "test";
  const testRecipients = parseTestRecipients(process.env.NEWSLETTER_TEST_RECIPIENT);
  if (testMode && !testRecipients.length) throw new Error("NEWSLETTER_TEST_RECIPIENT is required in test mode");

  let subscribers: Subscriber[];
  if (testMode) {
    subscribers = testRecipients;
  } else {
    const { data, error } = await createAdminClient()
      .from("newsletter_subscribers")
      .select("email, preferred_language, unsubscribe_token")
      .is("unsubscribed_at", null)
      .order("created_at", { ascending: true })
      .returns<Subscriber[]>();
    if (error) throw new Error(`Could not load newsletter subscribers: ${error.code}`);
    subscribers = (data ?? []).map((subscriber) => ({
      ...subscriber,
      preferred_language: normalizeSubscriberLocale(subscriber.preferred_language),
    }));
  }
  if (!subscribers.length) return { subscribers: 0, batches: 0 };

  const locales = [...new Set(subscribers.map((subscriber) => subscriber.preferred_language))];
  const headers = new Map<string, ReturnType<typeof getCommodityHeaderData>>();
  const getHeader = (config: CommodityConfiguration) => {
    let header = headers.get(config.commodity);
    if (!header) {
      header = getCommodityHeaderData(config);
      headers.set(config.commodity, header);
    }
    return header;
  };
  const digests = new Map(await Promise.all(
    locales.map(async (locale) => [locale, await buildNewsletterDigest(date, locale, getHeader)] as const),
  ));
  const siteUrl = getSiteUrl();
  for (let offset = 0; offset < subscribers.length; offset += resendBatchSize) {
    const batch = subscribers.slice(offset, offset + resendBatchSize);
    const batchLocales = [...new Set(batch.map((subscriber) => subscriber.preferred_language))].join("-");
    const messages = batch.map((subscriber) => {
      const localizedUnsubscribeUrl = `${siteUrl}${localePath("/newsletter/unsubscribe", subscriber.preferred_language)}?token=${encodeURIComponent(subscriber.unsubscribe_token)}`;
      const oneClickUrl = `${siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribe_token)}`;
      const digest = digests.get(subscriber.preferred_language)!;
      return {
        from,
        to: [subscriber.email],
        subject: `${testMode ? "[TEST] " : ""}${subscriber.preferred_language === "tr"
          ? "Macro Metals günlük notu"
          : subscriber.preferred_language === "es"
            ? "Nota diaria de Macro Metals"
            : "Macro Metals daily note"} — ${date}`,
        html: renderNewsletterHtml(digest, siteUrl, localizedUnsubscribeUrl, subscriber.preferred_language),
        text: renderNewsletterText(digest, siteUrl, localizedUnsubscribeUrl, subscriber.preferred_language),
        headers: {
          "List-Unsubscribe": `<${oneClickUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      };
    });
    await sendBatch(
      messages,
      `macro-metals-newsletter-${newsletterTemplateVersion}-${testMode ? `test-executive-summary-v1-${batchLocales}-` : ""}${date}-${offset / resendBatchSize}`,
    );
  }
  return {
    subscribers: subscribers.length,
    batches: Math.ceil(subscribers.length / resendBatchSize),
    mode: testMode ? "test" : "live",
  };
}

export async function unsubscribeNewsletterToken(token: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return false;
  }
  const { data, error } = await createAdminClient()
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("unsubscribe_token", token)
    .is("unsubscribed_at", null)
    .select("email")
    .maybeSingle();
  if (error) throw new Error(`Could not unsubscribe newsletter address: ${error.code}`);
  return Boolean(data);
}
