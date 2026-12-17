import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { NewsletterForm } from "@/components/newsletter-form";
import { getLocale } from "@/lib/locale";
import { messages } from "@/lib/i18n";
import { localePath } from "@/lib/seo";

export async function SiteFooter() {
  const locale = await getLocale();
  const t = messages[locale].footer;
  const path = (value: string) => localePath(value, locale);

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link className="footer-wordmark" href={path("/")}>Macro Metals Monitor<span>.</span></Link>
          <p>{t.tagline}</p>
        </div>
        <div className="footer-signup">
          <p className="eyebrow">{t.note}</p>
          <h2>{t.newsletterTitle}</h2>
          <NewsletterForm locale={locale} />
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <Link href={path("/")}>{t.latest} <ArrowUpRight size={14} /></Link>
          <Link href={path("/about")}>{t.about} <ArrowUpRight size={14} /></Link>
          <Link href={path("/profile")}>{t.profile} <ArrowUpRight size={14} /></Link>
          <a href="mailto:support@macrometals.io">{t.contact} <ArrowUpRight size={14} /></a>
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Macro Metals Monitor</span>
        <span>{t.disclaimer}</span>
      </div>
    </footer>
  );
}