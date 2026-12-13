"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ArrowRight, Brain, Check, Flame, RotateCcw, Share2, Trophy, X } from "lucide-react";
import { calculateQuizStreak, commodityQuizDate, dailyCommodityQuiz, type QuizLocale } from "@/lib/commodity-quiz";
import { saveCommodityQuizResult } from "@/app/commodity-quiz-actions";
import type { CommodityQuizLeader } from "@/lib/commodity-quiz-leaderboard";
import { Avatar } from "@/components/avatar";
import type { Locale } from "@/lib/i18n";

type QuizRecord = { completed: string[]; bestByDate: Record<string, number> };
const storageKey = "macro-metals.commodity-quiz";
const emptyRecord: QuizRecord = { completed: [], bestByDate: {} };

const copy = {
  en: {
    eyebrow: "Commodity Brain",
    title: "Three questions. One sharper market view.",
    intro: "A daily mix of metals, energy, macro and market-memory questions.",
    start: "Start today's quiz",
    daily: "Daily challenge",
    question: "Question",
    correct: "Correct",
    incorrect: "Not quite",
    next: "Next question",
    results: "See my result",
    score: "Today's score",
    perfect: "Perfect read.",
    solid: "A strong market read.",
    practice: "A useful round of practice.",
    streak: "day streak",
    completed: "Completed",
    retry: "Play again",
    leaderboard: "This week's sharpest reads",
    leaderboardNote: "Rolling 7-day score",
    points: "pts",
    perfectDays: "perfect days",
    noLeaders: "No ranked results yet. Be the first signed-in reader on the board.",
    signInRank: "Sign in to save your score and appear on the leaderboard.",
    saved: "Your best score is saved.",
    saveFailed: "Your score could not be saved. Your local result is still available.",
    share: "Share result",
    copied: "Result copied",
    disclaimer: "For learning and context—not investment advice.",
  },
  tr: {
    eyebrow: "Emtia Zekası",
    title: "Üç soru. Daha keskin bir piyasa bakışı.",
    intro: "Metaller, enerji, makro ve piyasa hafızasından günlük bir karışım.",
    start: "Bugünkü testi başlat",
    daily: "Günlük meydan okuma",
    question: "Soru",
    correct: "Doğru",
    incorrect: "Olmadı",
    next: "Sonraki soru",
    results: "Sonucumu gör",
    score: "Bugünkü puanın",
    perfect: "Piyasayı çok iyi okudun.",
    solid: "Güçlü bir piyasa okuması.",
    practice: "Faydalı bir pratik turu.",
    streak: "günlük seri",
    completed: "Tamamlandı",
    retry: "Tekrar oyna",
    leaderboard: "Bu haftanın en keskin okumaları",
    leaderboardNote: "Son 7 günün puanı",
    points: "puan",
    perfectDays: "tam gün",
    noLeaders: "Henüz sıralanmış sonuç yok. Listede yer alan ilk oturum açmış okuyucu ol.",
    signInRank: "Puanını kaydedip sıralamada görünmek için giriş yap.",
    saved: "En iyi puanın kaydedildi.",
    saveFailed: "Puanın kaydedilemedi. Yerel sonucun yine de kullanılabilir.",
    share: "Sonucu paylaş",
    copied: "Sonuç kopyalandı",
    disclaimer: "Öğrenme ve bağlam içindir; yatırım tavsiyesi değildir.",
  },
  es: {
    eyebrow: "Reto de materias primas",
    title: "Tres preguntas. Una visión de mercado más clara.",
    intro: "Una mezcla diaria de metales, energía, macroeconomía y memoria de mercado.",
    start: "Empezar el cuestionario de hoy",
    daily: "Desafío diario",
    question: "Pregunta",
    correct: "Correcto",
    incorrect: "No del todo",
    next: "Siguiente pregunta",
    results: "Ver mi resultado",
    score: "Puntuación de hoy",
    perfect: "Lectura perfecta.",
    solid: "Una buena lectura del mercado.",
    practice: "Una ronda útil de práctica.",
    streak: "día de racha",
    completed: "Completado",
    retry: "Jugar de nuevo",
    leaderboard: "Las lecturas más acertadas de esta semana",
    leaderboardNote: "Puntuación móvil de 7 días",
    points: "pts",
    perfectDays: "días perfectos",
    noLeaders: "Todavía no hay resultados. Sé el primer lector que aparezca en la clasificación.",
    signInRank: "Inicia sesión para guardar tu puntuación y aparecer en la clasificación.",
    saved: "Se guardó tu mejor puntuación.",
    saveFailed: "No se pudo guardar tu puntuación. Tu resultado local sigue disponible.",
    share: "Compartir resultado",
    copied: "Resultado copiado",
    disclaimer: "Para aprender y contextualizar, no constituye asesoramiento de inversión.",
  },
} as const;

