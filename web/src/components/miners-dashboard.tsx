import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { MinerSectorModel } from "@/lib/miner-model";
import {
  aiscSignals, minerCommodities, minerConfigurations, minerScoreWeights, type MinerCommodity,
} from "@/lib/miners-data";

type ScoreWeights = typeof minerScoreWeights;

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

export function MinersDashboard({ commodity, locale, model }: {
  commodity: MinerCommodity; locale: Locale; model: MinerSectorModel;
}) {
  const config = minerConfigurations[commodity];
  const currentIndex = minerCommodities.indexOf(commodity);
  const previous = minerCommodities[(currentIndex + minerCommodities.length - 1) % minerCommodities.length];
  const next = minerCommodities[(currentIndex + 1) % minerCommodities.length];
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
