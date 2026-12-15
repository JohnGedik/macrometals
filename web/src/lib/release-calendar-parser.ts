import { load } from "cheerio";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function date(year: number, month: number, day: number) {
  const value = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) {
    throw new Error("Invalid release date");
  }
  return value.toISOString().slice(0, 10);
}

function sorted(dates: string[]) {
  if (!dates.length) throw new Error("Release schedule contains no dates");
  return [...new Set(dates)].sort();
}

export function parseCftcSchedule(html: string) {
  const $ = load(html);
  const dates: string[] = [];
  $("h1, h2, h3, h4").each((_, heading) => {
    const match = $(heading).text().trim().match(/^(\d{4}) Release Schedule$/i);
    if (!match) return;
    const table = $(heading).next("table");
    if (!table.length) throw new Error("CFTC schedule table is missing");
    let rows = 0;
    table.find("tr").each((_, row) => {
      const cells = $(row).children("td, th").map((__, cell) => $(cell).text().replace(/\u00a0/g, " ").trim()).get();
      const month = months.indexOf(cells[0]);
      if (month < 0) {
        if (cells[0] && cells[0] !== "Month") throw new Error("Unrecognized CFTC schedule row");
        return;
      }
      rows++;
      for (const cell of cells.slice(1)) {
        if (!cell) continue;
        const day = cell.match(/^(\d{1,2})\*?$/);
        if (!day) throw new Error("Unrecognized CFTC release date");
        dates.push(date(Number(match[1]), month + 1, Number(day[1])));
      }
    });
    if (!rows) throw new Error("CFTC schedule has no month rows");
  });
  return sorted(dates);
}

export function parseEiaSchedule(html: string) {
  const $ = load(html);
  const dates: string[] = [];
  const tables = $("table").filter((_, table) => {
    const headings = $(table).find("th").map((__, cell) => $(cell).text().trim().toLowerCase()).get();
    return headings[0] === "issue" && headings[1] === "release date";
  });
  if (tables.length !== 1) throw new Error("EIA schedule table is missing or ambiguous");
  tables.find("tbody tr").each((_, row) => {
    const cells = $(row).children("td").map((__, cell) => $(cell).text().trim()).get();
    if (!/^[A-Za-z]+ \d{4}$/.test(cells[0] ?? "")) throw new Error("Unrecognized EIA issue");
    const match = (cells[1] ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*\([^)]*\))?\s*$/);
    if (!match) throw new Error("Unrecognized EIA release date");
    dates.push(date(Number(match[3]), Number(match[1]), Number(match[2])));
  });
  return sorted(dates);
}

function parseBlsDate(value: string) {
  const normalized = value.replace(/\u00a0/g, " ").trim().replace(/\s*\([^)]*\)\s*$/, "").replace(/\*$/, "");
  const iso = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return date(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const numeric = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (numeric) return date(Number(numeric[3]), Number(numeric[1]), Number(numeric[2]));
  const monthDate = normalized.replace(/^[A-Za-z]+,\s*/, "").match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (!monthDate) return null;
  const month = months.findIndex((name) => name.toLowerCase() === monthDate[1].toLowerCase());
  if (month < 0) return null;
  return date(Number(monthDate[3]), month + 1, Number(monthDate[2]));
}

export function parseBlsReleaseSchedule(html: string) {
  const $ = load(html);
  const tables = $("table").filter((_, table) => {
    const headings = $(table).find("thead th").map((__, cell) => $(cell).text().trim().toLowerCase()).get();
    return headings.some((heading) => /\bdate\b/.test(heading));
  });
  if (tables.length !== 1) throw new Error("BLS release schedule table is missing or ambiguous");
  const table = tables.first();
  const headings = table.find("thead th").map((_, cell) => $(cell).text().trim().toLowerCase()).get();
  const dateIndex = headings.findIndex((heading) => /\bdate\b/.test(heading));
  const dates: string[] = [];
  table.find("tbody tr").each((_, row) => {
    const cells = $(row).children("td").map((__, cell) => $(cell).text().trim()).get();
    if (!cells.length) return;
    const releaseDate = parseBlsDate(cells[dateIndex] ?? "");
    if (!releaseDate) throw new Error("Unrecognized BLS release date");
    dates.push(releaseDate);
  });
  return sorted(dates);
}
