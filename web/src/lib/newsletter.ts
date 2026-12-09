import "server-only";

import { createAdminClient } from "@supabase/server/core";
import { getArticles } from "@/lib/articles";
import { getCachedCommodityModel } from "@/lib/commodity-model-cache";
import { renderNewsletterHtml, renderNewsletterText, type NewsletterDigest } from "@/lib/newsletter-email";
import { getSiteUrl } from "@/lib/seo";

const commodities = ["gold", "silver", "copper", "oil"] as const;
const resendBatchSize = 100;

type Subscriber = {
  email: string;
  unsubscribe_token: string;
};

export async function buildNewsletterDigest(date = new Date().toISOString().slice(0, 10)): Promise<NewsletterDigest> {
  const [articles, ...models] = await Promise.all([
    getArticles("en").then((items) => items.slice(0, 3)),
    ...commodities.map((commodity) => getCachedCommodityModel(commodity, "en")),
  ]);
  const commodityRows = models.map((model) => ({
    commodity: model.config.commodity,
    name: model.config.name.en,
    score: model.summary.score,
    classification: model.summary.classification,
    coverage: model.summary.coverage,
    positiveDrivers: model.summary.positiveDrivers.map((driver) => driver.name),
    negativeDrivers: model.summary.negativeDrivers.map((driver) => driver.name),
  }));
  const available = commodityRows.filter((commodity) => commodity.score !== null);
  const generatedNote = available.length
    ? `Today's dashboard is led by ${available
      .toSorted((left, right) => Math.abs(right.score! - 50) - Math.abs(left.score! - 50))
      .slice(0, 2)
      .map((commodity) => `${commodity.name.toLowerCase()} at ${commodity.score}/100`)
      .join(" and ")}. Scores reflect only eligible, sufficiently fresh source data; unavailable inputs are not replaced with samples.`
    : "The macro dashboards do not currently have enough eligible, sufficiently fresh inputs for a publishable score.";

  return {
    date,
    editorialNote: process.env.NEWSLETTER_EDITORIAL_NOTE?.trim() || generatedNote,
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
  const testRecipient = process.env.NEWSLETTER_TEST_RECIPIENT?.trim().toLowerCase();
  if (testMode && !testRecipient) throw new Error("NEWSLETTER_TEST_RECIPIENT is required in test mode");

  let subscribers: Subscriber[];
  if (testMode) {
    subscribers = [{
      email: testRecipient!,
      unsubscribe_token: "00000000-0000-4000-8000-000000000000",
    }];
  } else {
    const { data, error } = await createAdminClient()
      .from("newsletter_subscribers")
      .select("email, unsubscribe_token")
      .is("unsubscribed_at", null)
      .order("created_at", { ascending: true })
      .returns<Subscriber[]>();
    if (error) throw new Error(`Could not load newsletter subscribers: ${error.code}`);
    subscribers = data ?? [];
  }
  if (!subscribers.length) return { subscribers: 0, batches: 0 };

  const digest = await buildNewsletterDigest(date);
  const siteUrl = getSiteUrl();
  for (let offset = 0; offset < subscribers.length; offset += resendBatchSize) {
    const batch = subscribers.slice(offset, offset + resendBatchSize);
    const messages = batch.map((subscriber) => {
      const unsubscribeUrl = `${siteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribe_token)}`;
      const oneClickUrl = `${siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribe_token)}`;
      return {
        from,
        to: [subscriber.email],
        subject: `${testMode ? "[TEST] " : ""}Macro Metals daily note — ${date}`,
        html: renderNewsletterHtml(digest, siteUrl, unsubscribeUrl),
        text: renderNewsletterText(digest, siteUrl, unsubscribeUrl),
        headers: {
          "List-Unsubscribe": `<${oneClickUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      };
    });
    await sendBatch(messages, `macro-metals-newsletter-${testMode ? "test-" : ""}${date}-${offset / resendBatchSize}`);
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
