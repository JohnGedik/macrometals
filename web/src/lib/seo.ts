import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n";

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL
    ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");

  return configured.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return new URL(path, `${getSiteUrl()}/`).toString();
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

export function localePath(path: string, locale: Locale): string {
  const normalized = path === "/" ? "/" : `/${path.replace(/^\/+/, "")}`;
  return locale === "en" ? normalized : normalized === "/" ? `/${locale}` : `/${locale}${normalized}`;
}

export function alternateLanguages(path: string) {
  return {
    en: path,
    tr: localePath(path, "tr"),
    es: localePath(path, "es"),
    "x-default": path,
  } satisfies NonNullable<Metadata["alternates"]>["languages"];
}

export function localizedAlternates(path: string, locale: Locale): Metadata["alternates"] {
  return {
    canonical: localePath(path, locale),
    languages: alternateLanguages(path),
  };
}

export function compactMetadataText(value: string, limit: number): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  const shortened = normalized.slice(0, limit + 1);
  const sentenceEnd = Math.max(shortened.lastIndexOf(". "), shortened.lastIndexOf("! "), shortened.lastIndexOf("? "));
  if (sentenceEnd >= limit * 0.55) return shortened.slice(0, sentenceEnd + 1).trim();
  const wordEnd = shortened.lastIndexOf(" ");
  return `${shortened.slice(0, wordEnd > 0 ? wordEnd : limit).trim()}…`;
}
