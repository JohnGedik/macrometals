import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, new URL("../", import.meta.url)).href, context);
    return nextResolve(specifier, context);
  },
});
const { getCommodityConfiguration } = await import("./commodity-config.ts");
const { metalModelCommodities } = await import("./metal-model.ts");

test("database personal-model indicator definitions match the current dashboards", async () => {
  const migration = await readFile(new URL("../../supabase/migrations/20261218190000_performance_reliability.sql", import.meta.url), "utf8");
  for (const commodity of metalModelCommodities) {
    const config = getCommodityConfiguration(commodity);
    assert.ok(config, `Missing ${commodity} configuration`);
    const array = migration.match(new RegExp(`when '${commodity}' then array\\[([^\\]]+)\\]`));
    assert.ok(array, `Missing ${commodity} database indicator definition`);
    const databaseIds = [...array[1].matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
    assert.deepEqual(databaseIds, config.indicators.map(({ id }) => id).sort(), `${commodity} indicator definitions differ`);
  }
});
