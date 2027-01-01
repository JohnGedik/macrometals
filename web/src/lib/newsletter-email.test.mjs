import assert from "node:assert/strict";
import test from "node:test";
import { load } from "cheerio";

import { renderNewsletterHtml, renderNewsletterText } from "./newsletter-email.ts";

const digest = {
  date: "2026-12-08",
  editorialNote: "Demand is improving, but coverage remains mixed.",
  marketPulseMarkdown: "# Market Pulse Today\n**Gold remains firm**\n- Watch yields\n- Watch the dollar",
  articles: [{
    slug: "gold-note",
    title: "Gold & patience",
    summary: "Why <real rates> still matter.",
  }],
  commodities: [{
    commodity: "gold",
    name: "Gold",
    score: 64,
    classification: "bullish",
    coverage: 85,
    positiveDrivers: ["Real rates"],
    negativeDrivers: ["Dollar"],
    executiveSummary: ["Price and returns", "Score assessment", "Contributing factors", "Weekly changes", "Overall outlook"],
  }],
};

test("newsletter renders plain text links and dashboard details", () => {
  const text = renderNewsletterText(
    digest,
    "https://example.com",
    "https://example.com/newsletter/unsubscribe?token=abc",
  );
  assert.match(text, /Gold: 64\/100 \(bullish, 85% coverage\)/);
  assert.match(text, /https:\/\/example\.com\/articles\/gold-note/);
  assert.match(text, /Unsubscribe: https:\/\/example\.com\/newsletter\/unsubscribe/);
  assert.match(text, /Pressure: Dollar\n\n• Price and returns\n• Score assessment\n• Contributing factors\n• Weekly changes\n• Overall outlook/);
  assert.doesNotMatch(text, /Executive summary:/);
  assert.equal((text.match(/Market Pulse Today/g) ?? []).length, 1);
  assert.match(text, /Gold remains firm/);
  assert.match(text, /Watch yields/);
});

test("newsletter HTML escapes user-controlled editorial and article copy", () => {
  const html = renderNewsletterHtml(
    { ...digest, editorialNote: "<script>alert(1)</script>", marketPulseMarkdown: "# Market Pulse Today\n<script>alert(1)</script>" },
    "https://example.com",
    "https://example.com/api/newsletter/unsubscribe?token=abc&source=email",
  );
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Gold &amp; patience/);
  assert.match(html, /Why &lt;real rates&gt; still matter\./);
  assert.match(html, /token=abc&amp;source=email/);
  assert.equal((html.match(/Market Pulse Today/g) ?? []).length, 1);
  assert.doesNotMatch(html, /Executive summary:/);
});

test("newsletter shows the withheld dashboard summary when a score is unavailable", () => {
  const unavailable = {
    ...digest,
    commodities: [{
      ...digest.commodities[0],
      score: null,
      positiveDrivers: [],
      negativeDrivers: [],
      executiveSummary: ["The score is withheld."],
    }],
  };
  const text = renderNewsletterText(unavailable, "https://example.com", "https://example.com/unsubscribe");
  const html = renderNewsletterHtml(unavailable, "https://example.com", "https://example.com/unsubscribe");
  assert.match(text, /Gold: unavailable\n\n• The score is withheld\./);
  assert.match(html, /<li style="margin:4px 0">The score is withheld\.<\/li>/);
});

test("newsletter keeps the supplied heading without adding a separate market pulse title", () => {
  for (const markdown of ["## Market Pulse Today\nGold holds firm.", "Market Pulse Today\n==================\nGold holds firm."]) {
    const pulseDigest = { ...digest, marketPulseMarkdown: markdown };
    const text = renderNewsletterText(pulseDigest, "https://example.com", "https://example.com/unsubscribe");
    const html = renderNewsletterHtml(pulseDigest, "https://example.com", "https://example.com/unsubscribe");
    assert.equal((text.match(/Market Pulse Today/g) ?? []).length, 1);
    assert.equal((html.match(/Market Pulse Today/g) ?? []).length, 1);
    assert.match(html, /<h3[^>]*>Market Pulse Today<\/h3>/);
  }
  const noHeading = { ...digest, marketPulseMarkdown: "Gold holds firm." };
  assert.doesNotMatch(renderNewsletterText(noHeading, "https://example.com", "https://example.com/unsubscribe"), /Market Pulse Today/i);
  assert.doesNotMatch(renderNewsletterHtml(noHeading, "https://example.com", "https://example.com/unsubscribe"), /Market Pulse Today/i);
});

test("each commodity summary follows its drivers without a title", () => {
  const multiple = {
    ...digest,
    commodities: [
      digest.commodities[0],
      { ...digest.commodities[0], name: "Silver", executiveSummary: ["Silver outlook"] },
    ],
  };
  const text = renderNewsletterText(multiple, "https://example.com", "https://example.com/unsubscribe");
  const html = renderNewsletterHtml(multiple, "https://example.com", "https://example.com/unsubscribe");
  assert.match(text, /Pressure: Dollar\n\n• Price and returns/);
  assert.match(text, /Pressure: Dollar\n\n• Silver outlook/);
  assert.doesNotMatch(html, /Executive summary:/);
  assert.equal((html.match(/<ul style="margin:16px 0 0;padding-left:18px">/g) ?? []).length, 2);
});

