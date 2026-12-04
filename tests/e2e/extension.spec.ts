import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, chromium } from '@playwright/test';

const axePath = [
  path.resolve(process.cwd(), 'node_modules/axe-core/axe.min.js'),
  path.resolve(process.cwd(), 'extension/node_modules/axe-core/axe.min.js'),
  path.resolve(process.cwd(), 'server/node_modules/axe-core/axe.min.js'),
].find((p) => fs.existsSync(p))!;
const axeSource = fs.readFileSync(axePath, 'utf8');

async function waitForUrl(url: string, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.describe('AccessLayer Extension & Dogfood Audit', () => {
  let demoProc: ChildProcess | null = null;
  const demoUrl = 'http://localhost:4099';

  test.beforeAll(async () => {
    demoProc = spawn('node', ['demo-site/server.mjs'], {
      stdio: 'ignore',
      env: { ...process.env, DEMO_PORT: '4099' },
    });
    await waitForUrl(demoUrl);
  });

  test.afterAll(() => {
    demoProc?.kill();
  });

  test('repairs demo-site violations, runs Alt+Shift+A voice command bar, breaks modal trap, and passes popup axe audit', async () => {
    const extPath = path.resolve(process.cwd(), 'extension', 'dist');
    const userDataDir = path.resolve(process.cwd(), 'test-results', 'pw-e2e-profile');
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.mkdirSync(userDataDir, { recursive: true });

    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      args: [
        `--disable-extensions-except=${extPath}`,
        `--load-extension=${extPath}`,
      ],
    });

    try {
      let [sw] = context.serviceWorkers();
      if (!sw) {
        sw = await context.waitForEvent('serviceworker', { timeout: 10_000 });
      }
      const extId = sw.url().split('/')[2]!;

      const page = await context.newPage();
      await page.goto(demoUrl, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1600);

      // Verify core DOM repairs
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      expect(await page.title()).toContain('BharatSecure');
      await expect(page.locator('#accesslayer-skip-link')).toBeAttached();
      await expect(page.locator('#nav-payments')).toHaveAttribute('role', 'button');
      await expect(page.locator('#nav-payments')).toHaveAttribute('tabindex', '0');
      await expect(page.locator('#accNo')).toHaveAttribute('aria-label', /.+/);

      // Verify Escape breaks the keyboard-trapping modal
      await page.getByText('Verify KYC Alert').click();
      await expect(page.locator('#security-modal')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#security-modal')).toBeHidden();

      // Verify Alt+Shift+A Command Bar executes "go to payments"
      await page.keyboard.press('Alt+Shift+A');
      const cmdHost = page.locator('#accesslayer-command-bar-host');
      await expect(cmdHost).toBeAttached();
      const input = cmdHost.locator('#al-cmd-input');
      await input.fill('go to payments');
      await cmdHost.locator('#al-cmd-run').click();
      await expect(cmdHost).toBeHidden({ timeout: 3000 });

      // Open Popup UI and assert dramatic violation reduction + dogfood axe audit on popup
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
      await popup.waitForTimeout(1000);

      const summary = await popup.locator('section[aria-label="Violation Summary"]').innerText();
      const nums = summary.match(/\d+/g)?.map(Number) || [];
      expect(nums.length).toBeGreaterThanOrEqual(3);
      const [beforeCount = 0, afterCount = 999, repairedCount = 0] = nums;
      expect(beforeCount).toBeGreaterThanOrEqual(20);
      expect(afterCount).toBeLessThanOrEqual(Math.floor(beforeCount * 0.2));
      expect(repairedCount).toBeGreaterThanOrEqual(15);

      // Dogfood axe-core on rendered Popup UI (via static snapshot to respect MV3 script-src 'self' CSP)
      const popupCss = fs.readFileSync(
        path.resolve(process.cwd(), 'extension/dist/assets/popup.css'),
        'utf8',
      );
      const popupBodyHtml = await popup.locator('body').innerHTML();
      const auditPage = await context.newPage();
      await auditPage.setContent(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Popup Audit</title><style>${popupCss}</style></head><body>${popupBodyHtml}</body></html>`,
      );
      await auditPage.addScriptTag({ content: axeSource });
      const popupAxe = await auditPage.evaluate(async () => {
        const w = window as unknown as {
          axe: { run: (d: Document) => Promise<{ violations: Array<{ id: string; impact: string }> }> };
        };
        const res = await w.axe.run(document);
        return res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      });
      expect(popupAxe).toEqual([]);

      // Toggle Dark High-Contrast in Profiles tab and verify page content stays visible with zero contrast failures
      await popup.getByRole('tab', { name: /Profiles/i }).click();
      await popup.getByLabel('Dark High-Contrast').check();
      await page.waitForTimeout(800);

      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('#accNo')).toBeVisible();
      await expect(page.locator('#tx-table')).toBeVisible();

      const hcTextAndBg = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const p = document.querySelector('.muted-notice');
        return {
          bodyBg: window.getComputedStyle(document.body).backgroundColor,
          h1Color: h1 ? window.getComputedStyle(h1).color : '',
          pColor: p ? window.getComputedStyle(p).color : '',
        };
      });
      expect(hcTextAndBg.bodyBg).toBe('rgb(11, 15, 25)');
      expect(hcTextAndBg.h1Color).toBe('rgb(248, 250, 252)');
      expect(hcTextAndBg.pColor).toBe('rgb(248, 250, 252)');
    } finally {
      await context.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
