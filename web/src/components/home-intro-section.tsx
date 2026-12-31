import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Locale } from "@/lib/i18n";
import { isTopSectionNewYearTitle } from "@/lib/new-year";
import { getSiteSection, getSiteSectionMarkdown } from "@/lib/site-section";
import { ExpiringTopSectionParagraph } from "@/components/new-year-greeting";

function ensureH1(markdown: string): string {
  const trimmed = markdown.trim();
  if (!trimmed) return "";
  const lines = trimmed.split(/\r?\n/);
  if (/^#{1,6}\s+\S/.test(lines[0]) && /^#\s+\S/.test(lines[0])) return trimmed;
  if (/^#{2,6}\s+\S/.test(lines[0])) return `# ${lines[0].replace(/^#{2,6}\s+/, "")}${lines.length > 1 ? `\n${lines.slice(1).join("\n")}` : ""}`;
  if (lines[1] && /^(-+|=+)\s*$/.test(lines[1])) return `# ${lines[0]}${lines.length > 2 ? `\n${lines.slice(2).join("\n")}` : ""}`;
  return `# ${lines[0]}${lines.length > 1 ? `\n${lines.slice(1).join("\n")}` : ""}`;
}

export async function HomeIntroSection({ locale, fallback, now }: { locale: Locale; fallback: string; now: number }) {
  const section = await getSiteSection("home-intro");
  const markdown = getSiteSectionMarkdown(section, locale, now);
  if (!markdown) return <h1 id="home-title">{fallback}</h1>;
  return <div className="home-intro-markdown">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children }) => <h1 id="home-title">{children}</h1>,
        h2: ({ children }) => <h2>{children}</h2>,
        h3: ({ children }) => <h3>{children}</h3>,
        p: ({ node, children }) => {
          const first = node?.children[0];
          const strong = node?.children[1];
          const title = strong?.type === "element" && strong.tagName === "strong" && strong.children.length === 1
            ? strong.children[0] : null;
          if (first?.type === "text" && first.value.trim() === "🎆" && title?.type === "text" && isTopSectionNewYearTitle(title.value)) {
            return <ExpiringTopSectionParagraph now={now}>{children}</ExpiringTopSectionParagraph>;
          }
          return <p>{children}</p>;
        },
      }}
    >{ensureH1(markdown)}</ReactMarkdown>
  </div>;
}
