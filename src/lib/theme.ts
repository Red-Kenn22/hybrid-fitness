/**
 * Per-device appearance preferences (light/dark/system + accent palette).
 * Stored in localStorage so it applies before first render with zero Firestore reads.
 */

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentPalette = 'lime' | 'teal' | 'sage' | 'berry';

export interface AppearancePrefs {
  mode: ThemeMode;
  accent: AccentPalette;
}

export const ACCENTS: readonly { id: AccentPalette; label: string; swatch: string }[] = [
  { id: 'lime', label: 'Lime', swatch: '#84cc16' },
  { id: 'teal', label: 'Teal', swatch: '#0d9488' },
  { id: 'sage', label: 'Sage', swatch: '#059669' },
  { id: 'berry', label: 'Berry', swatch: '#db2777' },
];

const KEY = 'hybrid:theme';
const MODES = new Set<ThemeMode>(['system', 'light', 'dark']);
const PALETTES = new Set<AccentPalette>(['lime', 'teal', 'sage', 'berry']);
const DEFAULT_PREFS: AppearancePrefs = { mode: 'system', accent: 'lime' };

export function parseAppearance(raw: unknown): AppearancePrefs {
  if (!raw || typeof raw !== 'object') return DEFAULT_PREFS;
  const r = raw as { mode?: unknown; accent?: unknown };
  return {
    mode: typeof r.mode === 'string' && MODES.has(r.mode as ThemeMode) ? (r.mode as ThemeMode) : 'system',
    accent: typeof r.accent === 'string' && PALETTES.has(r.accent as AccentPalette) ? (r.accent as AccentPalette) : 'lime',
  };
}

export function getAppearance(): AppearancePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseAppearance(JSON.parse(raw)) : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function applyAppearance(prefs: AppearancePrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (prefs.mode === 'system') delete root.dataset.theme;
  else root.dataset.theme = prefs.mode;

  if (prefs.accent === 'lime') delete root.dataset.accent;
  else root.dataset.accent = prefs.accent;

  const isLight =
    prefs.mode === 'light' ||
    (prefs.mode === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? '#f6f5f0' : '#0b0b0e');
}

export function setAppearance(prefs: AppearancePrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage blocked */
  }
  applyAppearance(prefs);
}
