import { inferControlLabel, type AxeViolationSummary } from '@accesslayer/shared';
import { getSurroundingText, revertElementState, setAttrReversible } from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

function getNearbyLabelText(el: Element): string {
  const parent = el.parentElement;
  if (parent) {
    const fakeLabel = parent.querySelector('.fake-label, label, .label, [data-label]');
    if (fakeLabel && fakeLabel !== el && fakeLabel.textContent?.trim()) {
      return fakeLabel.textContent.trim();
    }
    const prev = el.previousElementSibling;
    if (prev && prev.textContent?.trim() && prev.textContent.trim().length <= 60) {
      return prev.textContent.trim();
    }
  }
  return '';
}

export const unlabeledControlsFixer: Fixer = {
  id: 'unlabeled-controls',

  matches(violation: AxeViolationSummary): boolean {
    return (
      violation.id === 'button-name' ||
      violation.id === 'link-name' ||
      violation.id === 'label' ||
      violation.id === 'select-name' ||
      violation.id === 'input-button-name'
    );
  },

  async apply(node: Element, ctx: FixerContext): Promise<FixerApplyResult> {
    if (node.getAttribute('data-al-fixed')?.includes('label')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }
    if (node.getAttribute('aria-label')?.trim()) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const iconClasses = Array.from(node.querySelectorAll('i, span, svg')).map((el) =>
      typeof el.className === 'string' ? el.className : el.getAttribute('class') || '',
    );
    const svgTitle = node.querySelector('svg title')?.textContent?.trim() || undefined;
    const nearbyText = getNearbyLabelText(node);

    const heuristic = inferControlLabel({
      textContent: node.textContent?.trim(),
      ariaLabel: node.getAttribute('aria-label') || undefined,
      placeholder: node.getAttribute('placeholder') || undefined,
      title: node.getAttribute('title') || undefined,
      name: node.getAttribute('name') || undefined,
      id: node.getAttribute('id') || undefined,
      type: node.getAttribute('type') || undefined,
      className: typeof node.className === 'string' ? node.className : node.getAttribute('class') || '',
      iconClasses,
      svgTitle,
      nearbyText,
      href: node.getAttribute('href') || undefined,
    });

    let label = heuristic?.label || '';
    let source: 'rule' | 'ai' = 'rule';
    let confidence: 'high' | 'medium' | 'low' = heuristic?.confidence ?? 'low';

    if (!label && ctx.aiEnabled && ctx.inferLabel) {
      const attrs: Record<string, string> = {};
      for (const a of Array.from(node.attributes)) {
        attrs[a.name] = a.value;
      }
      try {
        const aiResult = await ctx.inferLabel({
          tag: node.tagName.toLowerCase(),
          htmlSnippet: node.outerHTML.slice(0, 400),
          contextText: getSurroundingText(node),
          attributes: attrs,
        });
        if (aiResult?.label) {
          label = aiResult.label.slice(0, 80).trim();
          source = aiResult.source;
          confidence = aiResult.confidence;
        }
      } catch {
        // Ignore and use fallback
      }
    }

    if (!label) {
      const onclick = node.getAttribute('onclick') || '';
      const fnMatch = onclick.match(/([a-zA-Z0-9_]+)\s*\(/);
      if (fnMatch?.[1]) {
        label = fnMatch[1]
          .replace(/([a-z])([A-Z])/g, '$1 $2')
          .replace(/^./, (c) => c.toUpperCase());
        confidence = 'medium';
      } else {
        label = `${node.tagName.toLowerCase()} action`;
        confidence = 'low';
      }
    }

    const before = `<${node.tagName.toLowerCase()} (unlabeled)>`;
    setAttrReversible(node, 'aria-label', label);
    setAttrReversible(node, 'data-al-fixed', 'label');
    setAttrReversible(node, 'data-al-source', source);
    setAttrReversible(node, 'data-al-confidence', confidence);

    return {
      applied: true,
      issueId: 'unlabeled-controls',
      before,
      after: `aria-label="${label}"`,
      source,
      confidence,
      description: `Added accessible label via ${source === 'ai' ? 'AI inference' : heuristic?.reason || 'DOM context'}`,
    };
  },

  revert(node: Element): void {
    revertElementState(node);
  },

  scanExtras(doc: Document): Element[] {
    const extras: Element[] = [];
    const inputs = doc.querySelectorAll('input:not([type="hidden"]), select, textarea');
    for (const el of Array.from(inputs)) {
      if (el.closest('[data-al-ui="true"]')) continue;
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) continue;
      const id = el.getAttribute('id');
      const hasLabelFor = id ? Boolean(doc.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
      if (hasLabelFor || el.closest('label')) continue;
      extras.push(el);
    }

    const buttons = doc.querySelectorAll('button, [role="button"]');
    for (const btn of Array.from(buttons)) {
      if (btn.closest('[data-al-ui="true"]')) continue;
      if (btn.getAttribute('aria-label') || btn.getAttribute('aria-labelledby')) continue;
      const text = (btn.textContent || '').trim();
      if (!text || /^[^\w\s]{1,3}$/.test(text)) {
        extras.push(btn);
      }
    }
    return extras;
  },
};
