import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { TelemetrySummary } from '@accesslayer/shared';
import { getDb } from '../services/db.js';

const router = Router();

const TelemetryPayloadSchema = z.object({
  domain: z
    .string()
    .min(1)
    .max(255)
    .transform((raw) => raw.replace(/^https?:\/\//i, '').split('/')[0]!.split(':')[0]!.toLowerCase()),
  fixesCount: z.number().int().min(1).max(500),
  aiFixesCount: z.number().int().min(0).max(500).default(0),
  fixerCounts: z.record(z.number().int().min(0).max(500)).default({}),
});

router.post('/telemetry', (req: Request, res: Response) => {
  const parsed = TelemetryPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid telemetry payload' });
    return;
  }

  const { domain, fixesCount, aiFixesCount, fixerCounts } = parsed.data;
  const db = getDb();
  const existing = db
    .prepare('SELECT fixes_count, ai_fixes_count, fixer_counts_json FROM telemetry WHERE domain = ?')
    .get(domain) as
    | { fixes_count: number; ai_fixes_count: number; fixer_counts_json: string }
    | undefined;

  const mergedFixers: Record<string, number> = existing
    ? (JSON.parse(existing.fixer_counts_json) as Record<string, number>)
    : {};

  for (const [k, v] of Object.entries(fixerCounts)) {
    mergedFixers[k] = (mergedFixers[k] || 0) + v;
  }

  db.prepare(
    `INSERT INTO telemetry (domain, fixes_count, ai_fixes_count, fixer_counts_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(domain) DO UPDATE SET
       fixes_count = telemetry.fixes_count + excluded.fixes_count,
       ai_fixes_count = telemetry.ai_fixes_count + excluded.ai_fixes_count,
       fixer_counts_json = excluded.fixer_counts_json,
       updated_at = excluded.updated_at`,
  ).run(
    domain,
    fixesCount,
    aiFixesCount,
    JSON.stringify(mergedFixers),
    new Date().toISOString(),
  );

  res.json({ ok: true });
});

router.get('/telemetry', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT domain, fixes_count, ai_fixes_count, fixer_counts_json, updated_at FROM telemetry ORDER BY updated_at DESC')
    .all() as Array<{
    domain: string;
    fixes_count: number;
    ai_fixes_count: number;
    fixer_counts_json: string;
    updated_at: string;
  }>;

  const byFixer: Record<string, number> = {};
  let totalFixesApplied = 0;
  let totalAiFixesApplied = 0;

  for (const r of rows) {
    totalFixesApplied += r.fixes_count;
    totalAiFixesApplied += r.ai_fixes_count;
    try {
      const parsed = JSON.parse(r.fixer_counts_json) as Record<string, number>;
      for (const [k, v] of Object.entries(parsed)) {
        byFixer[k] = (byFixer[k] || 0) + v;
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  const summary: TelemetrySummary = {
    totalFixesApplied,
    totalAiFixesApplied,
    uniqueDomainsHelped: rows.length,
    byFixer,
    recentDomains: rows.slice(0, 8).map((r) => ({
      domain: r.domain,
      fixes: r.fixes_count,
      updatedAt: r.updated_at,
    })),
  };

  res.json(summary);
});

export default router;
