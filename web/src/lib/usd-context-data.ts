import "server-only";

import { cftcUsdCotDefinition, parseCftcUsdPositioning } from "@/lib/cftc-cot";
import { captureMarketSeries, readStoredMarketSeries } from "@/lib/market-data-store";
import { availableObservation, fredApiResponseToCsv, fredSeriesDefinitions, parseFredObservations, periodComparison, type DataObservation } from "@/lib/observation-data";
import { getSourceRights } from "@/lib/source-rights";

const rateIds = ["IRLTLT01USM156N", "IRLTLT01DEM156N"] as const;
type RateId = typeof rateIds[number];
export const usdEconomicSeriesIds = ["GDPC1", "CLVMNACSCAB1GQEA19", "CPIAUCNS", "CP0000EZ19M086NEST", "FEDFUNDS", "ECBDFR"] as const;
type UsdEconomicSeriesId = typeof usdEconomicSeriesIds[number];
const pendingReads = new Map<string, Promise<StoredUsdSeries | null>>();

type StoredUsdSeries = {
  current: number;
  currentTime: number;
  points: DataObservation[];
  sourceReleaseDate: string;
};

const cftcReleaseDates = new Set([
  "2026-12-30",
  ...[
    "01-04", "01-06", "01-08", "01-13", "01-15", "01-20", "01-22", "01-27", "01-29",
    "02-03", "02-05", "02-10", "02-12", "02-17", "02-19", "02-24", "02-26",
    "03-03", "03-05", "03-10", "03-12", "03-17", "03-19", "03-24", "03-26", "03-31",
    "04-02", "04-07", "04-09", "04-14", "04-16", "04-21", "04-23", "04-28", "04-30",
    "05-05", "05-07", "05-12", "05-14", "05-19", "05-21", "05-26", "05-28",
    "06-02", "06-04", "06-09", "06-11", "06-16", "06-21", "06-23", "06-25", "06-30",
    "07-02", "07-07", "07-09", "07-14", "07-16", "07-21", "07-23", "07-28", "07-30",
    "08-04", "08-06", "08-11", "08-13", "08-18", "08-20", "08-25", "08-27",
    "09-01", "09-03", "09-08", "09-10", "09-15", "09-17", "09-22", "09-24", "09-29",
    "10-01", "10-06", "10-08", "10-13", "10-15", "10-20", "10-22", "10-27", "10-29",
    "11-03", "11-05", "11-10", "11-15", "11-17", "11-19", "11-24", "11-29",
    "12-01", "12-03", "12-08", "12-10", "12-15", "12-17", "12-22", "12-27", "12-29",
  ].map((date) => `2027-${date}`),
]);

export function usdContextStorageAllowed() {
  return process.env.USD_CONTEXT_STORAGE_PERMITTED === "true";
}

function storedId(source: string) {
  return `usd-context:${source}`;
}

export async function readUsdContextSeries(source: RateId | UsdEconomicSeriesId | typeof cftcUsdCotDefinition.seriesId) {
  const provider = source === cftcUsdCotDefinition.seriesId ? "cftc" : "fred";
  if (!usdContextStorageAllowed() || !getSourceRights(provider, source).allowed) return null;
  const pending = pendingReads.get(source);
  if (pending) return pending;
  const read = (async () => {
    const stored = await readStoredMarketSeries<StoredUsdSeries>(storedId(source));
    if (!stored) return null;
    if (!Array.isArray(stored.state.points)) {
      console.error("Invalid stored USD context observations", { source });
      return null;
    }
    return stored.state.points.length ? stored.state : null;
  })();
  pendingReads.set(source, read);
  try {
    return await read;
  } finally {
    pendingReads.delete(source);
  }
}

export function usdYieldGapObservations(us: readonly DataObservation[], germany: readonly DataObservation[], checkedAt = Date.now() / 1000): DataObservation[] {
  const valid = (point: DataObservation, id: RateId) => availableObservation(point, checkedAt)
    && point.reportingPeriod?.frequency === "monthly" && point.provenance?.seriesId === id
    && point.provenance.normalizedUnit === "percent" && point.provenance.measurement === "rate";
  const usByTime = new Map(us.filter((point) => valid(point, rateIds[0])).map((point) => [point.time, point]));
  return germany.filter((point) => valid(point, rateIds[1])).flatMap((point) => {
    const usPoint = usByTime.get(point.time);
    if (!usPoint || usPoint.reportingPeriod?.start !== point.reportingPeriod?.start) return [];
    const value = usPoint.value - point.value;
    return [{
      time: point.time, value, reportingPeriod: point.reportingPeriod,
      provenance: {
        ...usPoint.provenance!,
        provider: "Derived · OECD via FRED", seriesId: "USD-US-DE-10Y-YIELD-GAP",
        sourceUrl: "https://fred.stlouisfed.org/series/IRLTLT01DEM156N",
        rawValue: value, rawUnit: "percentage points", normalizedUnit: "percentage points", multiplier: 1,
        retrievedAt: Math.max(usPoint.provenance!.retrievedAt, point.provenance!.retrievedAt),
        geography: "United States minus Germany",
      },
    }];
  }).sort((left, right) => left.time - right.time);
}

