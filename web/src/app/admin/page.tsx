import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { deleteAnalystEstimateAction, deleteLiveNewsAction, moderateReportAction, saveAnalystEstimateAction, saveLiveNewsAction, saveSiteSectionAction } from "@/app/admin/actions";
import { getAllAnalystEstimates, type AnalystCommodity, type AnalystEstimate } from "@/lib/analyst-estimates";
import { isSiteAdmin } from "@/lib/admin";
import { getAllLiveNews, liveNewsSurfaces, type LiveNewsItem } from "@/lib/live-news";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPerformanceJobHealth, getPerformanceSystemProgress } from "@/lib/model-performance-health";
import { articleTitleText } from "@/lib/article-title";
import { getSiteSection, SITE_SECTION_MAX_LENGTH, type SiteSection } from "@/lib/site-section";
import { getNewsletterDeliveryStatus } from "@/lib/newsletter";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Site administration",
  robots: { index: false, follow: false },
};

type Report = {
  id: string;
  reporter_id: string;
  target_type: "article" | "discussion" | "reply";
  target_id: string;
  reason: string;
  created_at: string;
  resolution: string;
};

type ModerationContent = {
  title: string;
  body: string;
  href: string;
};

function excerpt(value: string, length = 280) {
  return value.length > length ? `${value.slice(0, length).trimEnd()}…` : value;
}

function EstimateForm({ commodity, estimate }: { commodity: AnalystCommodity; estimate?: AnalystEstimate }) {
  const prefix = estimate?.id ?? `${commodity}-new`;
  return <form className="admin-estimate-form" action={saveAnalystEstimateAction}>
    <input type="hidden" name="estimate_id" value={estimate?.id ?? ""} />
    <input type="hidden" name="commodity" value={commodity} />
    <label htmlFor={`${prefix}-analyst`}>Analyst
      <input id={`${prefix}-analyst`} name="analyst" defaultValue={estimate?.analyst} placeholder="JPMorgan" />
    </label>
    <label htmlFor={`${prefix}-price`}>Price Estimate
      <input id={`${prefix}-price`} name="price_estimate" defaultValue={estimate?.priceEstimate} placeholder="$3,500/oz" />
    </label>
    <label htmlFor={`${prefix}-time`}>Time Frame
      <input id={`${prefix}-time`} name="time_frame" defaultValue={estimate?.timeFrame} placeholder="End of 2026" />
    </label>
    <label htmlFor={`${prefix}-order`}>Display Order
      <input id={`${prefix}-order`} name="sort_order" type="number" defaultValue={estimate?.sortOrder ?? 0} />
    </label>
    <div className="admin-estimate-form-actions">
      <button className="button-primary" type="submit">{estimate ? "Save changes" : "Add estimate"}</button>
    </div>
  </form>;
}

function SiteSectionForm({ section }: { section: SiteSection | null }) {
  return <form className="admin-news-form" action={saveSiteSectionAction}>
    <input type="hidden" name="key" value="home-intro" />
    <label htmlFor="home-intro-markdown-en">English Markdown
      <textarea id="home-intro-markdown-en" name="content_markdown" maxLength={SITE_SECTION_MAX_LENGTH} rows={4}
        defaultValue={section?.contentMarkdown ?? ""} placeholder={"# Read the macro signals behind gold, silver, copper, and oil."} />
    </label>
    <label htmlFor="home-intro-markdown-tr">Turkish Markdown
      <textarea id="home-intro-markdown-tr" name="content_markdown_tr" maxLength={SITE_SECTION_MAX_LENGTH} rows={4}
        defaultValue={section?.contentMarkdownTr ?? ""} placeholder={"# Altın, gümüş, bakır ve petrolün ardındaki makro sinyalleri okuyun."} />
    </label>
    <label htmlFor="home-intro-markdown-es">Spanish Markdown
      <textarea id="home-intro-markdown-es" name="content_markdown_es" maxLength={SITE_SECTION_MAX_LENGTH} rows={4}
        defaultValue={section?.contentMarkdownEs ?? ""} placeholder={"# Lea las señales macro detrás del oro, la plata, el cobre y el petróleo."} />
    </label>
    <div className="admin-news-form-actions">
      <button className="button-primary" type="submit">Save top section</button>
    </div>
  </form>;
}

