import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function ArticleTitle({ markdown }: { markdown: string }) {
  return <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    allowedElements={["strong", "em", "del", "code", "br", "img", "ul", "ol", "li"]}
    unwrapDisallowed
    components={{
      img: ({ alt }) => <>{alt}</>,
      ul: ({ children }) => <span className="article-title-list" role="list">{children}</span>,
      ol: ({ children, start }) => <span className="article-title-list article-title-list-ordered" role="list" style={{ counterReset: `list-item ${(start ?? 1) - 1}` }}>{children}</span>,
      li: ({ children }) => <span className="article-title-list-item" role="listitem">{children}</span>,
    }}
  >{markdown}</ReactMarkdown>;
}
