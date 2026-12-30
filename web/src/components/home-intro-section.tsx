import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Locale } from "@/lib/i18n";
import { getSiteSection, getSiteSectionMarkdown } from "@/lib/site-section";

function ensureH1(markdown: string): string {
  const trimmed = markdown.trim();
  if (!trimmed) return "";
  const lines = trimmed.split(/\r?\n/);
  if (/^#{1,6}\s+\S/.test(lines[0]) && /^#\s+\S/.test(lines[0])) return trimmed;
  if (/^#{2,6}\s+\S/.test(lines[0])) return `# ${lines[0].replace(/^#{2,6}\s+/, "")}${lines.length > 1 ? `\n${lines.slice(1).join("\n")}` : ""}`;
  if (lines[1] && /^(-+|=+)\s*$/.test(lines[1])) return `# ${lines[0]}${lines.length > 2 ? `\n${lines.slice(2).join("\n")}` : ""}`;
  return `# ${lines[0]}${lines.length > 1 ? `\n${lines.slice(1).join("\n")}` : ""}`;
}

export async function HomeIntroSection({ locale, fallback }: { locale: Locale; fallback: string }) {
  const section = await getSiteSection("home-intro");
  const markdown = getSiteSectionMarkdown(section, locale);
  if (!markdown) return <h1 id="home-title">{fallback}</h1>;
  return <div className="home-intro-markdown">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children }) => <h1 id="home-title">{children}</h1>,
        h2: ({ children }) => <h2>{children}</h2>,
        h3: ({ children }) => <h3>{children}</h3>,
        p: ({ children }) => <p>{children}</p>,
      }}
    >{ensureH1(markdown)}</ReactMarkdown>
  </div>;
}
