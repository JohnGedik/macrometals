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

test("bullet lists render as heading-safe list items and stay separated in plain text", () => {
  const markdown = "Market outlook:\n- **Gold** rises\n- Silver follows\n  - Copper too";
  assert.equal(articleTitleText(markdown), "Market outlook: Gold rises Silver follows Copper too");
  const html = renderToStaticMarkup(createElement(ArticleTitle, { markdown }));
  assert.equal((html.match(/role="listitem"/g) ?? []).length, 3);
  assert.equal((html.match(/role="list"/g) ?? []).length, 2);
  assert.match(html, /<strong>Gold<\/strong> rises/);
  assert.doesNotMatch(html, /<ul|<li/);
});

test("numbered title lists preserve their starting number and plain-text spacing", () => {
  const markdown = "3. First\n4. Second";
  assert.equal(articleTitleText(markdown), "First Second");
  const html = renderToStaticMarkup(createElement(ArticleTitle, { markdown }));
  assert.match(html, /article-title-list-ordered/);
  assert.match(html, /counter-reset:list-item 2/);
  assert.equal((html.match(/role="listitem"/g) ?? []).length, 2);
});
