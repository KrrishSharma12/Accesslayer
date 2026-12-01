import {
  computeAccessibilityScore,
  computeIssueRankScore,
  getRuleMeta,
  sortIssuesByRank,
  type AxeViolationSummary,
  type CodePatch,
  type DisabilityGroup,
  type ImpactLevel,
  type ScanIssue,
  type ScanSummary,
} from '@accesslayer/shared';

export function buildScanSummary(
  violations: AxeViolationSummary[],
  passesCount: number,
): ScanSummary {
  const byImpact: Record<ImpactLevel, number> = {
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
  };
  const byGroup: Record<DisabilityGroup, number> = {
    blind: 0,
    'low-vision': 0,
    motor: 0,
    cognitive: 0,
    deaf: 0,
  };

  let totalAffectedNodes = 0;
  for (const v of violations) {
    const count = Math.max(1, v.nodes.length);
    totalAffectedNodes += count;
    byImpact[v.impact] = (byImpact[v.impact] || 0) + count;
    const meta = getRuleMeta(v.id, v.help);
    for (const grp of meta.affectedGroups) {
      byGroup[grp] = (byGroup[grp] || 0) + count;
    }
  }

  return {
    totalIssues: violations.length,
    totalAffectedNodes,
    byImpact,
    byGroup,
    passesCount,
  };
}

export function scoreViolations(
  violations: AxeViolationSummary[],
  passesCount: number,
): number {
  return computeAccessibilityScore(violations, passesCount);
}

export function buildRankedIssues(
  violations: AxeViolationSummary[],
  patchesByRule: Map<string, CodePatch[]>,
): ScanIssue[] {
  const issues: ScanIssue[] = violations.map((v) => {
    const meta = getRuleMeta(v.id, v.help);
    const nodeCount = Math.max(1, v.nodes.length);
    return {
      id: v.id,
      ruleId: v.id,
      impact: v.impact,
      title: meta.title,
      plainExplanation: meta.plainExplanation,
      wcagCriterion: meta.wcagCriterion,
      wcagLevel: meta.wcagLevel,
      wcagUrl: meta.wcagUrl,
      affectedGroups: meta.affectedGroups,
      nodeCount,
      rankScore: computeIssueRankScore(v.impact, nodeCount, meta.prominenceWeight),
      selectors: v.nodes.flatMap((n) => n.target).slice(0, 12),
      snippets: v.nodes.map((n) => n.html.slice(0, 260)).slice(0, 6),
      patches: patchesByRule.get(v.id) || [],
    };
  });

  return sortIssuesByRank(issues);
}
