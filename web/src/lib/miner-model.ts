import snapshotData from "../../data/miner-snapshots.json" with { type: "json" };
import type { MinerCommodity } from "@/lib/miners-data";

export type MinerReport = {
  ticker: string;
  company: string;
  periodEnd: string;
  filingDate: string;
  reviewedAt: string;
  sourceUrl: string;
  currency: "USD" | "CAD" | "AUD";
  costBasis: "aisc" | "c1" | "c3" | "silver-aisc" | "silver-equivalent-aisc" | "copper-unit-cash" | "copper-operating-cash" | "copper-net-cash";
  cost: number;
  costUnit: string;
  previousCost: number | null;
  realizedPrice: number;
  priceUnit: string;
  production: number | null;
  productionUnit: string | null;
  guidanceLow: number | null;
  guidanceHigh: number | null;
  guidancePreviousLow: number | null;
  guidancePreviousHigh: number | null;
  notes: string | null;
};

type MinerCompany = { ticker: string; name: string };
type MinerSectorData = { etfs: string[]; companies: MinerCompany[]; reports: MinerReport[] };
type MinerSnapshotFile = {
  version: number;
  reviewedAt: string | null;
  sectors: Record<MinerCommodity, MinerSectorData>;
};

export type ScoredMiner = MinerReport & {
  ageDays: number;
  fresh: boolean;
  costMargin: number;
  costTrend: number | null;
  peerCostPercentile: number | null;
  marginPercentile: number | null;
  costScore: number | null;
};

export type MinerSectorModel = {
  commodity: MinerCommodity;
  reviewedAt: string | null;
  etfs: readonly string[];
  companies: readonly MinerCompany[];
  miners: readonly ScoredMiner[];
  coveredCompanies: number;
  freshCompanies: number;
  coverage: number;
  publishable: boolean;
  score: number | null;
  averageCostMargin: number | null;
  averageCost: number | null;
  costUnit: string | null;
};

const freshMaxAgeDays = 210;
const publicationCoverage = 60;
const validDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
const validNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value);

function validReport(report: MinerReport, sector: MinerSectorData): boolean {
  const company = sector.companies.find((item) => item.ticker === report.ticker);
  const unitCompatible = sector.companies.length > 0
    && report.cost > 0
    && report.realizedPrice > 0
    && report.costUnit.length > 0
    && report.priceUnit === report.costUnit;
  return !!company && report.company === company.name && validDate(report.periodEnd)
    && validDate(report.filingDate) && validDate(report.reviewedAt)
    && report.filingDate >= report.periodEnd && report.reviewedAt >= report.filingDate
    && /^https:\/\/.+/i.test(report.sourceUrl)
    && ["USD", "CAD", "AUD"].includes(report.currency)
    && validNumber(report.cost) && validNumber(report.realizedPrice) && unitCompatible
    && (report.previousCost === null || validNumber(report.previousCost))
    && (report.guidanceLow === null || validNumber(report.guidanceLow))
    && (report.guidanceHigh === null || validNumber(report.guidanceHigh))
    && (report.guidanceLow === null || report.guidanceHigh === null || report.guidanceLow <= report.guidanceHigh);
}

function percentileHigherIsBetter(value: number, peers: readonly number[]) {
  if (peers.length === 1) return 50;
  const sorted = [...peers].sort((a, b) => a - b);
  const below = sorted.filter((candidate) => candidate < value).length;
  return below / (sorted.length - 1) * 100;
}

function percentileLowerIsBetter(value: number, peers: readonly number[]) {
  return 100 - percentileHigherIsBetter(value, peers);
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, value));
}

function parseSnapshotFile(): MinerSnapshotFile {
  const data = snapshotData as unknown as MinerSnapshotFile;
  if (data.version !== 1 || !data.sectors) throw new Error("Invalid miner snapshot version");
  return data;
}

