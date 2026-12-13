import Link from "next/link";
import { Info } from "lucide-react";
import { MinerEtfChart } from "@/components/miner-etf-chart";
import type { Locale } from "@/lib/i18n";
import type { MinerSectorModel, ScoredMiner } from "@/lib/miner-model";
import type { MinerEtfMarketData } from "@/lib/indicators";
import {
  aiscSignals, minerCommodities, minerConfigurations, minerScoreWeights, type MinerCommodity,
} from "@/lib/miners-data";

type ScoreWeights = typeof minerScoreWeights;

function relationshipLabel(value: number | null, locale: Locale) {
  if (value === null) return null;
  if (locale === "es") return value >= 0.7 ? "positiva fuerte" : value >= 0.4 ? "positiva moderada" : value >= 0 ? "positiva débil" : "negativa";
  if (value >= 0.7) return locale === "tr" ? "güçlü pozitif" : "strong positive";
  if (value >= 0.4) return locale === "tr" ? "orta düzeyde pozitif" : "moderate positive";
  if (value >= 0) return locale === "tr" ? "zayıf pozitif" : "weak positive";
  return locale === "tr" ? "negatif" : "negative";
}

function executiveProfitabilitySummary(
  model: MinerSectorModel,
  locale: Locale,
  metalName: { en: string; tr: string; es: string },
  leadingMiner: ScoredMiner | undefined,
  downsideMargin: number | null | undefined,
) {
  const averageMargin = model.averageCostMargin === null ? null : (model.averageCostMargin * 100).toFixed(1);
  const stressMargin = downsideMargin == null ? null : (downsideMargin * 100).toFixed(1);
  if (locale === "es") {
    return `Las mineras de ${metalName.es.toLowerCase()} mantienen ${averageMargin !== null && Number(averageMargin) >= 50 ? "una alta rentabilidad" : "su resiliencia operativa"}${averageMargin === null ? "" : `, con estructuras de costes declaradas que indican un margen operativo medio del ${averageMargin.replace(".", ",")} %`}.${leadingMiner ? ` ${leadingMiner.company} destaca como la productora más resistente en costes.` : ""}${stressMargin === null ? "" : ` La empresa mediana mantendría un margen del ${stressMargin.replace(".", ",")} % incluso si el precio de ${metalName.es.toLowerCase()} cayera un 20 %.`}`;
  }
  if (locale === "tr") {
    return `${metalName.tr} madencileri ${averageMargin === null ? "güncel maliyet yapılarıyla faaliyet marjlarını koruyor" : `güncel maliyet yapıları %${averageMargin} ortalama faaliyet marjına işaret ettiği için yüksek kârlılığını koruyor`}.${leadingMiner ? ` ${leadingMiner.company}, en maliyet dayanıklı üretici olarak öne çıkıyor.` : ""}${stressMargin === null ? "" : ` Medyan şirket, ${metalName.tr.toLocaleLowerCase("tr")} fiyatları %20 düşse bile %${stressMargin} marjını koruyabilir.`}`;
  }
  return `${metalName.en} miners remain ${averageMargin !== null && Number(averageMargin) >= 50 ? "highly profitable" : "operationally resilient"}${averageMargin === null ? "" : `, with current reported cost structures implying an average operating margin of ${averageMargin}%`}.${leadingMiner ? ` ${leadingMiner.company} stands out as the most cost-resilient producer.` : ""}${stressMargin === null ? "" : ` The median company would retain a ${stressMargin}% margin even if ${metalName.en.toLowerCase()} prices declined by 20%.`}`;
}

