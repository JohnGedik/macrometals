"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Locale } from "@/lib/i18n";

function UkFlag() {
  return (
    <svg className="language-flag" viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" strokeWidth="3.5" />
      <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="13" />
      <path d="M30 0v40M0 20h60" stroke="#c8102e" strokeWidth="8" />
    </svg>
  );
}

function TrFlag() {
  return (
    <svg className="language-flag" viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#e30a17" />
      <circle cx="25" cy="20" r="12" fill="#fff" />
      <circle cx="28.5" cy="20" r="9.5" fill="#e30a17" />
      <path d="m38 20 3.1 2.2-1.2-3.6 3.1-2.2h-3.8L38 12.8l-1.2 3.6H33l3.1 2.2-1.2 3.6Z" fill="#fff" />
    </svg>
  );
}

export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = pathname.replace(/^\/(?:en|tr)(?=\/|$)/, "") || "/";
  const query = searchParams.toString();

  function languageHref(language: Locale) {
    const path = basePath === "/" ? `/${language}` : `/${language}${basePath}`;
    return query ? `${path}?${query}` : path;
  }

  return (
    <nav className="language-switch" aria-label={label}>
      <Link
        className={locale === "en" ? "active" : ""}
        href={languageHref("en")}
        aria-label="English"
        title="English"
        aria-current={locale === "en" ? "page" : undefined}
      >
        <UkFlag />
      </Link>
      <Link
        className={locale === "tr" ? "active" : ""}
        href={languageHref("tr")}
        aria-label="Türkçe"
        title="Türkçe"
        aria-current={locale === "tr" ? "page" : undefined}
      >
        <TrFlag />
      </Link>
    </nav>
  );
}
