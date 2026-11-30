import { isNative, speakNative, stopSpeakingNative } from '../native/platform';
import { beep, unlockAudio } from './audio';

/**
 * Spoken coaching via the Web Speech API (on Android this uses the phone's text-to-speech
 * engine, which normally lowers music volume briefly rather than stopping it). A short
 * Web Audio beep goes before each line so the cue is noticed over music.
 */

let voice: SpeechSynthesisVoice | null = null;

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

function pickVoice() {
  const s = synth();
  if (!s) return;
  const voices = s.getVoices();
  voice =
    voices.find((v) => v.lang === 'en-GB' && /female|google uk english female/i.test(v.name)) ??
    voices.find((v) => v.lang === 'en-GB') ??
    voices.find((v) => v.lang.startsWith('en')) ??
    null;
}

if (synth()) {
  pickVoice();
  synth()!.addEventListener?.('voiceschanged', pickVoice);
}

export const voiceSupported = () => isNative || synth() !== null;

/** Call from a tap (e.g. Start) — browsers only allow speech/audio after a user gesture. */
export function unlockVoice(): void {
  unlockAudio();
  if (isNative) return; // Android TTS needs no unlock
  const s = synth();
  if (!s) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  s.speak(u);
}

export function speak(text: string, opts: { beepFirst?: boolean; interrupt?: boolean } = {}): void {
  const s = synth();
  if (opts.beepFirst !== false) beep(1046, 120, 0.22);
  if (isNative) {
    // Android app: the phone's own text-to-speech engine.
    window.setTimeout(() => void speakNative(text).catch(() => undefined), opts.beepFirst === false ? 0 : 180);
    return;
  }
  if (!s) return;
  if (opts.interrupt) s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  if (voice) u.voice = voice;
  u.rate = 1.02;
  // Let the beep finish before speaking.
  window.setTimeout(() => s.speak(u), opts.beepFirst === false ? 0 : 180);
}

export function stopSpeaking(): void {
  if (isNative) void stopSpeakingNative().catch(() => undefined);
  else synth()?.cancel();
}

/** Countdown tick before a change of effort; the final tick is higher. */
export function tick(n: number): void {
  beep(n === 1 ? 880 : 660, 110, 0.25);
  if (n === 1) navigator.vibrate?.(80);
}
