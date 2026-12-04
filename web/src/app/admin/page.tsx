import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { deleteAnalystEstimateAction, moderateReportAction, saveAnalystEstimateAction } from "@/app/admin/actions";
import { getAllAnalystEstimates, type AnalystCommodity, type AnalystEstimate } from "@/lib/analyst-estimates";
import { isSiteAdmin } from "@/lib/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

  const [{ data: reports, error }, params, estimates] = await Promise.all([
    supabase.from("community_reports")
      .select("id, reporter_id, target_type, target_id, reason, created_at, resolution")
      .eq("resolution", "pending")
      .order("created_at", { ascending: true }),
    searchParams,
    getAllAnalystEstimates(),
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
    ...(articleResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: item.title, body: item.body, href: `/articles/${item.slug}` }]),
    ...(discussionResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: item.title, body: item.content, href: `/discussions/${item.id}` }]),
    ...(replyResult.data ?? []).map((item): [string, ModerationContent] => [item.id, { title: "Discussion reply", body: item.content, href: `/discussions/${item.post_id}` }]),
  ]);

  return (
    <section className="community-page content-width admin-page">
      <div className="section-kicker"><span className="eyebrow">Site administration</span><span className="kicker-line" /></div>
      <h1>Moderation queue</h1>
      <p className="muted-copy">Review reports, remove inappropriate community content, or dismiss reports. Deleted content cannot be restored here.</p>
      {params.error && !params.error.includes("estimate") && params.error !== "failed" && <p className="form-alert error" role="alert">The moderation action could not be completed.</p>}
      {params.notice === "resolved" && <p className="form-alert success" role="status">Report resolved.</p>}
      {params.error?.includes("estimate") ? <p className="form-alert error" role="alert">The analyst estimate could not be saved. Apply the latest Supabase migration and try again.</p> : null}
      {params.notice?.startsWith("estimate-") && <p className="form-alert success" role="status">Analyst estimates updated.</p>}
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
    </section>
  );
}
