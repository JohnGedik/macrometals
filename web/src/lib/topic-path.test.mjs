import assert from "node:assert/strict";
import test from "node:test";
import { commoditySlugs, topicPath } from "./topic-path.ts";

test("commodity topics use short URLs and other topics retain tag routes", () => {
  for (const slug of commoditySlugs) assert.equal(topicPath(slug.toUpperCase()), `/${slug}`);
  assert.equal(topicPath("ABD Doları"), "/usd");
  assert.equal(topicPath("Dólar estadounidense"), "/usd");
  assert.equal(topicPath("Inflation"), "/tag/inflation");
});
