import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getScanById, listScanHistory, runAccessibilityScan } from '../services/scanner.js';

const router = Router();

const scanLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many scan requests. Please wait a minute.' },
});

const ScanRequestSchema = z.object({
  url: z.string().min(4).max(2048),
});

router.post('/scan', scanLimiter, async (req: Request, res: Response) => {
  const parsed = ScanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid URL.', details: parsed.error.flatten() });
    return;
  }

  try {
    const result = await runAccessibilityScan(parsed.data.url);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Scan failed.';
    const isClientBlocked =
      msg.includes('SSRF') ||
      msg.includes('blocked') ||
      msg.includes('Invalid URL') ||
      msg.includes('permitted');
    const isBotGate = msg.includes('anti-bot') || msg.includes('CAPTCHA');
    const status = isClientBlocked ? 400 : isBotGate ? 422 : 500;
    res.status(status).json({ error: msg });
  }
});

router.get('/scans', async (_req: Request, res: Response) => {
  res.json({ scans: await listScanHistory() });
});

router.get('/scans/:scanId', async (req: Request, res: Response) => {
  const scan = await getScanById(String(req.params['scanId'] || ''));
  if (!scan) {
    res.status(404).json({ error: 'Scan not found.' });
    return;
  }
  res.json(scan);
});

export default router;
