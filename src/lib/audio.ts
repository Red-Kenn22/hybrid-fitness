/**
 * Timer beeps synthesised with the Web Audio API (not <audio> elements) so they mix with
 * Spotify/Tidal instead of pausing them. The context is created lazily and must first be
 * unlocked from a user gesture (browsers block audio before interaction).
 */
let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

/** Call from a click/tap handler (e.g. Start workout, tick a set). */
export function unlockAudio(): void {
  const c = getContext();
  if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
}

export function beep(frequency = 880, durationMs = 140, volume = 0.25): void {
  const c = getContext();
  if (!c || c.state !== 'running') return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  const t = c.currentTime;
  // Short attack/release envelope avoids clicks.
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationMs / 1000);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + durationMs / 1000 + 0.02);
}

/** 3-2-1 ticks get a short beep; zero gets a longer, higher one plus a buzz. */
export function countdownCue(secondMark: number): void {
  if (secondMark > 0) beep(660, 110);
  else {
    beep(990, 380, 0.3);
    navigator.vibrate?.([120, 80, 120]);
  }
}
