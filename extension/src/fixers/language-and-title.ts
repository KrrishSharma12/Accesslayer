import type { AxeViolationSummary } from '@accesslayer/shared';
import { revertElementState, setAttrReversible } from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

function detectPageLanguage(doc: Document): string {
  const sample = (doc.body?.textContent || '').slice(0, 1000);
  // Devanagari Unicode block
  const devanagariMatches = sample.match(/[\u0900-\u097F]/g);
  if (devanagariMatches && devanagariMatches.length > 15) {
    return 'hi';
  }
  return 'en';
}

function inferPageTitle(doc: Document): string {
  const h1 = doc.querySelector('h1')?.textContent?.trim();
  if (h1) return h1;
  const brand = doc.querySelector('.brand-name, header, [role="banner"]')?.textContent?.trim();
  if (brand) return brand.slice(0, 80);
  return doc.location?.hostname || 'Web Page';
}

export const languageAndTitleFixer: Fixer = {
  id: 'language-and-title',

  matches(violation: AxeViolationSummary): boolean {
    return violation.id === 'html-has-lang' || violation.id === 'document-title';
  },

  apply(node: Element, ctx: FixerContext): FixerApplyResult {
    const doc = ctx.document;
    const htmlEl = doc.documentElement;
    const changes: string[] = [];
    const befores: string[] = [];

    if (!htmlEl.getAttribute('lang')?.trim()) {
      const lang = detectPageLanguage(doc);
      befores.push('<html> missing lang');
      setAttrReversible(htmlEl, 'lang', lang);
      changes.push(`lang="${lang}"`);
    }

    if (!doc.title?.trim()) {
      const inferred = inferPageTitle(doc);
      if (!htmlEl.hasAttribute('data-al-orig-title')) {
        htmlEl.setAttribute('data-al-orig-title', doc.title || '');
      }
      befores.push('<title> empty');
      doc.title = inferred;
      changes.push(`title="${inferred}"`);
    }

    if (changes.length === 0) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    setAttrReversible(htmlEl, 'data-al-fixed', 'lang-title');
    setAttrReversible(htmlEl, 'data-al-source', 'rule');

    return {
      applied: true,
      issueId: befores[0]?.includes('title') ? 'document-title' : 'html-has-lang',
      before: befores.join(', '),
      after: changes.join(', '),
      source: 'rule',
      confidence: 'high',
      description: `Set ${changes.join(' and ')}`,
    };
  },

  revert(node: Element): void {
    const doc = node.ownerDocument;
    const htmlEl = doc.documentElement;
    if (htmlEl.hasAttribute('data-al-orig-title')) {
      doc.title = htmlEl.getAttribute('data-al-orig-title') || '';
      htmlEl.removeAttribute('data-al-orig-title');
    }
    revertElementState(htmlEl);
  },
};
