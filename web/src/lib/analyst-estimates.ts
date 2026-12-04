import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AnalystCommodity = "gold" | "silver" | "copper" | "oil";

export type AnalystEstimate = {
  id: string;
  commodity: AnalystCommodity;
  analyst: string;
  priceEstimate: string;
  timeFrame: string;
  sortOrder: number;
};

type AnalystEstimateRow = {
  id: string;
  commodity: AnalystCommodity;
  analyst: string;
  price_estimate: string;
  time_frame: string;
  sort_order: number;
};

export function isAnalystCommodity(value: string): value is AnalystCommodity {
  return value === "gold" || value === "silver" || value === "copper" || value === "oil";
}

function fromRow(row: AnalystEstimateRow): AnalystEstimate {
  return {
    id: row.id,
    commodity: row.commodity,
    analyst: row.analyst,
    priceEstimate: row.price_estimate,
    timeFrame: row.time_frame,
    sortOrder: row.sort_order,
  };
}

export async function getAnalystEstimates(commodity: AnalystCommodity): Promise<AnalystEstimate[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("analyst_price_estimates")
    .select("id, commodity, analyst, price_estimate, time_frame, sort_order")
    .eq("commodity", commodity)
    .order("sort_order", { ascending: true })
    .order("analyst", { ascending: true });
  if (error) {
    console.error("Could not load analyst estimates", commodity, error.code);
    return [];
  }
  return (data ?? []).map((row) => fromRow(row as AnalystEstimateRow));
}

export async function getAllAnalystEstimates(): Promise<AnalystEstimate[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("analyst_price_estimates")
    .select("id, commodity, analyst, price_estimate, time_frame, sort_order")
    .order("commodity", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("analyst", { ascending: true });
  if (error) throw new Error("Could not load analyst estimates.");
  return (data ?? []).map((row) => fromRow(row as AnalystEstimateRow));
}
