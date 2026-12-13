"use client";

import { useActionState, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { subscribeNewsletterAction, type NewsletterState } from "@/app/newsletter/actions";
import { messages, type Locale } from "@/lib/i18n";

const initialState: NewsletterState = { status: "idle", message: "" };

export function NewsletterForm({ locale, idSuffix = "footer", onSuccess }: {
  locale: Locale;
  idSuffix?: string;
  onSuccess?: () => void;
}) {
  const [state, formAction, pending] = useActionState(subscribeNewsletterAction, initialState);
  const t = messages[locale].newsletter;

  useEffect(() => {
    if (state.status === "success") onSuccess?.();
  }, [state.status, onSuccess]);

  return (
    <form className="newsletter-form" action={formAction}>
      <input type="hidden" name="locale" value={locale} />
      <label className="sr-only" htmlFor={`newsletter-email-${idSuffix}`}>{t.email}</label>
      <input id={`newsletter-email-${idSuffix}`} type="email" name="email" placeholder={t.placeholder} required />
      <div className="newsletter-language">
        <label htmlFor={`newsletter-language-${idSuffix}`}>{t.preferredLanguage}</label>
        <select
          id={`newsletter-language-${idSuffix}`}
          name="preferredLanguage"
          defaultValue={locale}
          aria-label={t.preferredLanguage}
          required
        >
          <option value="en">{t.english}</option>
          <option value="tr">{t.turkish}</option>
          <option value="es">{t.spanish}</option>
        </select>
      </div>
      <button type="submit" aria-label={t.subscribe} disabled={pending}>
        <span>{pending ? t.joining : t.subscribe}</span><ArrowRight size={17} />
      </button>
      <p className={`form-message ${state.status}`} aria-live="polite">{state.message}</p>
    </form>
  );
}