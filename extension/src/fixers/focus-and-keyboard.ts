import type { AxeViolationSummary } from '@accesslayer/shared';
import {
  addListenerReversible,
  revertElementState,
  setAttrReversible,
} from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

const FOCUS_STYLE_ID = 'accesslayer-focus-styles';
const SKIP_LINK_ID = 'accesslayer-skip-link';

function ensureGlobalFocusStyles(doc: Document, boldRing: boolean): boolean {
  let styleEl = doc.getElementById(FOCUS_STYLE_ID) as HTMLStyleElement | null;
  const ringWidth = boldRing ? '4px' : '3px';
  const css = `
    *:focus-visible,
    [data-al-fixed~="keyboard"]:focus {
      outline: ${ringWidth} solid #2563eb !important;
      outline-offset: 2px !important;
      box-shadow: 0 0 0 2px #ffffff !important;
    }
    #${SKIP_LINK_ID} {
      position: fixed;
      top: -100px;
      left: 16px;
      z-index: 2147483640;
      background: #0f2d5c;
      color: #ffffff;
      padding: 10px 16px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 14px;
      text-decoration: none;
      border: 2px solid #fbbf24;
      transition: top 0.15s ease;
    }
    #${SKIP_LINK_ID}:focus {
      top: 12px;
    }
  `;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = FOCUS_STYLE_ID;
    styleEl.textContent = css;
    (doc.head || doc.documentElement).appendChild(styleEl);
    return true;
  }
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
  return false;
}

function findLikelyMainTarget(doc: Document): Element | null {
  return (
    doc.querySelector('main, [role="main"], #main-container, #main, .page-wrapper, .main-content') ||
    doc.querySelector('h1')?.closest('div, section') ||
    doc.body.firstElementChild
  );
}

