import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuizStreak, dailyCommodityQuiz, scoreCommodityQuiz } from "./commodity-quiz.ts";

test("daily quiz is deterministic and contains three unique questions", () => {
  const first = dailyCommodityQuiz("2026-12-01");
  const repeat = dailyCommodityQuiz("2026-12-01");
  const nextDay = dailyCommodityQuiz("2026-12-02");
  assert.deepEqual(first, repeat);
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map((question) => question.id)).size, 3);
  assert.notDeepEqual(first.map((question) => question.id), nextDay.map((question) => question.id));
  assert.ok(first.every((question) => question.answers.en.length === 4 && question.answers.tr.length === 4
    && question.correct >= 0 && question.correct < 4));
});

test("quiz streak requires consecutive completion through today", () => {
  assert.equal(calculateQuizStreak(["2026-11-29", "2026-11-30", "2026-12-01"], "2026-12-01"), 3);
  assert.equal(calculateQuizStreak(["2026-11-30"], "2026-12-01"), 0);
  assert.equal(calculateQuizStreak([], "2026-12-01"), 0);
});

test("quiz scoring validates a complete answer set against the daily questions", () => {
  const questions = dailyCommodityQuiz("2026-12-01");
  assert.equal(scoreCommodityQuiz("2026-12-01", questions.map((question) => question.correct)), 3);
  assert.equal(scoreCommodityQuiz("2026-12-01", questions.map((question) =>
    (question.correct + 1) % 4)), 0);
  assert.equal(scoreCommodityQuiz("2026-12-01", [0, 1]), null);
  assert.equal(scoreCommodityQuiz("2026-12-01", [0, 1, 4]), null);
});
