import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import type { AxeViolationSummary, ImpactLevel, ScanHistoryItem, ScanResult } from '@accesslayer/shared';
import { getDb } from './db.js';
import { generatePatchesForViolations, type NodeContextInfo } from './patchGenerator.js';
import { buildRankedIssues, buildScanSummary, scoreViolations } from './scorer.js';
import { validateScanTargetUrl } from './ssrfGuard.js';

const require = createRequire(import.meta.url);
const axeSourcePath = require.resolve('axe-core/axe.min.js');
const axeSource = fs.readFileSync(axeSourcePath, 'utf8');

interface RawAxeReturn {
  violations: Array<{
    id: string;
    impact?: string | null;
    description: string;
    help: string;
    helpUrl: string;
    tags: string[];
    nodes: Array<{
      html: string;
      target: string[];
      failureSummary?: string;
    }>;
  }>;
  passesCount: number;
}

function normalizeViolations(raw: RawAxeReturn['violations']): AxeViolationSummary[] {
  return raw.map((v) => ({
    id: v.id,
    impact: (v.impact as ImpactLevel) || 'moderate',
    description: v.description,
    help: v.help,
    helpUrl: v.helpUrl,
    tags: v.tags,
    nodes: v.nodes.map((n) => ({
      html: n.html,
      target: n.target,
      failureSummary: n.failureSummary,
    })),
  }));
}

