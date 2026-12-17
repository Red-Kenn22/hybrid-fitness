import { describe, expect, it } from 'vitest';
import { ACCENTS, parseAppearance } from './theme';

describe('appearance preferences', () => {
  it('defaults safely on invalid or empty input', () => {
    expect(parseAppearance(null)).toEqual({ mode: 'system', accent: 'lime' });
    expect(parseAppearance({ mode: 'neon', accent: 'gold' })).toEqual({ mode: 'system', accent: 'lime' });
  });

  it('accepts valid light/dark/system modes and accent palettes', () => {
    expect(parseAppearance({ mode: 'light', accent: 'teal' })).toEqual({ mode: 'light', accent: 'teal' });
    expect(parseAppearance({ mode: 'dark', accent: 'berry' })).toEqual({ mode: 'dark', accent: 'berry' });
    expect(ACCENTS.map((a) => a.id)).toEqual(['lime', 'teal', 'sage', 'berry']);
  });
});
