import { toString } from "mdast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

const parser = unified().use(remarkParse).use(remarkGfm);

export function articleTitleText(markdown: string): string {
  return parser.parse(markdown).children.map((node) => toString(node)).join(" ").replace(/\s+/g, " ").trim();
}