function executiveEtfOutlook(
  etfs: readonly MinerEtfMarketData[],
  locale: Locale,
  metalName: { en: string; tr: string; es: string },
) {
  const first = etfs[0];
  const second = etfs[1];
  if (!first) return null;
  if (!second) {
    if (locale === "es") {
      const valuation = first.priceRatioDiscount === null ? "" : ` Su valoración relativa presenta un ${Math.abs(first.priceRatioDiscount).toFixed(0)} % de ${first.priceRatioDiscount < 0 ? "descuento" : "prima"} frente a la media de 10 años.`;
      return `${first.symbol} mantiene una relación ${relationshipLabel(first.correlation, locale) ?? "no determinada"} con ${metalName.es.toLowerCase()}${first.beta === null ? "" : ` y tiene una beta de ${first.beta.toFixed(2).replace(".", ",")}`}.${valuation}`;
    }
    const valuation = first.priceRatioDiscount === null ? null
      : `${Math.abs(first.priceRatioDiscount).toFixed(0)}% ${first.priceRatioDiscount < 0 ? "discount" : "premium"}`;
    return locale === "tr"
      ? `${first.symbol}, ${metalName.tr.toLocaleLowerCase("tr")} ile ${relationshipLabel(first.correlation, locale) ?? "belirsiz"} korelasyon gösteriyor${first.beta === null ? "" : ` ve ${first.beta.toFixed(2)}x beta taşıyor`}.${valuation ? ` Göreli değerleme 10 yıllık ortalamaya göre ${valuation} seviyesinde.` : ""}`
      : `${first.symbol} maintains a ${relationshipLabel(first.correlation, locale) ?? "limited"} relationship with ${metalName.en.toLowerCase()}${first.beta === null ? "" : ` and carries ${first.beta.toFixed(2)}x beta`}.${valuation ? ` Its relative valuation is at a ${valuation} to the 10-year average.` : ""}`;
  }
  const momentumLeader = first.relativeReturn !== null && second.relativeReturn !== null
    ? (first.relativeReturn >= second.relativeReturn ? first : second)
    : null;
  const valuationLeader = first.priceRatioDiscount !== null && second.priceRatioDiscount !== null
    ? (first.priceRatioDiscount <= second.priceRatioDiscount ? first : second)
    : null;
  const higherBeta = first.beta !== null && second.beta !== null
    ? (Math.abs(first.beta) >= Math.abs(second.beta) ? first : second)
    : null;
  const momentumText = momentumLeader?.relativeReturn === null || momentumLeader === null
    ? ""
    : locale === "es"
      ? `${momentumLeader.symbol} muestra un impulso más fuerte y ${momentumLeader.relativeReturn >= 0 ? "superó" : "quedó por debajo de"} ${metalName.es.toLowerCase()} en ${Math.abs(momentumLeader.relativeReturn).toFixed(1).replace(".", ",")} puntos porcentuales durante el último año.`
    : locale === "tr"
      ? `${momentumLeader.symbol} daha güçlü momentum gösteriyor ve ${metalName.tr.toLocaleLowerCase("tr")} fiyatını son bir yılda ${Math.abs(momentumLeader.relativeReturn).toFixed(1)} yüzde puan ${momentumLeader.relativeReturn >= 0 ? "geride bırakıyor" : "daha az altında kalıyor"}.`
      : `${momentumLeader.symbol} currently exhibits stronger momentum, ${momentumLeader.relativeReturn >= 0 ? "outperforming" : "underperforming"} ${metalName.en.toLowerCase()} by ${Math.abs(momentumLeader.relativeReturn).toFixed(1)} percentage points over the past year.`;
  const valuationText = valuationLeader?.priceRatioDiscount === null || valuationLeader === null
    ? ""
    : locale === "es"
      ? ` Sin embargo, ${valuationLeader.symbol} ofrece la valoración más atractiva${first.priceRatioDiscount !== null && second.priceRatioDiscount !== null ? `: ${first.symbol} cotiza con un ${Math.abs(first.priceRatioDiscount).toFixed(0)} % de ${first.priceRatioDiscount < 0 ? "descuento" : "prima"} y ${second.symbol} con un ${Math.abs(second.priceRatioDiscount).toFixed(0)} % de ${second.priceRatioDiscount < 0 ? "descuento" : "prima"} frente a su valor relativo a largo plazo respecto a ${metalName.es.toLowerCase()}` : ""}.`
    : locale === "tr"
      ? ` Ancak ${valuationLeader.symbol}, uzun vadeli ${metalName.tr.toLocaleLowerCase("tr")} değerlemesine göre %${Math.abs(valuationLeader.priceRatioDiscount).toFixed(0)} ${valuationLeader.priceRatioDiscount < 0 ? "iskonto" : "prim"} ile daha cazip değerleme sunuyor${first.priceRatioDiscount !== null && second.priceRatioDiscount !== null ? `; ${first.symbol} %${Math.abs(first.priceRatioDiscount).toFixed(0)} ${first.priceRatioDiscount < 0 ? "iskontolu" : "primli"}, ${second.symbol} ise %${Math.abs(second.priceRatioDiscount).toFixed(0)} ${second.priceRatioDiscount < 0 ? "iskontolu" : "primli"}` : ""}.`
      : ` However, ${valuationLeader.symbol} offers the more attractive valuation${first.priceRatioDiscount !== null && second.priceRatioDiscount !== null ? `: ${first.symbol} trades at a ${Math.abs(first.priceRatioDiscount).toFixed(0)}% ${first.priceRatioDiscount < 0 ? "discount" : "premium"} and ${second.symbol} at a ${Math.abs(second.priceRatioDiscount).toFixed(0)}% ${second.priceRatioDiscount < 0 ? "discount" : "premium"} versus its long-term relative value to ${metalName.en.toLowerCase()}` : ""}.`;
  const relationshipText = first.correlation === null || second.correlation === null
    ? ""
    : locale === "es"
      ? ` Ambos ETF mantienen una relación ${relationshipLabel(Math.min(first.correlation, second.correlation), locale)} con el precio de ${metalName.es.toLowerCase()} (correlación: ${first.symbol} ${first.correlation.toFixed(2).replace(".", ",")}, ${second.symbol} ${second.correlation.toFixed(2).replace(".", ",")}).`
    : locale === "tr"
      ? ` İki ETF de ${metalName.tr.toLocaleLowerCase("tr")} fiyatlarıyla ${relationshipLabel(Math.min(first.correlation, second.correlation), locale)} ilişki koruyor (${first.symbol} ${first.correlation.toFixed(2)}, ${second.symbol} ${second.correlation.toFixed(2)} korelasyon).`
      : ` Both ETFs maintain a ${relationshipLabel(Math.min(first.correlation, second.correlation), locale)} relationship with ${metalName.en.toLowerCase()} prices (${first.symbol} ${first.correlation.toFixed(2)}, ${second.symbol} ${second.correlation.toFixed(2)} correlation).`;
  const leverageText = higherBeta === null || higherBeta.annualizedVolatility === null
    ? ""
    : locale === "es"
      ? ` ${higherBeta.symbol} ofrece un apalancamiento de ${Math.abs(higherBeta.beta ?? 0).toFixed(2).replace(".", ",")}x a los movimientos del precio de ${metalName.es.toLowerCase()} y una volatilidad correspondientemente mayor (${higherBeta.annualizedVolatility.toFixed(1).replace(".", ",")} % anualizada).`
    : locale === "tr"
      ? ` ${higherBeta.symbol}, ${metalName.tr.toLocaleLowerCase("tr")} fiyat hareketlerine daha fazla kaldıraç ve buna bağlı daha yüksek oynaklık sunuyor.`
      : ` ${higherBeta.symbol} offers ${Math.abs(higherBeta.beta ?? 0).toFixed(2)}x leverage to ${metalName.en.toLowerCase()} price movements and correspondingly higher volatility (${higherBeta.annualizedVolatility.toFixed(1)}% annualized).`;
  return `${momentumText}${valuationText}${relationshipText}${leverageText}`;
}

function executiveBottomLine(
  etfs: readonly MinerEtfMarketData[],
  locale: Locale,
  metalName: { en: string; tr: string; es: string },
) {
  const first = etfs[0];
  const second = etfs[1];
  if (!first) return null;
  if (!second && locale === "es") return `${first.symbol} ofrece exposición cotizada directa al sector de la minería de ${metalName.es.toLowerCase()}; los inversores deben equilibrar el apalancamiento, la valoración relativa y la volatilidad.`;
  if (!second) return locale === "tr"
    ? `${first.symbol}, ${metalName.tr.toLocaleLowerCase("tr")} madenci sektörüne doğrudan ve tekil bir borsada işlem gören maruz kalma sağlar; yatırımcılar kaldıraç, değerleme ve oynaklık arasında denge kurmalıdır.`
    : `${first.symbol} offers direct listed exposure to the ${metalName.en.toLowerCase()} mining sector; investors should balance leverage, relative valuation, and volatility.`;
  const momentumLeader = first.relativeReturn !== null && second.relativeReturn !== null
    ? (first.relativeReturn >= second.relativeReturn ? first : second)
    : first;
  const valuationLeader = first.priceRatioDiscount !== null && second.priceRatioDiscount !== null
    ? (first.priceRatioDiscount <= second.priceRatioDiscount ? first : second)
    : second;
  const higherBeta = first.beta !== null && second.beta !== null
    ? (Math.abs(first.beta) >= Math.abs(second.beta) ? first : second)
    : second;
  if (locale === "es") return `${momentumLeader.symbol} lidera en impulso, mientras que ${valuationLeader.symbol} ofrece la valoración relativa más atractiva.${higherBeta.symbol === valuationLeader.symbol ? ` ${valuationLeader.symbol} ofrece mayor potencial de subida gracias a su mayor apalancamiento y al apoyo de su valoración.` : ""} Los inversores que busquen mayor potencial de rentabilidad pueden preferir ${higherBeta.symbol}, mientras que quienes prioricen la estabilidad y la fuerza de la tendencia pueden preferir ${momentumLeader.symbol}.`;
  return locale === "tr"
    ? `${momentumLeader.symbol} momentum lideri olurken, ${valuationLeader.symbol} değerleme avantajı sağlıyor.${higherBeta.symbol === valuationLeader.symbol ? ` ${valuationLeader.symbol}, daha yüksek kaldıraç ile daha cazip göreli değerlemeyi birleştirerek daha fazla yükseliş potansiyeli sunuyor.` : ""} Daha yüksek getiri potansiyeli arayanlar ${higherBeta.symbol}'yi, istikrar ve trend gücünü önceleyenler ise ${momentumLeader.symbol}'yi değerlendirebilir.`
    : `${momentumLeader.symbol} is the momentum leader, while ${valuationLeader.symbol} offers the more attractive relative valuation.${higherBeta.symbol === valuationLeader.symbol ? ` ${valuationLeader.symbol} provides greater upside potential through stronger leverage and valuation support.` : ""} Investors seeking higher return potential may favor ${higherBeta.symbol}, while those prioritizing stability and trend strength may prefer ${momentumLeader.symbol}.`;
}

