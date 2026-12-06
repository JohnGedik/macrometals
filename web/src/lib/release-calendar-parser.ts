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
