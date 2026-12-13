"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MinerEtfMarketData } from "@/lib/indicators";
import type { Locale } from "@/lib/i18n";

type PriceRange = "max" | "10y" | "5y" | "2y" | "1y" | "6m" | "3m" | "1m" | "1w";
const ranges: PriceRange[] = ["max", "10y", "5y", "2y", "1y", "6m", "3m", "1m", "1w"];
const labels: Record<PriceRange, string> = {
  max: "Max", "10y": "10Y", "5y": "5Y", "2y": "2Y", "1y": "1Y",
  "6m": "6M", "3m": "3M", "1m": "1M", "1w": "1W",
};

function rangeStart(range: PriceRange, end: number) {
  if (range === "max") return -Infinity;
  const date = new Date(end * 1000);
  if (range.endsWith("y")) date.setUTCFullYear(date.getUTCFullYear() - Number(range.slice(0, -1)));
  else if (range.endsWith("m")) date.setUTCMonth(date.getUTCMonth() - Number(range.slice(0, -1)));
  else date.setUTCDate(date.getUTCDate() - 7);
  return date.getTime() / 1000;
}

function utcDay(time: number) {
  return new Date(time * 1000).toISOString().slice(0, 10);
}

export function MinerEtfChart({ etf, locale }: { etf: MinerEtfMarketData; locale: Locale }) {
  const [range, setRange] = useState<PriceRange>("1y");
  const localeCode = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const history = etf.history;
  const end = history.at(-1)?.time ?? 0;
  const points = history.filter((point) => point.time >= rangeStart(range, end));
  const metalValues = new Map(etf.metal.history.map((point) => [utcDay(point.time), point.value]));
  const metalName = etf.metal.name[locale === "es" ? "en" : locale];
  const pointsWithMetal = points.map((point) => ({
    ...point,
    metalValue: metalValues.get(utcDay(point.time)),
  }));
  const dateFormat = new Intl.DateTimeFormat(localeCode, {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
  const compactTicks = points.length <= 5
    ? points.map((point) => point.time)
    : Array.from({ length: 5 }, (_, index) => points[Math.round(index * (points.length - 1) / 4)].time);
  const formatPrice = (value: number) => new Intl.NumberFormat(localeCode, {
    style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(value);

  return <section className="miners-etf-chart" aria-labelledby={`${etf.symbol}-chart-heading`}>
    <div className="miners-etf-chart-heading">
      <div>
        <p className="eyebrow">{locale === "tr" ? "Fiyat geçmişi" : "Price history"}</p>
        <h3 id={`${etf.symbol}-chart-heading`}>{etf.symbol}</h3>
      </div>
      <span>{etf.shortName}</span>
    </div>
    <div className="miners-etf-chart-legend" aria-hidden="true">
      <span><i className="miners-etf-chart-legend-etf" />{etf.symbol}</span>
      <span><i className="miners-etf-chart-legend-metal" />{metalName}</span>
    </div>
    <div className="miners-etf-chart-frame" role="img" aria-label={`${etf.symbol} ${locale === "tr" ? "fiyat grafiği" : "price chart"}`}>
      <div className="commodity-header-ranges" role="group" aria-label={locale === "tr" ? "Grafik aralığı" : "Chart range"}>
        {ranges.map((value) => <button type="button" key={value} aria-pressed={range === value}
          onClick={() => setRange(value)}>{labels[value]}</button>)}
      </div>
      {points.length ? <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pointsWithMetal} margin={{ top: 10, right: 12, bottom: 3, left: 3 }}>
          <CartesianGrid stroke="#333333" strokeOpacity={0.18} horizontal vertical />
          <XAxis
            dataKey="time" type="number" domain={["dataMin", "dataMax"]} ticks={compactTicks}
            tickFormatter={(time: number) => new Intl.DateTimeFormat(localeCode, {
              month: "short", year: range === "1w" || range === "1m" ? undefined : "2-digit",
              day: range === "1w" || range === "1m" ? "numeric" : undefined,
              timeZone: "UTC",
            }).format(new Date(time * 1000))}
            tick={{ fill: "#888888", fontSize: 10 }} tickLine={false} axisLine={{ stroke: "#888888" }}
            height={20} interval={0} minTickGap={14}
          />
          <YAxis
            yAxisId="etf"
            dataKey="value" domain={["auto", "auto"]} tickFormatter={formatPrice}
            tick={{ fill: "#888888", fontSize: 9 }} tickLine={false} axisLine={{ stroke: "#888888" }}
            width={58} tickCount={4}
          />
          <YAxis
            yAxisId="metal" orientation="right" dataKey="metalValue" domain={["auto", "auto"]}
            tickFormatter={formatPrice} tick={{ fill: "#888888", fontSize: 9 }}
            tickLine={false} axisLine={{ stroke: "#888888" }} width={58} tickCount={4}
          />
          <Tooltip
            cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return <div className="commodity-chart-tooltip">
                <span>{dateFormat.format(new Date(Number(label) * 1000))}</span>
                {payload.map((entry) => <strong key={String(entry.dataKey)}>
                  {entry.dataKey === "value" ? etf.symbol : metalName}: {formatPrice(Number(entry.value))}
                </strong>)}
              </div>;
            }}
          />
          <Line yAxisId="etf" type="monotone" dataKey="value" name={etf.symbol} stroke="var(--green)" strokeWidth={2.2}
            dot={false} activeDot={{ r: 4, fill: "var(--green)", stroke: "var(--paper-light)", strokeWidth: 2 }}
            isAnimationActive={false} />
          <Line yAxisId="metal" type="monotone" dataKey="metalValue" name={metalName} stroke="var(--yellow)"
            strokeWidth={1.8} dot={false} activeDot={{ r: 3, fill: "var(--yellow)" }}
            connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer> : <p className="commodity-unavailable">
        {locale === "tr" ? "Fiyat geçmişi mevcut değil" : "Price history unavailable"}
      </p>}
    </div>
  </section>;
}
