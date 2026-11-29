/**
 * Timer maths derived purely from timestamps (never by counting ticks), so timers stay
 * accurate when the screen locks or the browser throttles background timers.
 */

export interface CountdownState {
  remainingMs: number;
  done: boolean;
}

export function countdown(endsAt: number, now: number): CountdownState {
  const remainingMs = Math.max(0, endsAt - now);
  return { remainingMs, done: remainingMs === 0 };
}

export interface EmomState {
  /** 1-based current round (clamped to total once finished). */
  round: number;
  totalRounds: number;
  /** Time left in the current round. */
  roundRemainingMs: number;
  done: boolean;
}

/** Every Minute On the Minute (or any interval). */
export function emom(startedAt: number, intervalSec: number, totalRounds: number, now: number): EmomState {
  const intervalMs = intervalSec * 1000;
  const elapsed = Math.max(0, now - startedAt);
  const totalMs = intervalMs * totalRounds;
  if (elapsed >= totalMs) return { round: totalRounds, totalRounds, roundRemainingMs: 0, done: true };
  const round = Math.floor(elapsed / intervalMs) + 1;
  return { round, totalRounds, roundRemainingMs: intervalMs - (elapsed % intervalMs), done: false };
}

export interface AmrapState {
  elapsedMs: number;
  remainingMs: number;
  done: boolean;
}

/** As Many Rounds As Possible within a time cap. */
export function amrap(startedAt: number, capSec: number, now: number): AmrapState {
  const capMs = capSec * 1000;
  const elapsedMs = Math.min(capMs, Math.max(0, now - startedAt));
  return { elapsedMs, remainingMs: capMs - elapsedMs, done: elapsedMs >= capMs };
}

/** Whole seconds remaining, rounded up (so "3" shows for 2.1–3.0 s). */
export function secondsLeft(ms: number): number {
  return Math.ceil(ms / 1000);
}

/**
 * Which countdown beeps are due between two observations. Returns the second marks
 * (3, 2, 1, 0) crossed since `prevMs`, so a delayed tick never skips or doubles a beep.
 */
export function beepsCrossed(prevMs: number, nextMs: number, marks: readonly number[] = [3, 2, 1, 0]): number[] {
  return marks.filter((m) => prevMs > m * 1000 && nextMs <= m * 1000);
}

/**
 * Countdown beeps due between two consecutive EMOM observations. Handles round rollovers
 * where `roundRemainingMs` jumps from ~0 back up to the full interval length.
 */
export function emomBeeps(prev: EmomState, next: EmomState, marks: readonly number[] = [3, 2, 1, 0]): number[] {
  if (next.round > prev.round) return beepsCrossed(prev.roundRemainingMs, 0, marks);
  if (next.roundRemainingMs < prev.roundRemainingMs) return beepsCrossed(prev.roundRemainingMs, next.roundRemainingMs, marks);
  return [];
}

/** m:ss (or h:mm:ss for an hour or more). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
