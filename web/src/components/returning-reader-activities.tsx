"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Brain, Lightbulb, Mail, X } from "lucide-react";
import { NewsletterForm } from "@/components/newsletter-form";
import { commodityQuizDate, dailyCommodityQuiz } from "@/lib/commodity-quiz";
import type { Locale } from "@/lib/i18n";

const visitKey = "macro-metals.returning-reader.last-visit";
const snoozeKey = "macro-metals.returning-reader.snoozed-until";
const activityKey = "macro-metals.returning-reader.next-activity";
const activityCount = 3;
const snoozeDays = 7;

const copy = {
  en: {
    eyebrow: "A quick extra for you",
    notNow: "Not now",
    close: "Close",
    thanks: "Thank you",
    thanksText: "Thanks for taking part. We’ll stay out of the way for the next seven days.",
    email: "Get future macro analysis by email",
    emailText: "Choose this if you want a concise digest when there is something worth following.",
    quiz: "Test your market reading",
    quizText: "Take today’s three-question challenge at your own pace.",
    quizAction: "Open today’s quiz",
    didYouKnow: "Did you know?",
    gotIt: "Got it",
  },
  tr: {
    eyebrow: "Sizin için kısa bir şey daha",
    notNow: "Şimdi değil",
    close: "Kapat",
    thanks: "Teşekkürler",
    thanksText: "Katıldığınız için teşekkürler. Önümüzdeki yedi gün boyunca sizi rahatsız etmeyeceğiz.",
    email: "Gelecekteki makro analizleri e-postayla al",
    emailText: "Takip etmeye değer bir gelişme olduğunda kısa bir özet almak istiyorsanız seçin.",
    quiz: "Piyasa okumanı test et",
    quizText: "Bugünün üç soruluk meydan okumasına kendi temponda başla.",
    quizAction: "Bugünkü testi aç",
    didYouKnow: "Biliyor muydun?",
    gotIt: "Anladım",
  },
  es: {
    eyebrow: "Algo más para ti",
    notNow: "Ahora no",
    close: "Cerrar",
    thanks: "Gracias",
    thanksText: "Gracias por participar. No volveremos a mostrarte esta actividad durante los próximos siete días.",
    email: "Recibe análisis macroeconómicos por correo",
    emailText: "Elige esta opción si quieres un resumen conciso cuando haya novedades que merezca la pena seguir.",
    quiz: "Pon a prueba tu lectura del mercado",
    quizText: "Responde a las tres preguntas de hoy a tu propio ritmo.",
    quizAction: "Abrir el cuestionario de hoy",
    didYouKnow: "¿Sabías que...?",
    gotIt: "Entendido",
  },
} as const;

type DialogMode = "activity" | "thanks" | null;

export function ReturningReaderActivities({ locale }: { locale: Locale }) {
  const [mode, setMode] = useState<DialogMode>(null);
  const [activity, setActivity] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const questions = useMemo(() => dailyCommodityQuiz(commodityQuizDate()), []);
  const t = copy[locale];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const today = new Date().toISOString().slice(0, 10);
      let previousVisit: string | null = null;
      let snoozedUntil = 0;
      let nextActivity = 0;
      try {
        previousVisit = localStorage.getItem(visitKey);
        snoozedUntil = Number(localStorage.getItem(snoozeKey) ?? 0);
        nextActivity = Number(localStorage.getItem(activityKey) ?? 0);
        localStorage.setItem(visitKey, today);
      } catch {}
      if (previousVisit && previousVisit !== today && Date.now() >= snoozedUntil) {
        setActivity(Number.isInteger(nextActivity) ? nextActivity % activityCount : 0);
        setMode("activity");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mode && !dialog.open) dialog.showModal();
    if (!mode && dialog.open) dialog.close();
  }, [mode]);

  const snooze = () => {
    try {
      localStorage.setItem(snoozeKey, String(Date.now() + snoozeDays * 86400000));
      localStorage.setItem(activityKey, String((activity + 1) % activityCount));
    } catch {}
  };

  const dismiss = () => {
    snooze();
    setMode(null);
  };

  const complete = () => {
    snooze();
    setMode("thanks");
  };

  const openQuiz = () => {
    complete();
    const disclosure = document.querySelector<HTMLDetailsElement>("#daily-market-quiz");
    if (disclosure) {
      disclosure.open = true;
      window.setTimeout(() => disclosure.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
  };

  const close = () => {
    if (mode === "activity") dismiss();
    else setMode(null);
  };

  if (!mode) return null;
  const fact = questions[0].explanation[locale];
  const Icon = activity === 0 ? Mail : activity === 1 ? Brain : Lightbulb;
  const title = activity === 0 ? t.email : activity === 1 ? t.quiz : t.didYouKnow;

  return <dialog
    className="returning-reader-dialog"
    ref={dialogRef}
    aria-labelledby="returning-reader-dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
  >
    <button className="returning-reader-dialog-close" type="button" aria-label={t.close} onClick={close}><X size={18} /></button>
    {mode === "thanks" ? <>
      <div className="returning-reader-dialog-icon"><Lightbulb size={22} aria-hidden="true" /></div>
      <p className="eyebrow">{t.eyebrow}</p>
      <h2 id="returning-reader-dialog-title">{t.thanks}</h2>
      <p>{t.thanksText}</p>
      <button className="button-primary" type="button" onClick={() => setMode(null)}>{t.close}</button>
    </> : <>
      <div className="returning-reader-dialog-icon"><Icon size={22} aria-hidden="true" /></div>
      <p className="eyebrow">{t.eyebrow}</p>
      <h2 id="returning-reader-dialog-title">{title}</h2>
      {activity === 0 && <>
        <p>{t.emailText}</p>
        <NewsletterForm locale={locale} idSuffix="returning-reader" onSuccess={complete} />
      </>}
      {activity === 1 && <>
        <p>{t.quizText}</p>
        <button className="button-primary" type="button" onClick={openQuiz}>{t.quizAction}<ArrowRight size={15} /></button>
      </>}
      {activity === 2 && <>
        <p>{fact}</p>
        <button className="button-primary" type="button" onClick={complete}>{t.gotIt}<ArrowRight size={15} /></button>
      </>}
      <button className="returning-reader-dialog-snooze" type="button" onClick={dismiss}>{t.notNow}</button>
    </>}
  </dialog>;
}
