import { paceTargets } from '../engines/running';
import type { RunIntensity, RunningSettings, RunProgramme, RunSegment, RunSession, YogaProgramme, YogaSession } from '../types';

/**
 * Bundled running and yoga plans (0 Firestore reads). Running sessions are built from
 * small helpers so the week-by-week progressions stay readable. All blocks are timed,
 * so every session works outdoors with GPS or on a treadmill.
 */

const min = (m: number) => Math.round(m * 60);
const warmup = (m = 5, intensity: RunIntensity = 'walk'): RunSegment => ({
  label: intensity === 'walk' ? 'Warm-up' : 'Warm-up jog',
  intensity,
  sec: min(m),
});
const cooldown = (m = 5, intensity: RunIntensity = 'walk'): RunSegment => ({ label: 'Cool-down', intensity, sec: min(m) });
const block = (label: string, intensity: RunIntensity, m: number): RunSegment => ({ label, intensity, sec: min(m) });

/** n × (work, recover), numbered "Run 1", "Run 2"… */
function repeats(n: number, work: [RunIntensity, number], rest: [RunIntensity, number], workLabel = 'Run'): RunSegment[] {
  const out: RunSegment[] = [];
  for (let i = 1; i <= n; i++) {
    out.push(block(`${workLabel} ${i} of ${n}`, work[0], work[1]));
    if (i < n) out.push(block(rest[0] === 'walk' ? 'Recovery walk' : 'Recovery jog', rest[0], rest[1]));
  }
  return out;
}

function session(programmeId: string, week: number, n: number, name: string, summary: string, segments: RunSegment[]): RunSession {
  return { id: `${programmeId}-w${week}s${n}`, week, name, summary, segments };
}

/* ───── Zero to 5k: 9 weeks of run/walk building to 30 minutes continuous ───── */

function zeroTo5k(): RunProgramme {
  const id = 'run-zero-5k';
  // [run minutes, walk minutes, repeats] for run/walk sessions, or explicit blocks.
  type Entry = [number, number, number] | { blocks: RunSegment[] };
  const run = (m: number): Entry => ({ blocks: [block('Run', 'easy', m)] });
  const plan: Entry[][] = [
    [[1, 2, 7], [1, 2, 8], [1.5, 2, 6]],
    [[1.5, 2, 6], [2, 2, 5], [2, 2, 5]],
    [[2.5, 2, 5], [3, 2, 4], [3, 2, 5]],
    // Week 4: cutback / consolidation week
    [[3, 2, 4], [3, 2, 4], [4, 2, 3]],
    [[5, 2, 3], [6, 2, 3], [8, 2, 2]],
    [[10, 2, 2], [12, 2, 2], run(20)],
    // Week 7: cutback / consolidation before continuous weeks
    [[10, 2, 2], run(18), run(22)],
    [run(24), run(25), run(26)],
    [run(26), run(28), { blocks: [block('5k run', 'easy', 30)] }],
  ];

  const sessions: RunSession[] = [];
  plan.forEach((week, wi) => {
    week.forEach((s, si) => {
      let main: RunSegment[];
      let summary: string;
      if ('blocks' in s) {
        main = s.blocks;
        const runMin = main.filter((b) => b.intensity !== 'walk').reduce((t, b) => t + b.sec, 0) / 60;
        summary = main.length === 1 ? `${runMin} min continuous easy running` : main.map((b) => `${b.sec / 60} min ${b.intensity === 'walk' ? 'walk' : 'run'}`).join(', ');
      } else {
        const [runM, walkM, n] = s;
        main = repeats(n, ['easy', runM], ['walk', walkM]);
        summary = `${n} × ${runM} min run with ${walkM} min walks`;
      }
      const isFinal = wi === 8 && si === 2;
      sessions.push(
        session(id, wi + 1, si + 1, isFinal ? 'Graduation run' : `Week ${wi + 1} · Run ${si + 1}`, isFinal ? 'Your first 5k: 30 minutes non-stop, any pace' : summary, [
          warmup(5),
          ...main,
          cooldown(5),
        ]),
      );
    });
  });
  return {
    id,
    name: 'Zero to 5k',
    summary: 'Run/walk intervals that build to 30 minutes of continuous running in 9 weeks, with built-in cutback weeks.',
    goal: 'First 5k',
    level: 'beginner',
    weeks: 9,
    sessionsPerWeek: 3,
    sessions,
  };
}

