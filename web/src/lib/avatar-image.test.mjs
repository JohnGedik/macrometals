import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import sharp from "sharp";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), "..", `${specifier.slice(2)}.ts`)).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { optimizeAvatar } = await import("./avatar-image.ts");

test("avatars are converted to bounded WebP images without upscaling", async () => {
  const input = await sharp({ create: { width: 1200, height: 600, channels: 3, background: "#80aacc" } }).png().toBuffer();
  const output = await optimizeAvatar(input);
  const metadata = await sharp(output).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 256);
  assert.ok(output.length < input.length);

  const small = await sharp({ create: { width: 80, height: 40, channels: 4, background: "#00000000" } }).png().toBuffer();
  const smallMetadata = await sharp(await optimizeAvatar(small)).metadata();
  assert.equal(smallMetadata.width, 80);
  assert.equal(smallMetadata.height, 40);
  assert.equal(smallMetadata.hasAlpha, true);
});

test("invalid and unsupported image data are rejected", async () => {
  await assert.rejects(() => optimizeAvatar(Buffer.from("not an image")));
  const gif = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#ffffff" } }).gif().toBuffer();
  await assert.rejects(() => optimizeAvatar(gif), /Unsupported avatar/);
});
