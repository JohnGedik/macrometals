"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { IndicatorChartPoint } from "@/lib/indicators";
import type { Locale } from "@/lib/i18n";

export type IndicatorChartSeries = {
  id: string;
  label: string;
  points: IndicatorChartPoint[];
  color: string;
};

export function IndicatorChart({
  name,
  points,
  locale,
  unit,
  digits,
  axisDigits,
  lastYearLabel,
  chartLabel,
  zeroBaseline = false,
  series,
  normalized = false,
  compact = false,
}: {
  name: string;
  points: IndicatorChartPoint[];
  locale: Locale;
  unit: string;
  digits: number;
  axisDigits?: number;
  lastYearLabel: string;
  chartLabel: string;
  zeroBaseline?: boolean;
  series?: IndicatorChartSeries[];
  normalized?: boolean;
  compact?: boolean;
}) {
  const localeCode = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const numberFormat = new Intl.NumberFormat(localeCode, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const axisNumberFormat = new Intl.NumberFormat(localeCode, { maximumFractionDigits: axisDigits ?? digits });
  const dateFormat = new Intl.DateTimeFormat(localeCode, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const monthYearFormat = new Intl.DateTimeFormat(localeCode, { month: "short", year: "2-digit", timeZone: "UTC" });
  const annualSeries = points.length > 0 && points.every((point) => point.label && /^\d{4}$/.test(point.label));
  const multiYearSeries = points.length > 1 && points.at(-1)!.time - points[0].time > 2.5 * 365 * 86400;
  const formatMonthYear = (time: number) => {
    if (annualSeries) return points.find((point) => point.time === time)?.label ?? "";
    if (multiYearSeries) return String(new Date(time * 1000).getUTCFullYear());
    const parts = monthYearFormat.formatToParts(new Date(time * 1000));
    return `${parts.find((part) => part.type === "month")?.value ?? ""}-${parts.find((part) => part.type === "year")?.value ?? ""}`;
  };
  const formatAxisValue = (value: number) => normalized ? axisNumberFormat.format(value) : `${axisNumberFormat.format(value)}${unit}`;
  const lines = series?.length ? series : [{ id: "primary", label: name, points, color: "#D4AF37" }];
  type ChartRow = { time: number; [key: string]: number };
  const data = [...new Map<number, ChartRow>(
    lines.flatMap((line) => line.points.map((point) =>
      [point.time, { time: point.time }] as const)),
  ).values()].sort((first, second) => first.time - second.time);
  for (const line of lines) {
    for (const point of line.points) {
      const row = data.find((item) => item.time === point.time)!;
      row[line.id] = point.value;
    }
  }
  const primaryPoints = lines[0]?.points ?? points;
  const displayPoints = normalized ? primaryPoints : points;
  const displayAnnualSeries = displayPoints.length > 0 && displayPoints.every((point) => point.label && /^\d{4}$/.test(point.label));
  const displayMultiYearSeries = displayPoints.length > 1 && displayPoints.at(-1)!.time - displayPoints[0].time > 2.5 * 365 * 86400;
  const ticks = displayPoints.filter((point, index) => {
    if (displayAnnualSeries) return index % 2 === 0;
    if (displayMultiYearSeries) {
      return index === 0 || new Date(point.time * 1000).getUTCFullYear() !== new Date(displayPoints[index - 1].time * 1000).getUTCFullYear();
    }
    const month = new Date(point.time * 1000).getUTCMonth();
    return index === 0 || month !== new Date(displayPoints[index - 1].time * 1000).getUTCMonth();
  }).map((point) => point.time);
  const compactTicks = ticks.length <= 6 ? ticks : Array.from({ length: 5 }, (_, index) =>
    ticks[Math.round(index * (ticks.length - 1) / 4)]).filter((tick, index, values) =>
      index === 0 || tick !== values[index - 1]);

  return (
    <div className="indicator-chart" role="img" aria-label={`${name}, ${lastYearLabel}`}>
      <span className="indicator-chart-caption">{compact ? chartLabel : ""}</span>
      <div className="indicator-chart-plot">
        <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 3, left: 3 }}>
          <CartesianGrid stroke="#333333" strokeOpacity={0.3} horizontal vertical />
          <XAxis
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            ticks={compact ? compactTicks : ticks}
            padding={{ left: 18, right: 18 }}
            tickFormatter={formatMonthYear}
            tick={{ fill: "#888888", fontSize: 9 }}
            tickLine={false}
            axisLine={{ stroke: "#888888" }}
            height={18}
            interval={0}
            minTickGap={12}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={formatAxisValue}
            tick={{ fill: "#888888", fontSize: 9 }}
            tickLine={false}
            axisLine={{ stroke: "#888888" }}
            width={54}
            tickCount={5}
            allowDataOverflow={false}
          />
          <Tooltip
            cursor={{ stroke: "var(--chart-cursor)", strokeDasharray: "3 3" }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <div className="indicator-chart-tooltip">
                  <span>{dateFormat.format(new Date(Number(label) * 1000))}</span>
                  {payload.map((entry) => <strong key={String(entry.dataKey)} style={{ color: entry.color }}>
                    {lines.find((line) => line.id === entry.dataKey)?.label}: {numberFormat.format(Number(entry.value))}{normalized ? "" : unit}
                  </strong>)}
                </div>
              );
            }}
          />
          {zeroBaseline && <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="4 3" strokeOpacity={0.75} />}
          {lines.map((line) => <Line key={line.id} type="monotone" dataKey={line.id} name={line.label} stroke={line.color}
            strokeWidth={line.id.startsWith("primary") ? 2.2 : 1.5} dot={false} connectNulls
            activeDot={{ r: 4, fill: line.color, stroke: "var(--paper-light)", strokeWidth: 2 }} isAnimationActive={false} />)}
        </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}