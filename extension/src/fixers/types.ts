import type {
  AxeViolationSummary,
  FixLogEntry,
  FixSource,
  ProfileSettings,
} from '@accesslayer/shared';

export interface DescribeImageInput {
  imageUrl?: string;
  imageBase64?: string;
  contextText: string;
  filename: string;
}

export interface DescribeImageOutput {
  alt: string;
  confidence: 'high' | 'medium' | 'low';
  source: FixSource;
}

export interface InferLabelInput {
  tag: string;
  htmlSnippet: string;
  contextText: string;
  attributes: Record<string, string>;
}

export interface InferLabelOutput {
  label: string;
  confidence: 'high' | 'medium' | 'low';
  source: FixSource;
}

export interface FixerContext {
  document: Document;
  profiles: ProfileSettings;
  aiEnabled: boolean;
  describeImage?: (input: DescribeImageInput) => Promise<DescribeImageOutput | null>;
  inferLabel?: (input: InferLabelInput) => Promise<InferLabelOutput | null>;
  announce?: (message: string) => void;
}

export interface FixerApplyResult {
  applied: boolean;
  issueId?: string;
  before: string;
  after: string;
  source: FixSource;
  confidence?: 'high' | 'medium' | 'low';
  description?: string;
}

export interface Fixer {
  id: string;
  matches(violation: AxeViolationSummary): boolean;
  apply(node: Element, ctx: FixerContext): FixerApplyResult | Promise<FixerApplyResult>;
  revert(node: Element): void;
  scanExtras?(doc: Document, ctx: FixerContext): Element[];
}

export type FixLogger = (entry: Omit<FixLogEntry, 'id' | 'timestamp'>) => void;
