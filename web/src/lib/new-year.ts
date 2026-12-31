// Midnight Eastern time on December 30 and January 5.
export const NEW_YEAR_START = Date.parse("2026-12-30T05:00:00Z");
export const NEW_YEAR_END = Date.parse("2027-01-05T05:00:00Z");

export function isTopSectionNewYearTitle(title: string): boolean {
  return ["Happy New Year 2027!", "Mutlu Yıllar 2027!", "¡Feliz Año Nuevo 2027!"].includes(title);
}

export function hideExpiredTopSectionGreeting(markdown: string, now: number): string {
  if (now < NEW_YEAR_END) return markdown;
  return markdown.replace(
    /(^|\r?\n)[ \t]*🎆[ \t]*\*\*([^\r\n*]+)\*\*[^\r\n]*/gu,
    (line, prefix: string, title: string) => isTopSectionNewYearTitle(title) ? prefix : line,
  );
}