export function getMinerSectorModel(commodity: MinerCommodity, asOf = new Date()): MinerSectorModel {
  const data = parseSnapshotFile();
  const sector = data.sectors[commodity];
  if (!sector) throw new Error(`Missing miner sector: ${commodity}`);
  const structurallyValid = sector.reports.filter((report) => validReport(report, sector));
  if (structurallyValid.length !== sector.reports.length) throw new Error(`Invalid miner snapshot in ${commodity}`);
  const asOfDate = asOf.toISOString().slice(0, 10);
  const reports = structurallyValid.filter((report) => report.reviewedAt <= asOfDate);
  const latestByCompany = new Map<string, MinerReport>();
  for (const report of reports.toSorted((a, b) => a.periodEnd.localeCompare(b.periodEnd))) {
    latestByCompany.set(report.ticker, report);
  }
  const latest = [...latestByCompany.values()];
  const comparable = latest.filter((report) => report.currency === "USD"
    && (commodity === "copper" ? ["c1", "c3", "copper-unit-cash", "copper-operating-cash", "copper-net-cash"].includes(report.costBasis)
      : report.costBasis === "aisc" || report.costBasis === "silver-aisc" || report.costBasis === "silver-equivalent-aisc"));
  const margins = comparable.map((report) => (report.realizedPrice - report.cost) / report.realizedPrice);
  const asOfMs = asOf.getTime();
  const miners: ScoredMiner[] = comparable.map((report) => {
    const ageDays = Math.floor((asOfMs - Date.parse(`${report.periodEnd}T00:00:00Z`)) / 86400000);
    const fresh = ageDays >= 0 && ageDays <= freshMaxAgeDays;
    const costMargin = (report.realizedPrice - report.cost) / report.realizedPrice;
    const costTrend = report.previousCost && report.previousCost > 0
      ? (report.cost - report.previousCost) / report.previousCost * 100
      : null;
    const costPeers = comparable.filter((candidate) => candidate.costBasis === report.costBasis).map((candidate) => candidate.cost);
    const peerCostPercentile = costPeers.length > 1 ? percentileLowerIsBetter(report.cost, costPeers) : null;
    const marginScore = clamp((costMargin - 0.2) / 0.6 * 100);
    const marginPercentile = percentileHigherIsBetter(costMargin, margins);
    const trendScore = costTrend === null ? null : clamp(50 - costTrend * 2.5);
    const guidanceMidpoint = report.guidanceLow !== null && report.guidanceHigh !== null
      ? (report.guidanceLow + report.guidanceHigh) / 2
      : null;
    const previousGuidanceMidpoint = report.guidancePreviousLow !== null && report.guidancePreviousHigh !== null
      ? (report.guidancePreviousLow + report.guidancePreviousHigh) / 2
      : null;
    const guidanceScore = guidanceMidpoint !== null && previousGuidanceMidpoint !== null && previousGuidanceMidpoint > 0
      ? clamp(50 - (guidanceMidpoint - previousGuidanceMidpoint) / previousGuidanceMidpoint * 250)
      : null;
    const components = [
      { value: marginScore, weight: 40 },
      { value: peerCostPercentile, weight: 30 },
      { value: trendScore, weight: 20 },
      { value: guidanceScore, weight: 10 },
    ].filter((item): item is { value: number; weight: number } => item.value !== null);
    const weight = components.reduce((total, item) => total + item.weight, 0);
    return {
      ...report, ageDays, fresh, costMargin, costTrend, peerCostPercentile, marginPercentile,
      costScore: weight ? Math.round(components.reduce((total, item) => total + item.value * item.weight, 0) / weight) : null,
    };
  });
  const freshMiners = miners.filter((miner) => miner.fresh && miner.costScore !== null);
  const coveredCompanies = new Set(latest.map((report) => report.ticker)).size;
  const coverage = sector.companies.length ? coveredCompanies / sector.companies.length * 100 : 0;
  const publishable = coverage >= publicationCoverage && freshMiners.length >= Math.ceil(sector.companies.length * 0.6);
  const score = publishable
    ? Math.round(freshMiners.reduce((total, miner) => total + miner.costScore!, 0) / freshMiners.length)
    : null;
  return {
    commodity, reviewedAt: data.reviewedAt, etfs: sector.etfs, companies: sector.companies, miners,
    coveredCompanies, freshCompanies: freshMiners.length, coverage, publishable, score,
    averageCostMargin: freshMiners.length
      ? freshMiners.reduce((total, miner) => total + miner.costMargin, 0) / freshMiners.length
      : null,
    averageCost: freshMiners.length
      ? freshMiners.reduce((total, miner) => total + miner.cost, 0) / freshMiners.length
      : null,
    costUnit: freshMiners[0]?.costUnit ?? null,
  };
}
