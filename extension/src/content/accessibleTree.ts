import type { AccessibleNameEntry, FixSource } from '@accesslayer/shared';
import { getUniqueSelector, isElementVisible } from '../fixers/domUtils.js';

function computeAccessibleName(el: Element): string {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;

  const labelledBy = el.getAttribute('aria-labelledby')?.trim();
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => el.ownerDocument.getElementById(id)?.textContent?.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }

  if (el instanceof HTMLImageElement) {
    const alt = el.getAttribute('alt');
    return alt !== null ? alt.trim() : '';
  }

  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    if (el.id) {
      const labelEl = el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (labelEl?.textContent?.trim()) return labelEl.textContent.trim();
    }
    const parentLabel = el.closest('label');
    if (parentLabel?.textContent?.trim()) return parentLabel.textContent.trim();
    if (el instanceof HTMLInputElement && (el.type === 'submit' || el.type === 'button')) {
      return el.value.trim();
    }
    return '';
  }

  const text = el.textContent?.replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 100);

  const svgTitle = el.querySelector('svg title')?.textContent?.trim();
  if (svgTitle) return svgTitle;

  return el.getAttribute('title')?.trim() || '';
}

function inferImplicitRole(el: Element): string {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  switch (tag) {
    case 'a':
      return el.hasAttribute('href') ? 'link' : 'generic';
    case 'button':
      return 'button';
    case 'img':
      return 'img';
    case 'input': {
      const t = (el.getAttribute('type') || 'text').toLowerCase();
      if (t === 'button' || t === 'submit' || t === 'reset') return 'button';
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      return 'textbox';
    }
    case 'select':
      return 'combobox';
    case 'textarea':
      return 'textbox';
    case 'main':
      return 'main';
    case 'nav':
      return 'navigation';
    case 'header':
      return 'banner';
    case 'footer':
      return 'contentinfo';
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return 'heading';
    default:
      return tag;
  }
}

/**
 * Produces a screen-reader-style accessible names tree for key interactive,
 * media, heading, and landmark nodes.
 */
export function collectAccessibleNames(doc: Document): AccessibleNameEntry[] {
  const selector = [
    'a',
    'button',
    'input:not([type="hidden"])',
    'select',
    'textarea',
    'img',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    '[role="button"]',
    '[role="link"]',
    '[role="main"]',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="contentinfo"]',
    '[role="columnheader"]',
    'main',
    'nav',
    'header',
    'footer',
    'div[onclick]',
    'span[onclick]',
  ].join(', ');

  const nodes = Array.from(doc.querySelectorAll(selector));
  const entries: AccessibleNameEntry[] = [];

  for (const el of nodes) {
    if (el.closest('[data-al-ui="true"]')) continue;
    if (el.getAttribute('aria-hidden') === 'true') continue;
    if (!isElementVisible(el) && el.tagName !== 'IMG') continue;

    const name = computeAccessibleName(el);
    const sourceAttr = el.getAttribute('data-al-source') as FixSource | null;

    entries.push({
      tag: el.tagName.toLowerCase(),
      role: inferImplicitRole(el),
      selector: getUniqueSelector(el),
      name: name || '(unnamed)',
      source: sourceAttr ?? undefined,
    });
  }

  return entries;
}
