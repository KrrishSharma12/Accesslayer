import type { AxeViolationSummary } from '@accesslayer/shared';
import { getSurroundingText, revertElementState, setAttrReversible } from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

function isDecorativeImage(img: HTMLImageElement): boolean {
  const widthAttr = Number(img.getAttribute('width') || 0);
  const heightAttr = Number(img.getAttribute('height') || 0);
  const rect = img.getBoundingClientRect();
  const w = rect.width || widthAttr;
  const h = rect.height || heightAttr;
  const src = (img.getAttribute('src') || '').toLowerCase();
  const style = window.getComputedStyle(img);

  if (img.getAttribute('aria-hidden') === 'true') return true;
  if (img.getAttribute('role') === 'presentation' || img.getAttribute('role') === 'none') {
    return true;
  }
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) <= 0.05) {
    return true;
  }
  if ((w > 0 && w <= 4) && (h > 0 && h <= 4)) return true;
  if (/(pixel|spacer|tracking|blank|1x1)/.test(src)) return true;
  return false;
}

function tryImageToBase64(img: HTMLImageElement): string | undefined {
  try {
    if (!img.complete || img.naturalWidth === 0) return undefined;
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return undefined;
    ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

function fallbackAltFromContext(src: string, contextText: string): string {
  const rawName = (src.split('/').pop() || 'graphic')
    .split('?')[0]!
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  const cleanName = rawName && !/^(img|image|photo|asset|pic)\d*$/i.test(rawName) ? rawName : '';
  const headingPart = contextText.split('|')[0]?.trim() || '';

  let label = '';
  if (cleanName && headingPart) {
    label = `${cleanName} — ${headingPart}`;
  } else if (cleanName) {
    label = cleanName;
  } else if (headingPart) {
    label = `Illustration for ${headingPart}`;
  } else {
    label = 'Informative graphic';
  }
  return label.charAt(0).toUpperCase() + label.slice(1).slice(0, 124);
}

export const missingAltFixer: Fixer = {
  id: 'missing-alt',

  matches(violation: AxeViolationSummary): boolean {
    return violation.id === 'image-alt' || violation.id === 'input-image-alt';
  },

  async apply(node: Element, ctx: FixerContext): Promise<FixerApplyResult> {
    if (!(node instanceof HTMLImageElement) && !(node instanceof HTMLInputElement)) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (node.getAttribute('data-al-fixed')?.includes('alt')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (node.hasAttribute('alt') && node.getAttribute('alt') !== null) {
      // Already has explicit alt
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const before = node.outerHTML.slice(0, 120);

    if (node instanceof HTMLImageElement && isDecorativeImage(node)) {
      setAttrReversible(node, 'alt', '');
      setAttrReversible(node, 'aria-hidden', 'true');
      setAttrReversible(node, 'data-al-fixed', 'alt');
      setAttrReversible(node, 'data-al-source', 'rule');
      return {
        applied: true,
        issueId: 'image-alt',
        before,
        after: 'alt="" (decorative image skipped)',
        source: 'rule',
        confidence: 'high',
        description: 'Marked tiny/hidden decorative image with empty alt=""',
      };
    }

    const src = node.getAttribute('src') || '';
    const filename = src.split('/').pop()?.split('?')[0] || 'image';
    const contextText = getSurroundingText(node);

    let alt = '';
    let source: 'rule' | 'ai' = 'rule';
    let confidence: 'high' | 'medium' | 'low' = 'medium';

    if (ctx.aiEnabled && ctx.describeImage) {
      const base64 = node instanceof HTMLImageElement ? tryImageToBase64(node) : undefined;
      try {
        const aiResult = await ctx.describeImage({
          imageUrl: node instanceof HTMLImageElement ? node.currentSrc || src : src,
          imageBase64: base64,
          contextText,
          filename,
        });
        if (aiResult?.alt) {
          alt = aiResult.alt.slice(0, 125).trim();
          source = aiResult.source;
          confidence = aiResult.confidence;
        }
      } catch {
        // Fall through to heuristic
      }
    }

    if (!alt) {
      alt = fallbackAltFromContext(src, contextText);
      source = 'rule';
      confidence = 'medium';
    }

    setAttrReversible(node, 'alt', alt);
    setAttrReversible(node, 'data-al-fixed', 'alt');
    setAttrReversible(node, 'data-al-source', source);
    setAttrReversible(node, 'data-al-confidence', confidence);

    return {
      applied: true,
      issueId: 'image-alt',
      before: '<img (missing alt)>',
      after: `alt="${alt}"`,
      source,
      confidence,
      description: `Added ${source === 'ai' ? 'AI-generated' : 'contextual'} alt text`,
    };
  },

  revert(node: Element): void {
    revertElementState(node);
  },
};
