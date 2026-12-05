import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import cors from 'cors';
import express from 'express';
import { createAIProviderFromEnv } from '@accesslayer/shared/ai';
import aiRoutes from './routes/ai.js';
import reportRoutes from './routes/report.js';
import scanRoutes from './routes/scan.js';
import telemetryRoutes from './routes/telemetry.js';
import { getDbMode, initDb } from './services/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const port = Number(process.env.PORT || 3001);
const dashboardOrigin = (process.env.DASHBOARD_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
const demoOrigin = (process.env.DEMO_SITE_ORIGIN || 'http://localhost:4000').replace(/\/+$/, '');
const allowedOrigins = new Set(
  [dashboardOrigin, demoOrigin, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const cleanOrigin = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(cleanOrigin) || cleanOrigin.startsWith('chrome-extension://')) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: false,
  }),
);

app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.json({
    service: 'AccessLayer API Server',
    dashboardUrl: dashboardOrigin,
    demoSiteUrl: demoOrigin,
    health: '/api/health',
    endpoints: [
      'POST /api/scan',
      'GET /api/scans',
      'GET /api/report/:scanId',
      'GET /api/telemetry',
      'POST /api/ai/describe-image',
      'POST /api/ai/infer-label',
    ],
  });
});

app.get('/api/health', (_req, res) => {
  const ai = createAIProviderFromEnv(process.env);
  res.json({
    ok: true,
    dbMode: getDbMode(),
    aiProvider: ai.name,
    aiModel: ai.model,
    aiConfigured: ai.isConfigured(),
  });
});

app.use('/api/ai', aiRoutes);
app.use('/api', scanRoutes);
app.use('/api', reportRoutes);
app.use('/api', telemetryRoutes);

async function start() {
  const dbMode = await initDb();
  if (process.env.NODE_ENV !== 'test') {
    app.listen(port, () => {
      console.log(`[server] AccessLayer API listening on http://localhost:${port} (db: ${dbMode})`);
    });
  }
}

void start();

export { app };
