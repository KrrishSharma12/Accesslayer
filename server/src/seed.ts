import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createTwoFilesPatch } from 'diff';
import type { ScanResult } from '@accesslayer/shared';
import { getDb } from './services/db.js';
import { runAccessibilityScan, saveScanResult } from './services/scanner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// 1x1 neutral PNG placeholder only used if demo-site is offline during seeding
const OFFLINE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function buildOfflineDemoScan(): ScanResult {
  const beforeImg = '<img src="/assets/upi-promo.png" width="320" height="120" class="promo-img">';
  const afterImg =
    '<img alt="BHIM BharatQR Instant UPI promotional banner with QR code" src="/assets/upi-promo.png" width="320" height="120" class="promo-img">';

  const beforeBtn = '<button class="icon-btn fa-search" onclick="handleSearch()"></button>';
  const afterBtn = '<button aria-label="Search" class="icon-btn fa-search" onclick="handleSearch()"></button>';

  const beforeContrast = '<span class="muted-notice">RBI mandates 2-factor authentication...</span>';
  const afterContrast =
    '<span style="color: #4b5563;" class="muted-notice">RBI mandates 2-factor authentication...</span>';

  const beforeDiv = '<div class="nav-item" id="nav-payments" onclick="navigateSection(\'payments-section\')">Payments</div>';
  const afterDiv =
    '<div tabindex="0" role="button" class="nav-item" id="nav-payments" onclick="navigateSection(\'payments-section\')">Payments</div>';

  return {
    scanId: 'demo-bharatsecure-bank',
    url: 'http://localhost:4000/',
    title: 'BharatSecure NetBanking (Seeded Demo)',
    createdAt: new Date().toISOString(),
    score: 37,
    projectedScore: 95,
    isSeeded: true,
    summary: {
      totalIssues: 11,
      totalAffectedNodes: 54,
      byImpact: { critical: 6, serious: 23, moderate: 25, minor: 0 },
      byGroup: { blind: 39, 'low-vision': 21, motor: 14, cognitive: 26, deaf: 0 },
      passesCount: 16,
    },
    afterSummary: {
      totalIssues: 1,
      totalAffectedNodes: 2,
      byImpact: { critical: 0, serious: 0, moderate: 2, minor: 0 },
      byGroup: { blind: 2, 'low-vision': 0, motor: 0, cognitive: 2, deaf: 0 },
      passesCount: 28,
    },
    beforeScreenshot: OFFLINE_PNG,
    afterScreenshot: OFFLINE_PNG,
    issues: [
      {
        id: 'image-alt',
        ruleId: 'image-alt',
        impact: 'critical',
        title: 'Images must have alternative text',
        plainExplanation:
          'Screen readers announce the alt attribute to blind users. Without it, the user only hears the raw filename or nothing at all.',
        wcagCriterion: '1.1.1 Non-text Content',
        wcagLevel: 'A',
        wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html',
        affectedGroups: ['blind', 'low-vision'],
        nodeCount: 4,
        rankScore: 48.6,
        selectors: ['.promo-img', '.brand-logo'],
        snippets: [beforeImg],
        patches: [
          {
            id: 'image-alt-patch-0',
            ruleId: 'image-alt',
            selector: '.promo-img',
            summary: 'Add descriptive alt attribute ("BHIM BharatQR Instant UPI promotional banner")',
            beforeHtml: beforeImg,
            afterHtml: afterImg,
            unifiedDiff: createTwoFilesPatch('before', 'after', beforeImg, afterImg),
            source: 'ai',
          },
        ],
      },
      {
        id: 'button-name',
        ruleId: 'button-name',
        impact: 'critical',
        title: 'Buttons must have discernible text',
        plainExplanation:
          'Icon-only or empty buttons give screen-reader and voice-control users no clue what activating the button will do.',
        wcagCriterion: '4.1.2 Name, Role, Value',
        wcagLevel: 'A',
        wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',
        affectedGroups: ['blind', 'motor'],
        nodeCount: 2,
        rankScore: 33.6,
        selectors: ['.fa-search', '.raw-svg-btn'],
        snippets: [beforeBtn],
        patches: [
          {
            id: 'button-name-patch-0',
            ruleId: 'button-name',
            selector: '.fa-search',
            summary: 'Add accessible name aria-label="Search"',
            beforeHtml: beforeBtn,
            afterHtml: afterBtn,
            unifiedDiff: createTwoFilesPatch('before', 'after', beforeBtn, afterBtn),
            source: 'rule',
          },
        ],
      },
      {
        id: 'color-contrast',
        ruleId: 'color-contrast',
        impact: 'serious',
        title: 'Text must have sufficient color contrast',
        plainExplanation:
          'Low-contrast text fades into the background for people with low vision, color blindness, or anyone reading on a bright screen.',
        wcagCriterion: '1.4.3 Contrast (Minimum)',
        wcagLevel: 'AA',
        wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
        affectedGroups: ['low-vision', 'cognitive'],
        nodeCount: 17,
        rankScore: 44.5,
        selectors: ['.muted-notice', '.faint-link', '.warn-badge'],
        snippets: [beforeContrast],
        patches: [
          {
            id: 'color-contrast-patch-0',
            ruleId: 'color-contrast',
            selector: '.muted-notice',
            summary: 'Adjust foreground text color to #4b5563 (7.56:1 >= 4.5:1)',
            beforeHtml: beforeContrast,
            afterHtml: afterContrast,
            unifiedDiff: createTwoFilesPatch('before', 'after', beforeContrast, afterContrast),
            source: 'rule',
          },
        ],
      },
      {
        id: 'clickable-div',
        ruleId: 'clickable-div',
        impact: 'serious',
        title: 'Clickable non-semantic elements must be keyboard accessible',
        plainExplanation:
          'A <div> or <span> with an onclick handler cannot be reached by Tab or activated with Enter/Space unless upgraded to a button or given role/tabindex/key handlers.',
        wcagCriterion: '2.1.1 Keyboard',
        wcagLevel: 'A',
        wcagUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
        affectedGroups: ['motor', 'blind'],
        nodeCount: 6,
        rankScore: 33.88,
        selectors: ['#nav-payments'],
        snippets: [beforeDiv],
        patches: [
          {
            id: 'clickable-div-patch-0',
            ruleId: 'clickable-div',
            selector: '#nav-payments',
            summary: 'Upgrade clickable <div>/<span> with role="button" + tabindex="0"',
            beforeHtml: beforeDiv,
            afterHtml: afterDiv,
            unifiedDiff: createTwoFilesPatch('before', 'after', beforeDiv, afterDiv),
            source: 'rule',
          },
        ],
      },
    ],
  };
}

async function main() {
  const db = getDb();

  // Seed anonymous telemetry
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO telemetry (domain, fixes_count, ai_fixes_count, fixer_counts_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(domain) DO NOTHING`,
  ).run(
    'localhost',
    56,
    3,
    JSON.stringify({ 'missing-alt': 4, 'unlabeled-controls': 11, contrast: 17, 'focus-and-keyboard': 12 }),
    now,
  );

  // Try live Playwright scan against demo-site if it's running; otherwise seed offline demo scan
  try {
    const ping = await fetch('http://localhost:4000');
    if (ping.ok) {
      const liveScan = await runAccessibilityScan('http://localhost:4000');
      liveScan.scanId = 'demo-bharatsecure-bank';
      saveScanResult(liveScan);
      console.log(`[seed] Seeded live BharatSecure scan (${liveScan.score} -> ${liveScan.projectedScore})`);
      return;
    }
  } catch {
    // Demo site not running; fall back to offline deterministic seed
  }

  const offline = buildOfflineDemoScan();
  saveScanResult(offline);
  console.log(`[seed] Seeded offline demo scan (${offline.scanId}: ${offline.score} -> ${offline.projectedScore})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