export function usdEconomicGapObservations(left: readonly DataObservation[], right: readonly DataObservation[], mode: "yoy" | "level", checkedAt = Date.now() / 1000): DataObservation[] {
  const completed = (point: DataObservation) => availableObservation(point, checkedAt) && point.reportingPeriod
    && Date.parse(`${point.reportingPeriod.end}T00:00:00Z`) / 1000 + 86400 <= checkedAt;
  const usableLeft = left.filter(completed);
  const usableRight = right.filter(completed);
  const rightByTime = new Map(usableRight.map((point) => [point.time, point]));
  const inputValue = (point: DataObservation, history: readonly DataObservation[]) => {
    if (mode === "level") return point.value;
    const reference = periodComparison(point, history, 12);
    const change = reference && reference.value > 0 && point.value > 0 ? (point.value / reference.value - 1) * 100 : null;
    return change !== null && Number.isFinite(change) ? change : null;
  };
  return usableLeft.flatMap((point) => {
    const other = rightByTime.get(point.time);
    if (!other || !point.reportingPeriod || point.reportingPeriod.start !== other.reportingPeriod?.start
      || point.reportingPeriod.frequency !== other.reportingPeriod.frequency) return [];
    const leftValue = inputValue(point, usableLeft);
    const rightValue = inputValue(other, usableRight);
    return leftValue === null || rightValue === null || !Number.isFinite(leftValue - rightValue) ? [] : [{
      time: point.time, value: leftValue - rightValue, reportingPeriod: point.reportingPeriod,
    }];
  }).sort((first, second) => first.time - second.time);
}

function earliestRetainedTime(now: Date) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
  cutoff.setUTCDate(cutoff.getUTCDate() + 7);
  return cutoff.getTime() / 1000;
}

async function saveSeries(source: RateId | UsdEconomicSeriesId | typeof cftcUsdCotDefinition.seriesId, points: DataObservation[], sourceReleaseDate: string, now: Date) {
  const retained = points.filter((point) => point.time >= earliestRetainedTime(now));
  const latest = retained.at(-1);
  if (!latest) throw new Error(`No usable recent observations for ${source}`);
  return captureMarketSeries(storedId(source), {
    provider: source === cftcUsdCotDefinition.seriesId ? "CFTC" : "FRED",
    frequency: source === cftcUsdCotDefinition.seriesId ? "weekly" : fredSeriesDefinitions[source].frequency,
    unit: source === cftcUsdCotDefinition.seriesId ? "thousand contracts" : fredSeriesDefinitions[source].normalizedUnit,
    sourceUrl: source === cftcUsdCotDefinition.seriesId
      ? cftcUsdCotDefinition.sourceUrl : `https://fred.stlouisfed.org/series/${source}`,
  }, { current: latest.value, currentTime: latest.time, points: retained, sourceReleaseDate });
}

export async function refreshUsdEconomics(now: Date) {
  const allowed = usdEconomicSeriesIds.filter((id) => getSourceRights("fred", id).allowed);
  if (!usdContextStorageAllowed() || !allowed.length) return { status: "disabled" as const, changed: false };
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) throw new Error("FRED_API_KEY is required for USD economic context refresh");
  const results = await Promise.allSettled(allowed.map(async (id) => {
    const stored = await readStoredMarketSeries<StoredUsdSeries>(storedId(id), { strict: true });
    const metadataUrl = new URL("https://api.stlouisfed.org/fred/series");
    metadataUrl.search = new URLSearchParams({ series_id: id, api_key: apiKey, file_type: "json" }).toString();
    const metadata = await getJson(metadataUrl, "FRED series metadata");
    const entries = metadata && typeof metadata === "object" && "seriess" in metadata ? metadata.seriess : null;
    const series: unknown = Array.isArray(entries) ? entries[0] : null;
    const updated = series && typeof series === "object" && "id" in series && series.id === id
      && "last_updated" in series && typeof series.last_updated === "string" ? series.last_updated : null;
    if (!updated || !Number.isFinite(Date.parse(updated)) || Date.parse(updated) > now.getTime()) {
      throw new Error(`Invalid FRED metadata for ${id}`);
    }
    if (stored?.state.sourceReleaseDate === updated) return { id, status: "unchanged" as const };
    const url = new URL("https://api.stlouisfed.org/fred/series/observations");
    url.search = new URLSearchParams({
      series_id: id, api_key: apiKey, file_type: "json",
      observation_start: new Date(earliestRetainedTime(now) * 1000).toISOString().slice(0, 10),
      ...(id === "ECBDFR" ? { frequency: "m", aggregation_method: "avg" } : {}),
    }).toString();
    const csv = fredApiResponseToCsv(await getJson(url, "FRED economic observations"), id);
    if (!csv) throw new Error(`Invalid FRED observations for ${id}`);
    const points = parseFredObservations(csv, fredSeriesDefinitions[id], now.getTime() / 1000);
    const capture = await saveSeries(id, points, updated, now);
    return { id, status: "refreshed" as const, changedObservations: capture.changedObservations };
  }));
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map((result) => result.reason), "USD economic context refresh failed");
  const completed = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  return { status: "completed" as const, changed: completed.some((result) => result.status === "refreshed" && result.changedObservations > 0), results: completed };
}

