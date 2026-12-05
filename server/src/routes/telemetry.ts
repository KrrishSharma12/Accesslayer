import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { getTelemetrySummary, recordTelemetry } from '../services/db.js';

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

router.post('/telemetry', async (req: Request, res: Response) => {
  const parsed = TelemetryPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid telemetry payload' });
    return;
  }

  await recordTelemetry(parsed.data);
  res.json({ ok: true });
});

router.get('/telemetry', async (_req: Request, res: Response) => {
  const summary = await getTelemetrySummary();
  res.json(summary);
});

export default router;
