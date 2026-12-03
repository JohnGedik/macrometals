import assert from "node:assert/strict";
import test from "node:test";
import { isSiteAdmin } from "./admin.ts";

test("only the configured site administrator is recognized", () => {
  assert.equal(isSiteAdmin({ email: "john.gedik@gmail.com" }), true);
  assert.equal(isSiteAdmin({ email: " JOHN.GEDIK@GMAIL.COM " }), true);
  assert.equal(isSiteAdmin({ email: "reader@example.com" }), false);
  assert.equal(isSiteAdmin(null), false);
});
