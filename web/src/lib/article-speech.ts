export type SpeechStatus = "idle" | "playing" | "paused";

export function articleSpeechText(root: HTMLElement): string {
  const excluded = "button, nav, aside, footer, script, style, [role='button'], [hidden], [aria-hidden='true'], [data-speech-exclude]";
  const blocks = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "PRE", "TR", "TD", "TH", "BR", "HR"]);

  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement) || node.matches(excluded)) return "";
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return "";
    const text = Array.from(node.childNodes, read).join("");
    return blocks.has(node.tagName) ? ` ${text} ` : text;
  }

  return read(root).replace(/\s+/g, " ").trim();
}

export function normalizeSpeechText(text: string): string {
  return text.replace(/\b(?:XAU\/USD|GDXJ|GDX|AISC|ETF|YoY)\b/g, (term) => ({
    "XAU/USD": "Gold versus US Dollar",
    GDX: "G D X",
    GDXJ: "G D X J",
    AISC: "All-in sustaining cost",
    ETF: "E T F",
    YoY: "Year over year",
  })[term] ?? term);
}

export function splitSpeechText(text: string, limit = 220): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let chunk = "";

  for (const word of words) {
    if (chunk && chunk.length + 1 + word.length > limit) {
      chunks.push(chunk);
      chunk = "";
    }
    let remaining = word;
    while (remaining.length > limit) {
      chunks.push(remaining.slice(0, limit));
      remaining = remaining.slice(limit);
    }
    chunk = chunk ? `${chunk} ${remaining}` : remaining;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export function createArticleSpeechPlayer(
  synthesis: SpeechSynthesis,
  createUtterance: (text: string) => SpeechSynthesisUtterance,
  onStatus: (status: SpeechStatus) => void,
  onError: () => void,
) {
  let status: SpeechStatus = "idle";
  let generation = 0;
  let chunks: string[] = [];
  let index = 0;
  let current: SpeechSynthesisUtterance | null = null;
  let language = "";
  let rate = 1;
  let voice: SpeechSynthesisVoice | undefined;

  function setStatus(next: SpeechStatus) {
    status = next;
    onStatus(next);
  }

  function fail() {
    generation += 1;
    current = null;
    synthesis.cancel();
    setStatus("idle");
    onError();
  }

  function speakNext() {
    if (index >= chunks.length) {
      current = null;
      setStatus("idle");
      return;
    }
    const activeGeneration = generation;
    try {
      const utterance = createUtterance(chunks[index]);
      utterance.lang = language;
      utterance.rate = rate;
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
        if (generation !== activeGeneration) return;
        current = null;
        index += 1;
        if (index >= chunks.length) setStatus("idle");
        else if (status === "playing") speakNext();
      };
      utterance.onerror = () => {
        if (generation === activeGeneration) fail();
      };
      current = utterance;
      synthesis.speak(utterance);
    } catch {
      fail();
    }
  }

  return {
    start(text: string, options: { language: string; rate: number; voice?: SpeechSynthesisVoice }) {
      if (status !== "idle") {
        generation += 1;
        synthesis.cancel();
      }
      chunks = splitSpeechText(normalizeSpeechText(text));
      index = 0;
      language = options.language;
      rate = options.rate;
      voice = options.voice;
      generation += 1;
      if (!chunks.length) return;
      setStatus("playing");
      try {
        if (synthesis.paused) synthesis.resume();
        speakNext();
      } catch {
        fail();
      }
    },
    pause() {
      if (status !== "playing") return;
      setStatus("paused");
      try {
        synthesis.pause();
      } catch {
        fail();
      }
    },
    resume() {
      if (status !== "paused") return;
      setStatus("playing");
      try {
        synthesis.resume();
        if (!current) speakNext();
      } catch {
        fail();
      }
    },
    stop(notify = true) {
      if (status === "idle") return;
      generation += 1;
      current = null;
      status = "idle";
      synthesis.cancel();
      if (synthesis.paused) synthesis.resume();
      if (notify) onStatus("idle");
    },
  };
}
