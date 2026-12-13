"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import type { UsDebtSnapshot } from "@/lib/us-debt";
import type { Locale } from "@/lib/i18n";

const copy: Partial<Record<Locale, any>> & { en: any; tr: any } = {
  en: {
    eyebrow: "Live macro monitor",
    title: "US Debt Clock",
    subtitle: "Total public debt outstanding",
    estimate: "Estimated between daily Treasury releases",
    asOf: "Latest official figure",
    perSecond: "Recent change per second",
    source: "U.S. Treasury Fiscal Data",
    unavailable: "Treasury debt data is temporarily unavailable. Please check back shortly.",
    live: "Live",
  },
  tr: {
    eyebrow: "Canlı makro monitör",
    title: "ABD Borç Saati",
    subtitle: "Toplam kamu borcu",
    estimate: "Hazine'nin günlük verileri arasında tahmini değer",
    asOf: "Son resmî rakam",
    perSecond: "Son dönemde saniyelik değişim",
    source: "ABD Hazine Mali Verileri",
    unavailable: "Hazine borç verisine geçici olarak ulaşılamıyor. Lütfen daha sonra tekrar deneyin.",
    live: "Canlı",
  },
} as const;

function estimateDebt(snapshot: UsDebtSnapshot) {
  const secondsElapsed = Math.max(0, (Date.now() - Date.parse(snapshot.capturedAt)) / 1000);
  return snapshot.amount + (snapshot.dailyChange / 86_400) * secondsElapsed;
}

export function UsDebtClock({ snapshot, locale }: { snapshot: UsDebtSnapshot | null; locale: Locale }) {
  const t = copy[locale === "es" ? "en" : locale];
  const [amount, setAmount] = useState(() => snapshot?.amount ?? 0);

  useEffect(() => {
    if (!snapshot) return;
    const update = () => setAmount(estimateDebt(snapshot));
    update();
    const interval = window.setInterval(update, 100);
    return () => window.clearInterval(interval);
  }, [snapshot]);

  const localeName = locale === "tr" ? "tr-TR" : "en-US";
  const currency = new Intl.NumberFormat(localeName, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  });
  const asOf = snapshot
    ? new Intl.DateTimeFormat(localeName, { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${snapshot.recordDate}T00:00:00Z`))
    : null;

  return (
    <article className={`us-debt-clock${snapshot ? "" : " us-debt-clock--unavailable"}`}>
      <div className="us-debt-clock-heading">
        <div>
          <p className="eyebrow eyebrow-light">{t.eyebrow}</p>
          <h2>{t.title}</h2>
          <p>{t.subtitle}</p>
        </div>
        <span className="us-debt-clock-live"><i aria-hidden="true" />{snapshot ? t.live : "—"}</span>
      </div>

      {snapshot ? <>
        <div className="us-debt-clock-value" aria-label={`${currency.format(Math.round(amount))} ${t.estimate}`}>
          {currency.format(Math.round(amount))}
        </div>
        <div className="us-debt-clock-meta">
          <div><span>{t.asOf}</span><strong>{currency.format(snapshot.amount)}</strong><small>{asOf}</small></div>
          <div><span>{t.perSecond}</span><strong>{currency.format(snapshot.dailyChange / 86_400)}</strong><small>{t.estimate}</small></div>
        </div>
        <div className="us-debt-clock-source">
          <a href={snapshot.sourceUrl} target="_blank" rel="noreferrer">{t.source}<ExternalLink size={13} /></a>
          <span>{snapshot.recordDate}</span>
        </div>
      </> : <p className="us-debt-clock-error" role="status">{t.unavailable}</p>}
    </article>
  );
}
