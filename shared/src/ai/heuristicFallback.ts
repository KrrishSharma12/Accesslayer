import { inferControlLabel } from '../labelHeuristics.js';
import type { WhitelistedCommandAction } from '../types.js';
import type {
  AICommandInput,
  AIImageInput,
  AIImageOutput,
  AILabelInput,
  AILabelOutput,
  AIProvider,
} from './provider.js';

export class HeuristicFallbackProvider implements AIProvider {
  public readonly name = 'heuristic-fallback';
  public readonly model = 'offline-rules';

  public isConfigured(): boolean {
    return true;
  }

  public async describeImage(input: AIImageInput): Promise<AIImageOutput> {
    const cleanFile = input.filename
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const ctx = input.contextText.split('|')[0]?.trim() || '';

    let alt = '';
    if (cleanFile && ctx) {
      alt = `${cleanFile} — ${ctx}`;
    } else if (cleanFile) {
      alt = cleanFile;
    } else if (ctx) {
      alt = `Graphic for ${ctx}`;
    } else {
      alt = 'Informative webpage image';
    }

    return {
      alt: (alt.charAt(0).toUpperCase() + alt.slice(1)).slice(0, 125),
      confidence: cleanFile || ctx ? 'medium' : 'low',
      source: 'rule',
    };
  }

  public async inferLabel(input: AILabelInput): Promise<AILabelOutput> {
    const inferred = inferControlLabel({
      ariaLabel: input.attributes['aria-label'],
      placeholder: input.attributes['placeholder'],
      title: input.attributes['title'],
      name: input.attributes['name'],
      id: input.attributes['id'],
      type: input.attributes['type'],
      className: input.attributes['class'],
      nearbyText: input.contextText,
      href: input.attributes['href'],
    });

    if (inferred) {
      return {
        label: inferred.label.slice(0, 80),
        confidence: inferred.confidence,
        source: 'rule',
      };
    }

    const onclick = input.attributes['onclick'] || '';
    const fnMatch = onclick.match(/([a-zA-Z0-9_]+)\s*\(/);
    if (fnMatch?.[1]) {
      const label = fnMatch[1]
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (c) => c.toUpperCase());
      return {
        label: label.slice(0, 80),
        confidence: 'medium',
        source: 'rule',
      };
    }

    return {
      label: `${input.tag} control`,
      confidence: 'low',
      source: 'rule',
    };
  }

  public async parseCommandIntent(input: AICommandInput): Promise<WhitelistedCommandAction> {
    return { type: 'unknown', raw: input.transcript };
  }
}