export async function runAccessibilityScan(rawUrl: string): Promise<ScanResult> {
  const validUrl = await validateScanTargetUrl(rawUrl);
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await page.goto(validUrl.toString(), { waitUntil: 'networkidle', timeout: 30_000 });

    // Inject bundled axe-core (no CDN)
    await page.addScriptTag({ content: axeSource });

    const beforeRaw = (await page.evaluate(async () => {
      const w = window as unknown as {
        axe: { run: (ctx: Document) => Promise<{ violations: RawAxeReturn['violations']; passes: unknown[] }> };
      };
      const res = await w.axe.run(document);
      return {
        violations: res.violations,
        passesCount: res.passes.length,
      };
    })) as RawAxeReturn;

    const beforeViolations = normalizeViolations(beforeRaw.violations);

    // Detect extra structural issues (clickable divs, table header <td>) to match extension coverage
    const structuralExtras = await page.evaluate(() => {
      const clickables = Array.from(document.querySelectorAll('div[onclick], span[onclick]')).slice(0, 6);
      const tableTdHeaders = Array.from(document.querySelectorAll('tr.table-header-row td, tr.header-row td')).slice(0, 5);
      const titleHint =
        document.querySelector('h1')?.textContent?.trim() ||
        document.querySelector('.brand-name')?.textContent?.trim() ||
        document.location.hostname;

      return {
        titleHint,
        clickables: clickables.map((el, i) => ({
          html: el.outerHTML.slice(0, 220),
          selector: el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}[onclick]:nth-of-type(${i + 1})`,
          onclick: el.getAttribute('onclick') || '',
        })),
        tableHeaders: tableTdHeaders.map((el, i) => ({
          html: el.outerHTML.slice(0, 200),
          selector: `tr.table-header-row td:nth-of-type(${i + 1})`,
        })),
      };
    });

    if (structuralExtras.clickables.length > 0) {
      beforeViolations.push({
        id: 'clickable-div',
        impact: 'serious',
        description: 'Clickable div/span lacks keyboard focusability and button role.',
        help: 'Make clickable controls keyboard accessible with <button> or role="button" and tabindex="0".',
        helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
        tags: ['wcag2a', 'wcag211'],
        nodes: structuralExtras.clickables.map((c) => ({
          html: c.html,
          target: [c.selector],
        })),
      });
    }

    if (structuralExtras.tableHeaders.length > 0) {
      beforeViolations.push({
        id: 'table-structure',
        impact: 'moderate',
        description: 'Data table uses <td> instead of <th scope="col"> for column headers.',
        help: 'Use semantic <th scope="col"> elements in table header rows.',
        helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
        tags: ['wcag2a', 'wcag131'],
        nodes: structuralExtras.tableHeaders.map((t) => ({
          html: t.html,
          target: [t.selector],
        })),
      });
    }

    // Collect visual/DOM context for patch generator
    const nodeContextEntries = await page.evaluate((targets: string[]) => {
      const results: Array<[string, NodeContextInfo]> = [];
      for (const sel of targets) {
        try {
          const el = document.querySelector(sel);
          if (!el) continue;
          const style = window.getComputedStyle(el);
          let bgColor = 'rgb(255, 255, 255)';
          let cur: Element | null = el;
          while (cur) {
            const bg = window.getComputedStyle(cur).backgroundColor;
            if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
              bgColor = bg;
              break;
            }
            cur = cur.parentElement;
          }
          const parentText = el.parentElement?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 120) || '';
          results.push([
            sel,
            {
              selector: sel,
              html: el.outerHTML.slice(0, 300),
              fgColor: style.color,
              bgColor,
              contextText: parentText,
              src: el.getAttribute('src') || undefined,
              placeholder: el.getAttribute('placeholder') || undefined,
              title: el.getAttribute('title') || undefined,
              className: typeof el.className === 'string' ? el.className : undefined,
              onclick: el.getAttribute('onclick') || undefined,
            },
          ]);
        } catch {
          // Ignore complex selector
        }
      }
      return results;
    }, beforeViolations.flatMap((v) => v.nodes.flatMap((n) => n.target)));

    const nodeContextMap = new Map<string, NodeContextInfo>(nodeContextEntries);
    const beforeBuf = await page.screenshot({ fullPage: false });
    const beforeScreenshot = `data:image/png;base64,${beforeBuf.toString('base64')}`;

    const patchesByRule = await generatePatchesForViolations(
      beforeViolations,
      nodeContextMap,
      structuralExtras.titleHint,
    );

    const beforeScore = scoreViolations(beforeViolations, beforeRaw.passesCount);
    const beforeSummary = buildScanSummary(beforeViolations, beforeRaw.passesCount);

    // Simulated-Fixed Pass inside Playwright for real before/after screenshot & real score
    await page.evaluate(
      ({ titleHint }: { titleHint: string }) => {
        if (!document.documentElement.getAttribute('lang')) {
          document.documentElement.setAttribute('lang', 'en');
        }
        if (!document.title?.trim()) {
          document.title = titleHint || 'Portal Home';
        }
        const main = document.querySelector('main, #main-container, .page-wrapper');
        if (main && !main.getAttribute('role')) main.setAttribute('role', 'main');
        const header = document.querySelector('#top-header, .top-bar');
        if (header && !header.getAttribute('role')) header.setAttribute('role', 'banner');
        const nav = document.querySelector('#primary-nav, .nav-strip');
        if (nav && !nav.getAttribute('role')) {
          nav.setAttribute('role', 'navigation');
          nav.setAttribute('aria-label', 'Primary');
        }
        const footer = document.querySelector('#portal-footer, .site-footer');
        if (footer && !footer.getAttribute('role')) footer.setAttribute('role', 'contentinfo');

        // Images
        for (const img of Array.from(document.querySelectorAll('img'))) {
          if (img.hasAttribute('alt')) continue;
          const r = img.getBoundingClientRect();
          if (r.width <= 4 && r.height <= 4) {
            img.setAttribute('alt', '');
          } else {
            const name = (img.getAttribute('src') || 'image').split('/').pop()?.replace(/\.[a-z]+$/i, '') || 'graphic';
            img.setAttribute('alt', name.replace(/[_-]+/g, ' '));
          }
        }

        // Unlabeled controls
        for (const el of Array.from(document.querySelectorAll('input, select, textarea, button'))) {
          if (el.getAttribute('aria-label')) continue;
          if (el.tagName === 'BUTTON' && (el.textContent || '').trim().length > 2) continue;
          const lbl =
            el.getAttribute('placeholder') ||
            el.getAttribute('title') ||
            el.getAttribute('class') ||
            el.getAttribute('id') ||
            'Action';
          el.setAttribute('aria-label', lbl.replace(/icon-btn|fa-/g, '').trim() || 'Action');
        }

        // Clickable divs/spans
        for (const el of Array.from(document.querySelectorAll('div[onclick], span[onclick]'))) {
          el.setAttribute('role', 'button');
          el.setAttribute('tabindex', '0');
        }

        // Table headers
        for (const td of Array.from(document.querySelectorAll('tr.table-header-row td'))) {
          td.setAttribute('role', 'columnheader');
        }

        // High-visibility contrast repair for muted/faint text classes
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('.muted-notice, .sub-caption, .faint-link, .tiny-link, .warn-badge'))) {
          if (el.classList.contains('warn-badge')) {
            el.style.setProperty('color', '#854d0e', 'important');
          } else if (el.classList.contains('faint-link') || el.classList.contains('tiny-link')) {
            el.style.setProperty('color', '#1d4ed8', 'important');
          } else {
            el.style.setProperty('color', '#334155', 'important');
          }
        }
      },
      { titleHint: structuralExtras.titleHint },
    );

    const afterRaw = (await page.evaluate(async () => {
      const w = window as unknown as {
        axe: { run: (ctx: Document) => Promise<{ violations: RawAxeReturn['violations']; passes: unknown[] }> };
      };
      const res = await w.axe.run(document);
      return {
        violations: res.violations,
        passesCount: res.passes.length,
      };
    })) as RawAxeReturn;

    const afterViolations = normalizeViolations(afterRaw.violations);
    const projectedScore = scoreViolations(afterViolations, afterRaw.passesCount);
    const afterSummary = buildScanSummary(afterViolations, afterRaw.passesCount);
    const afterBuf = await page.screenshot({ fullPage: false });
    const afterScreenshot = `data:image/png;base64,${afterBuf.toString('base64')}`;

    const result: ScanResult = {
      scanId: crypto.randomUUID(),
      url: validUrl.toString(),
      title: structuralExtras.titleHint || validUrl.hostname,
      createdAt: new Date().toISOString(),
      score: beforeScore,
      projectedScore,
      summary: beforeSummary,
      afterSummary,
      issues: buildRankedIssues(beforeViolations, patchesByRule),
      beforeScreenshot,
      afterScreenshot,
    };

    saveScanResult(result);
    return result;
  } finally {
    await browser.close();
  }
}

export function saveScanResult(result: ScanResult): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO scans (scan_id, url, title, score, projected_score, total_issues, critical_count, result_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(scan_id) DO UPDATE SET
       score = excluded.score,
       projected_score = excluded.projected_score,
       result_json = excluded.result_json`,
  ).run(
    result.scanId,
    result.url,
    result.title,
    result.score,
    result.projectedScore,
    result.summary.totalIssues,
    result.summary.byImpact.critical,
    JSON.stringify(result),
    result.createdAt,
  );
}

export function getScanById(scanId: string): ScanResult | null {
  const db = getDb();
  const row = db
    .prepare('SELECT result_json FROM scans WHERE scan_id = ?')
    .get(scanId) as { result_json: string } | undefined;
  if (!row) return null;
  return JSON.parse(row.result_json) as ScanResult;
}

export function listScanHistory(limit = 30): ScanHistoryItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT scan_id, url, title, created_at, score, projected_score, total_issues, critical_count
       FROM scans
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(limit) as Array<{
    scan_id: string;
    url: string;
    title: string;
    created_at: string;
    score: number;
    projected_score: number;
    total_issues: number;
    critical_count: number;
  }>;

  return rows.map((r) => ({
    scanId: r.scan_id,
    url: r.url,
    title: r.title,
    createdAt: r.created_at,
    score: r.score,
    projectedScore: r.projected_score,
    totalIssues: r.total_issues,
    criticalCount: r.critical_count,
  }));
}
