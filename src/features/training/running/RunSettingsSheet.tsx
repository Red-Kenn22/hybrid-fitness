import { Volume2 } from 'lucide-react';
import { useState } from 'react';
import { useProfile } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, Chip, Segmented, TextField } from '../../../components/ui';
import { RACE_DISTANCES, runningSettings } from '../../../data/running';
import { formatDuration, formatPace, INTENSITY_INFO, paceTargets, parseDuration } from '../../../engines/running';
import { speak, unlockVoice, voiceSupported } from '../../../lib/voice';
import type { Chattiness, RunIntensity, RunMode } from '../../../types';

const SHOWN: RunIntensity[] = ['easy', 'steady', 'tempo', 'interval'];

/** Pace targets (from a recent race) plus voice and default tracking mode. */
export function RunSettingsSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useProfile();
  const s = runningSettings(profile);
  const [distance, setDistance] = useState<number | null>(s.raceDistanceM ?? null);
  const [time, setTime] = useState(s.raceTimeSec ? formatDuration(s.raceTimeSec) : '');
  const [voice, setVoice] = useState(s.voice);
  const [chattiness, setChattiness] = useState<Chattiness>(s.chattiness);
  const [mode, setMode] = useState<RunMode>(s.mode);

  const timeSec = parseDuration(time);
  const preview = distance && timeSec ? paceTargets(distance, timeSec) : null;
  const timeInvalid = time.trim() !== '' && timeSec === null;

  const save = () => {
    const next = { ...s, voice, chattiness, mode };
    if (distance && timeSec) {
      next.raceDistanceM = distance;
      next.raceTimeSec = timeSec;
    } else {
      delete next.raceDistanceM;
      delete next.raceTimeSec;
    }
    saveProfile({ ...profile, running: next });
    onClose();
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Pace & voice"
      footer={
        <Button block onClick={save} disabled={timeInvalid}>
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Recent race or time trial</h3>
          <p className="text-sm text-muted">Used to set your pace targets. Leave blank and the coach talks in effort instead (“conversational”, “comfortably hard”).</p>
          <div className="flex flex-wrap gap-2">
            {RACE_DISTANCES.map((d) => (
              <Chip key={d.m} selected={distance === d.m} onClick={() => setDistance(distance === d.m ? null : d.m)} className="min-h-10">
                {d.label}
              </Chip>
            ))}
          </div>
          <TextField
            label="Finish time"
            value={time}
            onChange={setTime}
            placeholder="e.g. 27:30 or 1:58:00"
            inputMode="numeric"
            hint={timeInvalid ? 'Use mm:ss or h:mm:ss' : undefined}
          />
          {preview && (
            <ul className="grid grid-cols-2 gap-2 text-sm">
              {SHOWN.map((k) => (
                <li key={k} className="rounded-xl bg-surface-2/60 px-3 py-2">
                  <span className="block text-xs text-muted">{INTENSITY_INFO[k].label}</span>
                  <span className="font-semibold tabular-nums">
                    {formatPace(preview[k]?.min)}–{formatPace(preview[k]?.max)} <span className="text-xs font-normal text-muted">/km</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Voice coaching</h3>
          <Segmented
            value={voice ? 'on' : 'off'}
            onChange={(v) => setVoice(v === 'on')}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Beeps only' },
            ]}
          />
          {voice && (
            <>
              <Segmented
                value={chattiness}
                onChange={setChattiness}
                options={[
                  { value: 'quiet', label: 'Quiet' },
                  { value: 'normal', label: 'Normal' },
                  { value: 'chatty', label: 'Chatty' },
                ]}
              />
              <p className="text-xs text-muted">
                Quiet: block changes and km splits only. Normal adds “one minute left”, halfway and pace nudges. Chatty nudges more often.
              </p>
              {voiceSupported() && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    unlockVoice();
                    speak('Run 1. Easy for 5 minutes. Conversational pace, you could chat in full sentences.');
                  }}
                >
                  <Volume2 className="size-4" aria-hidden="true" /> Test voice
                </Button>
              )}
            </>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Default tracking</h3>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'gps', label: 'Outdoor (GPS)' },
              { value: 'treadmill', label: 'Treadmill' },
            ]}
          />
        </section>
      </div>
    </BottomSheet>
  );
}
