"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import type { UsDebtSnapshot } from "@/lib/us-debt";
import type { Locale } from "@/lib/i18n";

const copy = {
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
  es: {
    eyebrow: "Monitor macroeconómico en directo",
    title: "Reloj de deuda de EE. UU.",
    subtitle: "Deuda pública total pendiente",
    estimate: "Estimación entre publicaciones diarias del Tesoro",
    asOf: "Última cifra oficial",
    perSecond: "Variación reciente por segundo",
    source: "Datos fiscales del Tesoro de EE. UU.",
    unavailable: "Los datos de deuda del Tesoro no están disponibles temporalmente. Inténtalo de nuevo más tarde.",
    live: "En directo",
  },
} as const;

const compactCopy = {
  en: { title: "U.S. Debt Clock", source: "U.S. Treasury data", unavailable: copy.en.unavailable },
  tr: { title: "ABD Borç Saati", source: "ABD Hazine verileri", unavailable: copy.tr.unavailable },
  es: { title: "Reloj de deuda de EE. UU.", source: "Datos del Tesoro de EE. UU.", unavailable: "Los datos de deuda del Tesoro no están disponibles temporalmente." },
} as const;

function estimateDebt(snapshot: UsDebtSnapshot) {
  const secondsElapsed = Math.max(0, (Date.now() - Date.parse(snapshot.capturedAt)) / 1000);
  return snapshot.amount + (snapshot.dailyChange / 86_400) * secondsElapsed;
}

export function UsDebtClock({ snapshot, locale, compact = false }: { snapshot: UsDebtSnapshot | null; locale: Locale; compact?: boolean }) {
  const t = copy[locale];
  const [amount, setAmount] = useState(() => snapshot?.amount ?? 0);

  useEffect(() => {
    if (!snapshot) return;
    const update = () => setAmount(estimateDebt(snapshot));
    update();
    const interval = window.setInterval(update, 100);
    return () => window.clearInterval(interval);
  }, [snapshot]);

  const localeName = locale === "tr" ? "tr-TR" : locale === "es" ? "es-ES" : "en-US";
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

  if (compact) {
    const text = compactCopy[locale];
    return (
      <article className="home-debt-clock" aria-label={text.title}>
        <h2>{text.title}</h2>
        {snapshot ? <>
          <p className="home-debt-clock-value">{currency.format(Math.round(amount))}</p>
          <a href={snapshot.sourceUrl} target="_blank" rel="noreferrer">
            {text.source} · {asOf}<ExternalLink size={12} />
          </a>
        </> : <p className="home-debt-clock-error" role="status">{text.unavailable}</p>}
      </article>
    );
  }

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