function MinerHelpTip({ id, label, text }: { id: string; label: string; text: string }) {
  return <span className="miners-help">
    <button type="button" aria-label={label} aria-describedby={id}><Info size={13} aria-hidden="true" /></button>
    <span className="miners-help-tooltip" id={id} role="tooltip">{text}</span>
  </span>;
}

export function MinersPageIntro({ locale }: { locale: Locale }) {
  return <header className="miners-page-intro">
    <p className="eyebrow">{locale === "tr" ? "Şirket düzeyi araştırma" : "Company-level research"}</p>
    <h1>{locale === "tr" ? "Madenci puan kartları" : "Miner scorecards"}</h1>
    <p>{locale === "tr"
      ? "Metal fiyatını üretime, maliyete, marja ve sermaye disiplinine bağlayan ayrı altın, gümüş ve bakır madencisi puan kartları."
      : "Separate gold, silver, and copper mining-company scorecards connecting metal prices to production, cost, margin, and capital discipline."}</p>
  </header>;
}

export function MinersScoreModel({ locale, weights = minerScoreWeights, overview = false }: {
  locale: Locale; weights?: ScoreWeights; overview?: boolean;
}) {
  return <section className="miners-model-section" aria-labelledby="miners-model-heading">
    <div className="section-heading">
      <div>
        <p className="eyebrow">{locale === "tr" ? "Puan mimarisi" : "Score architecture"}</p>
        <h2 id="miners-model-heading">
          {overview
            ? (locale === "tr" ? "Maliyetlerin ağırlığı yüksek" : "Cost-led by design")
            : (locale === "tr" ? "Madenci puan ağırlıkları" : "Miner score weights")}
          <MinerHelpTip
            id={`miners-${overview ? "overview" : "detail"}-model-help`}
            label={locale === "tr" ? "Puan mimarisi yardımı" : "Score architecture help"}
            text={locale === "tr"
              ? "Ağırlıklar tam modelin hedef tasarımını gösterir. Güncel uygulama yalnızca doğrulanmış maliyet ve marj ayağını puanlar; diğer ayaklar hazır olduğunda ayrı ayrı eklenecektir."
              : "Weights show the target model design. The current implementation scores only the verified cost-and-margin pillar; other pillars will be added separately when their data is ready."}
          />
        </h2>
      </div>
    </div>
    <div className="miners-weight-grid">
      {weights.map((factor) => <article className={factor.id === "cost-margin" ? "miners-weight-card miners-weight-card-primary" : "miners-weight-card"} key={factor.id}>
        <div><span>{factor.title[locale === "es" ? "en" : locale]}</span><strong>{factor.weight}%</strong></div>
        <div className="stress-track" aria-hidden="true"><span style={{ width: `${factor.weight * 2}%` }} /></div>
        <p>{factor.description[locale === "es" ? "en" : locale]}</p>
      </article>)}
    </div>
    <p className="miners-method-note">{locale === "tr"
      ? "AISC/C1/C3 tek bir maliyet seviyesi olarak değil; gerçekleşen fiyat marjı, akran yüzdelik dilimi, yön, rehber revizyonu ve dayanıklılıkla birlikte puanlanır."
      : "AISC/C1/C3 is not scored as a cost level alone; it is evaluated with realized-price margin, peer percentile, direction, guidance revision, and durability."}</p>
  </section>;
}