async function getJson(url: URL, source: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`${source} request failed: ${response.status}`);
  return response.json();
}

function dateField(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export async function refreshUsdRates(now: Date) {
  const allowed = rateIds.filter((id) => getSourceRights("fred", id).allowed);
  if (!usdContextStorageAllowed() || !allowed.length) return { status: "disabled" as const, changed: false };
  const apiKey = process.env.FRED_API_KEY;
  if (!apiKey) throw new Error("FRED_API_KEY is required for USD context refresh");
  const calendarUrl = new URL("https://api.stlouisfed.org/fred/release/dates");
  calendarUrl.search = new URLSearchParams({
    api_key: apiKey, file_type: "json", release_id: "205", sort_order: "desc", limit: "1",
    realtime_start: "1776-07-04", realtime_end: now.toISOString().slice(0, 10),
    include_release_dates_with_no_data: "false",
  }).toString();
  const calendar = await getJson(calendarUrl, "FRED release calendar");
  const entries = calendar && typeof calendar === "object" && "release_dates" in calendar ? calendar.release_dates : null;
  const first: unknown = Array.isArray(entries) ? entries[0] : null;
  const releaseDate = first && typeof first === "object" && "date" in first ? dateField(first.date) : null;
  if (!releaseDate || releaseDate > now.toISOString().slice(0, 10)) throw new Error("FRED release calendar returned no valid release date");

  const results = await Promise.allSettled(allowed.map(async (id) => {
    const stored = await readStoredMarketSeries<StoredUsdSeries>(storedId(id), { strict: true });
    if (stored?.state.sourceReleaseDate === releaseDate) return { id, status: "unchanged" as const };
    const url = new URL("https://api.stlouisfed.org/fred/series/observations");
    url.search = new URLSearchParams({
      series_id: id, api_key: apiKey, file_type: "json",
      observation_start: new Date(earliestRetainedTime(now) * 1000).toISOString().slice(0, 10),
    }).toString();
    const csv = fredApiResponseToCsv(await getJson(url, "FRED observations"), id);
    if (!csv) throw new Error(`Invalid FRED observations for ${id}`);
    const points = parseFredObservations(csv, fredSeriesDefinitions[id], now.getTime() / 1000);
    const capture = await saveSeries(id, points, releaseDate, now);
    return { id, status: "refreshed" as const, changedObservations: capture.changedObservations };
  }));
  const failures = results.flatMap((result, index) => result.status === "rejected" ? [{ id: allowed[index], reason: result.reason }] : []);
  if (failures.length) throw new AggregateError(failures.map((failure) => failure.reason), `USD rate refresh failed: ${failures.map((failure) => failure.id).join(", ")}`);
  const completed = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  return {
    status: "completed" as const,
    changed: completed.some((result) => result.status === "refreshed" && result.changedObservations > 0),
    results: completed,
  };
}

export async function refreshUsdPositioning(now: Date) {
  if (!usdContextStorageAllowed() || !getSourceRights("cftc", cftcUsdCotDefinition.seriesId).allowed) return { status: "disabled" as const, changed: false };
  const day = now.toISOString().slice(0, 10);
  if (day < "2026-12-30" || day > "2027-12-31") throw new Error("CFTC release calendar must be updated");
  if (!cftcReleaseDates.has(day)) return { status: "not-scheduled" as const, changed: false };
  const stored = await readStoredMarketSeries<StoredUsdSeries>(storedId(cftcUsdCotDefinition.seriesId), { strict: true });
  if (stored?.state.sourceReleaseDate === day) return { status: "unchanged" as const, changed: false };
  const url = new URL(cftcUsdCotDefinition.sourceUrl);
  const start = new Date(earliestRetainedTime(now) * 1000).toISOString().slice(0, 10);
  url.search = new URLSearchParams({
    "$select": "report_date_as_yyyy_mm_dd,cftc_contract_market_code,lev_money_positions_long,lev_money_positions_short",
    "$where": `cftc_contract_market_code='${cftcUsdCotDefinition.contractCode}' AND report_date_as_yyyy_mm_dd >= '${start}T00:00:00'`,
    "$order": "report_date_as_yyyy_mm_dd DESC",
    "$limit": "1200",
  }).toString();
  const points = parseCftcUsdPositioning(await getJson(url, "CFTC USD positioning"), now.getTime() / 1000);
  const capture = await saveSeries(cftcUsdCotDefinition.seriesId, points, day, now);
  return { status: "refreshed" as const, changed: capture.changedObservations > 0, changedObservations: capture.changedObservations };
}
