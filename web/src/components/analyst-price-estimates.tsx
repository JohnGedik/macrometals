import { getAnalystEstimates, type AnalystCommodity } from "@/lib/analyst-estimates";
import { messages, type Locale } from "@/lib/i18n";

export async function AnalystPriceEstimates({ commodity, locale }: {
  commodity: AnalystCommodity;
  locale: Locale;
}) {
  const t = messages[locale].macro;
  const estimates = await getAnalystEstimates(commodity);

  return <section className="macro-summary-card analyst-estimates-card" aria-labelledby={`${commodity}-analyst-estimates-title`}>
    <h3 id={`${commodity}-analyst-estimates-title`}>{t.analystEstimatesTitle}</h3>
    {estimates.length > 0 ? <div className="analyst-estimates-table-wrap">
      <table className="analyst-estimates-table">
        <thead>
          <tr>
            <th scope="col">{t.analystName}</th>
            <th scope="col">{t.priceEstimate}</th>
            <th scope="col">{t.timeFrame}</th>
          </tr>
        </thead>
        <tbody>
          {estimates.map((estimate) => <tr key={estimate.id}>
            <td>{estimate.analyst}</td>
            <td>{estimate.priceEstimate}</td>
            <td>{estimate.timeFrame}</td>
          </tr>)}
        </tbody>
      </table>
    </div> : <p className="macro-summary-text">{t.analystEstimatesUnavailable}</p>}
    <p className="macro-summary-footer">
      {t.analystEstimatesDisclosure}
    </p>
  </section>;
}
