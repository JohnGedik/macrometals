import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const key = Symbol.for("macrometals.test.header-session");
const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
globalThis[key] = { React };
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/link") return nextResolve(stub(`export default function Link({children, href}) { return globalThis[Symbol.for("macrometals.test.header-session")].React.createElement("a", {href}, children) }`), context);
    if (specifier === "next/image") return nextResolve(stub("export default function Image() { return null }"), context);
    if (specifier === "next/headers") return nextResolve(stub(`export const cookies = async () => ({ getAll: () => globalThis[Symbol.for("macrometals.test.header-session")].cookies })`), context);
    if (specifier === "@/lib/supabase/server") return nextResolve(stub(`export const createSupabaseServerClient = async () => globalThis[Symbol.for("macrometals.test.header-session")].client`), context);
    if (specifier === "@/lib/locale") return nextResolve(stub('export const getLocale = async () => "en"'), context);
    if (specifier === "@/app/auth/actions") return nextResolve(stub("export async function signOut() {}"), context);
    if (specifier === "@/components/language-switch") return nextResolve(stub("export function LanguageSwitch() { return null }"), context);
    if (specifier === "@/components/header-dropdown") return nextResolve(stub("export function HeaderDropdown({children}) { return children }"), context);
    if (specifier.startsWith("@/")) return nextResolve(pathToFileURL(resolve(src, `${specifier.slice(2)}.ts`)).href, context);
    return nextResolve(specifier, context);
  },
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

const { SiteHeader } = await import("./site-header.tsx");
const { ADMIN_EMAIL } = await import("../lib/admin.ts");

test("header uses verified claims only for signed-in navigation", async () => {
  let calls = 0;
  const fixture = globalThis[key];
  fixture.cookies = [{ name: "sb-test-auth-token" }];
  fixture.client = { auth: {
    getClaims: async () => { calls += 1; return { data: { claims: { sub: "user", email: ADMIN_EMAIL } }, error: null }; },
    getUser: () => { throw new Error("Header should not fetch a user"); },
  } };
  const html = renderToStaticMarkup(await SiteHeader());
  assert.equal(calls, 1);
  assert.match(html, /href="\/profile"/);
  assert.match(html, /href="\/admin"/);

  fixture.cookies = [];
  const anonymous = renderToStaticMarkup(await SiteHeader());
  assert.equal(calls, 1);
  assert.match(anonymous, /href="\/login"/);
  assert.doesNotMatch(anonymous, /href="\/admin"/);
});

test("invalid claims never show signed-in or admin navigation", async () => {
  const fixture = globalThis[key];
  fixture.cookies = [{ name: "sb-test-auth-token" }];
  fixture.client = { auth: { getClaims: async () => ({ data: null, error: { name: "AuthSessionMissingError" } }) } };
  const html = renderToStaticMarkup(await SiteHeader());
  assert.match(html, /href="\/login"/);
  assert.doesNotMatch(html, /href="\/admin"/);
});
