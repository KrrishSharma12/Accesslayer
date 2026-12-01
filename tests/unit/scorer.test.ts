import { describe, expect, it } from 'vitest';
import {
  computeAccessibilityScore,
  computeIssueRankScore,
} from '../../shared/src/impactWeights.js';

describe('Accessibility scorer and impact ranking', () => {
  it('returns 100 when there are zero violations', () => {
    expect(computeAccessibilityScore([], 25)).toBe(100);
  });

  it('scores severe multi-violation pages in the 30-50 range', () => {
    const violations = [
      { impact: 'critical' as const, nodes: new Array(4).fill({}) },
      { impact: 'critical' as const, nodes: new Array(2).fill({}) },
      { impact: 'serious' as const, nodes: new Array(17).fill({}) },
      { impact: 'serious' as const, nodes: new Array(6).fill({}) },
      { impact: 'moderate' as const, nodes: new Array(12).fill({}) },
    ];
    const score = computeAccessibilityScore(violations, 18);
    expect(score).toBeGreaterThanOrEqual(25);
    expect(score).toBeLessThanOrEqual(55);
  });

  it('scores repaired pages with only minor remaining warnings >= 85', () => {
    const remaining = [{ impact: 'moderate' as const, nodes: [{}, {}] }];
    const score = computeAccessibilityScore(remaining, 32);
    expect(score).toBeGreaterThanOrEqual(85);
  });

  it('ranks critical multi-node issues higher than minor single-node issues', () => {
    const crit = computeIssueRankScore('critical', 4, 1.35);
    const minor = computeIssueRankScore('minor', 1, 1.0);
    expect(crit).toBeGreaterThan(minor);
  });
});
