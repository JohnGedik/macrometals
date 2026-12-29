import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mock, test } from "node:test";
import sharp from "sharp";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(pathToFileURL(resolve(src, `${specifier.slice(2)}.ts`)).href, context);
    if (specifier === "next/navigation") return nextResolve("next/navigation.js", context);
    return nextResolve(specifier, context);
  },
});

let client;
mock.module("@/lib/supabase/server", { namedExports: { createSupabaseServerClient: async () => client } });
mock.module("@/lib/ensure-profile", { namedExports: { ensureProfile: async () => true } });
mock.module("next/navigation", { namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } } });
const { saveProfileAction } = await import("./actions.ts");

test("profile uploads resized WebP with a long cache lifetime and a unique path", async () => {
  let uploaded;
  let profile;
  client = {
    auth: { getUser: async () => ({ data: { user: { id: "user-id" } } }) },
    storage: { from: () => ({
      upload: async (path, data, options) => { uploaded = { path, data, options }; return { error: null }; },
      getPublicUrl: (path) => ({ data: { publicUrl: `https://example.test/${path}` } }),
    }) },
    from: () => ({
      update(values) { profile = values; return this; },
      eq() { return this; },
      select() { return this; },
      async maybeSingle() { return { data: { id: "user-id" }, error: null }; },
    }),
  };
  const input = await sharp({ create: { width: 1200, height: 600, channels: 3, background: "#80aacc" } }).png().toBuffer();
  const form = new FormData();
  form.set("display_name", "Reader");
  form.set("avatar", new File([input], "avatar.png", { type: "image/png" }));
  await assert.rejects(() => saveProfileAction(form), /REDIRECT:\/$/);
  assert.match(uploaded.path, /^user-id\/[0-9a-f-]+\.webp$/);
  assert.deepEqual(uploaded.options, { contentType: "image/webp", cacheControl: "31536000" });
  const image = await sharp(uploaded.data).metadata();
  assert.equal(image.format, "webp");
  assert.equal(image.width, 512);
  assert.equal(profile.avatar_url, `https://example.test/${uploaded.path}`);
});
