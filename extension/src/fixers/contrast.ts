import {
  adjustColorForContrast,
  getContrastRatio,
  parseCssColor,
  rgbToHex,
  type AxeViolationSummary,
} from '@accesslayer/shared';
import {
  getEffectiveBackgroundColor,
  revertElementState,
  setAttrReversible,
  setStyleReversible,
} from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

function isLargeText(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const fontSize = parseFloat(style.fontSize) || 14;
  const weightNum = parseInt(style.fontWeight, 10);
  const isBold = style.fontWeight === 'bold' || (!Number.isNaN(weightNum) && weightNum >= 700);
  return fontSize >= 24 || (isBold && fontSize >= 18.66);
}

export const contrastFixer: Fixer = {
  id: 'contrast',

  matches(violation: AxeViolationSummary): boolean {
    return violation.id === 'color-contrast' || violation.id === 'color-contrast-enhanced';
  },

  apply(node: Element, ctx: FixerContext): FixerApplyResult {
    if (ctx.profiles.highContrastTheme) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (!(node instanceof HTMLElement)) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (node.getAttribute('data-al-fixed')?.includes('contrast')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const style = window.getComputedStyle(node);
    const fg = parseCssColor(style.color);
    if (!fg) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    const bg = getEffectiveBackgroundColor(node);

    const lowVisionActive = ctx.profiles.activeProfiles.includes('low-vision');
    const baseTarget = ctx.profiles.contrastTarget === 7 || lowVisionActive ? 7.0 : isLargeText(node) ? 3.0 : 4.5;
    const currentRatio = getContrastRatio(fg, bg);

    if (currentRatio >= baseTarget) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const adjusted = adjustColorForContrast(fg, bg, baseTarget);
    if (!adjusted.changed) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const prevHex = rgbToHex(fg);
    setStyleReversible(node, 'color', adjusted.hex, 'important');
    setAttrReversible(node, 'data-al-fixed', 'contrast');
    setAttrReversible(node, 'data-al-source', 'rule');

    return {
      applied: true,
      issueId: 'color-contrast',
      before: `${prevHex} (${currentRatio.toFixed(2)}:1)`,
      after: `${adjusted.hex} (${adjusted.ratio.toFixed(2)}:1)`,
      source: 'rule',
      confidence: 'high',
      description: `Adjusted foreground contrast to meet ${baseTarget}:1`,
    };
  },

  revert(node: Element): void {
    revertElementState(node);
  },

  scanExtras(doc: Document, ctx: FixerContext): Element[] {
    if (!ctx.profiles.activeProfiles.includes('low-vision') && ctx.profiles.contrastTarget !== 7) {
      return [];
    }
    const candidates: Element[] = [];
    const textEls = doc.querySelectorAll('p, span, a, div, td, th, li, label, h1, h2, h3, h4, h5, h6');
    for (const el of Array.from(textEls)) {
      if (el.closest('[data-al-ui="true"]')) continue;
      if (el.children.length > 0 && el.childNodes.length === el.children.length) continue;
      if (!el.textContent?.trim()) continue;
      candidates.push(el);
    }
    return candidates;
  },
};
