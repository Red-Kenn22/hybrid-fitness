import type { Chattiness, RunIntensity, RunSegment, RunSplit } from '../types';

/* ───────────────────────── Formatting ───────────────────────── */

/** 342 → "5:42" (per km). */
export function formatPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '–:––';
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 5240 → "5.24 km" (two decimals under 10 km, one above). */
export function formatKm(distanceM: number): string {
  const km = distanceM / 1000;
  return `${km < 10 ? km.toFixed(2) : km.toFixed(1)} km`;
}

/** Seconds → "34:05" or "1:02:10". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function paceFrom(distanceM: number, sec: number): number | null {
  return distanceM >= 50 && sec > 0 ? sec / (distanceM / 1000) : null;
}

/** Text written for speech: "6 10" reads as "six ten"; "6 05" as "six oh five". */
export function spokenPace(secPerKm: number): string {
  const total = Math.round(secPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s === 0 ? `${m} minutes` : `${m} ${s < 10 ? `oh ${s}` : s}`;
}

export function spokenDuration(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60} minute${sec === 60 ? '' : 's'}`;
  if (sec < 180) return `${sec} seconds`;
  const half = Math.round(sec / 30) / 2;
  return Number.isInteger(half) ? `${half} minutes` : `${Math.floor(half)} and a half minutes`;
}

export function spokenKm(distanceM: number): string {
  const km = Math.round(distanceM / 100) / 10;
  return `${km} kilometre${km === 1 ? '' : 's'}`;
}

/* ───────────────────────── Pace targets ───────────────────────── */

/** Riegel race-time prediction: t2 = t1 × (d2/d1)^1.06. */
export function riegel(timeSec: number, fromM: number, toM: number, exponent = 1.06): number {
  return timeSec * (toM / fromM) ** exponent;
}

export interface PaceRange {
  /** Faster bound (s/km). */
  min: number;
  /** Slower bound (s/km). */
  max: number;
}

// Multipliers of the runner's 5k race pace (Riegel: 10k ≈ 1.042×, Half ≈ 1.090×).
const PACE_FACTORS: Record<Exclude<RunIntensity, 'walk'>, [number, number]> = {
  interval: [0.98, 1.04],
  race10k: [1.02, 1.06],
  tempo: [1.07, 1.12],
  raceHalf: [1.07, 1.11],
  steady: [1.17, 1.24],
  easy: [1.25, 1.35],
  jog: [1.35, 1.55],
};

// Race paces scale with Riegel; training zones cap positive offsets above ~5:15/km so
// slower runners (e.g. 35:00 5k) aren't prescribed walking speeds for easy/jog blocks.
const MULTIPLICATIVE_ZONES = new Set<RunIntensity>(['interval', 'race10k', 'raceHalf']);
const OFFSET_CAP_PACE = 315;

/** Target pace ranges from a recent race (any distance). `walk` never has a target. */
export function paceTargets(raceDistanceM: number, raceTimeSec: number): Partial<Record<RunIntensity, PaceRange>> {
  const fiveK = riegel(raceTimeSec, raceDistanceM, 5000);
  const pace5k = fiveK / 5;
  const base = Math.min(pace5k, OFFSET_CAP_PACE);
  const out: Partial<Record<RunIntensity, PaceRange>> = {};
  for (const [k, [a, b]] of Object.entries(PACE_FACTORS) as [Exclude<RunIntensity, 'walk'>, [number, number]][]) {
    if (MULTIPLICATIVE_ZONES.has(k)) {
      out[k] = { min: Math.round(pace5k * a), max: Math.round(pace5k * b) };
    } else {
      const maxOffset = k === 'jog' ? Math.min(base * (b - 1), 150) : base * (b - 1);
      out[k] = { min: Math.round(pace5k + base * (a - 1)), max: Math.round(pace5k + maxOffset) };
    }
  }
  return out;
}

export const INTENSITY_INFO: Record<RunIntensity, { label: string; effort: string; colour: string }> = {
  walk: { label: 'Walk', effort: 'Brisk walk, recover your breathing', colour: 'var(--muted)' },
  jog: { label: 'Jog', effort: 'Very gentle, slower than feels natural', colour: 'var(--chart-1)' },
  easy: { label: 'Easy', effort: 'Conversational: you could chat in full sentences', colour: 'var(--chart-1)' },
  steady: { label: 'Steady', effort: 'Comfortable but purposeful, short sentences only', colour: 'var(--accent)' },
  raceHalf: { label: 'Half pace', effort: 'Strong, controlled rhythm you can hold for 21.1 km', colour: 'var(--fat)' },
  tempo: { label: 'Tempo', effort: 'Comfortably hard, a few words at a time', colour: 'var(--fat)' },
  race10k: { label: '10k pace', effort: 'Hard but sustainable for 10 km, push the final 2 km', colour: 'var(--danger)' },
  interval: { label: 'Interval', effort: 'Hard but controlled, about your 5k race effort', colour: 'var(--danger)' },
};

/* ───────────────────────── Session timeline ───────────────────────── */

export interface TimedSegment extends RunSegment {
  index: number;
  start: number;
  end: number;
}

export function timeline(segments: readonly RunSegment[]): TimedSegment[] {
  let t = 0;
  return segments.map((s, index) => {
    const seg = { ...s, index, start: t, end: t + s.sec };
    t += s.sec;
    return seg;
  });
}

export const totalSec = (segments: readonly RunSegment[]) => segments.reduce((t, s) => t + s.sec, 0);

/** Segment active at `elapsed` seconds, or null once the plan is finished. */
export function segmentAt(tl: readonly TimedSegment[], elapsed: number): TimedSegment | null {
  return tl.find((s) => elapsed >= s.start && elapsed < s.end) ?? null;
}

/** Summary such as "8 × (1 min easy / 2 min walk)" isn't needed — just total minutes of running. */
export function runningMinutes(segments: readonly RunSegment[]): number {
  return Math.round(segments.filter((s) => s.intensity !== 'walk').reduce((t, s) => t + s.sec, 0) / 60);
}

/* ───────────────────────── Voice cues ───────────────────────── */

export type CueKind = 'start' | 'halfway' | 'minuteLeft' | 'thirtyLeft' | 'countdown' | 'finish';

export interface Cue {
  kind: CueKind;
  /** Segment the cue belongs to (for `finish`, the last segment). */
  index: number;
  /** Seconds since session start when it fires. */
  at: number;
  /** Countdown number (3, 2, 1). */
  n?: number;
}

/** All cues for a plan, sorted by time. Quiet = starts, countdowns and finish only. */
export function planCues(tl: readonly TimedSegment[], chattiness: Chattiness): Cue[] {
  const cues: Cue[] = [];
  tl.forEach((s, i) => {
    const next = tl[i + 1];
    cues.push({ kind: 'start', index: i, at: s.start });
    if (chattiness !== 'quiet') {
      const halfwayMin = chattiness === 'chatty' ? 120 : 240;
      if (s.sec >= halfwayMin) cues.push({ kind: 'halfway', index: i, at: s.start + Math.round(s.sec / 2) });
      if (s.sec >= 180 && next) cues.push({ kind: 'minuteLeft', index: i, at: s.end - 60 });
      if (s.sec >= 90 && next) cues.push({ kind: 'thirtyLeft', index: i, at: s.end - 30 });
    }
    // 3-2-1 beeps before a change of effort (or the end).
    if (s.sec >= 20 && (!next || next.intensity !== s.intensity)) {
      for (const n of [3, 2, 1]) cues.push({ kind: 'countdown', index: i, at: s.end - n, n });
    }
  });
  const last = tl[tl.length - 1];
  if (last) cues.push({ kind: 'finish', index: last.index, at: last.end });
  // Halfway can collide with "1 minute left" on short blocks — keep the more useful one.
  return cues
    .filter((c) => !(c.kind === 'halfway' && cues.some((o) => o !== c && o.index === c.index && Math.abs(o.at - c.at) < 20 && o.kind !== 'countdown')))
    .sort((a, b) => a.at - b.at || order(a.kind) - order(b.kind));
}
const order = (k: CueKind) => ['finish', 'countdown', 'thirtyLeft', 'minuteLeft', 'halfway', 'start'].indexOf(k);

/** Cues whose time falls in (prev, next]. A cue at 0 fires when prev < 0. */
export function cuesBetween(cues: readonly Cue[], prev: number, next: number): Cue[] {
  return cues.filter((c) => c.at > prev && c.at <= next);
}

/** Spoken line for a cue (countdowns are beeps, so they have no text). */
export function cueText(cue: Cue, tl: readonly TimedSegment[], targets: Partial<Record<RunIntensity, PaceRange>> | null): string | null {
  const s = tl[cue.index];
  if (!s) return null;
  const next = tl[cue.index + 1];
  switch (cue.kind) {
    case 'start': {
      const target = targets?.[s.intensity];
      const what = s.intensity === 'walk' ? `${s.label}. Walk for ${spokenDuration(s.sec)}.` : `${s.label}. ${INTENSITY_INFO[s.intensity].label} for ${spokenDuration(s.sec)}.`;
      const how =
        s.intensity === 'walk'
          ? ''
          : target
            ? ` Aim for ${spokenPace(target.min)} to ${spokenPace(target.max)} per kilometre.`
            : ` ${INTENSITY_INFO[s.intensity].effort}.`;
      return `${what}${how}`;
    }
    case 'halfway':
      return 'Halfway through this block.';
    case 'minuteLeft':
      return `One minute left${next ? `, then ${describeNext(next)}` : ''}.`;
    case 'thirtyLeft':
      return `Thirty seconds${next ? `, then ${describeNext(next)}` : ' to go'}.`;
    case 'countdown':
      return null;
    case 'finish':
      return null; // built with live stats by the caller
  }
}

function describeNext(s: RunSegment): string {
  return s.intensity === 'walk' ? 'walk' : INTENSITY_INFO[s.intensity].label.toLowerCase();
}

/* ───────────────────────── Pace coaching ───────────────────────── */

export interface NudgeState {
  /** When pace first drifted out of range (ms), if currently out. */
  outSince?: number;
  outDir?: 'faster' | 'slower';
  lastNudge?: number;
}

export type Nudge = 'speedUp' | 'slowDown';

const NUDGE_GAP_MS: Record<Exclude<Chattiness, 'quiet'>, number> = { normal: 75_000, chatty: 45_000 };
const DRIFT_MS = 20_000;
const TOLERANCE = 5; // s/km either side before we count it as off pace

/**
 * Decide whether to tell the runner to speed up or ease off. Needs the pace to be out of
 * range for 20 s, and respects a minimum gap between nudges (none at all when quiet).
 */
export function paceNudge(
  pace: number | null,
  target: PaceRange | undefined,
  state: NudgeState,
  now: number,
  chattiness: Chattiness,
): { nudge: Nudge | null; state: NudgeState } {
  if (!pace || !target || chattiness === 'quiet') return { nudge: null, state: { lastNudge: state.lastNudge } };
  const dir = pace < target.min - TOLERANCE ? 'faster' : pace > target.max + TOLERANCE ? 'slower' : null;
  if (!dir) return { nudge: null, state: { lastNudge: state.lastNudge } };
  const outSince = state.outDir === dir && state.outSince !== undefined ? state.outSince : now;
  const due = now - outSince >= DRIFT_MS && now - (state.lastNudge ?? -Infinity) >= NUDGE_GAP_MS[chattiness];
  if (!due) return { nudge: null, state: { ...state, outSince, outDir: dir } };
  // Running faster than the range → ease off; slower → speed up.
  return { nudge: dir === 'faster' ? 'slowDown' : 'speedUp', state: { lastNudge: now, outSince, outDir: dir } };
}

export function nudgeText(nudge: Nudge, pace: number, target: PaceRange): string {
  return nudge === 'slowDown'
    ? `Ease off a little. You're at ${spokenPace(pace)}, aim for ${spokenPace(target.min)} to ${spokenPace(target.max)}.`
    : `Pick it up slightly. You're at ${spokenPace(pace)}, aim for ${spokenPace(target.min)} to ${spokenPace(target.max)}.`;
}

