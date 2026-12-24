import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function ArticleTitle({ markdown }: { markdown: string }) {
  return <ReactMarkdown
    remarkPlugins={[remarkGfm]}
    allowedElements={["strong", "em", "del", "code", "br", "img"]}
    unwrapDisallowed
    components={{ img: ({ alt }) => <>{alt}</> }}
  >{markdown}</ReactMarkdown>;
}