export function MinersDashboard({ commodity, locale, model, etfs }: {
  commodity: MinerCommodity; locale: Locale; model: MinerSectorModel; etfs: readonly MinerEtfMarketData[];
}) {
  const config = minerConfigurations[commodity];
  const currentIndex = minerCommodities.indexOf(commodity);
  const previous = minerCommodities[(currentIndex + minerCommodities.length - 1) % minerCommodities.length];
  const next = minerCommodities[(currentIndex + 1) % minerCommodities.length];
  const primaryEtf = etfs.find((etf) => etf.symbol === { gold: "GDX", silver: "SIL", copper: "COPX" }[commodity]) ?? etfs[0];
  const metalName = {
    gold: { en: "Gold", tr: "Altın", es: "Oro" },
    silver: { en: "Silver", tr: "Gümüş", es: "Plata" },
    copper: { en: "Copper", tr: "Bakır", es: "Cobre" },
  }[commodity];
  const metalValuationLabel = {
    gold: "Altına Göre Değerleme",
    silver: "Gümüşe Göre Değerleme",
    copper: "Bakıra Göre Değerleme",
  }[commodity];
  const leadingCostMiner = [...model.miners]
    .filter((miner) => miner.fresh && miner.costScore !== null)
    .sort((left, right) => (right.costScore ?? 0) - (left.costScore ?? 0))[0];
  const downsideScenario = model.stressScenarios.find((scenario) => scenario.priceChange === -20);
  const profitabilitySummary = executiveProfitabilitySummary(
    model,
    locale,
    metalName,
    leadingCostMiner,
    downsideScenario?.medianMargin,
  );
  const etfOutlook = executiveEtfOutlook(etfs, locale, metalName);
  const bottomLine = executiveBottomLine(etfs, locale, metalName);
  return <>
    <nav className="miners-sector-tabs" aria-label={locale === "tr" ? "Madenci sayfası seç" : "Select miner page"}>
      {minerCommodities.map((candidate) => <Link key={candidate} href={`/miners/${candidate}`} aria-current={candidate === commodity ? "page" : undefined}>
        {minerConfigurations[candidate].title[locale]}
      </Link>)}
    </nav>

    <section className="miners-etf-strip" aria-label={locale === "es" ? "Resumen ejecutivo de ETF" : locale === "tr" ? "ETF yönetici özeti" : "ETF executive summary"}>
      <section className="miners-etf-executive-summary" aria-label={locale === "es" ? "Resumen ejecutivo" : locale === "tr" ? "Yönetici özeti" : "Executive summary"}>
        <p className="eyebrow">{locale === "es" ? "Resumen ejecutivo" : locale === "tr" ? "Yönetici özeti" : "Executive summary"}</p>
        <h3>{locale === "es" ? `Perspectiva de las mineras de ${metalName.es.toLowerCase()}` : locale === "tr" ? `${metalName.tr} Madencileri Görünümü` : `${metalName.en} Miners Outlook`}</h3>
        <ul className="miners-executive-outlook">
          <li className="miners-executive-lead">{profitabilitySummary}</li>
          {etfOutlook && <li>{etfOutlook}</li>}
          {bottomLine && <li><strong>{locale === "es" ? "En resumen:" : locale === "tr" ? "Alt Çizgi:" : "Bottom Line:"}</strong> {bottomLine}</li>}
          <li className="miners-executive-driver">
            <strong>{locale === "es" ? "Factor principal para las mineras:" : locale === "tr" ? "Madenciler için birincil sürücü:" : "Primary driver for miners:"}</strong> {config.costBasis[locale]}
            <span>{config.costNote[locale]}</span>
            <span>{locale === "es"
              ? `Los informes actuales indican un margen medio de costes ${model.averageCostMargin === null ? "no disponible" : `del ${(model.averageCostMargin * 100).toFixed(1).replace(".", ",")} %`}.${leadingCostMiner ? ` ${leadingCostMiner.company} lidera la resistencia en costes con una puntuación de ${leadingCostMiner.costScore}.` : ""}${downsideScenario?.medianMargin != null ? ` Una caída del 20 % en el precio del metal dejaría el margen declarado mediano en ${(downsideScenario.medianMargin * 100).toFixed(1).replace(".", ",")} %.` : ""}`
              : locale === "tr"
              ? `Güncel raporlarda ortalama maliyet marjı ${model.averageCostMargin === null ? "mevcut değil" : `%${(model.averageCostMargin * 100).toFixed(1)}`}.${leadingCostMiner ? ` ${leadingCostMiner.company}, ${leadingCostMiner.costScore} puanla maliyet dayanıklılığında öne çıkıyor.` : ""}${downsideScenario?.medianMargin != null ? ` %20 metal fiyat düşüşünde medyan rapor marjı %${(downsideScenario.medianMargin * 100).toFixed(1)} olur.` : ""}`
              : `Current reports imply an average cost margin of ${model.averageCostMargin === null ? "unavailable" : `${(model.averageCostMargin * 100).toFixed(1)}%`}.${leadingCostMiner ? ` ${leadingCostMiner.company} leads cost resilience with a score of ${leadingCostMiner.costScore}.` : ""}${downsideScenario?.medianMargin != null ? ` A 20% metal-price decline would leave the median reported margin at ${(downsideScenario.medianMargin * 100).toFixed(1)}%.` : ""}`}</span>
          </li>
        </ul>
      </section>
    </section>

    <header className="miners-sector-header">
      <div>
        <p className="eyebrow">{config.name[locale]} · {locale === "tr" ? "Madenci puan kartı" : "Miner scorecard"}</p>
        <h1>{config.title[locale]}</h1>
        <p>{config.description[locale]}</p>
        <Link className="text-link" href={`/${commodity}`}>{locale === "tr"
          ? `${config.name[locale]} makro görünümünü aç`
          : `Open the ${config.name[locale]} macro view`} ↗</Link>
      </div>
      {primaryEtf && <MinerEtfChart etf={primaryEtf} locale={locale} />}
    </header>

    <section className="miners-etf-strip" aria-label={locale === "tr" ? "ETF metrikleri" : "ETF metrics"}>
      <div className="miners-etf-grid">
        {etfs.map((etf) => {
          const daily = etf.dailyChange === null ? "—" : `${etf.dailyChange >= 0 ? "+" : ""}${etf.dailyChange.toFixed(2)}%`;
          const yearly = etf.oneYearReturn === null ? "—" : `${etf.oneYearReturn >= 0 ? "+" : ""}${etf.oneYearReturn.toFixed(1)}%`;
          const relative = etf.relativeReturn === null ? "—" : `${etf.relativeReturn >= 0 ? "+" : ""}${etf.relativeReturn.toFixed(1)} pp`;
          const observed = etf.observedAt === null ? null : new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-US", {
            month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
          }).format(new Date(etf.observedAt * 1000));
          return <article key={etf.symbol}>
            <div className="miners-etf-symbol">
              <div><strong>{etf.symbol}</strong><span>{etf.shortName}</span></div>
              <b>{etf.price === null ? "—" : `$${etf.price.toFixed(2)}`}</b>
            </div>
            <dl>
              <div><dt>{locale === "tr" ? "Günlük" : "Daily"}</dt><dd className={etf.dailyChange !== null && etf.dailyChange >= 0 ? "metric-positive" : etf.dailyChange !== null ? "metric-negative" : undefined}>{daily}</dd></div>
              <div><dt>{locale === "tr" ? "1 yıl" : "1 year"}</dt><dd className={etf.oneYearReturn !== null && etf.oneYearReturn >= 0 ? "metric-positive" : etf.oneYearReturn !== null ? "metric-negative" : undefined}>{yearly}</dd></div>
              <div><dt>{locale === "tr" ? "Metale göre" : "Vs. metal"}</dt><dd className={etf.relativeReturn !== null && etf.relativeReturn >= 0 ? "metric-positive" : etf.relativeReturn !== null ? "metric-negative" : undefined}>{relative}</dd></div>
            </dl>
            <dl className="miners-etf-risk">
              <div><dt>Beta</dt><dd>{etf.beta?.toFixed(2) ?? "—"}</dd></div>
              <div><dt>{locale === "tr" ? "Korelasyon" : "Correlation"}</dt><dd>{etf.correlation?.toFixed(2) ?? "—"}</dd></div>
              <div><dt>{locale === "tr" ? "Yıllık oynaklık" : "Annual vol."}</dt><dd>{etf.annualizedVolatility === null ? "—" : `${etf.annualizedVolatility.toFixed(1)}%`}</dd></div>
              <div><dt>{locale === "tr" ? "Maks. düşüş" : "Max drawdown"}</dt><dd>{etf.maxDrawdown === null ? "—" : `${etf.maxDrawdown.toFixed(1)}%`}</dd></div>
            </dl>
            <div className="miners-etf-valuation">
              <strong>{locale === "tr" ? metalValuationLabel : `Valuation vs ${metalName.en}`}</strong>
              <dl>
                <div><dt>{locale === "tr" ? `Güncel ${metalName.tr}/${etf.symbol} Oranı` : `Current ${metalName.en}/${etf.symbol} Ratio`}</dt><dd>{etf.priceRatio?.toFixed(2) ?? "—"}</dd></div>
                <div><dt>{locale === "tr" ? "10Y Ortalama" : "10Y Average"}</dt><dd>{etf.averagePriceRatio?.toFixed(2) ?? "—"}</dd></div>
                <div><dt>{locale === "tr" ? "İndirim/Prim" : "Discount/Premium"}</dt><dd className={etf.priceRatioDiscount !== null && etf.priceRatioDiscount < 0 ? "metric-positive" : undefined}>
                  {etf.priceRatioDiscount === null ? "—" : `${etf.priceRatioDiscount > 0 ? "+" : ""}${etf.priceRatioDiscount.toFixed(0)}%`}
                </dd></div>
              </dl>
            </div>
            <p>{observed
              ? (locale === "tr" ? `Son gözlem: ${observed}` : `Observed ${observed}`)
              : (locale === "tr" ? "Piyasa verisi mevcut değil" : "Market data unavailable")}</p>
          </article>;
        })}
      </div>
      <p className="miners-etf-source">{locale === "tr"
        ? "Kaynak izni mevcutsa Yahoo Finance fiyat serileri. ETF fiyatı dayanak metalin spot fiyatı değildir."
        : "Yahoo Finance price series when source permission is enabled. ETF prices are not underlying spot metal prices."}</p>
    </section>

    <section className="miners-score-card" aria-labelledby="miners-score-heading">
      <div>
        <p className="eyebrow">{locale === "tr" ? "Doğrulanmış genel puan" : "Verified overall score"}</p>
        <h2 id="miners-score-heading">
          {model.overallScore !== null
            ? (locale === "tr" ? "Maliyet gücü ve değerleme dengesi" : "Cost strength and valuation balance")
            : model.score !== null
              ? (locale === "tr" ? "Maliyet puanı mevcut; değerleme kapsamı bekleniyor" : "Cost score available; valuation coverage pending")
            : (locale === "tr" ? "Miner puanı için dosya kapsamı hazırlanıyor" : "Miner score filing coverage in progress")}
          <MinerHelpTip
            id={`${commodity}-score-help`}
            label={locale === "tr" ? "Maliyet puanı yardımı" : "Cost score help"}
            text={locale === "tr"
              ? "Genel puan %80 maliyet ve marj puanı ile %20 değerleme puanını birleştirir. Değerleme; ileri veya geçmiş F/K, FD/FAVÖK ve fiyat/serbest nakit akışı akran yüzdelik dilimlerini kullanır. Eksik bileşenler yeniden ağırlıklandırılır."
              : "The overall score combines an 80% cost-and-margin score with a 20% valuation score. Valuation uses forward or trailing P/E, EV/EBITDA, and P/FCF peer percentiles. Missing components are reweighted."}
          />
        </h2>
        <p>{model.overallScore !== null
          ? (locale === "tr" ? "Puan, doğrulanmış şirket temel verileri ile güncel piyasa değerlemesini birleştirir." : "The score combines verified company fundamentals with current market valuation.")
          : model.score !== null
            ? (locale === "tr" ? "Yeterli güncel değerleme verisi henüz alınmadı; maliyet puanı yine ayrı gösteriliyor." : "Sufficient current valuation data is not yet available; the cost score remains shown separately.")
          : (locale === "tr" ? "Puan, seçilen şirket evreninin en az %60’ını kapsayan güncel şirket verisi gelene kadar gösterilmeyecektir." : "The score stays withheld until fresh reviewed data covers at least 60% of the selected company universe.")}</p>
        <p className="miners-score-scope">{locale === "tr"
          ? "Mevcut genel puan yalnızca hazır olan maliyet-marj ve değerleme ayaklarını kullanır; diğer model ayakları ayrıca eklenene kadar dahil değildir."
          : "The current overall score uses only the available cost-margin and valuation pillars; other model pillars remain excluded until implemented separately."}</p>
      </div>
      <div className="miners-score-total">
        <strong>{model.overallScore ?? "—"}</strong>
        <span>/100</span>
        <small>{model.overallScore === null
          ? (locale === "tr" ? "Yeterli kapsam yok" : "Insufficient coverage")
          : (locale === "tr" ? "Genel puan" : "Overall score")}</small>
      </div>
      <dl className="miners-coverage">
        <div><dt>{locale === "tr" ? "Doğrulanmış şirket kapsamı" : "Verified company coverage"}</dt><dd>{Math.round(model.coverage)}%</dd></div>
        <div><dt>{locale === "tr" ? "Maliyet ve marj puanı" : "Cost and margin score"}</dt><dd>{model.score ?? "—"}</dd></div>
        <div><dt>{locale === "tr" ? "Değerleme kapsamı" : "Valuation coverage"}</dt><dd>{Math.round(model.valuationCoverage)}%</dd></div>
        <div><dt>{locale === "tr" ? "Değerleme puanı" : "Valuation score"}</dt><dd>{model.valuationScore ?? "—"}</dd></div>
        <div><dt>{locale === "tr" ? "Ana maliyet tabanı" : "Primary cost basis"}</dt><dd>{config.costBasis[locale]}</dd></div>
        <div><dt>{locale === "tr" ? "Normalize edilmiş birim" : "Normalized unit"}</dt><dd>{config.costUnit[locale]}</dd></div>
        <div><dt>{locale === "tr" ? "Güncel / seçili" : "Fresh / selected"}</dt><dd>{model.freshCompanies}/{model.companies.length}</dd></div>
        <div><dt>{locale === "tr" ? "Genel ağırlık" : "Overall weights"}</dt><dd>{locale === "tr" ? "%80 maliyet · %20 değerleme" : "80% cost · 20% valuation"}</dd></div>
      </dl>
    </section>

    <section className="miners-company-section" aria-labelledby="miners-company-heading">
      <div className="section-heading">
        <div>
          <h2 id="miners-company-heading">
            {locale === "tr" ? "Seçili Büyük Madenciler" : "Selected Big Miners"}
            <MinerHelpTip
              id={`${commodity}-company-help`}
              label={locale === "tr" ? "Şirket tablosu yardımı" : "Company table help"}
              text={locale === "tr"
                ? "Tablo seçili likit üreticiler için son doğrulanmış raporu gösterir. Birim nakit marjı gerçekleşen fiyat eksi bildirilen maliyettir. Karşılaştırılamayan maliyet tabanları aynı akran sıralamasına girmez."
                : "The table shows the latest reviewed report for a selected liquid-producer basket. Cash margin per unit is realized price minus reported cost. Incomparable cost bases are never mixed in the same peer ranking."}
            />
          </h2>
        </div>
        <span>{model.etfs.join(" · ")}</span>
      </div>
      <div className="miners-company-table-wrap">
        <table className="miners-company-table">
          <thead><tr>
            <th>
              {locale === "tr" ? "Şirket" : "Company"}
              <MinerHelpTip id={`${commodity}-column-company`} label={locale === "tr" ? "Şirket sütunu yardımı" : "Company column help"} text={locale === "tr"
                ? "Şirket adı ve borsa sembolü. Raporu bulunan şirket adına tıklanarak kullanılan orijinal kaynak dosyası açılır."
                : "Company name and exchange ticker. When a reviewed report is available, the company name links to the original source filing."} />
            </th>
            <th>
              {locale === "tr" ? "Dönem" : "Period"}
              <MinerHelpTip id={`${commodity}-column-period`} label={locale === "tr" ? "Dönem sütunu yardımı" : "Period column help"} text={locale === "tr"
                ? "Şirketin maliyet, üretim ve marj rakamlarının ait olduğu raporlama döneminin son günü. Dosyalama tarihiyle aynı değildir."
                : "End date of the reporting period for the cost, production, and margin figures. This is not the filing or review date."} />
            </th>
            <th>
              {locale === "tr" ? "Üretim" : "Production"}
              <MinerHelpTip id={`${commodity}-column-production`} label={locale === "tr" ? "Üretim sütunu yardımı" : "Production column help"} text={locale === "tr"
                ? "Şirketin aynı raporda açıkladığı dönem üretimi. Birim, şirket ve metal bazında onaylı kısaltmayla gösterilir; farklı üretim birimleri doğrudan karşılaştırılmaz."
                : "Period production disclosed in the same report. Units retain the issuer's reporting convention; unlike production units are not compared directly."} />
            </th>
            <th>
              {locale === "tr" ? "Maliyet" : "Cost"}
              <MinerHelpTip id={`${commodity}-column-cost`} label={locale === "tr" ? "Maliyet sütunu yardımı" : "Cost column help"} text={locale === "tr"
                ? "Şirketin raporladığı birim maliyet: altın ve gümüşte AISC/eşdeğer, bakırda açıklanan C1, C3 veya nakit maliyet tabanı. Yan ürün kredileri ve muhasebe yöntemi orijinal tanımda tutulur."
                : "Issuer-reported unit cost: AISC or equivalent for gold and silver, and the disclosed C1, C3, or cash-cost basis for copper. By-product credits and accounting policy follow the original definition."} />
            </th>
            <th>
              {locale === "tr" ? "Birim nakit marjı" : "Cash margin/unit"}
              <MinerHelpTip id={`${commodity}-column-cash-margin`} label={locale === "tr" ? "Birim nakit marjı yardımı" : "Cash margin per unit help"} text={locale === "tr"
                ? "Aynı birimde gerçekleşen satış fiyatı eksi bildirilen maliyettir. Örneğin 4.317 − 1.454 = 2.863 USD/ons. Vergi, finansman, sermaye harcaması ve kur farkını kapsamaz."
                : "Realized sale price minus reported cost in the same unit. For example, 4,317 − 1,454 = 2,863 USD/oz. It excludes tax, financing, capital spending, and currency effects."} />
            </th>
            <th>
              {locale === "tr" ? "Maliyet değişimi" : "Cost change"}
              <MinerHelpTip id={`${commodity}-column-cost-change`} label={locale === "tr" ? "Maliyet değişimi yardımı" : "Cost change help"} text={locale === "tr"
                ? "(Güncel maliyet − karşılaştırılabilir önceki maliyet) ÷ önceki maliyet. Negatif değer maliyet düşüşü, pozitif değer maliyet artışıdır. Karşılaştırılabilir önceki dönem yoksa gösterilmez."
                : "(Current cost − comparable prior cost) ÷ prior cost. A negative value means costs fell and a positive value means costs rose. It is omitted without a comparable prior period."} />
            </th>
            <th>
              {locale === "tr" ? "Maliyet rehberi" : "Cost guidance"}
              <MinerHelpTip id={`${commodity}-column-guidance`} label={locale === "tr" ? "Maliyet rehberi yardımı" : "Cost guidance help"} text={locale === "tr"
                ? "Şirketin güncel düşük-yüksek maliyet beklentisi. Parantez içindeki yüzde, güncel rehber orta noktasının önceki orta noktaya göre değişimidir; düşük veya daraltılmış rehber olumlu kabul edilir."
                : "The company's current low-high cost outlook. The percentage in parentheses is the change from the prior guidance midpoint; lower or reduced guidance is treated as favorable."} />
            </th>
            <th>
              {locale === "tr" ? "Fiyat marjı" : "Price margin"}
              <MinerHelpTip id={`${commodity}-column-price-margin`} label={locale === "tr" ? "Fiyat marjı yardımı" : "Price margin help"} text={locale === "tr"
                ? "(Gerçekleşen fiyat − bildirilen maliyet) ÷ gerçekleşen fiyat. Yüksek oran daha geniş maliyet tamponu gösterir ve maliyet puanının marj ayağı için 20%-80% arasında 0-100'e dönüştürülür."
                : "(Realized price − reported cost) ÷ realized price. A higher percentage indicates more cost cushion and is converted from 20%-80% to a 0-100 contribution in the cost score."} />
            </th>
            <th>
              {locale === "tr" ? "F/K" : "P/E"}
              <MinerHelpTip id={`${commodity}-column-pe`} label={locale === "tr" ? "Fiyat kazanç oranı yardımı" : "Price-to-earnings help"} text={locale === "tr"
                ? "Hisse fiyatı ÷ hisse başına tahmini veya gerçekleşen kâr. Pozitif ileri F/K varsa kullanılır; yoksa pozitif geçmiş F/K kullanılır. Daha düşük değer, aynı madenci sektöründeki akranlara göre daha ucuz görülür. Negatif kâr nedeniyle oluşan negatif F/K puanlanmaz; döngüsel kâr ve tek seferlik kalemler oranı bozabilir."
                : "Share price ÷ forecast or reported earnings per share. Positive forward P/E is preferred; positive trailing P/E is the fallback. Lower is considered cheaper versus miners in the same sector. Negative P/E caused by losses is excluded, and cyclical earnings or one-off items can distort this ratio."} />
            </th>
            <th>
              EV/EBITDA
              <MinerHelpTip id={`${commodity}-column-ev-ebitda`} label={locale === "tr" ? "FD FAVÖK oranı yardımı" : "EV to EBITDA help"} text={locale === "tr"
                ? "Şirket değeri (piyasa değeri + borç − nakit) ÷ faiz, vergi, amortisman ve itfa öncesi faaliyet kârı. Sermaye yapısından F/K'dan daha az etkilenir; aynı sektörde daha düşük değer daha ucuz akranı gösterir. Negatif veya eksik FD/FAVÖK hariç tutulur. Madencilikte yüksek yatırım, kur ve emtia-döngüsü kârları karşılaştırmayı etkileyebilir."
                : "Enterprise value (market cap + debt − cash) ÷ earnings before interest, taxes, depreciation, and amortization. It is less sensitive to capital structure than P/E; lower values imply a cheaper sector peer. Missing or negative EV/EBITDA is excluded. Heavy capital spending, FX, and cyclical commodity earnings can affect comparability."} />
            </th>
            <th>
              {locale === "tr" ? "F/SNA" : "P/FCF"}
              <MinerHelpTip id={`${commodity}-column-price-fcf`} label={locale === "tr" ? "Fiyat serbest nakit akışı oranı yardımı" : "Price to free cash flow help"} text={locale === "tr"
                ? "Piyasa değeri ÷ serbest nakit akışı. Düşük oran, piyasadaki değere karşılık daha fazla nakit üretimi anlamına gelir. Yalnızca pozitif son dönem TTM/SNA kullanılır. Nakit harcamaları, işletme sermayesi ve büyük proje yatırımları yıllar arasında geçici değişebildiği için oran tek başına karar ölçütü değildir."
                : "Market capitalization ÷ free cash flow. A lower ratio means the market price buys more cash generation. Only positive trailing-period free cash flow is used. Working-capital swings and major growth projects can temporarily distort annual free cash flow, so this is not a standalone decision metric."} />
            </th>
            <th>
              {locale === "tr" ? "Maliyet puanı" : "Cost score"}
              <MinerHelpTip id={`${commodity}-column-cost-score`} label={locale === "tr" ? "Maliyet puanı yardımı" : "Cost score help"} text={locale === "tr"
                ? "Dört bileşenli 0-100 maliyet puanı: fiyat marjı %40, aynı maliyet tabanındaki akran maliyet konumu %30, maliyet eğilimi %20 ve maliyet rehberi değişimi %10. Eksik bileşenler kalan ağırlıklara göre yeniden ölçeklenir; değerleme içermez."
                : "A 0-100 operating score: price margin 40%, peer cost position within the same cost basis 30%, cost trend 20%, and cost-guidance revision 10%. Missing components are reweighted across available inputs; valuation is excluded."} />
            </th>
            <th>
              {locale === "tr" ? "Değerleme puanı" : "Valuation score"}
              <MinerHelpTip id={`${commodity}-column-valuation-score`} label={locale === "tr" ? "Değerleme puanı yardımı" : "Valuation score help"} text={locale === "tr"
                ? "Aynı emtia sektöründeki pozitif çarpanların yüzdelik sıralamasıyla hesaplanan 0-100 puandır: F/K %40, FD/FAVÖK %30 ve F/SNA %30. Daha düşük çarpan daha yüksek puan verir. Negatif veya eksik çarpan hariç tutulur ve kalanlar yeniden ağırlıklandırılır. Tek şirketlik karşılaştırmada yüzdelik puanı üretilmez."
                : "A 0-100 peer percentile score using positive multiples within the same commodity sector: P/E 40%, EV/EBITDA 30%, and P/FCF 30%. A lower multiple earns a higher score. Negative or missing multiples are excluded and remaining components are reweighted. No percentile score is generated for a single-company peer group."} />
            </th>
            <th className="miners-score-column">
              {locale === "tr" ? "Genel puan" : "Overall score"}
              <MinerHelpTip
                id={`${commodity}-company-score-help`}
                label={locale === "tr" ? "Genel şirket puanı yardımı" : "Overall company score help"}
                text={locale === "tr"
                  ? "Genel puan %80 maliyet ve %20 değerleme puanıdır. Değerleme, negatif veya eksik çarpanları hariç tutar ve kalan F/K, FD/FAVÖK ve F/SNA bileşenlerini yeniden ağırlıklandırır."
                  : "The overall score is 80% cost and 20% valuation. Valuation excludes missing or negative multiples and reweights the available P/E, EV/EBITDA, and P/FCF components."}
              />
            </th>
            <th>
              {locale === "tr" ? "Durum" : "Status"}
              <MinerHelpTip id={`${commodity}-column-status`} label={locale === "tr" ? "Durum sütunu yardımı" : "Status column help"} text={locale === "tr"
                ? "Raporun dönem tarihine göre güncellik durumudur. Güncel: son 210 gün; eski: bu sürenin dışında; rapor bekleniyor: seçili şirket için uygun doğrulanmış maliyet raporu yok. Değerleme durumu ayrıca değerleme kapsamı kartında gösterilir."
                : "Filing freshness based on the reporting-period date. Fresh means within 210 days; stale means older than that; report pending means no compatible reviewed cost filing exists for the selected company. Valuation availability is shown separately in the coverage card."} />
            </th>
          </tr></thead>
          <tbody>{model.companies.map((company) => {
            const miner = model.miners.find((item) => item.ticker === company.ticker);
            return <tr key={company.ticker}>
              <td><strong>{miner
                ? <a href={miner.sourceUrl} target="_blank" rel="noreferrer">{company.name}</a>
                : company.name}</strong><span>{company.ticker}</span></td>
              <td>{miner?.periodEnd ?? "—"}</td>
              <td>{miner?.production !== null && miner?.production !== undefined
                ? `${miner.production.toLocaleString(locale)} ${miner.productionUnit}`
                : "—"}</td>
              <td>{miner ? `${miner.cost.toLocaleString(locale)} ${miner.costUnit}` : "—"}</td>
              <td>{miner ? `${miner.cashMarginPerUnit.toLocaleString(locale, { maximumFractionDigits: 2 })} ${miner.costUnit}` : "—"}</td>
              <td>{miner?.costTrend === null || miner?.costTrend === undefined ? "—" : `${miner.costTrend >= 0 ? "+" : ""}${miner.costTrend.toFixed(1)}%`}</td>
              <td>{miner && miner.guidanceLow !== null && miner.guidanceHigh !== null
                ? `${miner.guidanceLow.toLocaleString(locale)}–${miner.guidanceHigh.toLocaleString(locale)} ${miner.costUnit}${miner.guidanceVariance !== null ? ` (${miner.guidanceVariance >= 0 ? "+" : ""}${miner.guidanceVariance.toFixed(1)}%)` : ""}`
                : "—"}</td>
              <td>{miner ? `${(miner.costMargin * 100).toFixed(1)}%` : "—"}</td>
              <td title={miner?.valuationData?.peBasis ?? undefined}>{miner?.valuationData?.peRatio?.toFixed(1) ?? "—"}</td>
              <td>{miner?.valuationData?.enterpriseToEbitda?.toFixed(1) ?? "—"}</td>
              <td>{miner?.valuationData?.priceToFreeCashFlow?.toFixed(1) ?? "—"}</td>
              <td>{miner?.costScore ?? "—"}</td>
              <td>{miner?.valuationScore ?? "—"}</td>
              <td className="miners-score-column"><strong>{miner?.overallScore ?? "—"}</strong></td>
              <td>{miner?.fresh
                ? <span className="miners-status miners-status-fresh">{locale === "tr" ? "Güncel" : "Fresh"}</span>
                : <span className="miners-status">{miner
                  ? (locale === "tr" ? "Güncelliğini yitirdi" : "Stale")
                  : (locale === "tr" ? "Rapor bekleniyor" : "Report pending")}</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>

    <section className="miners-analysis-grid" aria-label={locale === "tr" ? "Madenci analizi" : "Miner analysis"}>
      <div className="miners-stress-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{locale === "tr" ? "Fiyat hassasiyeti" : "Price sensitivity"}</p>
            <h2>
              {locale === "tr" ? "Metal fiyatı senaryoları" : "Metal-price scenarios"}
              <MinerHelpTip
                id={`${commodity}-stress-help`}
                label={locale === "tr" ? "Fiyat senaryosu yardımı" : "Price scenario help"}
                text={locale === "tr"
                  ? "Her şirketin son gerçekleşen fiyatını belirtilen oranda değiştirir, raporlanan maliyeti sabit tutar ve medyan marjı yeniden hesaplar. Bu basit duyarlılık testi tahmin değildir ve kur, korunma veya maliyet tepkisini modellemez."
                  : "This changes each company's latest realized price by the stated amount, holds reported cost fixed, and recalculates median margin. It is a simple sensitivity test, not a forecast, and does not model FX, hedging, or cost responses."}
              />
            </h2>
          </div>
        </div>
        <div className="miners-stress-grid">
          {model.stressScenarios.map((scenario) => <article key={scenario.priceChange}>
            <span>{scenario.priceChange > 0 ? "+" : ""}{scenario.priceChange}% {locale === "tr" ? "metal fiyatı" : "metal price"}</span>
            <strong>{scenario.medianMargin === null ? "—" : `${(scenario.medianMargin * 100).toFixed(1)}%`}</strong>
            <p>{locale === "tr" ? "medyan fiyat marjı" : "median price margin"}</p>
            <small>{locale === "tr"
              ? `${scenario.negativeMarginCount}/${model.freshCompanies} şirket maliyetin altında`
              : `${scenario.negativeMarginCount}/${model.freshCompanies} companies below cost`}</small>
          </article>)}
        </div>
        <p className="miners-analysis-note">{locale === "tr"
          ? "Gerçekleşen rapor fiyatı değiştirilirken bildirilen maliyet sabit tutulur. Talep, kur, üretim veya hedge etkileri modellenmez."
          : "Reported cost is held fixed while the realized report price changes. Demand, FX, production, and hedge effects are not modeled."}</p>
      </div>

      <div className="miners-distribution-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{locale === "tr" ? "Sektör dağılımı" : "Sector distribution"}</p>
            <h2>
              {locale === "tr" ? "Gerçekleşen fiyat marjı" : "Realized-price margin"}
              <MinerHelpTip
                id={`${commodity}-distribution-help`}
                label={locale === "tr" ? "Marj dağılımı yardımı" : "Margin distribution help"}
                text={locale === "tr"
                  ? "Güncel şirketlerin gerçekleşen fiyat marjlarının düşük, medyan ve yüksek değerlerini gösterir. Fiyat marjı baz farklılıklarını azaltmaya yardımcı olur; küçük seçili örneklem, tüm sektörün istatistiksel temsili değildir."
                  : "Shows the low, median, and high realized-price margins for fresh companies. Margin avoids directly ranking unlike cost bases; the small selected sample is not statistically representative of the entire sector."}
              />
            </h2>
          </div>
        </div>
        <dl className="miners-distribution-stats">
          <div><dt>{locale === "tr" ? "En düşük" : "Low"}</dt><dd>{model.marginDistribution.low === null ? "—" : `${(model.marginDistribution.low * 100).toFixed(1)}%`}</dd></div>
          <div><dt>{locale === "tr" ? "Medyan" : "Median"}</dt><dd>{model.marginDistribution.median === null ? "—" : `${(model.marginDistribution.median * 100).toFixed(1)}%`}</dd></div>
          <div><dt>{locale === "tr" ? "En yüksek" : "High"}</dt><dd>{model.marginDistribution.high === null ? "—" : `${(model.marginDistribution.high * 100).toFixed(1)}%`}</dd></div>
        </dl>
        <div className="miners-distribution-chart">
          {model.miners.filter((miner) => miner.fresh).map((miner) => <div className="miners-distribution-row" key={miner.ticker}>
            <span>{miner.ticker}</span>
            <div><i style={{ left: `${Math.max(0, Math.min(100, miner.costMargin * 100))}%` }} title={`${(miner.costMargin * 100).toFixed(1)}%`} /></div>
            <strong>{(miner.costMargin * 100).toFixed(1)}%</strong>
          </div>)}
        </div>
        <p className="miners-analysis-note">{locale === "tr"
          ? `${model.marginDistribution.sampleSize} güncel şirket; maliyet yüzdelik dilimi yerine fiyat marjı karşılaştırılır.`
          : `${model.marginDistribution.sampleSize} fresh companies; price margin is compared rather than mixing cost bases.`}</p>
      </div>
    </section>

    <MinersScoreModel locale={locale} weights={minerScoreWeights} />

    <section className="miners-signals-section" aria-labelledby="miners-signals-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{locale === "tr" ? "Maliyet veri seti" : "Cost dataset"}</p>
          <h2 id="miners-signals-heading">
            {locale === "tr" ? "Toplanacak AISC sinyalleri" : "AISC signals to collect"}
            <MinerHelpTip
              id={`${commodity}-signals-help`}
              label={locale === "tr" ? "AISC sinyalleri yardımı" : "AISC signals help"}
              text={locale === "tr"
                ? "Bu kartlar hedeflenen temel veri alanlarını açıklar. Her sinyal yalnızca doğrulanmış dosyalardan geldiğinde ve karşılaştırılabilir olduğunda aktif analize dahil edilmelidir; belirtilen tüm sinyaller henüz puana dahil değildir."
                : "These cards describe the intended fundamental dataset. Each signal should enter analysis only after verified filing support and comparability checks; not every listed signal is currently included in the score."}
            />
          </h2>
        </div>
      </div>
      <div className="miners-signal-grid">
        {aiscSignals.map((signal, index) => <article key={signal.id}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <h3>{signal.title[locale === "es" ? "en" : locale]}</h3>
          <p>{signal.detail[locale === "es" ? "en" : locale]}</p>
        </article>)}
      </div>
    </section>

    <section className="miners-filing-state">
      <h2>
        {locale === "tr" ? "Veri ve kaynak standardı" : "Data and source standard"}
        <MinerHelpTip
          id={`${commodity}-source-standard-help`}
          label={locale === "tr" ? "Veri standardı yardımı" : "Data standard help"}
          text={locale === "tr"
            ? "Türetilmiş değerler orijinal rapora, döneme ve birime bağlanır. Eksik, eski veya karşılaştırılamayan değerler tahmin edilmez; kapsamdan çıkarılıp görünür bırakılır."
            : "Derived values remain linked to the original report, period, and unit. Missing, stale, or incomparable figures are not estimated; they are excluded and reflected in coverage."}
        />
      </h2>
      <ul>
        <li>{locale === "tr" ? "Şirket raporu, kazanımlar sunumu veya resmi yatırımcı ilişkileri yayını kaynak kabul edilir." : "Company filings, earnings releases, and official investor-relations publications are required sources."}</li>
        <li>{locale === "tr" ? "Yayınlanan rakam, orijinal birim ve para birimiyle saklanır; normalize edilmiş değer ayrıca hesaplanır." : "Published figures retain their original unit and currency; normalized values are calculated separately."}</li>
        <li>{locale === "tr" ? "Karşılaştırılamayan maliyet tabanları aynı akran dağılımına dahil edilmez." : "Incomparable cost bases are never placed in the same peer distribution."}</li>
        <li>{locale === "tr" ? "Eksik veya güncelliğini yitirmiş rapor kapsamdan çıkarılır ve kapsam yüzdesinde görünür." : "Missing or stale filings are excluded and remain visible in coverage."}</li>
      </ul>
      <p className="miners-disclaimer">{locale === "tr"
        ? "Bu sayfalar araştırma amaçlıdır; yatırım tavsiyesi veya getiri tahmini değildir."
        : "These pages are research tools and are not investment advice or return forecasts."}</p>
    </section>

    <nav className="miners-pagination" aria-label={locale === "tr" ? "Diğer madenci sayfaları" : "Other miner pages"}>
      <Link href={`/miners/${previous}`}>← {minerConfigurations[previous].title[locale]}</Link>
      <Link href={`/miners/${next}`}>{minerConfigurations[next].title[locale]} →</Link>
    </nav>
  </>;
}