test("newsletter renders Markdown bullets, emoji images, and bold text", () => {
  const html = renderNewsletterHtml(
    {
      ...digest,
      marketPulseMarkdown: "# Market Pulse Today\n- ![🟡](https://fonts.gstatic.com/s/e/notoemoji/17.0/1f7e1/72.png) **Metals Diverge:** Gold holds firm.",
    },
    "https://example.com",
    "https://example.com/newsletter/unsubscribe?token=abc",
  );

  assert.match(html, /<img src="https:\/\/fonts\.gstatic\.com\/s\/e\/notoemoji\/17\.0\/1f7e1\/72\.png"/);
  assert.match(html, /<strong>Metals Diverge:<\/strong>/);
  assert.match(html, /<li[^>]*>.*Gold holds firm\.<\/li>/);
});

test("newsletter renders Markdown tables with email-safe styles and inline formatting", () => {
  const html = renderNewsletterHtml({
    ...digest,
    marketPulseMarkdown: [
      "## Daily note",
      "| Factor | Impact |",
      "| :--- | ---: |",
      "| **Gold** | +5.00 |",
      "| [M2](https://example.com/m2) | <script>alert(1)</script> |",
      "",
      "After the table.",
    ].join("\n"),
  }, "https://example.com", "https://example.com/unsubscribe");
  const page = load(html);
  const table = page("table").first();
  assert.equal(table.find("thead th").length, 2);
  assert.equal(table.find("tbody tr").length, 2);
  assert.equal(table.find("th").first().text(), "Factor");
  assert.match(table.attr("style"), /border-collapse:collapse/);
  assert.match(table.find("th").last().attr("style"), /text-align:right/);
  assert.match(table.find("td").first().attr("style"), /padding:/);
  assert.equal(table.find("strong").text(), "Gold");
  assert.equal(table.find("a").attr("href"), "https://example.com/m2");
  assert.equal(table.find("script").length, 0);
  assert.equal(table.find("td").last().text(), "<script>alert(1)</script>");
  assert.match(page("p").text(), /After the table\./);
});

test("newsletter supports tables without outer pipes and escaped pipes inside cells", () => {
  const html = renderNewsletterHtml({
    ...digest,
    marketPulseMarkdown: "Factor | Impact\n--- | ---\nGold \\| silver | *Mixed*",
  }, "https://example.com", "https://example.com/unsubscribe");
  const table = load(html)("table").first();
  assert.equal(table.find("th").length, 2);
  assert.equal(table.find("td").length, 2);
  assert.equal(table.find("td").first().text(), "Gold | silver");
  assert.equal(table.find("em").text(), "Mixed");
});

test("newsletter supports Turkish labels and localized article links", () => {
  const turkishDigest = {
    ...digest,
    commodities: [{
      ...digest.commodities[0],
      positiveDrivers: ["Real rates", "Dollar weakness"],
      negativeDrivers: ["Strong gold", "High yields"],
      executiveSummary: ["Piyasa fiyatı", "Makro puan", "Katkılar", "Haftalık değişim", "Genel görünüm"],
    }],
  };
  const text = renderNewsletterText(
    turkishDigest,
    "https://example.com",
    "https://example.com/tr/newsletter/unsubscribe?token=abc",
    "tr",
  );
  const html = renderNewsletterHtml(
    turkishDigest,
    "https://example.com",
    "https://example.com/tr/newsletter/unsubscribe?token=abc",
    "tr",
  );

  assert.match(text, /Makro pano/i);
  assert.match(text, /https:\/\/example\.com\/tr\/articles\/gold-note/);
  assert.match(text, /Abonelikten çık/);
  assert.match(html, /<html lang="tr">/);
  assert.match(html, />Pozitif:<\/strong>/);
  assert.match(text, /Baskı: Strong gold, High yields\n\n• Piyasa fiyatı\n• Makro puan\n• Katkılar\n• Haftalık değişim\n• Genel görünüm/);
  assert.doesNotMatch(text, /Yönetici özeti:/);
  assert.doesNotMatch(html, /Yönetici özeti:/);
  assert.match(html, /<li style="margin:4px 0">Genel görünüm<\/li>/);
});

test("newsletter supports Spanish labels and localized article links", () => {
  const text = renderNewsletterText(
    digest,
    "https://example.com",
    "https://example.com/es/newsletter/unsubscribe?token=abc",
    "es",
  );
  const html = renderNewsletterHtml(
    digest,
    "https://example.com",
    "https://example.com/es/newsletter/unsubscribe?token=abc",
    "es",
  );

  assert.match(text, /Nota diaria de Macro Metals/i);
  assert.match(text, /https:\/\/example\.com\/es\/articles\/gold-note/);
  assert.match(text, /Cancelar suscripción/);
  assert.match(html, /<html lang="es">/);
  assert.match(html, />Positivo:<\/strong>/);
  assert.doesNotMatch(text, /Resumen ejecutivo:/);
  assert.doesNotMatch(html, /Resumen ejecutivo:/);
});
