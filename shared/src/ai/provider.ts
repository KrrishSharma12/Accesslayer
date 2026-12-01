import { z } from 'zod';
import type { FixSource, WhitelistedCommandAction } from '../types.js';

export const AIImageInputSchema = z.object({
  imageUrl: z.string().max(2048).optional(),
  imageBase64: z.string().max(700_000).optional(),
  contextText: z.string().max(500).default(''),
  filename: z.string().max(200).default('image'),
});

export type AIImageInput = z.infer<typeof AIImageInputSchema>;

export const AIImageOutputSchema = z.object({
  alt: z.string().min(1).max(125),
  confidence: z.enum(['high', 'medium', 'low']),
  source: z.enum(['rule', 'ai']) as z.ZodType<FixSource>,
});

export type AIImageOutput = z.infer<typeof AIImageOutputSchema>;

export const AILabelInputSchema = z.object({
  tag: z.string().max(32),
  htmlSnippet: z.string().max(1000),
  contextText: z.string().max(500).default(''),
  attributes: z.record(z.string().max(300)).default({}),
});

export type AILabelInput = z.infer<typeof AILabelInputSchema>;

export const AILabelOutputSchema = z.object({
  label: z.string().min(1).max(80),
  confidence: z.enum(['high', 'medium', 'low']),
  source: z.enum(['rule', 'ai']) as z.ZodType<FixSource>,
});

export type AILabelOutput = z.infer<typeof AILabelOutputSchema>;

export const AICommandInputSchema = z.object({
  transcript: z.string().min(1).max(300),
  availableTargets: z.array(z.string().max(100)).max(60).default([]),
});

export type AICommandInput = z.infer<typeof AICommandInputSchema>;

export const WhitelistedActionSchema: z.ZodType<WhitelistedCommandAction> = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('navigate'), target: z.string().max(120) }),
    z.object({ type: z.literal('click'), target: z.string().max(120) }),
    z.object({ type: z.literal('read-page') }),
    z.object({ type: z.literal('read-table') }),
    z.object({ type: z.literal('read-headings') }),
    z.object({ type: z.literal('list-links') }),
    z.object({ type: z.literal('list-headings') }),
    z.object({ type: z.literal('next-heading') }),
    z.object({ type: z.literal('scroll'), direction: z.enum(['up', 'down']) }),
    z.object({ type: z.literal('adjust-font'), delta: z.number().min(-40).max(40) }),
    z.object({
      type: z.literal('toggle-profile'),
      profile: z.enum(['low-vision', 'dyslexia', 'motor', 'screen-reader']),
      enabled: z.boolean().optional(),
    }),
    z.object({ type: z.literal('toggle-high-contrast'), enabled: z.boolean().optional() }),
    z.object({ type: z.literal('unknown'), raw: z.string().max(200) }),
  ],
);

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  describeImage(input: AIImageInput): Promise<AIImageOutput>;
  inferLabel(input: AILabelInput): Promise<AILabelOutput>;
  parseCommandIntent(input: AICommandInput): Promise<WhitelistedCommandAction>;
}
