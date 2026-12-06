// Pluggable tone generators (DESIGN.md §5.2). Add new tones to TONES.

/**
 * Schedules one note. Must connect only to `dest` and must stop on its own
 * by `start + duration` (plus any short release it adds).
 */
export type ToneFn = (
  ctx: BaseAudioContext,
  dest: AudioNode,
  frequency: number,
  start: number,
  duration: number,
) => void;

/** Seconds a tone keeps sounding after `start + duration`. */
export const RELEASE_S = 0.08;
const ATTACK_S = 0.03;

// Harmonic amplitudes for a reed / harmonica-like pitch pipe. The strong
// overtones let small speakers convey low notes whose fundamental they
// can't reproduce (e.g. Bb2 ≈ 117 Hz).
const PITCHPIPE_HARMONICS = [0, 1, 0.7, 0.5, 0.35, 0.25, 0.15, 0.1, 0.06];

const waveCache = new WeakMap<BaseAudioContext, PeriodicWave>();

function pitchpipeWave(ctx: BaseAudioContext): PeriodicWave {
  let wave = waveCache.get(ctx);
  if (!wave) {
    const real = new Float32Array(PITCHPIPE_HARMONICS.length);
    const imag = new Float32Array(PITCHPIPE_HARMONICS);
    wave = ctx.createPeriodicWave(real, imag);
    waveCache.set(ctx, wave);
  }
  return wave;
}

const pitchpipe: ToneFn = (ctx, dest, frequency, start, duration) => {
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(pitchpipeWave(ctx));
  osc.frequency.value = frequency;

  const env = ctx.createGain();
  const peak = 0.35;
  const end = start + duration;
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(peak, start + ATTACK_S);
  env.gain.setValueAtTime(peak, end);
  env.gain.linearRampToValueAtTime(0, end + RELEASE_S);

  osc.connect(env).connect(dest);
  osc.start(start);
  osc.stop(end + RELEASE_S + 0.01);
};

export const TONES: Record<string, ToneFn> = { pitchpipe };

export function getTone(id: string): ToneFn {
  return TONES[id] ?? pitchpipe;
}
