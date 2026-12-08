import type { DataObservation } from "@/lib/observation-data";

export const gprSeriesId = "CALDARA-IACOVIELLO-GPR-RECENT-DAILY";
export const gprDownloadUrl = "https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls";
export const gprSourceUrl = "https://www.matteoiacoviello.com/gpr.htm";

function gprDate(value: unknown) {
  const compact = typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
  if (!/^\d{8}$/.test(compact)) return null;
  const date = `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return null;
  return date;
}

export function parseDailyGprRows(rows: readonly (readonly unknown[])[], retrievedAt = Date.now() / 1000): DataObservation[] {
  if (!rows.length || !Number.isFinite(retrievedAt) || retrievedAt <= 0) return [];
  const headerIndex = rows.findIndex((row) => row.some((value) => value === "DAY") && row.some((value) => value === "GPRD"));
  if (headerIndex < 0) return [];
  const header = rows[headerIndex];
  const dayIndex = header.indexOf("DAY");
  const gprIndex = header.indexOf("GPRD");
  const variableIndex = header.indexOf("var_name");
  const labelIndex = header.indexOf("var_label");
  if (dayIndex < 0 || gprIndex < 0 || variableIndex < 0 || labelIndex < 0) return [];
  const recentGprMetadata = rows.slice(headerIndex + 1).some((row) =>
    row[variableIndex] === "GPRD" && typeof row[labelIndex] === "string" && row[labelIndex].startsWith("Daily GPR (Index: 1985:2019="));
  if (!recentGprMetadata) return [];

  const points: DataObservation[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const value = row[gprIndex];
    if (value === null || value === undefined || value === "") continue;
    const date = gprDate(row[dayIndex]);
    if (!date || typeof value !== "number" || !Number.isFinite(value) || value < 0) return [];
    const time = Date.parse(`${date}T12:00:00Z`) / 1000;
    if (time > retrievedAt) continue;
    points.push({
      time,
      value,
      reportingPeriod: { start: date, end: date, label: date, frequency: "daily" },
      provenance: {
        provider: "Caldara and Iacoviello",
        seriesId: gprSeriesId,
        sourceUrl: gprSourceUrl,
        sourceDate: date,
        retrievedAt,
        publishedAt: null,
        vintage: new Date(retrievedAt * 1000).toISOString().slice(0, 10),
        revisionStatus: "unknown",
        valueType: "reported",
        geography: "Global",
        measurement: "index",
        rawValue: value,
        rawUnit: "index points (1985-2019=100)",
        normalizedUnit: "index points",
        multiplier: 1,
        seasonalAdjustment: "not-applicable",
        aggregation: "daily-observation",
      },
    });
  }
  const unique = new Map<number, DataObservation>();
  for (const point of points) {
    const previous = unique.get(point.time);
    if (previous && previous.value !== point.value) return [];
    unique.set(point.time, point);
  }
  const sorted = [...unique.values()].sort((first, second) => first.time - second.time);
  const latest = sorted.at(-1);
  if (latest?.provenance) latest.provenance.revisionStatus = "preliminary";
  return sorted;
}

export const parseRecentGprRows = parseDailyGprRows;