function LiveNewsForm({ item }: { item?: LiveNewsItem }) {
  const prefix = item?.id ?? "new-live-news";
  return <form className="admin-news-form" action={saveLiveNewsAction}>
    <input type="hidden" name="news_id" value={item?.id ?? ""} />
    <label htmlFor={`${prefix}-title`}>English headline
      <input id={`${prefix}-title`} name="title" required maxLength={140} defaultValue={item?.title} placeholder="Market-moving headline" />
    </label>
    <label htmlFor={`${prefix}-content`}>English news text (Markdown)
      <textarea id={`${prefix}-content`} name="content_markdown" required maxLength={12000} rows={item ? 5 : 7}
        defaultValue={item?.contentMarkdown} placeholder={"**Key point** with [source](https://example.com)"} />
    </label>
    <label htmlFor={`${prefix}-title-tr`}>Turkish headline
      <input id={`${prefix}-title-tr`} name="title_tr" maxLength={140} defaultValue={item?.titleTr ?? ""} placeholder="Piyasaları etkileyen başlık" />
    </label>
    <label htmlFor={`${prefix}-content-tr`}>Turkish news text (Markdown)
      <textarea id={`${prefix}-content-tr`} name="content_markdown_tr" maxLength={12000} rows={item ? 5 : 7}
        defaultValue={item?.contentMarkdownTr ?? ""} placeholder={"**Önemli nokta** ve [kaynak](https://example.com)"} />
    </label>
    <fieldset className="admin-news-surfaces">
      <legend>Show on</legend>
      <div>
        {liveNewsSurfaces.map((surface) => <label key={surface}>
          <input type="checkbox" name="surfaces" value={surface} defaultChecked={item?.surfaces.includes(surface)} />
          <span>{surface === "geopolitics" ? "Geopolitics" : surface[0].toUpperCase() + surface.slice(1)}</span>
        </label>)}
      </div>
    </fieldset>
    <label htmlFor={`${prefix}-order`}>Display Order
      <input id={`${prefix}-order`} name="sort_order" type="number" defaultValue={item?.sortOrder ?? 0} />
    </label>
    <div className="admin-news-form-actions">
      <button className="button-primary" type="submit">{item ? "Save changes" : "Add live news"}</button>
    </div>
  </form>;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?error=Supabase+is+not+configured");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!isSiteAdmin(user)) redirect("/");

  const [{ data: reports, error }, params, estimates, liveNews, homeIntro, newsletterStatus, performanceHealth, performanceProgress] = await Promise.all([
    supabase.from("community_reports")
      .select("id, reporter_id, target_type, target_id, reason, created_at, resolution")
      .eq("resolution", "pending")
      .order("created_at", { ascending: true }),
    searchParams,
    getAllAnalystEstimates(),
    getAllLiveNews(),
    getSiteSection("home-intro"),
    getNewsletterDeliveryStatus(),
    getPerformanceJobHealth().catch((healthError) => {
      console.error("Could not load performance administration health", healthError instanceof Error ? healthError.message : "Unknown error");
      return null;
    }),
    getPerformanceSystemProgress().catch((progressError) => {
      console.error("Could not load performance administration progress", progressError instanceof Error ? progressError.message : "Unknown error");
      return null;
    }),
  ]);
  if (error) throw new Error("Could not load moderation reports.");

  const pending = (reports ?? []) as Report[];
  const commodities: { id: AnalystCommodity; label: string }[] = [
    { id: "gold", label: "Gold" },
    { id: "silver", label: "Silver" },
    { id: "copper", label: "Copper" },
    { id: "oil", label: "Oil" },
  ];
  const reporterIds = [...new Set(pending.map((report) => report.reporter_id))];
  const articleIds = pending.filter((report) => report.target_type === "article").map((report) => report.target_id);
  const discussionIds = pending.filter((report) => report.target_type === "discussion").map((report) => report.target_id);
  const replyIds = pending.filter((report) => report.target_type === "reply").map((report) => report.target_id);
  const [reporterResult, articleResult, discussionResult, replyResult] = await Promise.all([
    reporterIds.length ? supabase.from("profiles").select("id, display_name, username").in("id", reporterIds) : { data: [] },
    articleIds.length ? supabase.from("articles").select("id, title, slug, body").in("id", articleIds) : { data: [] },
    discussionIds.length ? supabase.from("discussion_posts").select("id, title, content").in("id", discussionIds) : { data: [] },
    replyIds.length ? supabase.from("discussion_replies").select("id, content, post_id").in("id", replyIds) : { data: [] },
  ]);
  const reporters = new Map((reporterResult.data ?? []).map((profile) => [profile.id, profile]));
  const content = new Map<string, ModerationContent>([
    ...(articleResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: articleTitleText(item.title), body: item.body, href: `/articles/${item.slug}` }]),
    ...(discussionResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: item.title, body: item.content, href: `/discussions/${item.id}` }]),
    ...(replyResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: "Discussion reply", body: item.content, href: `/discussions/${item.post_id}` }]),
  ]);

  return (
    <section className="community-page content-width admin-page">
      <div className="section-kicker"><span className="eyebrow">Site administration</span><span className="kicker-line" /></div>
      <h1>Moderation queue</h1>
      <section aria-labelledby="performance-health-title">
        <h2 id="performance-health-title">Model performance job</h2>
        {!performanceHealth ? <p role="alert">Health unavailable. Check the database configuration and migrations.</p>
          : !performanceHealth.job ? <p role="alert">No job has been recorded.</p>
          : <>
            <p role="status">{performanceHealth.healthy ? "Healthy" : "Needs attention"} ·
              Last run: {performanceHealth.job.started_at} · {performanceHealth.job.status} ·
              Snapshot date: {performanceHealth.job.snapshot_date}</p>
            <p>System snapshots: {performanceHealth.job.system_results.map(({ metal, status }) => `${metal}: ${status}`).join(" · ") || "not completed"}</p>
            <p>Snapshot failures: {performanceHealth.job.snapshot_failures ?? "unknown"} ·
              Evaluations updated: {performanceHealth.job.evaluations_updated ?? "unknown"} ·
              Recent unresolved 7D results: {performanceHealth.pending}</p>
          </>}
        {performanceHealth && performanceHealth.pendingSamples.length > 0 &&
          <ul>{performanceHealth.pendingSamples.map((item) => <li key={`${item.metal}-${item.snapshotDate}`}>
            {item.metal}, prediction {item.snapshotDate}: {item.reason}.
          </li>)}</ul>}
        {!performanceProgress ? <p role="alert">Snapshot progress unavailable.</p> :
          <ul>{performanceProgress.map((item) => <li key={item.metal}>
            {item.metal}: last valid score and price {item.lastSnapshot ?? "none"}; latest 7D evaluated prediction {item.lastEvaluatedPrediction ?? "none"}.
          </li>)}</ul>}
      </section>
      <p className="muted-copy">Review reports, remove inappropriate community content, or dismiss reports. Deleted content cannot be restored here.</p>
      {params.error && !params.error.includes("estimate") && params.error !== "failed" && <p className="form-alert error" role="alert">The moderation action could not be completed.</p>}
      {params.notice === "resolved" && <p className="form-alert success" role="status">Report resolved.</p>}
      {params.error?.includes("estimate") ? <p className="form-alert error" role="alert">The analyst estimate could not be saved. Apply the latest Supabase migration and try again.</p> : null}
      {params.notice?.startsWith("estimate-") && <p className="form-alert success" role="status">Analyst estimates updated.</p>}
      {params.error?.includes("news") && <p className="form-alert error" role="alert">The live news action could not be completed.</p>}
      {params.notice?.startsWith("news-") && <p className="form-alert success" role="status">Live news updated.</p>}
      {params.error?.includes("section") && <p className="form-alert error" role="alert">{params.error === "invalid-section" ? `The top section must not exceed ${SITE_SECTION_MAX_LENGTH.toLocaleString("en-US")} characters per language.` : "The top section could not be saved. Apply the latest Supabase migration and try again."}</p>}
      {params.notice === "section-saved" && <p className="form-alert success" role="status">Top section updated.</p>}
      <div className="admin-report-summary">
        <strong>{pending.length}</strong>
        <span>pending {pending.length === 1 ? "report" : "reports"}</span>
      </div>
      {pending.length ? <div className="admin-report-list">
        {pending.map((report) => {
          const item = content.get(report.target_id);
          const reporter = reporters.get(report.reporter_id);
          return <article className="admin-report-card" key={report.id}>
            <div className="admin-report-heading">
              <div><span className="eyebrow">{report.target_type}</span><h2>{item?.title ?? "Content no longer available"}</h2></div>
              <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>
            </div>
            {item?.body && <p className="admin-content-preview">{excerpt(item.body)}</p>}
            <div className="admin-report-reason"><strong>Report</strong><p>{report.reason}</p><span>Submitted by {reporter?.display_name ?? reporter?.username ?? "Member"}</span></div>
            <div className="admin-report-actions">
              {item?.href && <Link className="button-secondary" href={item.href}>Open content</Link>}
              <form action={moderateReportAction}>
                <input type="hidden" name="report_id" value={report.id} />
                <input type="hidden" name="target_type" value={report.target_type} />
                <input type="hidden" name="target_id" value={report.target_id} />
                <button className="button-secondary" type="submit" name="moderation_action" value="dismiss">Dismiss report</button>
                <button className="button-primary" type="submit" name="moderation_action" value="remove" disabled={!item}>Remove content</button>
              </form>
            </div>
          </article>;
        })}
      </div> : <p className="empty-state">There are no pending reports.</p>}
      <section className="admin-estimates" aria-labelledby="admin-estimates-title">
        <div className="section-kicker"><span className="eyebrow">Commodity pages</span><span className="kicker-line" /></div>
        <h2 id="admin-estimates-title">Major Analyst Price Estimates</h2>
        <p className="muted-copy">Add or update the public analyst forecasts shown on each commodity tab.</p>
        <div className="admin-estimate-groups">
          {commodities.map(({ id, label }) => {
            const rows = estimates.filter((estimate) => estimate.commodity === id);
            return <section className="admin-estimate-group" key={id}>
              <div className="admin-estimate-group-heading">
                <h3>{label}</h3>
                <span>{rows.length} {rows.length === 1 ? "estimate" : "estimates"}</span>
              </div>
              <div className="admin-estimate-existing">
                {rows.map((estimate) => <div className="admin-estimate-row" key={estimate.id}>
                  <EstimateForm commodity={id} estimate={estimate} />
                  <form action={deleteAnalystEstimateAction}>
                    <input type="hidden" name="estimate_id" value={estimate.id} />
                    <input type="hidden" name="commodity" value={id} />
                    <button className="button-secondary" type="submit">Delete</button>
                  </form>
                </div>)}
              </div>
              <details className="admin-estimate-add">
                <summary>Add {label.toLowerCase()} estimate</summary>
                <EstimateForm commodity={id} />
              </details>
            </section>;
          })}
        </div>
      </section>
      <section className="admin-live-news" aria-labelledby="admin-newsletter-status-title">
        <div className="section-kicker"><span className="eyebrow">Email delivery</span><span className="kicker-line" /></div>
        <h2 id="admin-newsletter-status-title">Daily newsletter</h2>
        <p className="muted-copy">Configured delivery mode: <strong>{newsletterStatus.mode}</strong>. Active subscribers: <strong>{newsletterStatus.mode === "live" ? newsletterStatus.activeSubscribers : "hidden in test mode"}</strong>.</p>
        <ul>
          <li>Resend API key: {newsletterStatus.configured.resendApiKey ? "configured" : "missing"}</li>
          <li>Verified sender: {newsletterStatus.configured.fromEmail ? "configured" : "missing"}</li>
          <li>Cron secret: {newsletterStatus.configured.cronSecret ? "configured" : "missing"}</li>
          <li>Test recipient: {newsletterStatus.configured.testRecipient ? "configured" : "missing"}</li>
        </ul>
      </section>
      <section className="admin-live-news" aria-labelledby="admin-site-section-title">
        <div className="section-kicker"><span className="eyebrow">Site content</span><span className="kicker-line" /></div>
        <h2 id="admin-site-section-title">Top section</h2>
        <p className="muted-copy">Use a short localized Markdown headline with an optional one- or two-line summary (600 characters maximum). Leave a language blank to use English.</p>
        <div className="admin-news-add">
          <SiteSectionForm section={homeIntro} />
        </div>
      </section>
      <section className="admin-live-news" aria-labelledby="admin-live-news-title">
        <div className="section-kicker"><span className="eyebrow">Site content</span><span className="kicker-line" /></div>
        <h2 id="admin-live-news-title">Live News</h2>
        <p className="muted-copy">Publish compact English and Turkish Markdown updates to one or more analysis screens. Turkish readers see English when a Turkish translation is blank.</p>
        <details className="admin-news-add" open={liveNews.length === 0}>
          <summary>Add live news</summary>
          <LiveNewsForm />
        </details>
        <div className="admin-news-list">
          {liveNews.map((item) => <article className="admin-news-card" key={item.id}>
            <div className="admin-news-card-heading">
              <div><h3>{item.title}</h3><p>{item.surfaces.map((surface) => surface === "geopolitics" ? "Geopolitics" : surface[0].toUpperCase() + surface.slice(1)).join(" · ")}</p></div>
              <time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>
            </div>
            <LiveNewsForm item={item} />
            <form action={deleteLiveNewsAction} className="admin-news-delete">
              <input type="hidden" name="news_id" value={item.id} />
              <button className="button-secondary" type="submit">Delete news</button>
            </form>
          </article>)}
        </div>
      </section>
    </section>
  );
}
