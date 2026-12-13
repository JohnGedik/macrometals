import type { Localized } from "@/lib/commodity-score";
import type { Locale } from "@/lib/i18n";

export const minerCommodities = ["gold", "silver", "copper"] as const;
export type MinerCommodity = typeof minerCommodities[number];

type MinerCopy = {
  name: Localized<string>;
  title: Localized<string>;
  description: Localized<string>;
  costBasis: Localized<string>;
  costUnit: Localized<string>;
  costNote: Localized<string>;
};

export const minerConfigurations: Record<MinerCommodity, MinerCopy> = {
  gold: {
    name: { en: "Gold", tr: "Altın", es: "Oro" },
    title: { en: "Gold miners", tr: "Altın madencileri", es: "Mineras de oro" },
    description: {
      en: "A company-level scorecard led by all-in sustaining costs, realized-price margins, operating execution, and capital discipline.",
      tr: "Toplam sürdürülebilir maliyetler, gerçekleşen fiyat marjları, operasyonel uygulama ve sermaye disiplininin yönlendirdiği şirket bazlı puan kartı.",
    },
    costBasis: { en: "All-in sustaining cost", tr: "Toplam sürdürülebilir maliyet", es: "Coste total de mantenimiento (AISC)" },
    costUnit: { en: "USD/oz", tr: "USD/ons" },
    costNote: {
      en: "Gold AISC is compared on a reported per-ounce basis, with by-product credits and company calculation policies retained in provenance.",
      tr: "Altın AISC'si şirket raporlarında bildirilen ons bazında karşılaştırılır; yan ürün kredileri ve şirket hesaplama politikaları kaynak kaydında tutulur.",
      es: "El AISC del oro se compara por onza según los informes de las empresas; los créditos por subproductos y las políticas de cálculo se conservan en el registro de la fuente.",
    },
  },
  silver: {
    name: { en: "Silver", tr: "Gümüş", es: "Plata" },
    title: { en: "Silver miners", tr: "Gümüş madencileri", es: "Mineras de plata" },
    description: {
      en: "A company-level scorecard focused on silver AISC, co-product accounting, realized margins, and operating leverage.",
      tr: "Gümüş AISC'si, yan ürün muhasebesi, gerçekleşen marjlar ve operasyonel kaldıraç odaklı şirket bazlı puan kartı.",
    },
    costBasis: { en: "Silver AISC or equivalent cost basis", tr: "Gümüş AISC veya eşdeğer maliyet tabanı", es: "AISC de la plata o base de costes equivalente" },
    costUnit: { en: "USD/oz", tr: "USD/ons" },
    costNote: {
      en: "Silver-equivalent, gold-equivalent, co-product, and by-product figures remain separate; incomparable bases are not forced into one series.",
      tr: "Gümüş eşdeğeri, altın eşdeğeri, ortak ürün ve yan ürün rakamları ayrı tutulur; karşılaştırılamayan temeller tek seride zorlanmaz.",
      es: "Las cifras equivalentes en plata u oro, los coproductos y los subproductos se mantienen separados; las bases no comparables no se agrupan en una sola serie.",
    },
  },
  copper: {
    name: { en: "Copper", tr: "Bakır", es: "Cobre" },
    title: { en: "Copper miners", tr: "Bakır madencileri", es: "Mineras de cobre" },
    description: {
      en: "A company-level scorecard using C1 and C3 cost metrics, realized margins, production execution, and capital efficiency.",
      tr: "C1 ve C3 maliyet ölçütlerini, gerçekleşen marjları, üretim performansını ve sermaye verimliliğini kullanan şirket bazlı puan kartı.",
    },
    costBasis: { en: "Reported copper cash-cost basis", tr: "Bildirilen bakır nakit maliyeti tabanı", es: "Base de costes de caja del cobre declarada" },
    costUnit: { en: "USD/lb", tr: "USD/libre" },
    costNote: {
      en: "Copper does not use a single AISC convention. Reported unit-net, operating-cash, and C1/C3 bases remain separate and are not placed in one peer-cost ranking.",
      tr: "Bakır için tek bir AISC standardı yoktur. Birim net, faaliyet nakdi ve C1/C3 tabanları ayrı tutulur ve tek akran maliyet sıralamasında birleştirilmez.",
      es: "El cobre no utiliza una única convención AISC. Las bases declaradas de coste neto unitario, coste operativo de caja y C1/C3 se mantienen separadas y no se agrupan en una sola clasificación de costes.",
    },
  },
};

