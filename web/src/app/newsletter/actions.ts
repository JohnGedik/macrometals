"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { messages, type Locale } from "@/lib/i18n";

export type NewsletterState = { status: "idle" | "success" | "error"; message: string };

export async function subscribeNewsletterAction(
  _previousState: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const localeValue = formData.get("locale");
  const locale: Locale = localeValue === "tr" || localeValue === "es" ? localeValue : "en";
  const preferredLanguage = String(formData.get("preferredLanguage") ?? "");
  const t = messages[locale].newsletter;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: t.invalid };
  }
  if (preferredLanguage !== "en" && preferredLanguage !== "tr" && preferredLanguage !== "es") {
    return { status: "error", message: t.invalidLanguage };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { status: "error", message: t.notConfigured };
  }

  const { error, status } = await supabase.from("newsletter_subscribers").insert({
    email,
    preferred_language: preferredLanguage,
  });
  if (error?.code === "23505") {
    return { status: "success", message: t.duplicate };
  }
  if (error) {
    console.error("Could not save newsletter signup", { code: error.code, status });
    return { status: "error", message: t.failed };
  }
  return { status: "success", message: t.success };
}