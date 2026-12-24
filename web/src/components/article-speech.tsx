"use client";

import { Pause, Play, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { articleSpeechText, createArticleSpeechPlayer, type SpeechStatus } from "@/lib/article-speech";
import { messages, type Locale } from "@/lib/i18n";

type Props = {
  bodyId: string;
  language: string;
  locale: Locale;
};

export function ArticleSpeech({ bodyId, language, locale }: Props) {
  const t = messages[locale].article;
  const [status, setStatus] = useState<SpeechStatus>("idle");
  const [speed, setSpeed] = useState("1");
  const [voiceURI, setVoiceURI] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState("");
  const player = useRef<ReturnType<typeof createArticleSpeechPlayer> | null>(null);

  useEffect(() => {
    const synthesis = window.speechSynthesis;
    if (!synthesis) return;
    const updateVoices = () => setVoices(synthesis.getVoices());
    synthesis.addEventListener("voiceschanged", updateVoices);
    const timer = window.setTimeout(updateVoices, 0);
    const stopOnPageHide = () => player.current?.stop();
    window.addEventListener("pagehide", stopOnPageHide);
    return () => {
      window.clearTimeout(timer);
      synthesis.removeEventListener("voiceschanged", updateVoices);
      window.removeEventListener("pagehide", stopOnPageHide);
      player.current?.stop(false);
    };
  }, []);

  function play() {
    setError("");
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      setError(t.speechUnsupported);
      return;
    }
    const body = document.getElementById(bodyId);
    const text = body ? articleSpeechText(body) : "";
    if (!text) {
      setError(t.speechEmpty);
      return;
    }
    if (!player.current) {
      player.current = createArticleSpeechPlayer(
        window.speechSynthesis,
        (content) => new SpeechSynthesisUtterance(content),
        setStatus,
        () => setError(t.speechError),
      );
    }
    const availableVoices = window.speechSynthesis.getVoices();
    const voice = voiceURI
      ? availableVoices.find((item) => item.voiceURI === voiceURI)
      : availableVoices.find((item) => item.lang.toLowerCase().split("-")[0] === language.toLowerCase().split("-")[0]);
    player.current.start(text, { language, rate: Number(speed), voice });
  }

  return (
    <div className="article-speech" aria-label={t.listen}>
      {status === "idle" ? (
        <button type="button" onClick={play} aria-label={`${t.listen} — ${t.play}`}>
          <Volume2 size={16} aria-hidden="true" /> {t.listen}
        </button>
      ) : (
        <>
          <button type="button" onClick={() => status === "playing" ? player.current?.pause() : player.current?.resume()}>
            {status === "playing" ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {status === "playing" ? t.pause : t.resume}
          </button>
          <button type="button" onClick={() => player.current?.stop()}>
            <Square size={14} aria-hidden="true" /> {t.stop}
          </button>
        </>
      )}
      <label>
        {t.speechSpeed}
        <select value={speed} onChange={(event) => setSpeed(event.target.value)} disabled={status !== "idle"}>
          <option value="0.75">0.75x</option>
          <option value="1">1x</option>
          <option value="1.25">1.25x</option>
          <option value="1.5">1.5x</option>
        </select>
      </label>
      {voices.length > 1 && (
        <label>
          {t.speechVoice}
          <select value={voiceURI} onChange={(event) => setVoiceURI(event.target.value)} disabled={status !== "idle"}>
            <option value="">{t.speechDefaultVoice}</option>
            {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
          </select>
        </label>
      )}
      {error && <p className="article-speech-error" role="alert">{error}</p>}
    </div>
  );
}
