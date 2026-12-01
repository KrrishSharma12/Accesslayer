export type ImpactLevel = 'critical' | 'serious' | 'moderate' | 'minor';

export type DisabilityGroup =
  | 'blind'
  | 'low-vision'
  | 'motor'
  | 'cognitive'
  | 'deaf';

export type FixSource = 'rule' | 'ai';

export interface AxeNodeSummary {
  html: string;
  target: string[];
  failureSummary?: string;
}

export interface AxeViolationSummary {
  id: string;
  impact: ImpactLevel;
  description: string;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: AxeNodeSummary[];
}

export interface FixLogEntry {
  id: string;
  fixerId: string;
  issueId: string;
  selector: string;
  before: string;
  after: string;
  timestamp: number;
  source: FixSource;
  confidence?: 'high' | 'medium' | 'low';
  description?: string;
}

export interface AccessibleNameEntry {
  tag: string;
  role: string;
  selector: string;
  name: string;
  source?: FixSource;
}

export type ProfileId = 'low-vision' | 'dyslexia' | 'motor' | 'screen-reader';

export interface ProfileSettings {
  activeProfiles: ProfileId[];
  fontScale: number; // 100 - 200 (%)
  letterSpacing: number; // 0 - 0.16 (em)
  lineHeight: number; // 1.4 - 2.2
  contrastTarget: 4.5 | 7;
  highContrastTheme: boolean;
  readingRuler: boolean;
  enlargeTargets: boolean;
  boldFocusRing: boolean;
}

export interface ExtensionSiteSettings {
  enabled: boolean;
  disabledHosts: string[];
  aiEnabled: boolean;
  telemetryOptIn: boolean;
  apiBaseUrl: string;
  profiles: ProfileSettings;
}

export interface ScanStats {
  beforeViolations: number;
  afterViolations: number;
  beforeCritical: number;
  afterCritical: number;
  fixesApplied: number;
  aiFixesApplied: number;
  scanDurationMs: number;
  beforeNamesCount: number;
  afterNamesCount: number;
  beforeAccessibleNames: AccessibleNameEntry[];
  afterAccessibleNames: AccessibleNameEntry[];
}

export interface WcagRuleMeta {
  ruleId: string;
  title: string;
  plainExplanation: string;
  wcagCriterion: string;
  wcagLevel: 'A' | 'AA';
  wcagUrl: string;
  affectedGroups: DisabilityGroup[];
  prominenceWeight: number;
  fixerId?: string;
}

export interface CodePatch {
  id: string;
  ruleId: string;
  selector: string;
  summary: string;
  beforeHtml: string;
  afterHtml: string;
  unifiedDiff: string;
  source: FixSource;
}

export interface ScanIssue {
  id: string;
  ruleId: string;
  impact: ImpactLevel;
  title: string;
  plainExplanation: string;
  wcagCriterion: string;
  wcagLevel: 'A' | 'AA';
  wcagUrl: string;
  affectedGroups: DisabilityGroup[];
  nodeCount: number;
  rankScore: number;
  selectors: string[];
  snippets: string[];
  patches: CodePatch[];
}

export interface ScanSummary {
  totalIssues: number;
  totalAffectedNodes: number;
  byImpact: Record<ImpactLevel, number>;
  byGroup: Record<DisabilityGroup, number>;
  passesCount: number;
}

export interface ScanResult {
  scanId: string;
  url: string;
  title: string;
  createdAt: string;
  score: number;
  projectedScore: number;
  summary: ScanSummary;
  afterSummary: ScanSummary;
  issues: ScanIssue[];
  beforeScreenshot: string; // data:image/png;base64,...
  afterScreenshot: string; // data:image/png;base64,...
  isSeeded?: boolean;
}

export interface ScanHistoryItem {
  scanId: string;
  url: string;
  title: string;
  createdAt: string;
  score: number;
  projectedScore: number;
  totalIssues: number;
  criticalCount: number;
}

export interface TelemetryEvent {
  domain: string;
  fixesCount: number;
  aiFixesCount: number;
  fixerCounts: Record<string, number>;
}

export interface TelemetrySummary {
  totalFixesApplied: number;
  totalAiFixesApplied: number;
  uniqueDomainsHelped: number;
  byFixer: Record<string, number>;
  recentDomains: Array<{ domain: string; fixes: number; updatedAt: string }>;
}

export type WhitelistedCommandAction =
  | { type: 'navigate'; target: string }
  | { type: 'click'; target: string }
  | { type: 'read-page' }
  | { type: 'read-table' }
  | { type: 'read-headings' }
  | { type: 'list-links' }
  | { type: 'list-headings' }
  | { type: 'next-heading' }
  | { type: 'scroll'; direction: 'up' | 'down' }
  | { type: 'adjust-font'; delta: number }
  | { type: 'toggle-profile'; profile: ProfileId; enabled?: boolean }
  | { type: 'toggle-high-contrast'; enabled?: boolean }
  | { type: 'unknown'; raw: string };