function ensureSkipLink(doc: Document): boolean {
  if (doc.getElementById(SKIP_LINK_ID)) return false;
  const target = findLikelyMainTarget(doc);
  if (!target) return false;

  if (!target.id) {
    setAttrReversible(target, 'id', 'accesslayer-main-target');
  }
  if (!target.hasAttribute('tabindex')) {
    setAttrReversible(target, 'tabindex', '-1');
  }

  const skip = doc.createElement('a');
  skip.id = SKIP_LINK_ID;
  skip.href = `#${target.id}`;
  skip.textContent = 'Skip to main content';
  skip.setAttribute('data-al-injected', 'true');
  skip.addEventListener('click', (e) => {
    e.preventDefault();
    if (target instanceof HTMLElement) {
      target.focus();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  doc.body.insertBefore(skip, doc.body.firstChild);
  return true;
}

function isModalContainer(el: Element): boolean {
  const cls = (typeof el.className === 'string' ? el.className : '').toLowerCase();
  const id = (el.id || '').toLowerCase();
  return (
    el.getAttribute('role') === 'dialog' ||
    cls.includes('modal') ||
    id.includes('modal') ||
    cls.includes('dialog')
  );
}

export const focusAndKeyboardFixer: Fixer = {
  id: 'focus-and-keyboard',

  matches(violation: AxeViolationSummary): boolean {
    return (
      violation.id === 'bypass' ||
      violation.id === 'focus-visible' ||
      violation.id === 'scrollable-region-focusable' ||
      violation.id === 'nested-interactive'
    );
  },

  apply(node: Element, ctx: FixerContext): FixerApplyResult {
    const doc = ctx.document;
    ensureGlobalFocusStyles(doc, ctx.profiles.boldFocusRing);
    ensureSkipLink(doc);

    if (node.getAttribute('data-al-fixed')?.includes('keyboard')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    // 1. Escape-hatch for keyboard-trapping modals
    if (isModalContainer(node)) {
      const escHandler = (e: Event) => {
        const ke = e as KeyboardEvent;
        if (ke.key !== 'Escape') return;
        const closeBtn = node.querySelector<HTMLElement>(
          'button[aria-label*="close" i], button[class*="close" i], [id*="close" i], button',
        );
        if (closeBtn) {
          closeBtn.click();
        } else if (node instanceof HTMLElement) {
          node.style.display = 'none';
        }
        ctx.announce?.('Closed modal dialog');
      };

      if (!node.getAttribute('role')) {
        setAttrReversible(node, 'role', 'dialog');
      }
      if (!node.getAttribute('aria-modal')) {
        setAttrReversible(node, 'aria-modal', 'true');
      }
      addListenerReversible(doc.documentElement, 'keydown', escHandler);
      setAttrReversible(node, 'data-al-fixed', 'keyboard-modal');
      setAttrReversible(node, 'data-al-source', 'rule');

      return {
        applied: true,
        issueId: 'keyboard-trap',
        before: '<div class="modal" (no Esc close / dialog role)>',
        after: 'role="dialog" + Esc key trap escape added',
        source: 'rule',
        confidence: 'high',
        description: 'Added Escape key handler and dialog semantics to break keyboard trap',
      };
    }

    // 2. Clickable div/span upgrade
    const tag = node.tagName.toLowerCase();
    if (tag === 'div' || tag === 'span') {
      if (!node.hasAttribute('tabindex')) {
        setAttrReversible(node, 'tabindex', '0');
      }
      if (!node.getAttribute('role')) {
        setAttrReversible(node, 'role', 'button');
      }
      const keyHandler = (e: Event) => {
        const ke = e as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          (node as HTMLElement).click();
        }
      };
      addListenerReversible(node, 'keydown', keyHandler);
      setAttrReversible(node, 'data-al-fixed', 'keyboard');
      setAttrReversible(node, 'data-al-source', 'rule');

      const textPreview = (node.textContent || '').trim().slice(0, 40) || tag;
      return {
        applied: true,
        issueId: 'clickable-div',
        before: `<${tag} onclick="..." (not focusable)>`,
        after: `tabindex="0" role="button" Enter/Space (${textPreview})`,
        source: 'rule',
        confidence: 'high',
        description: `Made clickable <${tag}> keyboard-focusable and activatable`,
      };
    }

    // 3. Root bypass/skip-link fallback log
    if (node === doc.documentElement || node === doc.body) {
      setAttrReversible(node, 'data-al-fixed', 'keyboard');
      return {
        applied: true,
        issueId: 'bypass',
        before: 'No skip-to-main link or focus ring',
        after: 'Injected Skip link + global :focus-visible outline',
        source: 'rule',
        confidence: 'high',
        description: 'Added global Skip to main content link and visible focus rings',
      };
    }

    return { applied: false, before: '', after: '', source: 'rule' };
  },

  revert(node: Element): void {
    const doc = node.ownerDocument;
    doc.getElementById(FOCUS_STYLE_ID)?.remove();
    doc.getElementById(SKIP_LINK_ID)?.remove();
    revertElementState(node);
  },

  scanExtras(doc: Document, ctx: FixerContext): Element[] {
    ensureGlobalFocusStyles(doc, ctx.profiles.boldFocusRing);
    ensureSkipLink(doc);

    const extras: Element[] = [];

    // Clickable div/span elements
    const clickables = doc.querySelectorAll('div, span');
    for (const el of Array.from(clickables)) {
      if (el.closest('[data-al-ui="true"]')) continue;
      if (el.getAttribute('data-al-fixed')?.includes('keyboard')) continue;
      if (el.hasAttribute('tabindex') || el.getAttribute('role') === 'button') continue;
      const hasOnClick = el.hasAttribute('onclick');
      const cursorPointer = window.getComputedStyle(el).cursor === 'pointer';
      if (hasOnClick || cursorPointer) {
        extras.push(el);
      }
    }

    // Modals that may trap keyboard focus
    const modals = doc.querySelectorAll('.modal-backdrop, .modal, [role="dialog"], #security-modal');
    for (const m of Array.from(modals)) {
      if (m.closest('[data-al-ui="true"]')) continue;
      if (!m.getAttribute('data-al-fixed')?.includes('keyboard-modal')) {
        extras.push(m);
      }
    }

    return extras;
  },
};
