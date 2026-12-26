import assert from "node:assert/strict";
import test from "node:test";
import { supabaseFailureDiagnostics } from "./diagnostics.ts";

test("classifies transport and database failures without logging raw messages", () => {
  const startedAt = performance.now();
  const timeout = supabaseFailureDiagnostics({
    code: "",
    message: "TypeError: fetch failed",
    details: "TimeoutError: The operation was aborted due to timeout. secret-token",
  }, 0, startedAt);
  assert.equal(timeout.kind, "timeout");
  assert.equal(timeout.code, null);
  assert.equal(timeout.status, 0);
  assert.ok(timeout.elapsedMs >= 0);
  assert.equal(JSON.stringify(timeout).includes("secret-token"), false);
  assert.equal(supabaseFailureDiagnostics({ code: "ETIMEDOUT" }, 0, startedAt).kind, "timeout");
  assert.equal(supabaseFailureDiagnostics({ message: "fetch failed", details: "getaddrinfo ENOTFOUND example.test" }, 0, startedAt).kind, "dns");
  assert.equal(supabaseFailureDiagnostics({ message: "fetch failed", cause: { code: "ECONNRESET" } }, 0, startedAt).kind, "connection");
  assert.equal(supabaseFailureDiagnostics({ code: "42P01", message: "private details" }, 404, startedAt).kind, "database");
  assert.equal(supabaseFailureDiagnostics({ code: "not a safe code" }, 503, startedAt).kind, "http");
});
