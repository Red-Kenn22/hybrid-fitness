import type { Exercise, Prescription, Programme, ProgrammeDay } from '../types';

/**
 * Pure parser and exercise matcher for AI-imported workout screenshots and custom routine drafts.
 */

const ALIASES: Readonly<Record<string, string>> = {
  db: 'dumbbell',
  dbs: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  rdl: 'romanian deadlift',
  rdls: 'romanian deadlift',
  bss: 'bulgarian split squat',
  ohp: 'overhead press',
  abduction: 'abductor',
  adduction: 'adductor',
  bicep: 'biceps',
  tricep: 'triceps',
  pulldowns: 'pulldown',
  squats: 'squat',
  lunges: 'lunge',
  curls: 'curl',
  rows: 'row',
  raises: 'raise',
  pushups: 'push up',
  pushup: 'push up',
  pullups: 'pull up',
  pullup: 'pull up',
  deadlifts: 'deadlift',
  thrusts: 'thrust',
  presses: 'press',
  extensions: 'extension',
  crushers: 'crusher',
  clamshells: 'clamshell',
  flyes: 'fly',
  flies: 'fly',
  single: 'single',
  '1-arm': 'single arm',
  'one-arm': 'single arm',
  unilateral: 'single',
  pronated: 'pronated',
};

const STOP = new Set(['with', 'on', 'the', 'a', 'an', 'of', 'to', 'and', 'or', 'grip', 'each', 'side', 'per', 'leg', 'arm']);

function tokensOf(text: string): Set<string> {
  const expanded = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9-]+/g, ' ')
    .split(/\s+/)
    .flatMap((raw) => {
      if (!raw) return [];
      const aliased = ALIASES[raw];
      if (aliased) return aliased.split(' ');
      return raw.split('-').flatMap((part) => {
        const hit = ALIASES[part];
        return hit ? hit.split(' ') : [part];
      });
    })
    .filter((t) => t.length > 1 && !STOP.has(t));
  return new Set(expanded);
}

/**
 * Fuzzy-match an exercise name from a workout screenshot or user text against the bundled library.
 * Returns the best match when token overlap is strong enough, else undefined.
 */
export function matchExercise(rawName: string, exercises: readonly Exercise[]): Exercise | undefined {
  const trimmed = rawName.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();

  // Direct id or exact name hit first.
  const direct = exercises.find((e) => e.id === lower || e.name.toLowerCase() === lower);
  if (direct) return direct;

  const target = tokensOf(trimmed);
  if (target.size === 0) return undefined;

  let best: { ex: Exercise; score: number } | undefined;
  for (const ex of exercises) {
    const cand = tokensOf(`${ex.name} ${ex.equipment}`);
    if (cand.size === 0) continue;
    let shared = 0;
    for (const t of target) {
      if (cand.has(t)) shared++;
    }
    if (shared === 0) continue;
    const targetCov = shared / target.size;
    const candCov = shared / cand.size;
    // Require meaningful overlap so unrelated movements never silently map to the wrong lift.
    if (shared < 2 && !(target.size === 1 && candCov >= 0.5)) continue;
    if (targetCov < 0.5 && candCov < 0.5) continue;
    let score = targetCov * 0.65 + candCov * 0.35;
    if (target.has(ex.equipment)) score += 0.12;
    if (!best || score > best.score) best = { ex, score };
  }
  return best && best.score >= 0.55 ? best.ex : undefined;
}

