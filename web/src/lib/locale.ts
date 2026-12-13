import { cookies, headers } from "next/headers";
import type { Locale } from "@/lib/i18n";
import { localeFromAcceptLanguage } from "@/lib/locale-preference";

export async function getLocale(): Promise<Locale> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const routeLocale = requestHeaders.get("x-site-locale");
  const value = cookieStore.get("site-locale")?.value;

  if (routeLocale === "tr" || routeLocale === "en" || routeLocale === "es") return routeLocale;
  if (value === "tr" || value === "en" || value === "es") return value;
  return localeFromAcceptLanguage(requestHeaders.get("accept-language"));
}