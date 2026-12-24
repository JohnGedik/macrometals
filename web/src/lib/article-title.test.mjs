import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { articleTitleText } from "./article-title.ts";

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const result = nextLoad(url, { ...context, format: "module" });
    return {
      format: "module",
      shortCircuit: true,
      source: ts.transpileModule(String(result.source), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});

const { ArticleTitle } = await import("../components/article-title.tsx");

test("title formatting renders inline while metadata and link labels stay plain", () => {
  const markdown = "**Gold** and *real rates*: [the outlook](https://example.com) &amp; `data`";
  assert.equal(articleTitleText(markdown), "Gold and real rates: the outlook & data");
  const html = renderToStaticMarkup(createElement(ArticleTitle, { markdown }));
  assert.match(html, /<strong>Gold<\/strong>/);
  assert.match(html, /<em>real rates<\/em>/);
  assert.match(html, /the outlook &amp; <code>data<\/code>/);
  assert.doesNotMatch(html, /<a|<p|https:\/\/example\.com/);
});

test("title text preserves image descriptions, escapes and paragraph boundaries", () => {
  const markdown = "A \\*literal\\* ![chart](https://example.com/chart.png)\n\nNext paragraph";
  assert.equal(articleTitleText(markdown), "A *literal* chart Next paragraph");
  const html = renderToStaticMarkup(createElement(ArticleTitle, { markdown }));
  assert.match(html, /A \*literal\* chart/);
  assert.doesNotMatch(html, /<img|<p/);
});
