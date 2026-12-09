import Link from "next/link";
import { unsubscribeNewsletterAction } from "@/app/newsletter/unsubscribe-actions";

export const metadata = {
  title: "Unsubscribe from Macro Metals",
  robots: { index: false, follow: false },
};

export default async function NewsletterUnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  const params = await searchParams;
  const token = params.token?.trim() ?? "";
  const completed = params.status === "done";
  return <section className="newsletter-unsubscribe content-width">
    <p className="eyebrow">Email preferences</p>
    <h1>{completed ? "You are unsubscribed" : "Leave the daily email list"}</h1>
    <p>{completed
      ? "You will no longer receive the Macro Metals daily note."
      : "Use the button below to stop future daily notes. This cannot affect other account emails."}</p>
    {!completed && <form action={unsubscribeNewsletterAction}>
      <input type="hidden" name="token" value={token} />
      <button className="button-primary" type="submit" disabled={!token}>Unsubscribe</button>
    </form>}
    {params.status === "invalid" && <p className="form-alert error" role="alert">This unsubscribe link is invalid or has already been used.</p>}
    <Link className="button-secondary" href="/">Return to Macro Metals</Link>
  </section>;
}
