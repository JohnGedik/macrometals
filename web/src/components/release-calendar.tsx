import type { IndicatorCardData } from "@/lib/indicators";
import { messages, type Locale } from "@/lib/i18n";
import type { ScheduleResult } from "@/lib/release-calendar";

type Release = {
  id: "cftc" | "cpi" | "ppi" | "eia";
  url: string;
  schedule: ScheduleResult;
  indicatorIds: readonly string[];
};

export function ReleaseCalendar({ releases, cards, locale, today }: {
  releases: Release[];
  cards: IndicatorCardData[];
  locale: Locale;
  today: string;
}) {
  const t = messages[locale].releaseCalendar;
  const macro = messages[locale].macro;
  const formatter = new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-US", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  });
  const formatDate = (date: string) => formatter.format(new Date(`${date}T00:00:00Z`));
  return <section className="release-calendar" aria-labelledby="release-calendar-title">
    <div className="section-heading"><div><p className="eyebrow">{t.eyebrow}</p><h2 id="release-calendar-title">{t.title}</h2></div></div>
    <p className="release-calendar-note">{t.note}</p>
    <div className="release-calendar-grid">
      {releases.map((release) => {
        const upcoming = release.schedule.dates.filter((date) => date >= today).slice(0, 3);
        return <article className="release-calendar-card" key={release.id}>
          <h3>{t[release.id]}</h3>
          <p className="release-calendar-label">{t.upcoming}</p>
          {release.schedule.status === "unavailable" ? <p>{t.scheduleUnavailable}</p>
            : upcoming.length ? <ul className="release-calendar-dates">{upcoming.map((date) =>
              <li key={date}><time dateTime={date}>{formatDate(date)}</time></li>)}</ul>
              : <p>{t.noUpcoming}</p>}
          <a href={release.url} target="_blank" rel="noopener noreferrer">{t.officialSchedule}</a>
          {release.indicatorIds.length > 0 && <>
            <p className="release-calendar-label">{t.latest}</p>
            <ul className="release-calendar-observations">{release.indicatorIds.map((id) => {
              const card = cards.find((item) => item.id === id);
              const health = card?.dataHealth;
              const available = card && health?.kind === "sourced" && (health.status === "fresh" || health.status === "stale") && card.value !== "—";
              const period = available ? health.reportingPeriod : undefined;
              const observationDate = available && health.observedAt !== null
                ? formatter.format(new Date(health.observedAt * 1000)) : null;
              const periodLabel = period?.frequency === "monthly"
                ? new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${period.start}T00:00:00Z`))
                : period?.frequency === "annual" ? period.label : period ? period.start === period.end
                  ? formatDate(period.start) : `${formatDate(period.start)} – ${formatDate(period.end)}` : observationDate;
              return <li key={id}>
                <span>{card?.name ?? id}</span>
                {available ? <><strong>{card.value}</strong>
                  <span>{periodLabel ? `${t.observationPeriod}: ${periodLabel}` : t.periodUnknown}
                    {health.status === "stale" ? ` · ${macro.healthStale}` : ""}</span>
                  {health.url ? <a href={health.url} target="_blank" rel="noopener noreferrer">{t.observationSource}: {health.source}</a>
                    : <span>{t.observationSource}: {health.source}</span>}
                </> : <strong>{t.observationUnavailable}</strong>}
              </li>;
            })}</ul>
          </>}
        </article>;
      })}
    </div>
  </section>;
}
