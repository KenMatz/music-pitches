// Playback: notes one at a time, then the spoken title (DESIGN.md §5.1).

import { midiToFrequency, pitchToMidi } from "./notes";
import { cancelSpeech, primeSpeech, speak } from "./speech";
import { getTone, RELEASE_S } from "./tones";
import type { Note, PlaybackSettings } from "./types";

export type PlayerState = "idle" | "tones" | "speaking";

export interface Playable {
  title: string;
  sayAs?: string;
  notes: Note[];
}

type Listener = (state: PlayerState, token: number) => void;

/** Small lead-in so the first note's start isn't in the past. */
const LEAD_IN_S = 0.05;

let ctx: AudioContext | null = null;

/** Create or resume the AudioContext. Must run inside a user gesture. */
function audio(): AudioContext {
  // Safari 17+: play even when the ring/silent switch is on (DESIGN.md §7).
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  if (!ctx) ctx = new AudioContext();
  if (ctx.state !== "running") void ctx.resume();
  return ctx;
}

export class Player {
  private state: PlayerState = "idle";
  /** Increments on every play/stop so stale callbacks are ignored. */
  private token = 0;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();
  private finishListeners = new Set<() => void>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Called when a song plays to the end (not when stopped). */
  onFinish(fn: () => void): () => void {
    this.finishListeners.add(fn);
    return () => this.finishListeners.delete(fn);
  }

  get current(): { state: PlayerState; token: number } {
    return { state: this.state, token: this.token };
  }

  /**
   * Play `song`. Call synchronously from a tap/click handler so iOS allows
   * audio and speech. Returns the playback token for this run.
   */
  play(song: Playable, settings: PlaybackSettings): number {
    this.halt(); // no "idle" event between songs
    primeSpeech();
    const ac = audio();
    const token = this.token;

    const master = ac.createGain();
    master.connect(ac.destination);
    this.master = master;

    const tone = getTone(settings.toneId);
    const dur = settings.noteDurationMs / 1000;
    const gap = settings.noteGapMs / 1000;
    const t0 = ac.currentTime + LEAD_IN_S;
    song.notes.forEach((n, i) => {
      tone(ac, master, midiToFrequency(pitchToMidi(n.pitch)), t0 + i * (dur + gap), dur);
    });

    const n = song.notes.length;
    const tonesEnd = n > 0 ? t0 + n * dur + (n - 1) * gap + RELEASE_S : t0;
    this.setState("tones");

    // Speech can't be scheduled on the audio clock, so wait with a timer
    // measured from the audio clock's end time.
    const waitMs = Math.max(0, (tonesEnd - ac.currentTime) * 1000) + 150;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (token !== this.token) return;
      this.setState("speaking");
      void speak(song.sayAs?.trim() || song.title, { voiceURI: settings.voiceURI, rate: settings.speechRate }).then(
        () => {
          if (token === this.token) this.finish();
        },
      );
    }, waitMs);

    return token;
  }

  /**
   * Play one short note (keyboard taps, chip preview). Stops any song
   * playback first. Call from a tap handler.
   */
  playNote(pitch: string, settings: PlaybackSettings, durationMs = 700): void {
    if (this.state !== "idle") this.stop();
    const ac = audio();
    const out = ac.createGain();
    out.connect(ac.destination);
    const dur = durationMs / 1000;
    getTone(settings.toneId)(ac, out, midiToFrequency(pitchToMidi(pitch)), ac.currentTime + 0.01, dur);
    setTimeout(() => out.disconnect(), (dur + RELEASE_S) * 1000 + 200);
  }

  /** Stop any playback immediately. */
  stop(): void {
    this.halt();
    this.setState("idle");
  }

  /** Silence everything and invalidate pending callbacks, without notifying. */
  private halt(): void {
    this.token++;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.master && ctx) {
      const m = this.master;
      const now = ctx.currentTime;
      m.gain.cancelScheduledValues(now);
      m.gain.setValueAtTime(m.gain.value, now);
      m.gain.linearRampToValueAtTime(0, now + 0.03); // avoid a click
      setTimeout(() => m.disconnect(), 60);
      this.master = null;
    }
    if (this.state === "speaking") cancelSpeech();
  }

  private finish(): void {
    this.master?.disconnect();
    this.master = null;
    this.setState("idle");
    for (const fn of this.finishListeners) fn();
  }

  private setState(s: PlayerState): void {
    this.state = s;
    for (const fn of this.listeners) fn(s, this.token);
  }
}

/** One shared player: only one song plays at a time. */
export const player = new Player();
