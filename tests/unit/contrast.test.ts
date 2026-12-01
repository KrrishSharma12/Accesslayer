import { describe, expect, it } from 'vitest';
import {
  adjustColorForContrast,
  getContrastRatio,
  parseCssColor,
} from '../../shared/src/contrast.js';

describe('WCAG contrast math', () => {
  it('computes 21:1 for pure black on pure white', () => {
    const ratio = getContrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 });
    expect(ratio).toBeCloseTo(21, 1);
  });

  it('parses rgb, rgba, and hex colors', () => {
    expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor('rgb(15, 45, 92)')).toEqual({ r: 15, g: 45, b: 92, a: 1 });
  });

  it('adjusts low-contrast gray foreground to >= 4.5:1 on white', () => {
    const fg = { r: 156, g: 163, b: 175 }; // #9ca3af (~2.5:1)
    const bg = { r: 255, g: 255, b: 255 };
    const result = adjustColorForContrast(fg, bg, 4.5);
    expect(result.changed).toBe(true);
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('enforces 7:1 contrast in low-vision mode', () => {
    const fg = { r: 125, g: 211, b: 252 }; // faint sky blue
    const bg = { r: 255, g: 255, b: 255 };
    const result = adjustColorForContrast(fg, bg, 7.0);
    expect(result.changed).toBe(true);
    expect(result.ratio).toBeGreaterThanOrEqual(7.0);
  });

  it('leaves already-passing high contrast colors unchanged', () => {
    const fg = { r: 15, g: 23, b: 42 };
    const bg = { r: 255, g: 255, b: 255 };
    const result = adjustColorForContrast(fg, bg, 4.5);
    expect(result.changed).toBe(false);
  });
});
