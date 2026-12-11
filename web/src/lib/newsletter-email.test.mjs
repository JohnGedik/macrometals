import assert from "node:assert/strict";
import test from "node:test";

import { renderNewsletterHtml, renderNewsletterText } from "./newsletter-email.ts";

const digest = {
  date: "2026-12-08",
  editorialNote: "Demand is improving, but coverage remains mixed.",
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
});

test("newsletter HTML escapes user-controlled editorial and article copy", () => {
  const html = renderNewsletterHtml(
    { ...digest, editorialNote: "<script>alert(1)</script>" },
    "https://example.com",
    "https://example.com/api/newsletter/unsubscribe?token=abc&source=email",
  );
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Gold &amp; patience/);
  assert.match(html, /Why &lt;real rates&gt; still matter\./);
  assert.match(html, /token=abc&amp;source=email/);
});

test("newsletter supports Turkish labels and localized article links", () => {
  const text = renderNewsletterText(
    digest,
    "https://example.com",
    "https://example.com/tr/newsletter/unsubscribe?token=abc",
    "tr",
  );
  const html = renderNewsletterHtml(
    digest,
    "https://example.com",
    "https://example.com/tr/newsletter/unsubscribe?token=abc",
    "tr",
  );

  assert.match(text, /Makro pano/i);
  assert.match(text, /https:\/\/example\.com\/tr\/articles\/gold-note/);
  assert.match(text, /Abonelikten çık/);
  assert.match(html, /<html lang="tr">/);
  assert.match(html, />Pozitif:<\/strong>/);
});