/* ───────────────────────── GPS tracking ───────────────────────── */

export interface Fix {
  lat: number;
  lng: number;
  /** Accuracy radius (m). */
  acc: number;
  /** ms timestamp */
  t: number;
}

export interface Track {
  distanceM: number;
  /** Last accepted anchor point. */
  last?: Fix;
  /** (time, cumulative distance) samples for current pace. */
  samples: { t: number; d: number }[];
  splits: RunSplit[];
  route: number[];
  lastRoute?: { lat: number; lng: number };
}

export const emptyTrack = (): Track => ({ distanceM: 0, samples: [], splits: [], route: [] });

const R = 6_371_000;
export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const MAX_ACCURACY_M = 30;
const MAX_SPEED_MS = 9; // ~32 km/h — anything faster is a GPS jump
const MIN_STEP_M = 4; // ignore standing-still jitter
const ROUTE_STEP_M = 20;
const SAMPLE_KEEP_MS = 60_000;

const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * Add a GPS fix. Poor-accuracy fixes and impossible jumps are dropped; tiny moves don't
 * advance the anchor, so slow walking still accumulates but jitter doesn't. `movingSec`
 * stamps any km splits crossed.
 */
export function addFix(track: Track, fix: Fix, movingSec: number): Track {
  if (fix.acc > MAX_ACCURACY_M) return track;
  const last = track.last;
  if (!last) {
    return { ...track, last: fix, samples: [...track.samples, { t: fix.t, d: track.distanceM }], ...routePoint(track, fix) };
  }
  const dt = (fix.t - last.t) / 1000;
  if (dt <= 0) return track;
  const d = haversineM(last, fix);
  if (d / dt > MAX_SPEED_MS) return track;
  if (d < MIN_STEP_M) return track;

  const prevD = track.distanceM;
  const distanceM = prevD + d;
  const splits = [...track.splits];
  const startSec = Math.max(splits.at(-1)?.sec ?? 0, movingSec - dt);
  const spanSec = Math.max(0, movingSec - startSec);
  for (let km = Math.floor(prevD / 1000) + 1; km <= Math.floor(distanceM / 1000); km++) {
    const frac = (km * 1000 - prevD) / d;
    splits.push({ km, sec: Math.round(startSec + spanSec * frac) });
  }
  const samples = [...track.samples, { t: fix.t, d: distanceM }].filter((s) => fix.t - s.t <= SAMPLE_KEEP_MS);
  return { ...track, distanceM, last: fix, samples, splits, ...routePoint(track, fix) };
}

