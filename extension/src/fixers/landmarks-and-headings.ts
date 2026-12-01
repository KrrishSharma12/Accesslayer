import type { AxeViolationSummary } from '@accesslayer/shared';
import { revertElementState, setAttrReversible } from './domUtils.js';
import type { Fixer, FixerApplyResult, FixerContext } from './types.js';

function detectMainContainer(doc: Document): Element | null {
  if (doc.querySelector('main, [role="main"]')) return null;
  return (
    doc.querySelector('#main-container, #main, main, .page-wrapper, .main-content') ||
    doc.querySelector('h1')?.closest('div, section') ||
    null
  );
}

function detectBannerContainer(doc: Document): Element | null {
  if (doc.querySelector('header, [role="banner"]')) return null;
  return doc.querySelector('#top-header, .top-bar, .site-header, .navbar') || null;
}

function detectNavContainer(doc: Document): Element | null {
  if (doc.querySelector('nav, [role="navigation"]')) return null;
  return doc.querySelector('#primary-nav, .nav-strip, .nav-bar, .menu') || null;
}

function detectFooterContainer(doc: Document): Element | null {
  if (doc.querySelector('footer, [role="contentinfo"]')) return null;
  return doc.querySelector('#portal-footer, .site-footer, .footer') || null;
}

export const landmarksAndHeadingsFixer: Fixer = {
  id: 'landmarks-and-headings',

  matches(violation: AxeViolationSummary): boolean {
    return (
      violation.id === 'landmark-one-main' ||
      violation.id === 'region' ||
      violation.id === 'heading-order' ||
      violation.id === 'page-has-heading-one'
    );
  },

  apply(node: Element, ctx: FixerContext): FixerApplyResult {
    const doc = ctx.document;

    // Skipped headings: report only if level actually jumps by > 1, never restructure DOM
    if (/^H[1-6]$/.test(node.tagName)) {
      if (node.getAttribute('data-al-fixed')?.includes('heading-warn')) {
        return { applied: false, before: '', after: '', source: 'rule' };
      }
      const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).filter(
        (h) => !h.closest('[data-al-ui="true"]'),
      );
      const idx = headings.indexOf(node);
      const curLevel = Number(node.tagName.slice(1));
      const prevLevel = idx > 0 ? Number(headings[idx - 1]!.tagName.slice(1)) : 0;
      if (!(prevLevel > 0 && curLevel > prevLevel + 1)) {
        return { applied: false, before: '', after: '', source: 'rule' };
      }
      setAttrReversible(node, 'data-al-fixed', 'heading-warn');
      return {
        applied: true,
        issueId: 'heading-order',
        before: `<${node.tagName.toLowerCase()}> "${(node.textContent || '').trim().slice(0, 40)}" (jumped from h${prevLevel})`,
        after: 'Reported skipped heading level (no DOM restructure)',
        source: 'rule',
        confidence: 'high',
        description: `Flagged skipped heading h${prevLevel} -> h${curLevel} for site owner review`,
      };
    }

    // Table header cells lacking <th>
    if (node.tagName === 'TD' && node.closest('tr.table-header-row, tr.header-row')) {
      if (node.getAttribute('role') === 'columnheader') {
        return { applied: false, before: '', after: '', source: 'rule' };
      }
      setAttrReversible(node, 'role', 'columnheader');
      setAttrReversible(node, 'data-al-fixed', 'landmark');
      return {
        applied: true,
        issueId: 'table-structure',
        before: '<td> in table header row',
        after: 'role="columnheader"',
        source: 'rule',
        confidence: 'high',
        description: `Marked "${(node.textContent || '').trim()}" as table column header`,
      };
    }

    if (node.getAttribute('data-al-fixed')?.includes('landmark')) {
      return { applied: false, before: '', after: '', source: 'rule' };
    }

    const appliedRoles: string[] = [];

    const mainEl = detectMainContainer(doc);
    if (mainEl && !mainEl.getAttribute('role')) {
      setAttrReversible(mainEl, 'role', 'main');
      setAttrReversible(mainEl, 'data-al-fixed', 'landmark');
      appliedRoles.push('role="main"');
    }

    const bannerEl = detectBannerContainer(doc);
    if (bannerEl && !bannerEl.getAttribute('role')) {
      setAttrReversible(bannerEl, 'role', 'banner');
      setAttrReversible(bannerEl, 'data-al-fixed', 'landmark');
      appliedRoles.push('role="banner"');
    }

    const navEl = detectNavContainer(doc);
    if (navEl && !navEl.getAttribute('role')) {
      setAttrReversible(navEl, 'role', 'navigation');
      setAttrReversible(navEl, 'aria-label', 'Primary');
      setAttrReversible(navEl, 'data-al-fixed', 'landmark');
      appliedRoles.push('role="navigation"');
    }

    const footerEl = detectFooterContainer(doc);
    if (footerEl && !footerEl.getAttribute('role')) {
      setAttrReversible(footerEl, 'role', 'contentinfo');
      setAttrReversible(footerEl, 'data-al-fixed', 'landmark');
      appliedRoles.push('role="contentinfo"');
    }

    // If axe fired 'region' on an element outside landmarks, ensure main wraps or role=region if needed
    if (appliedRoles.length > 0) {
      return {
        applied: true,
        issueId: 'landmark-one-main',
        before: 'Missing semantic ARIA landmarks',
        after: `Assigned ${appliedRoles.join(', ')}`,
        source: 'rule',
        confidence: 'high',
        description: `Added semantic landmarks: ${appliedRoles.join(', ')}`,
      };
    }

    return { applied: false, before: '', after: '', source: 'rule' };
  },

  revert(node: Element): void {
    revertElementState(node);
  },

  scanExtras(doc: Document): Element[] {
    const extras: Element[] = [];
    // Detect skipped heading levels (report-only)
    const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).filter(
      (h) => !h.closest('[data-al-ui="true"]'),
    );
    let prevLevel = 0;
    for (const h of headings) {
      const level = Number(h.tagName.slice(1));
      if (prevLevel > 0 && level > prevLevel + 1 && !h.getAttribute('data-al-fixed')?.includes('heading-warn')) {
        extras.push(h);
      }
      prevLevel = level;
    }

    // Detect table header rows made of <td>
    const headerCells = doc.querySelectorAll('tr.table-header-row td, tr.header-row td');
    for (const td of Array.from(headerCells)) {
      if (td.getAttribute('role') !== 'columnheader') {
        extras.push(td);
      }
    }

    return extras;
  },
};