export const minerScoreWeights = [
  {
    id: "cost-margin",
    weight: 45,
    title: { en: "Cost and margin resilience", tr: "Maliyet ve marj dayanıklılığı" },
    description: {
      en: "AISC/C1/C3 level and trend, realized-price margin, peer percentile, guidance revision, and four-quarter durability.",
      tr: "AISC/C1/C3 seviyesi ve eğilimi, gerçekleşen fiyat marjı, sektör yüzdelik dilimi, rehber revizyonu ve dört çeyreklik dayanıklılık.",
    },
  },
  {
    id: "execution",
    weight: 15,
    title: { en: "Production and guidance", tr: "Üretim ve rehber performansı" },
    description: {
      en: "Production growth, delivery versus guidance, cost guidance changes, and operational consistency.",
      tr: "Üretim büyümesi, rehbere göre gerçekleşme, maliyet rehberi değişimleri ve operasyonel tutarlılık.",
    },
  },
  {
    id: "cash-flow",
    weight: 15,
    title: { en: "Cash generation", tr: "Nakit üretimi" },
    description: {
      en: "Operating cash flow, sustaining cash flow, free-cash-flow yield, and capital discipline.",
      tr: "Faaliyet nakit akışı, sürdürülebilir nakit akışı, serbest nakit akışı getirisi ve sermaye disiplini.",
    },
  },
  {
    id: "balance-sheet",
    weight: 10,
    title: { en: "Balance sheet", tr: "Bilanço" },
    description: {
      en: "Net debt, liquidity, maturity profile, refinancing risk, and share dilution.",
      tr: "Net borç, likidite, vade profili, refinansman riski ve hisse sulandırması.",
    },
  },
  {
    id: "valuation",
    weight: 10,
    title: { en: "Valuation", tr: "Değerleme" },
    description: {
      en: "Forward or trailing P/E, EV/EBITDA, and price/free-cash-flow, compared within each miner peer group.",
      tr: "Madenci akran grubu içinde ileri veya geçmiş F/K, FD/FAVÖK ve fiyat/serbest nakit akışı karşılaştırması.",
    },
  },
  {
    id: "market-context",
    weight: 5,
    title: { en: "Market and metal context", tr: "Piyasa ve metal bağlamı" },
    description: {
      en: "Underlying metal backdrop, miner/metal relative strength, volatility, and drawdown recovery.",
      tr: "Dayanak metal görünümü, madenci/metal göreli gücü, oynaklık ve düşüşten toparlanma.",
    },
  },
] as const;

export const aiscSignals = [
  {
    id: "reported-cost",
    title: { en: "Reported cost level", tr: "Bildirilen maliyet seviyesi" },
    detail: { en: "AISC, C1, C3, cash cost, unit, currency, and reporting period directly from company filings.", tr: "Şirket raporlarından doğrudan AISC, C1, C3, nakit maliyet, birim, para birimi ve raporlama dönemi." },
  },
  {
    id: "realized-margin",
    title: { en: "Realized-price margin", tr: "Gerçekleşen fiyat marjı" },
    detail: { en: "(Realized price − reported cost) ÷ realized price, plus dollar cash margin per unit.", tr: "(Gerçekleşen fiyat − bildirilen maliyet) ÷ gerçekleşen fiyat ve birim başına dolar nakit marjı." },
  },
  {
    id: "cost-trend",
    title: { en: "Cost trend", tr: "Maliyet eğilimi" },
    detail: { en: "Quarter-over-quarter, year-over-year, and rolling four-quarter cost changes.", tr: "Çeyreklik, yıllık ve kayan dört çeyreklik maliyet değişimleri." },
  },
  {
    id: "guidance",
    title: { en: "Cost guidance revision", tr: "Maliyet rehberi revizyonu" },
    detail: { en: "Original and latest guidance, midpoint movement, and revision direction.", tr: "İlk ve güncel rehber, orta nokta hareketi ve revizyon yönü." },
  },
  {
    id: "peer-position",
    title: { en: "Peer position", tr: "Akran konumu" },
    detail: { en: "Cost and margin percentiles within a comparable commodity and reporting-basis universe.", tr: "Karşılaştırılabilir emtia ve raporlama tabanındaki maliyet ve marj yüzdelik dilimleri." },
  },
  {
    id: "durability",
    title: { en: "Margin durability", tr: "Marj dayanıklılığı" },
    detail: { en: "Four-quarter consistency, metal-price sensitivity, reserve life, and cost-inflation context.", tr: "Dört çeyreklik tutarlılık, metal fiyat hassasiyeti, rezerv ömrü ve maliyet enflasyonu bağlamı." },
  },
  {
    id: "production",
    title: { en: "Production-adjusted cost", tr: "Üretim ayarlı maliyet" },
    detail: { en: "Cost change considered with production and grade changes, not in isolation.", tr: "Maliyet değişimi üretim ve tenör değişimleriyle birlikte değerlendirilir; tek başına yorumlanmaz." },
  },
  {
    id: "capital",
    title: { en: "Capital and credits", tr: "Sermaye ve krediler" },
    detail: { en: "Sustaining capital embedded in cost and the treatment of by-product or co-product credits.", tr: "Maliyete dahil sürdürülebilir yatırım ile yan veya ortak ürün kredilerinin ele alınışı." },
  },
  {
    id: "breakeven",
    title: { en: "Operating break-even", tr: "Faaliyet başabaş noktası" },
    detail: { en: "Estimated commodity price needed to cover the selected all-in operating cost basis.", tr: "Seçilen toplam faaliyet maliyeti tabanını karşılamak için gereken tahmini emtia fiyatı." },
  },
] as const;

export function isMinerCommodity(value: string): value is MinerCommodity {
  return minerCommodities.includes(value as MinerCommodity);
}

export function getMinerLabel(commodity: MinerCommodity, locale: Locale) {
  return minerConfigurations[commodity].title[locale];
}
