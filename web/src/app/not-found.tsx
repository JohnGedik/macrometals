import Link from "next/link";
import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  const locale = await getLocale();
  return (
    <section className="content-width listing-page empty-state">
      <span className="eyebrow">404</span>
      <h1>{locale === "tr" ? "Sayfa bulunamadı" : "Page not found"}</h1>
      <p>
        {locale === "tr"
          ? "Aradığınız sayfa taşınmış veya artık mevcut olmayabilir."
          : "The page you requested may have moved or no longer exists."}
      </p>
      <Link className="button-secondary" href={locale === "tr" ? "/tr" : "/"}>
        {locale === "tr" ? "Ana sayfaya dön" : "Return home"}
      </Link>
    </section>
  );
}
