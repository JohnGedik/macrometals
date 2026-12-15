import "server-only";
import { parseBlsReleaseSchedule, parseCftcSchedule, parseEiaSchedule } from "@/lib/release-calendar-parser";

export const releaseSchedules = {
  cpi: {
    url: "https://www.bls.gov/schedule/news_release/cpi.htm",
    parse: parseBlsReleaseSchedule,
  },
  ppi: {
    url: "https://www.bls.gov/schedule/news_release/ppi.htm",
    parse: parseBlsReleaseSchedule,
  },
  cftc: {
    url: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/ReleaseSchedule/index.htm",
    parse: parseCftcSchedule,
  },
  eia: {
    url: "https://www.eia.gov/outlooks/steo/release_schedule.php",
    parse: parseEiaSchedule,
  },
} as const;

export type ScheduleResult = { status: "available"; dates: string[] } | { status: "unavailable"; dates: [] };
type ScheduleSource = keyof typeof releaseSchedules;
const pending = new Map<ScheduleSource, Promise<ScheduleResult>>();

async function loadSchedule(source: ScheduleSource): Promise<ScheduleResult> {
  try {
    const response = await fetch(releaseSchedules[source].url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} or empty response`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    let bytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 1_000_000) {
        await reader.cancel();
        throw new Error("Schedule response exceeds size limit");
      }
      html += decoder.decode(chunk.value, { stream: true });
    }
    html += decoder.decode();
    return { status: "available", dates: releaseSchedules[source].parse(html) };
  } catch (error) {
    console.error(`Release schedule ${source} unavailable`, error instanceof Error ? error.message : "Unknown error");
    return { status: "unavailable", dates: [] };
  }
}

export function getReleaseSchedule(source: ScheduleSource) {
  const existing = pending.get(source);
  if (existing) return existing;
  const request = loadSchedule(source).finally(() => pending.delete(source));
  pending.set(source, request);
  return request;
}

export function easternToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
