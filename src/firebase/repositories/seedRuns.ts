import { getRunProgramme, YOGA_PROGRAMME } from '../../data/running';
import { getCycleStatus } from '../../engines/cycle';
import { addDays } from '../../engines/dates';
import { paceTargets, timeline, type PaceRange } from '../../engines/running';
import { finishRun, newRunLog, yogaLog } from '../../lib/runs';
import type { CycleRecord, RunIntensity, RunningSettings, UserProfile, WorkoutLog } from '../../types';

/**
 * Demo running + yoga history: three weeks into the 10k plan (27:30 5k → pace targets)
 * with GPS-style splits and a loop route, plus four yoga sessions.
 */
export function buildDemoRuns(opts: {
  today: string;
  profile: UserProfile;
  cycles: CycleRecord[];
  rand: () => number;
}): { workouts: WorkoutLog[]; running: RunningSettings; yogaNext: number } {
  const { today, profile, cycles, rand } = opts;
  const running: RunningSettings = { raceDistanceM: 5000, raceTimeSec: 1650, voice: true, chattiness: 'normal', mode: 'gps' };
  const targets = paceTargets(5000, 1650);
  const plan = getRunProgramme('run-10k')!;
  const runDays = [-25, -22, -21, -18, -15, -14, -11, -8, -7];
  const workouts: WorkoutLog[] = [];

  const paceFor = (i: RunIntensity): number => {
    if (i === 'walk') return 600;
    const r: PaceRange | undefined = targets[i];
    return r ? r.min + (r.max - r.min) * (0.3 + rand() * 0.5) : 420;
  };

  runDays.forEach((offset, n) => {
    const session = plan.sessions[n];
    if (!session) return;
    const date = addDays(today, offset);
    const startedAt = new Date(`${date}T07:10:00`).getTime();
    const status = getCycleStatus(date, cycles, profile.cycleSettings, today);
    let log = newRunLog({ mode: 'gps', programmeId: plan.id, session, now: startedAt, cycle: status ? { phase: status.phase, day: status.cycleDay } : null });
    log.id = `seed_run_${n}`;

    // Walk the plan second by second-ish (10 s steps) to build distance and km splits.
    let distance = 0;
    let kmFactor = 1;
    const splits: { km: number; sec: number }[] = [];
    for (const seg of timeline(session.segments)) {
      const pace = paceFor(seg.intensity);
      for (let t = 0; t < seg.sec; t += 10) {
        const before = distance;
        distance += (Math.min(10, seg.sec - t) / pace) * 1000 * kmFactor;
        if (Math.floor(distance / 1000) > Math.floor(before / 1000)) {
          splits.push({ km: Math.floor(distance / 1000), sec: seg.start + t + 10 });
          kmFactor = 0.95 + rand() * 0.1; // each km a little different
        }
      }
    }
    const totalSec = session.segments.reduce((s, x) => s + x.sec, 0);
    log = { ...log, run: { ...log.run!, distanceM: distance, splits, route: loopRoute(distance, n) } };
    const rpe = session.name === 'Intervals' ? 8 : session.name.startsWith('Tempo') ? 7 : session.name === 'Long run' ? 5 : 4;
    workouts.push(finishRun(log, startedAt + totalSec * 1000, { rpe }));
  });
  running.plan = { programmeId: plan.id, startedOn: addDays(today, -25), nextIndex: runDays.length };

  const yogaDays = [-22, -15, -9, -4];
  yogaDays.forEach((offset, n) => {
    const session = YOGA_PROGRAMME.sessions[n];
    if (!session) return;
    const date = addDays(today, offset);
    const status = getCycleStatus(date, cycles, profile.cycleSettings, today);
    const log = yogaLog({
      session,
      programmeId: YOGA_PROGRAMME.id,
      minutes: session.minutes,
      now: new Date(`${date}T20:30:00`).getTime(),
      cycle: status ? { phase: status.phase, day: status.cycleDay } : null,
    });
    log.id = `seed_yoga_${n}`;
    workouts.push(log);
  });

  return { workouts, running, yogaNext: yogaDays.length };
}

/** A wobbly loop whose length roughly matches the run (laps for long runs). */
function loopRoute(distanceM: number, seed: number): number[] {
  const lat0 = 51.5074;
  const lng0 = -0.1657;
  const lapM = Math.min(distanceM, 4200);
  const laps = Math.max(1, Math.round(distanceM / lapM));
  const r = lapM / (2 * Math.PI);
  const pts: number[] = [];
  const steps = Math.max(40, Math.round(lapM / 25));
  for (let lap = 0; lap < laps; lap++) {
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const wob = 1 + 0.12 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 7);
      const dy = Math.sin(a) * r * 0.7 * wob;
      const dx = Math.cos(a) * r * 1.3 * wob;
      pts.push(Math.round((lat0 + dy / 111_320) * 1e5) / 1e5, Math.round((lng0 + dx / (111_320 * Math.cos((lat0 * Math.PI) / 180))) * 1e5) / 1e5);
    }
  }
  return pts;
}
