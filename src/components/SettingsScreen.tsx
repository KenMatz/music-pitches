import { useEffect, useMemo, useState } from "react";
import { updateSettings } from "../lib/db";
import { watchVoices } from "../lib/speech";
import { DEFAULT_PLAYBACK } from "../lib/types";
import { usePlayback } from "../usePlayback";
import { useSettings } from "../useSettings";
import { BackupPanel } from "./BackupPanel";

interface Props {
  onDone: () => void;
  songCount: number;
}

const SAMPLE = { title: "This is a test", notes: [{ pitch: "Bb2" }, { pitch: "F3" }, { pitch: "D4" }] };

export function SettingsScreen({ onDone, songCount }: Props) {
  const s = useSettings();
  const { isPlaying, toggle } = usePlayback();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => watchVoices(setVoices), []);

  // Voices in the device's language first, then the rest, each by name.
  const sortedVoices = useMemo(() => {
    const lang = (navigator.language || "en").slice(0, 2).toLowerCase();
    const mine = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith(lang);
    return [...voices].sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.name.localeCompare(b.name));
  }, [voices]);
  const voiceMissing = s.voiceURI !== undefined && voices.length > 0 && !voices.some((v) => v.voiceURI === s.voiceURI);

  return (
    <div className="page">
      <header className="bar">
        <button onClick={onDone}>Done</button>
        <h1>Settings</h1>
        <span className="bar-spacer" />
      </header>

      <section className="settings">
        <h2>Voice</h2>
        <label className="field">
          <span>Voice for song titles</span>
          <select
            value={voiceMissing ? "" : (s.voiceURI ?? "")}
            onChange={(e) => void updateSettings({ voiceURI: e.target.value || undefined })}
          >
            <option value="">Device default</option>
            {sortedVoices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
          {voices.length === 0 && <span className="hint">No voices listed yet. The device default will be used.</span>}
          {voiceMissing && <span className="hint warn">Your chosen voice isn't on this device. Using the default.</span>}
        </label>

        <Slider
          label="Speaking speed"
          value={s.speechRate}
          min={0.5}
          max={1.5}
          step={0.1}
          format={(v) => `${v.toFixed(1)}×`}
          onChange={(v) => void updateSettings({ speechRate: v })}
        />

        <h2>Notes</h2>
        <Slider
          label="Note length"
          value={s.noteDurationMs / 1000}
          min={0.4}
          max={3}
          step={0.1}
          format={(v) => `${v.toFixed(1)} s`}
          onChange={(v) => void updateSettings({ noteDurationMs: Math.round(v * 1000) })}
        />
        <Slider
          label="Gap between notes"
          value={s.noteGapMs / 1000}
          min={0}
          max={1}
          step={0.05}
          format={(v) => `${v.toFixed(2)} s`}
          onChange={(v) => void updateSettings({ noteGapMs: Math.round(v * 1000) })}
        />

        <div className="row">
          <button type="button" className="primary" onClick={() => toggle("settings-test", SAMPLE)}>
            {isPlaying("settings-test") ? "■ Stop" : "▶ Test playback"}
          </button>
          <button
            type="button"
            onClick={() =>
              void updateSettings({
                voiceURI: undefined,
                speechRate: DEFAULT_PLAYBACK.speechRate,
                noteDurationMs: DEFAULT_PLAYBACK.noteDurationMs,
                noteGapMs: DEFAULT_PLAYBACK.noteGapMs,
              })
            }
          >
            Reset to defaults
          </button>
        </div>
        <h2>Performance mode</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={s.autoAdvance}
            onChange={(e) => void updateSettings({ autoAdvance: e.target.checked })}
          />
          <span>
            Move to the next song after each one plays
            <span className="hint"> Then you only tap to play. Stopping a song doesn't move on.</span>
          </span>
        </label>
      </section>

      <BackupPanel songCount={songCount} lastBackupAt={s.lastBackupAt} />
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}

function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  return (
    <label className="field slider">
      <span>
        {label} <output>{format(value)}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
