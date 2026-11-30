import { describe, expect, it } from 'vitest';
import { getRunProgramme } from '../data/running';
import { finishRun, manualRunLog, movingSecAt, newRunLog, pauseRun, resumeRun, yogaLog } from './runs';

describe('run logs', () => {
  const session = getRunProgramme('run-zero-5k')!.sessions[0]!;

  it('creates an active planned run', () => {
    const log = newRunLog({ mode: 'gps', programmeId: 'run-zero-5k', session, now: 1000 });
    expect(log).toMatchObject({ kind: 'run', status: 'active', name: session.name, exerciseIds: [], dayId: session.id });
    expect(log.run).toMatchObject({ mode: 'gps', plannedSec: 1740, pausedMs: 0, sessionId: session.id });
  });

  it('excludes paused time from moving time', () => {
    let log = newRunLog({ mode: 'treadmill', now: 0 });
    expect(movingSecAt(log, 60_000)).toBe(60);
    log = pauseRun(log, 60_000);
    expect(movingSecAt(log, 120_000)).toBe(60); // frozen while paused
    log = resumeRun(log, 120_000);
    expect(log.run?.pausedMs).toBe(60_000);
    expect(movingSecAt(log, 180_000)).toBe(120);
    const done = finishRun(log, 180_000, { rpe: 6, distanceM: 2003.6 });
    expect(done).toMatchObject({ status: 'completed', endedAt: 180_000 });
    expect(done.run).toMatchObject({ movingSec: 120, distanceM: 2004, rpe: 6 });
    expect(done.run?.pausedAt).toBeUndefined();
  });

  it('clears stale GPS splits when distance is manually corrected', () => {
    const log = newRunLog({ mode: 'gps', now: 0 });
    log.run!.distanceM = 2000;
    log.run!.splits = [{ km: 1, sec: 300 }, { km: 2, sec: 600 }];
    expect(finishRun(log, 600_000, { distanceM: 2010 }).run?.splits).toHaveLength(2);
    expect(finishRun(log, 600_000, { distanceM: 3200 }).run?.splits).toEqual([]);
  });

  it('builds manual runs and yoga sessions as completed logs', () => {
    const run = manualRunLog({ date: '2026-11-20', distanceM: 5000, movingSec: 1650, rpe: 7 });
    expect(run).toMatchObject({ kind: 'run', status: 'completed', date: '2026-11-20' });
    expect(run.run).toMatchObject({ manual: true, distanceM: 5000 });
    const yoga = yogaLog({ minutes: 20, now: 3_600_000, name: 'Yoga' });
    expect(yoga).toMatchObject({ kind: 'yoga', status: 'completed', startedAt: 2_400_000, endedAt: 3_600_000, yoga: { minutes: 20 } });
  });
});
