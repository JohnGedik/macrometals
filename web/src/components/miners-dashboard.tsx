import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { MinerSectorModel } from "@/lib/miner-model";
import { MacroSummaryCard } from "@/components/macro-summary-card";
import type { MacroSummaryInput } from "@/lib/macro-summary";
import {
  aiscSignals, minerCommodities, minerConfigurations, minerScoreWeights, type MinerCommodity,
} from "@/lib/miners-data";

type ScoreWeights = typeof minerScoreWeights;
type MinerMacroContext = {
  score: number | null;
  statusLabel: string;
  classification: string;
  effectiveCoverage: number;
  positiveDrivers: readonly { id: string; name: string; contribution: number }[];
  negativeDrivers: readonly { id: string; name: string; contribution: number }[];
  summaryInput: MacroSummaryInput;
  isSample: boolean;
  dataNote?: string;
};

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
        <h2 id="miners-model-heading">{overview
          ? (locale === "tr" ? "Maliyetlerin ağırlığı yüksek" : "Cost-led by design")
          : (locale === "tr" ? "Madenci puan ağırlıkları" : "Miner score weights")}</h2>
      </div>
    </div>
    <div className="miners-weight-grid">
      {weights.map((factor) => <article className={factor.id === "cost-margin" ? "miners-weight-card miners-weight-card-primary" : "miners-weight-card"} key={factor.id}>
        <div><span>{factor.title[locale]}</span><strong>{factor.weight}%</strong></div>
        <div className="stress-track" aria-hidden="true"><span style={{ width: `${factor.weight * 2}%` }} /></div>
        <p>{factor.description[locale]}</p>
      </article>)}
    </div>
    <p className="miners-method-note">{locale === "tr"
      ? "AISC/C1/C3 tek bir maliyet seviyesi olarak değil; gerçekleşen fiyat marjı, akran yüzdelik dilimi, yön, rehber revizyonu ve dayanıklılıkla birlikte puanlanır."
      : "AISC/C1/C3 is not scored as a cost level alone; it is evaluated with realized-price margin, peer percentile, direction, guidance revision, and durability."}</p>
  </section>;
}

