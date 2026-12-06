// Speech via the Web Speech API (DESIGN.md §5.3).

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let primed = false;

/**
 * iOS only lets speech start from a user gesture. Speaking a silent
 * utterance during the tap "unlocks" later speech that starts from a timer
 * (after the tones finish). Call this synchronously inside a tap handler.
 * Needs testing on a real iPhone (DESIGN.md §7).
 */
export function primeSpeech(): void {
  if (primed || !speechSupported()) return;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
  primed = true;
}

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
}

/**
 * Speak `text`. Resolves when speech ends, fails, or is cancelled. Never
 * rejects: a missing voice shouldn't break playback.
 */
export function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  if (!speechSupported() || !text.trim()) return Promise.resolve();
  const synth = window.speechSynthesis;
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = opts.rate ?? 1;
    if (opts.voiceURI) {
      const voice = synth.getVoices().find((v) => v.voiceURI === opts.voiceURI);
      if (voice) u.voice = voice;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(fallback);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    // Some browsers occasionally never fire onend. A title is short, so
    // give up waiting after a generous limit.
    const fallback = setTimeout(finish, 4000 + text.length * 150);
    // Not calling cancel() first: on Safari, speak() right after cancel()
    // can be dropped. Stopping playback cancels speech instead.
    if (synth.paused) synth.resume();
    synth.speak(u);
  });
}

/**
 * Installed voices. Browsers load them asynchronously, so this calls
 * `onChange` with the current list now and again whenever it changes.
 * Returns an unsubscribe function.
 */
export function watchVoices(onChange: (voices: SpeechSynthesisVoice[]) => void): () => void {
  if (!speechSupported()) {
    onChange([]);
    return () => {};
  }
  const synth = window.speechSynthesis;
  const update = () => onChange(synth.getVoices());
  update();
  synth.addEventListener("voiceschanged", update);
  return () => synth.removeEventListener("voiceschanged", update);
}

export function cancelSpeech(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
