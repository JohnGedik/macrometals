import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { loadCommodityQuizLeaderboard } = await import("./commodity-quiz-leaderboard.ts");
hooks.deregister();

test("logs leaderboard failures while preserving signed-in state", async () => {
  const originalError = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args);
  try {
    const supabase = {
      rpc: () => ({ returns: async () => ({
        data: null, error: { code: "", message: "TimeoutError: request timed out" }, status: 0,
      }) }),
      auth: { getUser: async () => ({ data: { user: { id: "1" } }, error: null }) },
    };
    assert.deepEqual(await loadCommodityQuizLeaderboard(supabase), { leaders: [], signedIn: true });
    assert.equal(logs[0][1].kind, "timeout");
    assert.equal(logs[0][1].status, 0);
    assert.ok(logs[0][1].elapsedMs >= 0);
  } finally {
    console.error = originalError;
  }
});
