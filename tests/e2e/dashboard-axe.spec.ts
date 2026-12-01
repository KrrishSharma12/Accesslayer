import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const axePath = [
  path.resolve(process.cwd(), 'node_modules/axe-core/axe.min.js'),
  path.resolve(process.cwd(), 'extension/node_modules/axe-core/axe.min.js'),
  path.resolve(process.cwd(), 'server/node_modules/axe-core/axe.min.js'),
].find((p) => fs.existsSync(p))!;
const axeSource = fs.readFileSync(axePath, 'utf8');

async function waitForUrl(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test.describe('Dashboard WCAG 2.2 AA Dogfood Audit', () => {
  let serverProc: ChildProcess | null = null;
  let dashProc: ChildProcess | null = null;

  test.beforeAll(async () => {
    serverProc = spawn('node', ['server/dist/index.js'], { stdio: 'ignore' });
    dashProc = spawn('npm', ['run', 'start', '--workspace=dashboard'], {
      stdio: 'ignore',
      shell: true,
    });
    await waitForUrl('http://localhost:3001/api/health');
    await waitForUrl('http://localhost:3000');
  });

  test.afterAll(() => {
    serverProc?.kill();
    dashProc?.kill();
  });

  test('dashboard routes pass axe-core WCAG 2.2 AA with zero critical/serious violations', async ({
    page,
  }) => {
    for (const route of ['/', '/history', '/scan/demo-bharatsecure-bank']) {
      await page.goto(`http://localhost:3000${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      await page.addScriptTag({ content: axeSource });

      const violations = await page.evaluate(async () => {
        const w = window as unknown as {
          axe: {
            run: (
              d: Document,
              opts: { runOnly: { type: string; values: string[] } },
            ) => Promise<{ violations: Array<{ id: string; impact: string; help: string }> }>;
          };
        };
        const res = await w.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        });
        return res.violations;
      });

      expect(violations, `Axe violations on ${route}`).toEqual([]);
    }
  });
});
