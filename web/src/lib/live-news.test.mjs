import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const stateKey = Symbol.for("macrometals.test.live-news");
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/supabase/server") {
      const source = `export const createSupabaseServerClient = options => {
        const state = globalThis[Symbol.for('macrometals.test.live-news')];
        state.options = options;
        return state.client;
      };`;
      return nextResolve(`data:text/javascript,${encodeURIComponent(source)}`, context);
    }
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { getLiveNews } = await import("./live-news.ts");
hooks.deregister();

function clientFor(result) {
  return {
    from() {
      return {
        select() { return this; },
        contains() { return this; },
        order() { return this; },
        async limit() { return result; },
      };
    },
  };
}

test("distinguishes empty news from a failed database read", async () => {
  const previous = globalThis[stateKey];
  const originalError = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args);
  try {
    globalThis[stateKey] = { client: clientFor({ data: [], error: null, status: 200 }) };
    assert.deepEqual(await getLiveNews("home"), { status: "available", items: [] });
    assert.deepEqual(globalThis[stateKey].options, { dbTimeoutMs: 6000 });
    const row = {
      id: "1", title: "Headline", content_markdown: "Text", title_tr: null, content_markdown_tr: null,
      surfaces: ["home"], sort_order: 0, created_at: "2026-01-01", updated_at: "2026-01-02",
    };
    globalThis[stateKey].client = clientFor({ data: [row], error: null, status: 200 });
    assert.deepEqual(await getLiveNews("home"), { status: "available", items: [{
      id: "1", title: "Headline", contentMarkdown: "Text", titleTr: null, contentMarkdownTr: null,
      surfaces: ["home"], sortOrder: 0, createdAt: "2026-01-01", updatedAt: "2026-01-02",
    }] });
    globalThis[stateKey].client = clientFor({ data: null, error: { code: "", message: "TimeoutError: timeout" }, status: 0 });
    assert.deepEqual(await getLiveNews("home"), { status: "unavailable" });
    assert.equal(logs[0][1].surface, "home");
    assert.equal(logs[0][1].kind, "timeout");
    globalThis[stateKey].client = null;
    assert.deepEqual(await getLiveNews("home"), { status: "unavailable" });
    assert.equal(logs[1][1].kind, "not-configured");
  } finally {
    console.error = originalError;
    globalThis[stateKey] = previous;
  }
});
