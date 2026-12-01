import type { ImpactLevel, ScanIssue, AxeViolationSummary } from './types.js';

export const IMPACT_WEIGHTS: Record<ImpactLevel, number> = {
  critical: 12,
  serious: 7,
  moderate: 3,
  minor: 1,
};

export const IMPACT_ORDER: Record<ImpactLevel, number> = {
  critical: 4,
  serious: 3,
  moderate: 2,
  minor: 1,
};

/**
 * Computes a 0-100 Accessibility Score from axe violations and passing checks.
 *
 * Formula:
 *   weightedPenalty = sum over each violation of:
 *     IMPACT_WEIGHTS[impact] * (1 + Math.log2(Math.max(1, nodeCount)))
 *   denominator = Math.max(10, passesCount + violations.length * 4)
 *   penaltyRatio = weightedPenalty / (denominator * 2.2)
 *   score = Math.round(100 * Math.exp(-penaltyRatio))
 *
 * Properties:
 * - Zero violations => 100.
 * - Repeated identical nodes (e.g. 20 low-contrast cells) scale logarithmically
 *   rather than instantly clamping to 0, while critical systemic issues still
 *   heavily depress the score.
 * - Typical baseline demo-site (~10-14 mixed critical/serious violations) scores ~35-45.
 * - Post-AccessLayer repair (remaining structural/minor issues) scores ~85-95.
 */
export function computeAccessibilityScore(
  violations: Array<Pick<AxeViolationSummary, 'impact' | 'nodes'>>,
  passesCount: number,
): number {
  if (violations.length === 0) {
    return 100;
  }

  let weightedPenalty = 0;
  for (const v of violations) {
    const weight = IMPACT_WEIGHTS[v.impact] ?? 1;
    const nodeCount = Math.max(1, v.nodes.length);
    weightedPenalty += weight * (1 + Math.log2(nodeCount));
  }

  const denominator = Math.max(10, passesCount + violations.length * 4);
  const penaltyRatio = weightedPenalty / (denominator * 2.2);
  const rawScore = 100 * Math.exp(-penaltyRatio);
  return Math.max(0, Math.min(100, Math.round(rawScore)));
}

/**
 * Ranks issues by: severity weight * frequency factor * page prominence.
 */
export function computeIssueRankScore(
  impact: ImpactLevel,
  nodeCount: number,
  prominenceWeight = 1.0,
): number {
  const severity = IMPACT_WEIGHTS[impact] ?? 1;
  const frequency = 1 + Math.log2(Math.max(1, nodeCount));
  return Number((severity * frequency * prominenceWeight).toFixed(2));
}

export function sortIssuesByRank(issues: ScanIssue[]): ScanIssue[] {
  return [...issues].sort((a, b) => b.rankScore - a.rankScore);
}