export function MinersDashboard({ commodity, locale, model, macro }: {
  commodity: MinerCommodity; locale: Locale; model: MinerSectorModel; macro: MinerMacroContext;
}) {
  const config = minerConfigurations[commodity];
  const currentIndex = minerCommodities.indexOf(commodity);
  const previous = minerCommodities[(currentIndex + minerCommodities.length - 1) % minerCommodities.length];
  const next = minerCommodities[(currentIndex + 1) % minerCommodities.length];
  const strongestSupport = macro.positiveDrivers[0];
  const strongestHeadwind = macro.negativeDrivers[0];
  const macroTone = macro.score === null ? "unavailable"
    : macro.score >= 60 ? "supportive"
    : macro.score <= 40 ? "challenging"
    : "balanced";
  const costTone = model.score === null ? "unavailable"
    : model.score >= 60 ? "supportive"
    : model.score <= 40 ? "challenging"
    : "balanced";
  const combinedRead = macroTone === "unavailable" || costTone === "unavailable"
    ? (locale === "tr"
      ? "Makro veya maliyet kapsamı eksik olduğu için birleşik bir yön sonuca bağlanmıyor."
      : "A combined directional read is withheld because macro or cost coverage is incomplete.")
    : macroTone === costTone
      ? (locale === "tr"
        ? `Makro koşullar ve doğrulanmış madenci maliyetleri aynı ${macroTone === "supportive" ? "destekleyici" : macroTone === "challenging" ? "zorlayıcı" : "dengeli"} yönde görüş sağlıyor.`
        : `Macro conditions and verified miner economics point in the same ${macroTone} direction.`)
      : (locale === "tr"
        ? "Metal makrosu ile şirket maliyetlerinin yönü ayrışıyor; sektör görünümü tek başına metal fiyatından çıkarılmamalı."
        : "The metal macro backdrop and company-cost economics are diverging; the sector cannot be read from metal prices alone.");
  return <>
    <header className="miners-sector-header">
      <div>
        <p className="eyebrow">{config.name[locale]} · {locale === "tr" ? "Madenci puan kartı" : "Miner scorecard"}</p>
        <h1>{config.title[locale]}</h1>
        <p>{config.description[locale]}</p>
      </div>
      <Link className="text-link" href={`/${commodity}`}>{locale === "tr"
        ? `${config.name[locale]} makro görünümünü aç`
        : `Open the ${config.name[locale]} macro view`} ↗</Link>
    </header>

    <nav className="miners-sector-tabs" aria-label={locale === "tr" ? "Madenci sayfası seç" : "Select miner page"}>
      {minerCommodities.map((candidate) => <Link key={candidate} href={`/miners/${candidate}`} aria-current={candidate === commodity ? "page" : undefined}>
        {minerConfigurations[candidate].title[locale]}
      </Link>)}
    </nav>

    <section className="miners-score-card" aria-labelledby="miners-score-heading">
      <div>
        <p className="eyebrow">{locale === "tr" ? "Doğrulanmış maliyet puanı" : "Verified cost score"}</p>
        <h2 id="miners-score-heading">{model.score !== null
          ? (locale === "tr" ? "Maliyet ve marj dayanıklılığı" : "Cost and margin resilience")
          : (locale === "tr" ? "Miner puanı için dosya kapsamı hazırlanıyor" : "Miner score filing coverage in progress")}</h2>
        <p>{model.score !== null
          ? (locale === "tr" ? "Puan, doğrulanmış şirket raporlarından hesaplanan maliyet ve marj dayanıklılığını yansıtır." : "The score reflects cost and margin resilience calculated from verified company reports.")
          : (locale === "tr" ? "Puan, seçilen şirket evreninin en az %60’ını kapsayan güncel şirket verisi gelene kadar gösterilmeyecektir." : "The score stays withheld until fresh reviewed data covers at least 60% of the selected company universe.")}</p>
        <p className="miners-score-scope">{locale === "tr"
          ? "Bu, hedeflenen modelin %45 ağırlıklı maliyet ve marj ayağıdır; diğer %55 henüz birleşik puana dahil edilmez."
          : "This is the 45%-weighted cost and margin pillar; the remaining 55% is not yet included in a composite score."}</p>
      </div>
      <div className="miners-score-total">
        <strong>{model.score ?? "—"}</strong>
        <span>/100</span>
        <small>{model.score === null
          ? (locale === "tr" ? "Yeterli kapsam yok" : "Insufficient coverage")
          : (locale === "tr" ? "Maliyet ve marj puanı" : "Cost and margin score")}</small>
      </div>
      <dl className="miners-coverage">
        <div><dt>{locale === "tr" ? "Doğrulanmış şirket kapsamı" : "Verified company coverage"}</dt><dd>{Math.round(model.coverage)}%</dd></div>
        <div><dt>{locale === "tr" ? "Ana maliyet tabanı" : "Primary cost basis"}</dt><dd>{config.costBasis[locale]}</dd></div>
        <div><dt>{locale === "tr" ? "Normalize edilmiş birim" : "Normalized unit"}</dt><dd>{config.costUnit[locale]}</dd></div>
        <div><dt>{locale === "tr" ? "Güncel / seçili" : "Fresh / selected"}</dt><dd>{model.freshCompanies}/{model.companies.length}</dd></div>
      </dl>
    </section>

    <section className="miners-company-section" aria-labelledby="miners-company-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{locale === "tr" ? "Seçili evren" : "Selected universe"}</p>
          <h2 id="miners-company-heading">{locale === "tr" ? "İlk likit üretici sepeti" : "Initial liquid producer basket"}</h2>
        </div>
        <span>{model.etfs.join(" · ")}</span>
      </div>
      <div className="miners-company-table-wrap">
        <table className="miners-company-table">
          <thead><tr>
            <th>{locale === "tr" ? "Şirket" : "Company"}</th>
            <th>{locale === "tr" ? "Dönem" : "Period"}</th>
            <th>{locale === "tr" ? "Maliyet" : "Cost"}</th>
            <th>{locale === "tr" ? "Fiyat marjı" : "Price margin"}</th>
            <th>{locale === "tr" ? "Puan" : "Score"}</th>
            <th>{locale === "tr" ? "Durum" : "Status"}</th>
          </tr></thead>
          <tbody>{model.companies.map((company) => {
            const miner = model.miners.find((item) => item.ticker === company.ticker);
            return <tr key={company.ticker}>
              <td><strong>{miner
                ? <a href={miner.sourceUrl} target="_blank" rel="noreferrer">{company.name}</a>
                : company.name}</strong><span>{company.ticker}</span></td>
              <td>{miner?.periodEnd ?? "—"}</td>
              <td>{miner ? `${miner.cost.toLocaleString(locale)} ${miner.costUnit}` : "—"}</td>
              <td>{miner ? `${(miner.costMargin * 100).toFixed(1)}%` : "—"}</td>
              <td>{miner?.costScore ?? "—"}</td>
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

    <section className="miners-macro-analysis" aria-labelledby="miners-macro-analysis-heading">
      <h2 className="sr-only" id="miners-macro-analysis-heading">{locale === "tr"
        ? "Makro Göstergelere Dayalı Analizimiz"
        : "Our Analysis Based on Macro Indicators"}</h2>
      {macro.score !== null && <MacroSummaryCard input={macro.summaryInput} locale={locale}
        isSample={macro.isSample} dataNote={macro.dataNote} />}
      <div className="miners-macro-grid">
        <article className="miners-macro-score">
          <span>{config.name[locale]} {locale === "tr" ? "makro puanı" : "macro score"}</span>
          <strong>{macro.score ?? "—"}{macro.score !== null && <small>/100</small>}</strong>
          <b>{macro.score === null
            ? (locale === "tr" ? "Puan mevcut değil" : "Score unavailable")
            : `${macro.statusLabel} · ${macro.classification}`}</b>
          <p>{locale === "tr"
            ? `%${Math.round(macro.effectiveCoverage)} etkin veri kapsamı.`
            : `${Math.round(macro.effectiveCoverage)}% effective data coverage.`}</p>
        </article>
        <article className="miners-macro-driver miners-macro-driver-positive">
          <span>{locale === "tr" ? "En güçlü destek" : "Strongest support"}</span>
          <h3>{strongestSupport?.name ?? (locale === "tr" ? "Destekleyen sürücü yok" : "No supporting driver")}</h3>
          <p>{strongestSupport
            ? (locale === "tr"
              ? `Makro modele ${strongestSupport.contribution.toFixed(1)} puan katkı sağlıyor.`
              : `Contributes ${strongestSupport.contribution.toFixed(1)} points to the macro model.`)
            : (locale === "tr" ? "Uygun ve güncel gösterge katkısı bulunmuyor." : "No eligible fresh indicator contribution is available.")}</p>
        </article>
        <article className="miners-macro-driver miners-macro-driver-negative">
          <span>{locale === "tr" ? "En güçlü karşıt unsur" : "Strongest headwind"}</span>
          <h3>{strongestHeadwind?.name ?? (locale === "tr" ? "Karşıt sürücü yok" : "No adverse driver")}</h3>
          <p>{strongestHeadwind
            ? (locale === "tr"
              ? `Makro modelden ${Math.abs(strongestHeadwind.contribution).toFixed(1)} puan çıkarıyor.`
              : `Subtracts ${Math.abs(strongestHeadwind.contribution).toFixed(1)} points from the macro model.`)
            : (locale === "tr" ? "Uygun ve güncel karşıt gösterge bulunmuyor." : "No eligible fresh adverse indicator is available.")}</p>
        </article>
      </div>
      <div className="miners-macro-synthesis">
        <div>
          <span>{locale === "tr" ? "Birleşik okuma" : "Combined reading"}</span>
          <p>{combinedRead}</p>
        </div>
        <div>
          <span>{locale === "tr" ? "Madenci maliyet durumu" : "Miner cost condition"}</span>
          <strong>{model.score ?? "—"}{model.score !== null && "/100"}</strong>
        </div>
      </div>
      <p className="miners-macro-note">{locale === "tr"
        ? "Bu bölüm metal fiyatını destekleyen veya zayıflatan faktörleri madenci maliyet puanının yanında değerlendirir; iki model tek bir getiri tahminine dönüştürülmez."
        : "This section evaluates factors supporting or pressuring the metal alongside miner cost economics; the two models are not converted into a return forecast."}</p>
      <Link className="text-link miners-macro-link" href={`/${commodity}`}>{locale === "tr" ? "Tüm göstergeleri incele" : "Inspect all indicators"} ↗</Link>
    </section>

    <section className="miners-cost-focus" aria-labelledby="miners-cost-heading">
      <div>
        <p className="eyebrow">{locale === "tr" ? "Merkezi sürücü" : "Primary driver"}</p>
        <h2 id="miners-cost-heading">{config.costBasis[locale]}</h2>
        <p>{config.costNote[locale]}</p>
      </div>
      <div className="miners-cost-formula">
        <span>{locale === "tr" ? "Gerçekleşen fiyat marjı" : "Realized-price margin"}</span>
        <strong>{locale === "tr" ? "(bildirilen fiyat − maliyet) / bildirilen fiyat" : "(reported price − cost) / reported price"}</strong>
      </div>
    </section>

    <MinersScoreModel locale={locale} weights={minerScoreWeights} />

    <section className="miners-signals-section" aria-labelledby="miners-signals-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{locale === "tr" ? "Maliyet veri seti" : "Cost dataset"}</p>
          <h2 id="miners-signals-heading">{locale === "tr" ? "Toplanacak AISC sinyalleri" : "AISC signals to collect"}</h2>
        </div>
      </div>
      <div className="miners-signal-grid">
        {aiscSignals.map((signal, index) => <article key={signal.id}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <h3>{signal.title[locale]}</h3>
          <p>{signal.detail[locale]}</p>
        </article>)}
      </div>
    </section>

    <section className="miners-filing-state">
      <h2>{locale === "tr" ? "Veri ve kaynak standardı" : "Data and source standard"}</h2>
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