const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function clampInt(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseInt(v, 10) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Parse a rep prescription like 10, "10-12", "8–10", or "45s". */
export function parseRepRange(repMinRaw: unknown, repMaxRaw: unknown, repsRaw?: unknown): { repMin: number; repMax: number } {
  if (typeof repsRaw === 'string' && repsRaw.trim()) {
    const m = /(\d+)\s*(?:[-–—to]+\s*(\d+))?/i.exec(repsRaw);
    if (m) {
      const a = clampInt(m[1], 10, 1, 300);
      const b = clampInt(m[2] ?? m[1], a, 1, 300);
      return { repMin: Math.min(a, b), repMax: Math.max(a, b) };
    }
  }
  const a = clampInt(repMinRaw ?? repsRaw, 10, 1, 300);
  const b = clampInt(repMaxRaw ?? repMinRaw ?? repsRaw, a, 1, 300);
  return { repMin: Math.min(a, b), repMax: Math.max(a, b) };
}

export interface ImportedProgrammeDraft {
  name: string;
  summary: string;
  sessionMinutes: number;
  days: ProgrammeDay[];
  unmatchedNames: string[];
}

/**
 * Validate and normalise a Gemini JSON reply from 1–5 workout screenshots into an editable
 * custom programme draft, matching exercises to bundled library IDs.
 */
export function parseProgrammeImport(json: unknown, exercises: readonly Exercise[]): ImportedProgrammeDraft {
  const o = (json ?? {}) as Record<string, unknown>;
  if (o.error) throw new Error(str(o.error, 200) || 'Couldn’t read a workout from those screenshots.');

  const rawDays = Array.isArray(o.days) ? o.days : Array.isArray(o.exercises) ? [{ name: 'Day 1', focus: '', exercises: o.exercises }] : [];
  if (rawDays.length === 0) throw new Error('No workout days were found in those screenshots.');

  const byId = new Map(exercises.map((e) => [e.id, e]));
  const unmatchedNames: string[] = [];
  const days: ProgrammeDay[] = [];

  for (let di = 0; di < Math.min(rawDays.length, 7); di++) {
    const rawDay = (rawDays[di] ?? {}) as Record<string, unknown>;
    const rawList = Array.isArray(rawDay.exercises) ? rawDay.exercises : [];
    const seenInDay = new Set<string>();
    const prescriptions: Prescription[] = [];

    for (const item of rawList.slice(0, 15)) {
      const r = (item ?? {}) as Record<string, unknown>;
      const rawId = str(r.exerciseId, 60);
      const rawName = str(r.name, 100);
      const matched = (rawId ? byId.get(rawId) : undefined) ?? (rawName ? matchExercise(rawName, exercises) : undefined);
      if (!matched) {
        if (rawName) unmatchedNames.push(rawName);
        continue;
      }
      if (seenInDay.has(matched.id)) continue;
      seenInDay.add(matched.id);

      const { repMin, repMax } = parseRepRange(r.repMin, r.repMax, r.reps);
      const rx: Prescription = {
        exerciseId: matched.id,
        sets: clampInt(r.sets, 3, 1, 10),
        repMin,
        repMax,
        restSec: clampInt(r.restSec, 75, 15, 300),
      };
      const rpe = clampInt(r.rpe, 0, 5, 10);
      if (r.rpe !== undefined && r.rpe !== null && rpe >= 5) rx.rpe = rpe;
      const group = str(r.group, 4).toUpperCase();
      if (/^[A-F]\d?$/.test(group)) rx.group = group.slice(0, 1);
      const note = str(r.note, 140);
      if (note) rx.note = note;
      prescriptions.push(rx);
    }

    if (prescriptions.length > 0) {
      days.push({
        id: `day${days.length + 1}`,
        name: str(rawDay.name, 50) || `Day ${days.length + 1}`,
        focus: str(rawDay.focus, 80) || 'Custom session',
        exercises: prescriptions,
      });
    }
  }

  if (days.length === 0) {
    throw new Error('Couldn’t match any exercises from those screenshots. Try a clearer crop of the exercise list.');
  }

  return {
    name: str(o.name, 70) || `My ${days.length}-Day Routine`,
    summary: str(o.summary, 180) || 'Custom workout routine imported from screenshots.',
    sessionMinutes: clampInt(o.sessionMinutes, 45, 10, 120),
    days,
    unmatchedNames: [...new Set(unmatchedNames)],
  };
}

/** Build a clean empty custom routine to start editing from scratch. */
export function blankCustomProgramme(id: string): Programme {
  return {
    id,
    name: '',
    summary: '',
    style: 'Custom routine',
    daysPerWeek: 1,
    level: 'beginner',
    equipment: 'gym',
    sessionMinutes: 45,
    custom: true,
    days: [{ id: 'day1', name: 'Day 1', focus: 'Full body', exercises: [] }],
  };
}

/** Create an editable custom copy of any built-in or custom programme. */
export function duplicateAsCustom(source: Programme, newId: string): Programme {
  return {
    ...source,
    id: newId,
    name: source.custom ? `${source.name} (copy)` : `${source.name} · Custom`,
    style: 'Custom routine',
    custom: true,
    days: source.days.map((d, i) => ({
      ...d,
      id: `day${i + 1}`,
      exercises: d.exercises.map((rx) => ({ ...rx })),
    })),
  };
}
