"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CommodityHeaderData } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";

type PriceRange = "max" | "10y" | "5y" | "2y" | "1y" | "6m" | "3m" | "1m" | "1w" | "1d";
const priceRanges: PriceRange[] = ["max", "10y", "5y", "2y", "1y", "6m", "3m", "1m", "1w", "1d"];
const priceRangeLabels: Record<PriceRange, string> = {
  max: "Max", "10y": "10Y", "5y": "5Y", "2y": "2Y", "1y": "1Y",
  "6m": "6M", "3m": "3M", "1m": "1M", "1w": "1W", "1d": "1D",
};

function priceRangeStart(range: PriceRange, end: number) {
  if (range === "max") return -Infinity;
  const date = new Date(end * 1000);
  if (range.endsWith("y")) date.setUTCFullYear(date.getUTCFullYear() - Number(range.slice(0, -1)));
  else if (range.endsWith("m")) date.setUTCMonth(date.getUTCMonth() - Number(range.slice(0, -1)));
  else if (range === "1w") date.setUTCDate(date.getUTCDate() - 7);
  else date.setUTCDate(date.getUTCDate() - 1);
  return date.getTime() / 1000;
}

export function CommodityHeader({
  name,
  title,
  data,
  labels,
  locale,
}: {
  name: string;
  title: string;
  data: CommodityHeaderData;
  labels: {
    currentPrice: string;
    chinaPremium: string;
    dailyChange: string;
    oneYearReturn: string;
    high52Week: string;
    low52Week: string;
    chartLabel: string;
    unavailable: string;
    observed: string;
  };
  locale: Locale;
}) {
  const [range, setRange] = useState<PriceRange>("1y");
  const localeCode = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
  const t = messages[locale].macro;
  const index = data.unit === "index";
  const currentValueLabel = index ? messages[locale].commodityHeader.indexLevel : labels.currentPrice;
  const chartLabel = index ? messages[locale].commodityHeader.indexChartLabel : labels.chartLabel;
  const rightsStatuses = { "permission-confirmed": t.sourceUsePermissionConfirmed, "review-required": t.sourceUseReviewRequired,
    "public-domain-attribution": t.sourceUseAttribution, "provenance-unverified": t.sampleRightsUnverified };
  const digits = data.unit === "lb" ? 3 : 2;
  const priceFormat = new Intl.NumberFormat(localeCode, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const percentFormat = new Intl.NumberFormat(localeCode, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" });
  const monthYearFormat = new Intl.DateTimeFormat(localeCode, { month: "short", year: "2-digit", timeZone: "UTC" });
  const dateFormat = new Intl.DateTimeFormat(localeCode, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const history = data.history.length ? data.history : data.points;
  const end = history.at(-1)?.time ?? 0;
  const points = history.filter((point) => point.time >= priceRangeStart(range, end));
  const quarterTicks = points.reduce<number[]>((ticks, point) => {
    const date = new Date(point.time * 1000);
    if (date.getUTCMonth() % 3 === 0 && !ticks.some((time) => {
      const existing = new Date(time * 1000);
      return existing.getUTCMonth() === date.getUTCMonth() && existing.getUTCFullYear() === date.getUTCFullYear();
    })) ticks.push(point.time);
    return ticks;
  }, []);
  const shortTicks = points.length <= 5
    ? points.map((point) => point.time)
    : Array.from({ length: 5 }, (_, index) => points[Math.round(index * (points.length - 1) / 4)].time);
  const compactTicks = range === "1m" || range === "1w" || range === "1d"
    ? shortTicks
    : quarterTicks.length <= 5 ? quarterTicks
      : Array.from({ length: 5 }, (_, index) => quarterTicks[Math.round(index * (quarterTicks.length - 1) / 4)]);
  const formatPrice = (value: number | null) => value === null ? "—"
    : index ? priceFormat.format(value) : `$${priceFormat.format(value)} / ${data.unit}`;
  const formatPremium = (value: number | null) => value === null
    ? "—"
    : `${value > 0 ? "+" : value < 0 ? "−" : ""}$${priceFormat.format(Math.abs(value))} / oz`;
  const formatPercent = (value: number | null) => value === null ? "—" : `${percentFormat.format(value)}%`;
  const observed = data.observedAt === null ? "—" : dateFormat.format(new Date(data.observedAt * 1000));

  return (
    <section className="commodity-header" aria-label={`${name} market summary`}>
      <h1 id="macro-indicators-title">{title}</h1>
      <div className="commodity-header-overview">
        <div className="commodity-headline-prices">
          <div>
            <p className="eyebrow">{currentValueLabel}</p>
            <strong className="commodity-current-price">{formatPrice(data.price)}</strong>
          </div>
          {data.chinaPremium && <div className="commodity-china-premium">
            <p className="eyebrow">{labels.chinaPremium}</p>
            <strong className={data.chinaPremium.value === null ? "" : data.chinaPremium.value >= 0 ? "metric-positive" : "metric-negative"}>
              {formatPremium(data.chinaPremium.value)}
            </strong>
          </div>}
        </div>
        <dl className="commodity-metrics">
          <div className={data.dailyChange === null ? "" : data.dailyChange >= 0 ? "metric-positive" : "metric-negative"}>
            <dt>{labels.dailyChange}</dt><dd>{formatPercent(data.dailyChange)}</dd>
          </div>
          <div className={data.oneYearReturn === null ? "" : data.oneYearReturn >= 0 ? "metric-positive" : "metric-negative"}>
            <dt>{labels.oneYearReturn}</dt><dd>{formatPercent(data.oneYearReturn)}</dd>
          </div>
          <div><dt>{labels.high52Week}</dt><dd>{formatPrice(data.high52Week)}</dd></div>
          <div><dt>{labels.low52Week}</dt><dd>{formatPrice(data.low52Week)}</dd></div>
        </dl>
        <p className="commodity-observed">{labels.observed}: {observed}</p>
        {data.rights.map((rights) => <p className="commodity-observed" key={rights.termsUrl}>
          {rightsStatuses[rights.status]} <a href={rights.termsUrl} target="_blank" rel="noopener noreferrer">{t.sourceRightsTerms}</a>
        </p>)}
      </div>
      <div className="commodity-header-chart" role="img" aria-label={`${name}, ${chartLabel}`}>
        <div className="commodity-header-ranges" role="group" aria-label={t.chartRange}>
          {priceRanges.map((value) => <button type="button" key={value} aria-pressed={range === value}
            onClick={() => setRange(value)}>{priceRangeLabels[value]}</button>)}
        </div>
        {points.length ? <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 10, right: 12, bottom: 3, left: 3 }}>
            <CartesianGrid stroke="#333333" strokeOpacity={0.3} horizontal vertical />
            <XAxis
              dataKey="time"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={compactTicks}
              padding={{ left: 20, right: 20 }}
              tickFormatter={(time: number) => {
                if (range === "1d" || range === "1w") {
                  return new Intl.DateTimeFormat(localeCode, {
                    month: "short", day: "numeric",
                    ...(range === "1d" ? { hour: "numeric" } : {}),
                    timeZone: "UTC",
                  }).format(new Date(time * 1000));
                }
                const parts = monthYearFormat.formatToParts(new Date(time * 1000));
                return range === "1m"
                  ? new Intl.DateTimeFormat(localeCode, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(time * 1000))
                  : `${parts.find((part) => part.type === "month")?.value ?? ""}-${parts.find((part) => part.type === "year")?.value ?? ""}`;
              }}
              tick={{ fill: "#888888", fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: "#888888" }}
              height={20}
              interval={0}
              minTickGap={14}
            />
            <YAxis
              dataKey="value"
              domain={[0, "auto"]}
              tickFormatter={(value: number) => index ? priceFormat.format(value) : `$${priceFormat.format(value)}`}
              tick={{ fill: "#888888", fontSize: 9 }}
              tickLine={false}
              axisLine={{ stroke: "#888888" }}
              width={58}
              tickCount={4}
              allowDataOverflow={false}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const value = Number(payload[0].value);
                return <div className="commodity-chart-tooltip"><span>{dateFormat.format(new Date(Number(label) * 1000))}</span><strong>{formatPrice(value)}</strong></div>;
              }}
            />
            <Line type="monotone" dataKey="value" stroke="var(--green)" strokeWidth={2.2} dot={false} activeDot={{ r: 4, fill: "var(--green)", stroke: "var(--paper-light)", strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer> : <p className="commodity-unavailable">{labels.unavailable}</p>}
      </div>
    </section>
  );
}