function readRecord(): QuizRecord {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? "") as Partial<QuizRecord>;
    return {
      completed: Array.isArray(parsed.completed) ? parsed.completed.filter((value): value is string => typeof value === "string") : [],
      bestByDate: parsed.bestByDate && typeof parsed.bestByDate === "object"
        ? Object.fromEntries(Object.entries(parsed.bestByDate).filter((entry): entry is [string, number] =>
          typeof entry[0] === "string" && typeof entry[1] === "number")) : {},
    };
  } catch {
    return emptyRecord;
  }
}

export function CommodityQuiz({ locale, leaders: initialLeaders, signedIn }: {
  locale: Locale;
  leaders: CommodityQuizLeader[];
  signedIn: boolean;
}) {
  const quizLocale: QuizLocale = locale === "tr" ? "tr" : "en";
  const t = copy[locale === "tr" || locale === "es" ? locale : "en"];
  const dateKey = commodityQuizDate();
  const questions = useMemo(() => dailyCommodityQuiz(dateKey, quizLocale), [dateKey, quizLocale]);
  const [record, setRecord] = useState<QuizRecord>(emptyRecord);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [leaders, setLeaders] = useState(initialLeaders);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed" | "auth">("idle");
  const [shared, setShared] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => setRecord(readRecord()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const completedToday = record.completed.includes(dateKey);
  const streak = calculateQuizStreak(record.completed, dateKey);
  const best = record.bestByDate[dateKey];
  const question = questions[index];

  const answer = (answerIndex: number) => {
    if (selected !== null) return;
    setSelected(answerIndex);
    setAnswers((current) => {
      const next = [...current];
      next[index] = answerIndex;
      return next;
    });
    if (answerIndex === question.correct) setScore((current) => current + 1);
  };

  const finish = () => {
    const next: QuizRecord = {
      completed: [...new Set([...record.completed, dateKey])].sort(),
      bestByDate: { ...record.bestByDate, [dateKey]: Math.max(best ?? 0, score) },
    };
    setRecord(next);
    setFinished(true);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
    if (signedIn) {
      setSaveState("saving");
      startTransition(async () => {
        const result = await saveCommodityQuizResult(dateKey, answers);
        if (result.ok) {
          setSaveState("saved");
          setLeaders(result.leaders);
        } else setSaveState(result.error === "auth" ? "auth" : "failed");
      });
    } else setSaveState("auth");
  };

  const advance = () => {
    if (index === questions.length - 1) finish();
    else {
      setIndex((current) => current + 1);
      setSelected(null);
    }
  };

  const reset = () => {
    setIndex(0);
    setScore(0);
    setSelected(null);
    setAnswers([]);
    setFinished(false);
    setSaveState("idle");
    setShared(false);
    setStarted(true);
  };

  const shareResult = async () => {
    const text = `${t.eyebrow}: ${score}/${questions.length} — ${window.location.origin}`;
    try {
      if (navigator.share) await navigator.share({ title: t.eyebrow, text });
      else await navigator.clipboard.writeText(text);
      setShared(true);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setSaveState("failed");
    }
  };

  return <section className="commodity-quiz content-width" aria-labelledby="commodity-quiz-title">
    <div className="commodity-quiz-intro">
      <div>
        <p className="eyebrow eyebrow-light"><Brain size={13} aria-hidden="true" />{t.eyebrow}</p>
        <h2 id="commodity-quiz-title">{t.title}</h2>
        <p>{t.intro}</p>
      </div>
      <div className="commodity-quiz-meta">
        <span>{t.daily}</span>
        <strong><Flame size={15} aria-hidden="true" />{streak} {t.streak}</strong>
        {completedToday && <span className="commodity-quiz-completed"><Check size={13} aria-hidden="true" />{t.completed}</span>}
      </div>
      <div className="commodity-quiz-leaderboard">
        <div className="commodity-quiz-leaderboard-heading">
          <div><Trophy size={15} aria-hidden="true" /><strong>{t.leaderboard}</strong></div>
          <span>{t.leaderboardNote}</span>
        </div>
        {leaders.length ? <ol>
          {leaders.map((leader, position) => <li key={leader.username}>
            <span className="commodity-quiz-rank">{position + 1}</span>
            <Avatar name={leader.display_name ?? leader.username} imageUrl={leader.avatar_url} />
            <Link href={`/profile/${leader.username}`}>
              <strong>{leader.display_name ?? `@${leader.username}`}</strong>
              <small>{leader.active_streak} {t.streak} · {leader.perfect_days} {t.perfectDays}</small>
            </Link>
            <b>{leader.points} <small>{t.points}</small></b>
          </li>)}
        </ol> : <p className="commodity-quiz-empty">{t.noLeaders}</p>}
      </div>
    </div>

    <div className="commodity-quiz-card">
      {!started && !finished && <div className="commodity-quiz-start">
        <span className="commodity-quiz-number">3</span>
        <div>
          <strong>{completedToday && best !== undefined ? `${best}/${questions.length}` : t.daily}</strong>
          <p>{completedToday ? t.disclaimer : t.intro}</p>
        </div>
        <button type="button" onClick={reset}>{t.start}<ArrowRight size={16} aria-hidden="true" /></button>
      </div>}

      {started && !finished && <div className="commodity-quiz-question">
        <div className="commodity-quiz-progress">
          <span>{t.question} {index + 1}/{questions.length}</span>
          <div><i style={{ width: `${(index + 1) / questions.length * 100}%` }} /></div>
        </div>
        <h3>{question.prompt[quizLocale]}</h3>
        <div className="commodity-quiz-options">
          {question.answers[quizLocale].map((option, optionIndex) => {
            const state = selected === null ? "" : optionIndex === question.correct ? "correct"
              : optionIndex === selected ? "incorrect" : "muted";
            return <button type="button" key={option} className={state} onClick={() => answer(optionIndex)} disabled={selected !== null}>
              <span>{String.fromCharCode(65 + optionIndex)}</span>{option}
              {state === "correct" && <Check size={16} aria-hidden="true" />}
              {state === "incorrect" && <X size={16} aria-hidden="true" />}
            </button>;
          })}
        </div>
        {selected !== null && <div className={`commodity-quiz-feedback ${selected === question.correct ? "correct" : "incorrect"}`}>
          <strong>{selected === question.correct ? t.correct : t.incorrect}</strong>
          <p>{question.explanation[quizLocale]}</p>
          <button type="button" onClick={advance}>
            {index === questions.length - 1 ? t.results : t.next}<ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>}
      </div>}

      {finished && <div className="commodity-quiz-results">
        <div className="commodity-quiz-score">
          <span>{t.score}</span>
          <strong>{score}<small>/{questions.length}</small></strong>
        </div>
        <div>
          <h3>{score === questions.length ? t.perfect : score >= 2 ? t.solid : t.practice}</h3>
          <p>{t.disclaimer}</p>
          <div className="commodity-quiz-result-actions">
            <button type="button" onClick={reset}><RotateCcw size={15} aria-hidden="true" />{t.retry}</button>
            <button type="button" onClick={shareResult}><Share2 size={15} aria-hidden="true" />{shared ? t.copied : t.share}</button>
          </div>
          {saveState === "saved" && <p className="commodity-quiz-save success">{t.saved}</p>}
          {saveState === "saving" && <p className="commodity-quiz-save">{t.leaderboardNote}…</p>}
          {(saveState === "failed" || saveState === "auth") && <p className="commodity-quiz-save error">
            {saveState === "auth" && !signedIn ? <>{t.signInRank} <Link href="/login">{locale === "tr" ? "Giriş yap" : locale === "es" ? "Iniciar sesión" : "Sign in"}</Link></> : t.saveFailed}
          </p>}
        </div>
      </div>}
    </div>
  </section>;
}