/* ───── 5k improver: 6 weeks, easy + intervals + long ───── */

function fiveK(): RunProgramme {
  const id = 'run-5k';
  // Week 4 is a cutback week before peak (W5) and race taper (W6).
  const easy = [25, 25, 30, 25, 30, 20];
  const reps: [number, number, number][] = [
    [6, 2, 1.5],
    [5, 3, 2],
    [8, 1.5, 1.5],
    [4, 2.5, 2],
    [5, 3.5, 2],
    [4, 2, 2],
  ];
  const long = [35, 40, 45, 35, 50, 25];
  const sessions: RunSession[] = [];
  for (let w = 0; w < 6; w++) {
    const [n, work, rest] = reps[w]!;
    const race = w === 5;
    sessions.push(session(id, w + 1, 1, 'Easy run', `${easy[w]} min conversational`, [warmup(5), block('Easy run', 'easy', easy[w]!), cooldown(3)]));
    sessions.push(
      session(id, w + 1, 2, 'Intervals', `${n} × ${work} min at 5k effort`, [warmup(10, 'easy'), ...repeats(n, ['interval', work], ['jog', rest], 'Rep'), cooldown(5, 'easy')]),
    );
    sessions.push(
      race
        ? session(id, w + 1, 3, '5k time trial', 'Warm up well, then run 5k as fast as you can hold', [warmup(10, 'easy'), block('5k effort', 'interval', 25), cooldown(5)])
        : session(id, w + 1, 3, 'Long run', `${long[w]} min easy`, [warmup(5), block('Long run', 'easy', long[w]!), cooldown(3)]),
    );
  }
  return {
    id,
    name: '5k improver',
    summary: 'For runners who can already do 5k: speed work, an easy run and a long run each week, with a cutback week before the time trial.',
    goal: 'Faster 5k',
    level: 'intermediate',
    weeks: 6,
    sessionsPerWeek: 3,
    sessions,
  };
}

/* ───── 10k: 8 weeks ───── */

function tenK(): RunProgramme {
  const id = 'run-10k';
  // Week 4 is a cutback week; Weeks 7–8 taper into race day.
  const easy = [30, 30, 35, 25, 40, 40, 35, 25];
  const long = [45, 50, 55, 45, 65, 70, 55, 0];
  const sessions: RunSession[] = [];
  for (let w = 0; w < 8; w++) {
    sessions.push(session(id, w + 1, 1, 'Easy run', `${easy[w]} min conversational`, [warmup(5), block('Easy run', 'easy', easy[w]!), cooldown(3)]));
    if (w === 7) {
      // Race week taper: short easy run with 4 light strides instead of heavy VO2max reps.
      sessions.push(
        session(id, 8, 2, 'Shakeout & strides', '16 min easy + 4 × 30 s strides to stay sharp', [
          warmup(5),
          block('Easy run', 'easy', 16),
          ...repeats(4, ['interval', 0.5], ['jog', 1], 'Stride'),
          cooldown(3),
        ]),
      );
    } else if (w % 2 === 0) {
      const tempo = [12, 0, 16, 0, 20, 0, 15, 0][w]!;
      sessions.push(
        session(id, w + 1, 2, 'Tempo run', `${tempo} min comfortably hard`, [warmup(10, 'easy'), block('Tempo', 'tempo', tempo), cooldown(5, 'easy')]),
      );
    } else {
      const [n, work] = ([[5, 3], [4, 3], [5, 4]] as [number, number][])[(w - 1) / 2]!;
      sessions.push(
        session(id, w + 1, 2, 'Intervals', `${n} × ${work} min at 5k effort`, [warmup(10, 'easy'), ...repeats(n, ['interval', work], ['jog', 2], 'Rep'), cooldown(5, 'easy')]),
      );
    }
    sessions.push(
      w === 7
        ? session(id, w + 1, 3, '10k race', 'Settle into 10k pace, push the last 2 km', [warmup(10, 'easy'), block('10k race', 'race10k', 55), cooldown(5)])
        : session(id, w + 1, 3, 'Long run', `${long[w]} min easy`, [warmup(5), block('Long run', 'easy', long[w]!), cooldown(3)]),
    );
  }
  return {
    id,
    name: '10k',
    summary: 'Eight weeks from comfortable 5k to strong 10k: one easy run, one tempo or interval session and one long run a week, with a mid-plan cutback.',
    goal: '10k',
    level: 'intermediate',
    weeks: 8,
    sessionsPerWeek: 3,
    sessions,
  };
}

