export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export function parseCssColor(input: string): RgbColor | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)$/,
  );
  if (rgbMatch) {
    return {
      r: Math.round(Number(rgbMatch[1])),
      g: Math.round(Number(rgbMatch[2])),
      b: Math.round(Number(rgbMatch[3])),
      a: rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1,
    };
  }

  const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hexMatch && hexMatch[1]) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0]! + hex[0]!, 16),
        g: parseInt(hex[1]! + hex[1]!, 16),
        b: parseInt(hex[2]! + hex[2]!, 16),
        a: 1,
      };
    }
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }

  return null;
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * WCAG 2.x relative luminance (0..1).
 */
export function getRelativeLuminance({ r, g, b }: RgbColor): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/**
 * WCAG contrast ratio (1..21).
 */
export function getContrastRatio(fg: RgbColor, bg: RgbColor): number {
  const blendedFg =
    fg.a !== undefined && fg.a < 1
      ? {
          r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)),
          g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)),
          b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)),
        }
      : fg;

  const l1 = getRelativeLuminance(blendedFg);
  const l2 = getRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h /= 6;

  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  };
}

/**
 * Adjusts foreground lightness minimally in HSL space to meet `targetRatio`
 * against `bg` while preserving hue and saturation whenever possible.
 */
export function adjustColorForContrast(
  fg: RgbColor,
  bg: RgbColor,
  targetRatio = 4.5,
): { color: RgbColor; hex: string; ratio: number; changed: boolean } {
  const initialRatio = getContrastRatio(fg, bg);
  if (initialRatio >= targetRatio) {
    return {
      color: fg,
      hex: rgbToHex(fg),
      ratio: initialRatio,
      changed: false,
    };
  }

  const { h, s, l } = rgbToHsl(fg);
  const bgLum = getRelativeLuminance(bg);

  // Try both darkening toward 0 and lightening toward 1, pick minimal delta-L that passes
  const searchDirection = (towardDark: boolean): { color: RgbColor; delta: number; ratio: number } | null => {
    let lo = towardDark ? 0 : l;
    let hi = towardDark ? l : 1;
    let best: { color: RgbColor; delta: number; ratio: number } | null = null;

    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const candidate = hslToRgb(h, s, mid);
      const ratio = getContrastRatio(candidate, bg);
      if (ratio >= targetRatio) {
        best = { color: candidate, delta: Math.abs(mid - l), ratio };
        if (towardDark) {
          lo = mid; // closer to original l
        } else {
          hi = mid; // closer to original l
        }
      } else {
        if (towardDark) {
          hi = mid; // need darker
        } else {
          lo = mid; // need lighter
        }
      }
    }
    return best;
  };

  const darkCandidate = searchDirection(true);
  const lightCandidate = searchDirection(false);

  let chosen = darkCandidate;
  if (!chosen || (lightCandidate && lightCandidate.delta < chosen.delta)) {
    chosen = lightCandidate;
  }

  if (chosen) {
    return {
      color: chosen.color,
      hex: rgbToHex(chosen.color),
      ratio: chosen.ratio,
      changed: true,
    };
  }

  // Fallback to pure black or white depending on background luminance
  const fallback: RgbColor = bgLum > 0.179 ? { r: 10, g: 10, b: 10 } : { r: 255, g: 255, b: 255 };
  return {
    color: fallback,
    hex: rgbToHex(fallback),
    ratio: getContrastRatio(fallback, bg),
    changed: true,
  };
}