function routePoint(track: Track, fix: Fix): Pick<Track, 'route' | 'lastRoute'> {
  if (track.lastRoute && haversineM(track.lastRoute, fix) < ROUTE_STEP_M) return { route: track.route, lastRoute: track.lastRoute };
  return { route: [...track.route, r5(fix.lat), r5(fix.lng)], lastRoute: { lat: fix.lat, lng: fix.lng } };
}

/** Forget the anchor after a pause so distance covered while paused isn't counted. */
export function resumeTrack(track: Track): Track {
  const { last: _last, ...rest } = track;
  return { ...rest, samples: [] };
}

/** Rolling pace over the last `windowSec` (s/km), or null when stopped / not enough data. */
export function currentPace(track: Track, now: number, windowSec = 30): number | null {
  const recent = track.samples.filter((s) => now - s.t <= windowSec * 1000);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last) return null;
  const dt = (last.t - first.t) / 1000;
  const d = last.d - first.d;
  if (dt < 10 || d < 15) return null;
  // If the newest fix is old, the runner has probably stopped.
  if (now - last.t > 15_000) return null;
  return dt / (d / 1000);
}

/** Pace for each completed km from cumulative split times. */
export function splitPaces(splits: readonly RunSplit[]): { km: number; sec: number }[] {
  return splits.map((s, i) => ({ km: s.km, sec: s.sec - (i > 0 ? splits[i - 1]!.sec : 0) }));
}

/** "27:30" → 1650, "1:55:00" → 6900, "25" → 1500 (minutes). Null if unparseable. */
export function parseDuration(text: string): number | null {
  const t = text.trim().replace(/\./g, ':');
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null;
  const parts = t.split(':').map(Number);
  if (parts.slice(1).some((p) => p >= 60)) return null;
  const sec = parts.length === 1 ? parts[0]! * 60 : parts.length === 2 ? parts[0]! * 60 + parts[1]! : parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return sec > 0 ? sec : null;
}