/* ───── Half marathon: 10 weeks ───── */

function half(): RunProgramme {
  const id = 'run-half';
  // Weeks 4 and 7 are cutback weeks; Weeks 9–10 taper into race day.
  const easy = [35, 35, 40, 30, 45, 50, 35, 50, 40, 30];
  const long = [60, 65, 75, 55, 85, 95, 70, 105, 75, 0];
  const quality: RunSegment[][] = [
    [block('Tempo', 'tempo', 15)],
    repeats(5, ['interval', 4], ['jog', 2], 'Rep'),
    [block('Tempo', 'tempo', 20)],
    [block('Steady', 'steady', 20)],
    repeats(4, ['tempo', 8], ['jog', 2], 'Rep'),
    [block('Tempo', 'tempo', 25)],
    [block('Steady', 'steady', 25)],
    repeats(3, ['tempo', 12], ['jog', 3], 'Rep'),
    [block('Tempo', 'tempo', 20)],
    [block('Steady', 'steady', 15)],
  ];
  const sessions: RunSession[] = [];
  for (let w = 0; w < 10; w++) {
    sessions.push(session(id, w + 1, 1, 'Easy run', `${easy[w]} min conversational`, [warmup(5), block('Easy run', 'easy', easy[w]!), cooldown(3)]));
    const q = quality[w]!;
    const name =
      q.length > 1
        ? q[0]!.intensity === 'interval'
          ? 'Intervals'
          : 'Tempo reps'
        : q[0]!.intensity === 'steady'
          ? 'Steady run'
          : 'Tempo run';
    const qSummary = q.length > 1 ? `${q.filter((s) => s.intensity !== 'jog').length} × ${q[0]!.sec / 60} min ${INT_LABEL[q[0]!.intensity]}` : `${q[0]!.sec / 60} min ${INT_LABEL[q[0]!.intensity]}`;
    sessions.push(session(id, w + 1, 2, name, qSummary, [warmup(10, 'easy'), ...q, cooldown(5, 'easy')]));
    sessions.push(
      w === 9
        ? session(id, w + 1, 3, 'Half marathon', 'Start controlled, settle into half pace, and save something for the last 5k', [warmup(10, 'walk'), block('Half marathon', 'raceHalf', 130), cooldown(5)])
        : session(id, w + 1, 3, 'Long run', `${long[w]} min easy`, [warmup(5), block('Long run', 'easy', long[w]!), cooldown(3)]),
    );
  }
  return {
    id,
    name: 'Half marathon',
    summary: 'Ten weeks building the long run to nearly two hours, with weekly tempo work and a taper before race day.',
    goal: 'Half marathon',
    level: 'intermediate',
    weeks: 10,
    sessionsPerWeek: 3,
    sessions,
  };
}

const INT_LABEL: Record<RunIntensity, string> = {
  walk: 'walk',
  jog: 'jog',
  easy: 'easy',
  steady: 'steady',
  raceHalf: 'at half pace',
  tempo: 'tempo',
  race10k: 'at 10k pace',
  interval: 'at 5k effort',
};

export const RUN_PROGRAMMES: readonly RunProgramme[] = [zeroTo5k(), fiveK(), tenK(), half()];

export const getRunProgramme = (id: string | undefined) => RUN_PROGRAMMES.find((p) => p.id === id);

/** A free run: no plan, just tracking (and km splits by voice). */
export const FREE_RUN_ID = 'free';

/* ───────────────────────── Yoga ───────────────────────── */

