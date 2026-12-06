export const commoditySlugs = ["gold", "silver", "copper", "oil"] as const;

export function topicPath(topic: string) {
  const slug = topic.toLowerCase();
  return commoditySlugs.some((commodity) => commodity === slug) ? `/${slug}` : `/tag/${slug}`;
}
