import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  AICommandInputSchema,
  AIImageInputSchema,
  AILabelInputSchema,
  createAIProviderFromEnv,
  HeuristicFallbackProvider,
} from '@accesslayer/shared/ai';
import { getAiCache, setAiCache } from '../services/db.js';

const router = Router();
const fallbackProvider = new HeuristicFallbackProvider();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many AI requests, please slow down.' },
});

router.use(aiLimiter);

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

router.post('/describe-image', async (req: Request, res: Response) => {
  const parsed = AIImageInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid image payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const cacheKey = sha256(
    `img:${data.imageBase64 || data.imageUrl || data.filename}:${data.contextText}`,
  );
  const cached = await getAiCache(cacheKey);
  if (cached) {
    res.json({ ...(cached as object), cached: true });
    return;
  }

  const provider = createAIProviderFromEnv(process.env);
  try {
    const result = await provider.describeImage(data);
    await setAiCache(cacheKey, 'describe-image', result);
    res.json({ ...result, cached: false });
  } catch {
    const fallback = await fallbackProvider.describeImage(data);
    res.json({ ...fallback, cached: false });
  }
});

router.post('/infer-label', async (req: Request, res: Response) => {
  const parsed = AILabelInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid label payload', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const cacheKey = sha256(`lbl:${data.tag}:${data.htmlSnippet}:${data.contextText}`);
  const cached = await getAiCache(cacheKey);
  if (cached) {
    res.json({ ...(cached as object), cached: true });
    return;
  }

  const provider = createAIProviderFromEnv(process.env);
  try {
    const result = await provider.inferLabel(data);
    await setAiCache(cacheKey, 'infer-label', result);
    res.json({ ...result, cached: false });
  } catch {
    const fallback = await fallbackProvider.inferLabel(data);
    res.json({ ...fallback, cached: false });
  }
});

router.post('/parse-command', async (req: Request, res: Response) => {
  const parsed = AICommandInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid command payload', details: parsed.error.flatten() });
    return;
  }

  const provider = createAIProviderFromEnv(process.env);
  try {
    const action = await provider.parseCommandIntent(parsed.data);
    res.json({ action });
  } catch {
    res.json({ action: { type: 'unknown', raw: parsed.data.transcript } });
  }
});

export default router;
