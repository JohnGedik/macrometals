import { getCommodityConfiguration } from "@/lib/commodity-config";
import { getCommodityHeaderData, getMacroIndicators } from "@/lib/indicators";
import { withMarketDataRefresh } from "@/lib/market-data-store";

export async function refreshCommodityMarketData(commodity: string) {
  const config = getCommodityConfiguration(commodity);
  if (!config) throw new Error(`Unknown commodity: ${commodity}`);
  return withMarketDataRefresh(async () => {
    await Promise.all([
      getMacroIndicators(config, "en"),
      getCommodityHeaderData(config),
    ]);
  });
}
