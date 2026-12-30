import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Locale } from "@/lib/i18n";
import { getSiteSection, getSiteSectionMarkdown } from "@/lib/site-section";

export async function HomeIntroSection({ locale, fallback }: { locale: Locale; fallback: string }) {
  const section = await getSiteSection("home-intro");
  const markdown = getSiteSectionMarkdown(section, locale);
  if (!markdown) return <h1 id="home-title">{fallback}</h1>;
  return <div className="home-intro-markdown" id="home-title">
    <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
  </div>;
}
