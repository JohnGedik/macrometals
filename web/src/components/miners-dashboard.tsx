import Link from "next/link";
import { Info } from "lucide-react";
import { MinerEtfChart } from "@/components/miner-etf-chart";
import type { Locale } from "@/lib/i18n";
import type { MinerSectorModel } from "@/lib/miner-model";
import type { MinerEtfMarketData } from "@/lib/indicators";
import {
  aiscSignals, minerCommodities, minerConfigurations, minerScoreWeights, type MinerCommodity,
} from "@/lib/miners-data";

type ScoreWeights = typeof minerScoreWeights;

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

export function MinersDashboard({ commodity, locale, model, etfs }: {
  commodity: MinerCommodity; locale: Locale; model: MinerSectorModel; etfs: readonly MinerEtfMarketData[];
}) {
  const config = minerConfigurations[commodity];
  const currentIndex = minerCommodities.indexOf(commodity);
  const previous = minerCommodities[(currentIndex + minerCommodities.length - 1) % minerCommodities.length];
  const next = minerCommodities[(currentIndex + 1) % minerCommodities.length];
  const primaryEtf = etfs.find((etf) => etf.symbol === { gold: "GDX", silver: "SIL", copper: "COPX" }[commodity]) ?? etfs[0];
  return <>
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

    <nav className="miners-sector-tabs" aria-label={locale === "tr" ? "Madenci sayfası seç" : "Select miner page"}>
      {minerCommodities.map((candidate) => <Link key={candidate} href={`/miners/${candidate}`} aria-current={candidate === commodity ? "page" : undefined}>
        {minerConfigurations[candidate].title[locale]}
      </Link>)}
    </nav>

    <section className="miners-etf-strip" aria-labelledby="miners-etf-heading">
      <div className="miners-etf-heading">
        <div>
          <p className="eyebrow">{locale === "tr" ? "İşlem gören sektör takip araçları" : "Listed sector vehicles"}</p>
          <h2 id="miners-etf-heading">
            {locale === "tr" ? "Madenci ETF'leri" : "Miner ETFs"}
            <MinerHelpTip
              id={`${commodity}-etf-help`}
              label={locale === "tr" ? "ETF ölçütleri hakkında yardım" : "ETF metrics help"}
              text={locale === "tr"
                ? "Getiriler fiyat serisindendir. Beta ve korelasyon ETF ile dayanak metal vadeli işleminin günlük getirilerini; oynaklık yıllıklandırılmış günlük hareketleri; maksimum düşüş ise son bir yıldaki zirveden kaybı ölçer."
                : "Returns come from price series. Beta and correlation compare daily ETF and underlying metal-futures returns; volatility annualizes daily moves; maximum drawdown measures the worst peak-to-trough loss in the trailing year."}
            />
          </h2>
        </div>
        <span>{locale === "tr" ? "Getiri, dayanak vadeli işlemlere göre pp farkıyla gösterilir." : "Relative return is shown in percentage points versus the underlying futures benchmark."}</span>
      </div>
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
        <p className="eyebrow">{locale === "tr" ? "Doğrulanmış maliyet puanı" : "Verified cost score"}</p>
        <h2 id="miners-score-heading">
          {model.score !== null
            ? (locale === "tr" ? "Maliyet ve marj dayanıklılığı" : "Cost and margin resilience")
            : (locale === "tr" ? "Miner puanı için dosya kapsamı hazırlanıyor" : "Miner score filing coverage in progress")}
          <MinerHelpTip
            id={`${commodity}-score-help`}
            label={locale === "tr" ? "Maliyet puanı yardımı" : "Cost score help"}
            text={locale === "tr"
              ? "Puan gerçekleşen fiyat marjı, aynı maliyet tabanındaki akran maliyet konumu, maliyet eğilimi ve maliyet rehberi değişimini birleştirir. Eksik bileşenler yeniden ağırlıklandırılır ve yorum bir getiri tahmini değildir."
              : "The score combines realized-price margin, peer cost position within the same cost basis, cost trend, and cost-guidance change. Missing components are reweighted; it is an analytical assessment, not a return forecast."}
          />
        </h2>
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
          <h2 id="miners-company-heading">
            {locale === "tr" ? "İlk likit üretici sepeti" : "Initial liquid producer basket"}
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
            <th>{locale === "tr" ? "Şirket" : "Company"}</th>
            <th>{locale === "tr" ? "Dönem" : "Period"}</th>
            <th>{locale === "tr" ? "Üretim" : "Production"}</th>
            <th>{locale === "tr" ? "Maliyet" : "Cost"}</th>
            <th>{locale === "tr" ? "Birim nakit marjı" : "Cash margin/unit"}</th>
            <th>{locale === "tr" ? "Maliyet değişimi" : "Cost change"}</th>
            <th>{locale === "tr" ? "Maliyet rehberi" : "Cost guidance"}</th>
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
        <h2 id="miners-cost-heading">
          {config.costBasis[locale]}
          <MinerHelpTip
            id={`${commodity}-cost-help`}
            label={locale === "tr" ? "Maliyet tabanı yardımı" : "Cost basis help"}
            text={locale === "tr"
              ? "Maliyet şirketin raporladığı birim ve muhasebe politikasını korur. AISC, C1, nakit maliyet ve eşdeğer bazlar aynı şey değildir; bu nedenle orijinal birim ve yan ürün kredileri kaynak notuyla birlikte kalır."
              : "Cost preserves the issuer's reported basis and accounting policy. AISC, C1, cash cost, and equivalent-ounce figures are not interchangeable, so original units and by-product-credit treatment remain in the source notes."}
          />
        </h2>
        <p>{config.costNote[locale]}</p>
      </div>
      <div className="miners-cost-formula">
        <span>
          {locale === "tr" ? "Gerçekleşen fiyat marjı" : "Realized-price margin"}
          <MinerHelpTip
            id={`${commodity}-margin-help`}
            label={locale === "tr" ? "Gerçekleşen fiyat marjı yardımı" : "Realized-price margin help"}
            text={locale === "tr"
              ? "Gerçekleşen satış fiyatı ile aynı birimdeki raporlanan maliyet arasındaki yüzde farktır. Yüksek değer daha fazla maliyet tamponu gösterir; bununla birlikte kur, korunma, üretim karışımı ve dönem dışı kalemler etkili olabilir."
              : "The percentage difference between the realized sale price and reported cost in the same unit. A higher value indicates more cost cushion, but FX, hedges, product mix, and non-recurring items can affect the comparison."}
          />
        </span>
        <strong>{locale === "tr" ? "(bildirilen fiyat − maliyet) / bildirilen fiyat" : "(reported price − cost) / reported price"}</strong>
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
          <h3>{signal.title[locale]}</h3>
          <p>{signal.detail[locale]}</p>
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
