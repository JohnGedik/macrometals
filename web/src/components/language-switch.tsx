"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { Locale } from "@/lib/i18n";

export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = pathname.replace(/^\/(?:en|tr|es)(?=\/|$)/, "") || "/";
  const query = searchParams.toString();

  function languageHref(language: Locale) {
    const path = basePath === "/" ? `/${language}` : `/${language}${basePath}`;
    return query ? `${path}?${query}` : path;
  }

  return (
    <nav className="language-switch" aria-label={label}>
      <a
        className={locale === "en" ? "active" : ""}
        href={languageHref("en")}
        aria-label="English"
        title="English"
        aria-current={locale === "en" ? "page" : undefined}
      >
        EN
      </a>
      <a
        className={locale === "tr" ? "active" : ""}
        href={languageHref("tr")}
        aria-label="Türkçe"
        title="Türkçe"
        aria-current={locale === "tr" ? "page" : undefined}
      >
        TR
      </a>
      <a
        className={locale === "es" ? "active" : ""}
        href={languageHref("es")}
        aria-label="Español"
        title="Español"
        aria-current={locale === "es" ? "page" : undefined}
      >
        ES
      </a>
    </nav>
  );
}
