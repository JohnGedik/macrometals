export const commoditySlugs = ["gold", "silver", "copper", "oil", "usd"] as const;

const translatedSlugs: Record<string, string> = {
  "altın": "gold",
  "gümüş": "silver",
  "bakır": "copper",
  petrol: "oil",
  jeopolitik: "geopolitics",
  mevsimsellik: "seasonality",
  enflasyon: "inflation",
  borç: "debt",
  "abd-doları": "usd",
  "dólar-estadounidense": "usd",
  dolar: "dollar",
};

export function canonicalTopicSlug(topic: string) {
  const normalized = topic.trim().replace(/\s+/g, "-");
  const slug = normalized.toLowerCase();
  const turkishSlug = normalized.toLocaleLowerCase("tr-TR");
  return translatedSlugs[slug] ?? translatedSlugs[turkishSlug] ?? encodeURIComponent(slug);
}

export function topicPath(topic: string) {
  const slug = canonicalTopicSlug(topic);
  return commoditySlugs.some((commodity) => commodity === slug) ? `/${slug}` : `/tag/${slug}`;
}
