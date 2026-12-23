"use client";

import { useMemo, useState } from "react";
import type { IndicatorCardData } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";
import { IndicatorChart, type IndicatorChartSeries } from "@/components/indicator-chart";

type ChartRange = "max" | "10y" | "5y" | "2y" | "1y" | "6m" | "3m" | "1m" | "1w";
const colors = ["#D4AF37", "#39745e", "#bd5a43", "#5876a3", "#8b6aa5", "#d17b39"];

function rangeStart(range: ChartRange, end: number) {
  if (range === "max") return -Infinity;
  const date = new Date(end * 1000);
  if (range.endsWith("y")) date.setUTCFullYear(date.getUTCFullYear() - Number(range.slice(0, -1)));
  else if (range.endsWith("m")) date.setUTCMonth(date.getUTCMonth() - Number(range.slice(0, -1)));
  else date.setUTCDate(date.getUTCDate() - 7);
  return date.getTime() / 1000;
}

export function IndicatorCountryChart({
  chart,
  name,
  locale,
  countryLabel,
  allCountriesLabel,
  lastYearLabel,
  comparisonCards,
  cardId,
  maximized,
}: {
  chart: NonNullable<IndicatorCardData["chart"]>;
  name: string;
  locale: Locale;
  countryLabel: string;
  allCountriesLabel: string;
  lastYearLabel: string;
  comparisonCards: IndicatorCardData[];
  cardId: string;
  maximized: boolean;
}) {
  const [selected, setSelected] = useState("");
  const [range, setRange] = useState<ChartRange>("1y");
  const [comparisons, setComparisons] = useState<string[]>([cardId, "commodity-price"]);
  const t = messages[locale].macro;
  const sourcePoints = chart.series?.find(({ label }) => label === selected)?.points ?? chart.points;
  const availableComparisons = comparisonCards.filter((card) =>
    card.id !== cardId && card.chart?.points.length && card.chart.points.some((point) => point.time && Number.isFinite(point.value)));
  const requestedRange = maximized ? range : "1y";
  const end = sourcePoints.at(-1)?.time ?? 0;
  const start = rangeStart(requestedRange, end);
  const filteredPoints = sourcePoints.filter((point) => point.time >= start && point.time <= end);
  const series = useMemo<IndicatorChartSeries[]>(() => {
    const combinedSeries = chart.seriesMode === "combined" ? chart.series ?? [] : [];
    const selectedCards = availableComparisons.filter((card) =>
      comparisons.includes(card.id) && (maximized || card.id !== "commodity-price"));
    const primarySeries = combinedSeries.length
      ? combinedSeries.map((item, index) => ({
          id: index === 0 ? "primary" : `primary-${index}`,
          label: item.label,
          points: item.points.filter((point) => point.time >= start && point.time <= end),
          color: colors[index % colors.length],
        }))
      : [{ id: "primary", label: name, points: filteredPoints, color: colors[0] }];
    const raw = [
      ...(comparisons.includes(cardId)
        ? primarySeries
        : []),
      ...selectedCards.map((card, index) => ({
        id: `compare-${card.id}`,
        label: card.name,
        points: card.chart!.points.filter((point) => point.time >= start && point.time <= end),
        color: colors[(index + 1) % colors.length],
      }))];
    if (!maximized) return raw;
    const baseline = raw.map((item) => ({ item, first: item.points.find((point) => Number.isFinite(point.value) && point.value !== 0) }));
    return baseline.map(({ item, first }) => ({
      ...item,
      points: first ? item.points.flatMap((point) =>
        Number.isFinite(point.value) ? [{ ...point, value: point.value / first.value * 100 }] : []) : [],
    }));
  }, [availableComparisons, cardId, chart.series, chart.seriesMode, comparisons, end, filteredPoints, maximized, name, start]);
  const ranges: ChartRange[] = maximized
    ? ["max", "10y", "5y", "2y", "1y", "6m", "3m", "1m", "1w"]
    : [];
  const rangeLabels: Record<ChartRange, string> = {
    max: "Max", "10y": "10Y", "5y": "5Y", "2y": "2Y", "1y": "1Y",
    "6m": "6M", "3m": "3M", "1m": "1M", "1w": "1W",
  };

  return <div className={`indicator-country-chart${maximized ? " indicator-chart-maximized" : ""}`}>
    {chart.seriesMode !== "combined" && !!chart.series?.length && <label className="indicator-country-filter">
      <span>{countryLabel}</span>
      <select value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">{allCountriesLabel}</option>
        {chart.series.map(({ label }) => <option key={label} value={label}>{label}</option>)}
      </select>
    </label>}
    <div className="indicator-chart-toolbar">
      {maximized && <div className="indicator-chart-ranges" role="group" aria-label={t.chartRange}>
        {ranges.map((value) => <button type="button" key={value} aria-pressed={range === value}
          onClick={() => setRange(value)}>{rangeLabels[value]}</button>)}
      </div>}
      <details className="indicator-chart-comparisons">
        <summary>{t.compareIndicators.replace("{count}", String(maximized ? comparisons.length : 1))}</summary>
        <div>
          <label>
            <input type="checkbox" checked={comparisons.includes(cardId)}
              onChange={(event) => setComparisons((current) =>
                event.target.checked ? [...new Set([...current, cardId])] : current.filter((id) => id !== cardId))} />
            <span>{name}</span>
          </label>
          {maximized && availableComparisons.map((card) => <label key={card.id}>
            <input type="checkbox" checked={comparisons.includes(card.id)}
              onChange={(event) => setComparisons((current) =>
                event.target.checked ? [...current, card.id] : current.filter((id) => id !== card.id))} />
            <span>{card.name}</span>
          </label>)}
        </div>
      </details>
    </div>
    <IndicatorChart name={selected ? `${name}: ${selected}` : name} points={filteredPoints} locale={locale}
      unit={chart.unit} digits={chart.digits} axisDigits={chart.axisDigits} lastYearLabel={lastYearLabel}
      chartLabel={chart.label} zeroBaseline={chart.zeroBaseline && !maximized} series={series}
      normalized={maximized} compact={!maximized} />
  </div>;
}
