import type { WhitelistedCommandAction } from '../types.js';
import { HeuristicFallbackProvider } from './heuristicFallback.js';
import {
  AIImageOutputSchema,
  AILabelOutputSchema,
  WhitelistedActionSchema,
  type AICommandInput,
  type AIImageInput,
  type AIImageOutput,
  type AILabelInput,
  type AILabelOutput,
  type AIProvider,
} from './provider.js';

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } | null {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!m || !m[1] || !m[2]) return null;
  return {
    mimeType: m[1] === 'image/jpg' ? 'image/jpeg' : m[1],
    data: m[2],
  };
}

export class GeminiAIProvider implements AIProvider {
  public readonly name = 'gemini';
  public readonly model: string;
  private readonly apiKey: string;
  private readonly fallback = new HeuristicFallbackProvider();

  constructor(opts?: { apiKey?: string; model?: string }) {
    this.apiKey = (opts?.apiKey || '').trim();
    this.model = (opts?.model || 'gemini-2.5-flash').trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey !== 'your_gemini_api_key_here');
  }

  private async callGeminiJson(parts: GeminiPart[]): Promise<unknown> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model,
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: 256,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Gemini HTTP ${response.status}`);
      }

      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Empty Gemini response');
      }
      return JSON.parse(rawText);
    } finally {
      clearTimeout(timer);
    }
  }

  public async describeImage(input: AIImageInput): Promise<AIImageOutput> {
    if (!this.isConfigured()) {
      return this.fallback.describeImage(input);
    }

    const parts: GeminiPart[] = [
      {
        text: [
          'You are an accessibility specialist writing concise HTML alt text.',
          'Return JSON strictly matching {"alt": string (max 125 chars, no "image of" prefix), "confidence": "high"|"medium"|"low"}.',
          `Filename: ${input.filename}`,
          `Surrounding page context: ${input.contextText || '(none)'}`,
          input.imageUrl ? `Image URL: ${input.imageUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ];

    if (input.imageBase64) {
      const parsedImg = stripDataUrlPrefix(input.imageBase64);
      if (parsedImg) {
        parts.push({ inlineData: parsedImg });
      }
    }

    try {
      const raw = (await this.callGeminiJson(parts)) as Record<string, unknown>;
      return AIImageOutputSchema.parse({
        alt: String(raw.alt || '').slice(0, 125),
        confidence: raw.confidence ?? 'medium',
        source: 'ai',
      });
    } catch {
      return this.fallback.describeImage(input);
    }
  }

  public async inferLabel(input: AILabelInput): Promise<AILabelOutput> {
    if (!this.isConfigured()) {
      return this.fallback.inferLabel(input);
    }

    const parts: GeminiPart[] = [
      {
        text: [
          'You are an accessibility specialist inferring a short accessible aria-label for a UI control.',
          'Return JSON strictly matching {"label": string (1-6 words, max 60 chars), "confidence": "high"|"medium"|"low"}.',
          `Tag: ${input.tag}`,
          `HTML snippet: ${input.htmlSnippet}`,
          `Context: ${input.contextText || '(none)'}`,
        ].join('\n'),
      },
    ];

    try {
      const raw = (await this.callGeminiJson(parts)) as Record<string, unknown>;
      return AILabelOutputSchema.parse({
        label: String(raw.label || '').slice(0, 80),
        confidence: raw.confidence ?? 'medium',
        source: 'ai',
      });
    } catch {
      return this.fallback.inferLabel(input);
    }
  }

  public async parseCommandIntent(input: AICommandInput): Promise<WhitelistedCommandAction> {
    if (!this.isConfigured()) {
      return this.fallback.parseCommandIntent(input);
    }

    const parts: GeminiPart[] = [
      {
        text: [
          'Map the user voice command to ONE whitelisted accessibility browser action JSON object.',
          'Allowed schemas:',
          '{"type":"navigate","target":"<name>"}',
          '{"type":"click","target":"<name>"}',
          '{"type":"read-page"} | {"type":"read-table"} | {"type":"read-headings"}',
          '{"type":"list-links"} | {"type":"list-headings"} | {"type":"next-heading"}',
          '{"type":"scroll","direction":"up"|"down"}',
          '{"type":"adjust-font","delta":15|-15}',
          '{"type":"toggle-profile","profile":"low-vision"|"dyslexia"|"motor"|"screen-reader","enabled":true|false}',
          '{"type":"toggle-high-contrast","enabled":true|false}',
          '{"type":"unknown","raw":"..."}',
          `Visible targets on page: ${input.availableTargets.slice(0, 30).join(', ')}`,
          `User command: "${input.transcript}"`,
        ].join('\n'),
      },
    ];

    try {
      const raw = await this.callGeminiJson(parts);
      return WhitelistedActionSchema.parse(raw);
    } catch {
      return this.fallback.parseCommandIntent(input);
    }
  }
}
