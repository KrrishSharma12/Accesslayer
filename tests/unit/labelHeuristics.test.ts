import { describe, expect, it } from 'vitest';
import { inferControlLabel } from '../../shared/src/labelHeuristics.js';

describe('Label inference heuristics', () => {
  it('infers label from FontAwesome / icon class names', () => {
    const res = inferControlLabel({
      className: 'icon-btn fa-search',
    });
    expect(res?.label).toBe('Search');
    expect(res?.confidence).toBe('high');
  });

  it('infers label from Unicode glyph text', () => {
    const res = inferControlLabel({ textContent: '🔔' });
    expect(res?.label).toBe('Notifications');
    expect(res?.confidence).toBe('high');
  });

  it('infers clean label from input placeholder', () => {
    const res = inferControlLabel({
      placeholder: 'Enter 12-digit Account No',
    });
    expect(res?.label).toBe('12-digit Account No');
    expect(res?.confidence).toBe('high');
  });

  it('prefers SVG title over class heuristics', () => {
    const res = inferControlLabel({
      svgTitle: 'Download Statement',
      className: 'icon-btn',
    });
    expect(res?.label).toBe('Download Statement');
    expect(res?.reason).toBe('svg-title');
  });

  it('returns null when element is genuinely ambiguous', () => {
    const res = inferControlLabel({
      id: 'btn_12',
      className: 'raw-svg-btn',
    });
    expect(res).toBeNull();
  });
});
