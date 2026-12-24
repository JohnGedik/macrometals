import assert from "node:assert/strict";
import test from "node:test";
import { createArticleSpeechPlayer, normalizeSpeechText, splitSpeechText } from "./article-speech.ts";

test("pronunciation replacements respect ticker boundaries and longer tickers", () => {
  assert.equal(
    normalizeSpeechText("XAU/USD GDX GDXJ AISC ETF YoY; GDXJX and ETFs"),
    "Gold versus US Dollar G D X G D X J All-in sustaining cost E T F Year over year; GDXJX and ETFs",
  );
});

test("long articles are split into bounded chunks without dropping words", () => {
  const text = `${"Gold market analysis ".repeat(100)}${"x".repeat(450)} end`;
  const chunks = splitSpeechText(text);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 220));
  assert.equal(chunks.join(" ").replace(/\s/g, ""), text.replace(/\s/g, ""));
  assert.deepEqual(splitSpeechText("   "), []);
});

function fixture() {
  const spoken = [];
  const statuses = [];
  let errors = 0;
  const synth = {
    speak(utterance) { spoken.push(utterance); },
    pause() { this.paused = true; },
    resume() { this.paused = false; },
    cancel() { this.cancelled = (this.cancelled ?? 0) + 1; },
  };
  const player = createArticleSpeechPlayer(
    synth,
    (text) => ({ text }),
    (status) => statuses.push(status),
    () => { errors += 1; },
  );
  return { player, synth, spoken, statuses, get errors() { return errors; } };
}

test("pause, resume and stop coordinate chunks and ignore late events", () => {
  const { player, synth, spoken, statuses } = fixture();
  const voice = { name: "Turkish" };
  player.start("GDX ".repeat(100), { language: "tr", rate: 1.25, voice });
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, "tr");
  assert.equal(spoken[0].rate, 1.25);
  assert.equal(spoken[0].voice, voice);
  assert.match(spoken[0].text, /^G D X/);
  player.pause();
  assert.equal(synth.paused, true);
  spoken[0].onend();
  assert.equal(spoken.length, 1);
  player.resume();
  assert.equal(synth.paused, false);
  assert.equal(spoken.length, 2);
  player.stop();
  assert.equal(synth.cancelled, 1);
  spoken[1].onend();
  spoken[1].onerror();
  assert.equal(spoken.length, 2);
  assert.deepEqual(statuses, ["playing", "paused", "playing", "idle"]);
});

test("completion and speech errors return the player to idle", () => {
  const f = fixture();
  f.player.start("Short article", { language: "en", rate: 1 });
  f.player.pause();
  f.player.resume();
  assert.equal(f.synth.paused, false);
  f.spoken[0].onend();
  assert.deepEqual(f.statuses, ["playing", "paused", "playing", "idle"]);
  f.player.start("Another article", { language: "en", rate: 1 });
  f.spoken[1].onerror();
  assert.equal(f.errors, 1);
  assert.equal(f.statuses.at(-1), "idle");
});

test("stopping while paused leaves the speech engine ready for another play", () => {
  const { player, synth, spoken } = fixture();
  player.start("First article", { language: "en", rate: 1 });
  player.pause();
  player.stop();
  assert.equal(synth.paused, false);
  player.start("Second article", { language: "en", rate: 1 });
  assert.equal(spoken[1].text, "Second article");
});