// Yoga With Adriene videos (free on YouTube). Every id was checked with YouTube's oEmbed
// endpoint as existing and embeddable. Minutes are approximate.
const V = {
  completeBeginners: { youtube: 'v7AYKMP6rOE', name: 'Yoga for complete beginners', minutes: 20 },
  startHere: { youtube: 'vNyJuQuuMC8', name: 'Yoga for beginners: start here', minutes: 20 },
  littleGoesLongWay: { youtube: 'M7JfqOfqSmI', name: 'A little goes a long way', minutes: 20 },
  flexibility: { youtube: 'Yzm3fA2HhkQ', name: 'Yoga for flexibility', minutes: 16 },
  neckShoulders: { youtube: 'SedzswEwpPw', name: 'Neck and shoulder relief', minutes: 20 },
  hipsLowerBack: { youtube: 'Ho9em79_0qg', name: 'Hips and lower back release', minutes: 25 },
  fullBody: { youtube: 'b1H3xO3x_Js', name: 'Full body flow', minutes: 20 },
  tiredLegs: { youtube: '2137wAXvufE', name: 'Yoga for tired legs', minutes: 20 },
  runners: { youtube: '0hTllAb4XGg', name: "Runner's yoga", minutes: 30 },
  bedtime: { youtube: 'XOTGz-1vizY', name: 'Bedtime yoga', minutes: 15 },
  preRun: { youtube: 'MKuZOwYukho', name: '7-minute pre-run yoga', minutes: 7 },
  postRun: { youtube: 'vhLbp8ibmEE', name: '7-minute post-run yoga', minutes: 7 },
  coolDown: { youtube: 'nzCMptGGZt8', name: 'Runners cool-down sequence', minutes: 15 },
} as const;

type VideoKey = keyof typeof V;

const YOGA_WEEKS: { focus: string; keys: VideoKey[] }[] = [
  { focus: 'Foundations', keys: ['completeBeginners', 'startHere', 'bedtime'] },
  { focus: 'Mobility', keys: ['littleGoesLongWay', 'flexibility', 'neckShoulders'] },
  { focus: 'Hips and legs', keys: ['fullBody', 'hipsLowerBack', 'tiredLegs'] },
  { focus: 'Put it together', keys: ['runners', 'fullBody', 'flexibility'] },
];

const YOGA_ID = 'yoga-4wk';
export const YOGA_PROGRAMME: YogaProgramme = {
  id: YOGA_ID,
  name: '4-week yoga foundations',
  summary: 'Three short follow-along sessions a week: basics first, then mobility, hips and legs, finishing with a runner-friendly flow.',
  weeks: 4,
  sessions: YOGA_WEEKS.flatMap((w, wi) =>
    w.keys.map((k, si): YogaSession => ({
      id: `${YOGA_ID}-w${wi + 1}s${si + 1}`,
      week: wi + 1,
      focus: w.focus,
      channel: 'Yoga With Adriene',
      ...V[k],
    })),
  ),
};

/** Short extras offered around runs. */
export const RUN_YOGA_EXTRAS: readonly YogaSession[] = (['preRun', 'postRun', 'coolDown'] as const).map((k) => ({
  id: `extra-${k}`,
  week: 0,
  focus: k === 'preRun' ? 'Before a run' : 'After a run',
  channel: 'Yoga With Adriene',
  ...V[k],
}));

export const ALL_YOGA_VIDEO_IDS = Object.values(V).map((v) => v.youtube);

/* ───────────────────────── Settings ───────────────────────── */

export const DEFAULT_RUNNING: RunningSettings = { voice: true, chattiness: 'normal', mode: 'gps' };

export function runningSettings(profile: { running?: RunningSettings }): RunningSettings {
  return { ...DEFAULT_RUNNING, ...profile.running };
}

/** Pace targets for the profile, or null to coach by effort. */
export function targetsFor(settings: RunningSettings) {
  return settings.raceDistanceM && settings.raceTimeSec ? paceTargets(settings.raceDistanceM, settings.raceTimeSec) : null;
}

export const RACE_DISTANCES: readonly { m: number; label: string }[] = [
  { m: 5000, label: '5k' },
  { m: 10000, label: '10k' },
  { m: 21097, label: 'Half marathon' },
  { m: 42195, label: 'Marathon' },
];

/** Look up a planned run session by id across every plan. */
export function findRunSession(sessionId: string | null | undefined): { programme: RunProgramme; session: RunSession; index: number } | null {
  if (!sessionId) return null;
  for (const programme of RUN_PROGRAMMES) {
    const index = programme.sessions.findIndex((s) => s.id === sessionId);
    if (index >= 0) return { programme, session: programme.sessions[index]!, index };
  }
  return null;
}
