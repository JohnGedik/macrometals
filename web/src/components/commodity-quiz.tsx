"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Brain, Check, Flame, RotateCcw, X } from "lucide-react";
import { calculateQuizStreak, commodityQuizDate, dailyCommodityQuiz, type QuizLocale } from "@/lib/commodity-quiz";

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
    disclaimer: "Öğrenme ve bağlam içindir; yatırım tavsiyesi değildir.",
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

export function CommodityQuiz({ locale }: { locale: QuizLocale }) {
  const t = copy[locale];
  const dateKey = commodityQuizDate();
  const questions = useMemo(() => dailyCommodityQuiz(dateKey), [dateKey]);
  const [record, setRecord] = useState<QuizRecord>(emptyRecord);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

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
    setFinished(false);
    setStarted(true);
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
        <h3>{question.prompt[locale]}</h3>
        <div className="commodity-quiz-options">
          {question.answers[locale].map((option, optionIndex) => {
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
          <p>{question.explanation[locale]}</p>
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
          <button type="button" onClick={reset}><RotateCcw size={15} aria-hidden="true" />{t.retry}</button>
        </div>
      </div>}
    </div>
  </section>;
}
