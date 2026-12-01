import type { AxeViolationSummary } from '@accesslayer/shared';
import {
  revertElementState,
  setAttrReversible,
  setStyleReversible,
} from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

const MIN_TARGET_PX = 44;

export const targetSizeFixer: Fixer = {
  id: 'target-size',

  matches(violation: AxeViolationSummary): boolean {
    return violation.id === 'target-size';
  },

  apply(node: Element, ctx: FixerContext): FixerApplyResult {
    if (!(node instanceof HTMLElement)) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    const motorActive =
      ctx.profiles.activeProfiles.includes('motor') || ctx.profiles.enlargeTargets;
    if (!motorActive) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (node.getAttribute('data-al-fixed')?.includes('target')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (rect.width >= MIN_TARGET_PX && rect.height >= MIN_TARGET_PX) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const before = `${Math.round(rect.width)}x${Math.round(rect.height)}px`;
    setStyleReversible(node, 'min-width', `${MIN_TARGET_PX}px`, 'important');
    setStyleReversible(node, 'min-height', `${MIN_TARGET_PX}px`, 'important');
    setStyleReversible(node, 'display', 'inline-flex', 'important');
    setStyleReversible(node, 'align-items', 'center', 'important');
    setStyleReversible(node, 'justify-content', 'center', 'important');
    setStyleReversible(node, 'padding', '8px 10px', 'important');
    setAttrReversible(node, 'data-al-fixed', 'target');
    setAttrReversible(node, 'data-al-source', 'rule');

    return {
      applied: true,
      issueId: 'target-size',
      before,
      after: `min ${MIN_TARGET_PX}x${MIN_TARGET_PX}px`,
      source: 'rule',
      confidence: 'high',
      description: `Enlarged click target from ${before} to at least 44x44px`,
    };
  },

  revert(node: Element): void {
    revertElementState(node);
  },

  scanExtras(doc: Document, ctx: FixerContext): Element[] {
    const motorActive =
      ctx.profiles.activeProfiles.includes('motor') || ctx.profiles.enlargeTargets;
    if (!motorActive) return [];

    const els = doc.querySelectorAll('button, a, input:not([type="hidden"]), select, [role="button"]');
    const small: Element[] = [];
    for (const el of Array.from(els)) {
      if (el.closest('[data-al-ui="true"]')) continue;
      if (el.getAttribute('data-al-fixed')?.includes('target')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < MIN_TARGET_PX || rect.height < MIN_TARGET_PX)) {
        small.push(el);
      }
    }
    return small;
  },
};
