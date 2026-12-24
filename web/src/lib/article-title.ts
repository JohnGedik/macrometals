import { toString } from "mdast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

const parser = unified().use(remarkParse).use(remarkGfm);

type TitleNode = { type: string; children?: TitleNode[] };

function titleNodeText(node: TitleNode): string {
  if (node.children) {
    const separator = ["root", "list", "listItem", "blockquote", "table", "tableRow"].includes(node.type) ? " " : "";
    return node.children.map(titleNodeText).join(separator);
  }
  return node.type === "break" ? " " : toString(node);
}

export function articleTitleText(markdown: string): string {
  return titleNodeText(parser.parse(markdown)).replace(/\s+/g, " ").trim();
}
