import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient, type Db } from 'mongodb';
import type {
  ScanHistoryItem,
  ScanResult,
  TelemetryEvent,
  TelemetrySummary,
} from '@accesslayer/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

interface AiCacheDoc {
  cacheKey: string;
  kind: string;
  response: unknown;
  createdAt: string;
}

interface TelemetryDoc {
  domain: string;
  fixesCount: number;
  aiFixesCount: number;
  fixerCounts: Record<string, number>;
  updatedAt: string;
}

interface LocalStoreData {
  aiCache: Record<string, AiCacheDoc>;
  scans: Record<string, ScanResult>;
  telemetry: Record<string, TelemetryDoc>;
}

let mongoClient: MongoClient | null = null;
let mongoDb: Db | null = null;
let initPromise: Promise<'mongodb' | 'local-json'> | null = null;

function resolveLocalStorePath(): string {
  const configured = process.env.LOCAL_DB_PATH || './data/accesslayer.json';
  return path.isAbsolute(configured) ? configured : path.resolve(serverRoot, configured);
}

function readLocalStore(): LocalStoreData {
  const file = resolveLocalStorePath();
  if (!fs.existsSync(file)) {
    return { aiCache: {}, scans: {}, telemetry: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LocalStoreData>;
    return {
      aiCache: parsed.aiCache || {},
      scans: parsed.scans || {},
      telemetry: parsed.telemetry || {},
    };
  } catch {
    return { aiCache: {}, scans: {}, telemetry: {} };
  }
}

function writeLocalStore(data: LocalStoreData): void {
  const file = resolveLocalStorePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data), 'utf8');
}

export async function initDb(): Promise<'mongodb' | 'local-json'> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const uri = (process.env.MONGODB_URI || '').trim();
    if (!uri) {
      return 'local-json';
    }

    const dbName = (process.env.MONGODB_DB_NAME || 'accesslayer').trim();
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10_000,
    });
    await client.connect();
    const db = client.db(dbName);

    // Ensure indexes for fast lookups and unique keys
    await Promise.all([
      db.collection('scans').createIndex({ scanId: 1 }, { unique: true }),
      db.collection('scans').createIndex({ createdAt: -1 }),
      db.collection('ai_cache').createIndex({ cacheKey: 1 }, { unique: true }),
      db.collection('telemetry').createIndex({ domain: 1 }, { unique: true }),
    ]);

    mongoClient = client;
    mongoDb = db;
    return 'mongodb';
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export function getDbMode(): 'mongodb' | 'local-json' {
  return mongoDb ? 'mongodb' : 'local-json';
}

export async function closeDb(): Promise<void> {
  if (mongoClient) {
    await mongoClient.close();
    mongoClient = null;
    mongoDb = null;
    initPromise = null;
  }
}

export async function getAiCache<T>(cacheKey: string): Promise<T | null> {
  await initDb();
  if (mongoDb) {
    const doc = await mongoDb.collection<AiCacheDoc>('ai_cache').findOne({ cacheKey });
    return doc ? (doc.response as T) : null;
  }
  const store = readLocalStore();
  return store.aiCache[cacheKey] ? (store.aiCache[cacheKey]!.response as T) : null;
}

export async function setAiCache(cacheKey: string, kind: string, value: unknown): Promise<void> {
  await initDb();
  const doc: AiCacheDoc = {
    cacheKey,
    kind,
    response: value,
    createdAt: new Date().toISOString(),
  };

  if (mongoDb) {
    await mongoDb
      .collection<AiCacheDoc>('ai_cache')
      .updateOne({ cacheKey }, { $set: doc }, { upsert: true });
    return;
  }

  const store = readLocalStore();
  store.aiCache[cacheKey] = doc;
  writeLocalStore(store);
}

export async function saveScan(result: ScanResult): Promise<void> {
  await initDb();
  if (mongoDb) {
    await mongoDb
      .collection<ScanResult>('scans')
      .updateOne({ scanId: result.scanId }, { $set: result }, { upsert: true });
    return;
  }

  const store = readLocalStore();
  store.scans[result.scanId] = result;
  writeLocalStore(store);
}

export async function findScanById(scanId: string): Promise<ScanResult | null> {
  await initDb();
  if (mongoDb) {
    const doc = await mongoDb
      .collection<ScanResult>('scans')
      .findOne({ scanId }, { projection: { _id: 0 } });
    return doc ?? null;
  }

  const store = readLocalStore();
  return store.scans[scanId] ?? null;
}

export async function listScans(limit = 30): Promise<ScanHistoryItem[]> {
  await initDb();
  if (mongoDb) {
    const docs = await mongoDb
      .collection<ScanResult>('scans')
      .find(
        {},
        {
          projection: {
            _id: 0,
            scanId: 1,
            url: 1,
            title: 1,
            createdAt: 1,
            score: 1,
            projectedScore: 1,
            'summary.totalIssues': 1,
            'summary.byImpact.critical': 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return docs.map((d) => ({
      scanId: d.scanId,
      url: d.url,
      title: d.title,
      createdAt: d.createdAt,
      score: d.score,
      projectedScore: d.projectedScore,
      totalIssues: d.summary?.totalIssues ?? 0,
      criticalCount: d.summary?.byImpact?.critical ?? 0,
    }));
  }

  const store = readLocalStore();
  return Object.values(store.scans)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map((d) => ({
      scanId: d.scanId,
      url: d.url,
      title: d.title,
      createdAt: d.createdAt,
      score: d.score,
      projectedScore: d.projectedScore,
      totalIssues: d.summary.totalIssues,
      criticalCount: d.summary.byImpact.critical,
    }));
}

export async function recordTelemetry(event: TelemetryEvent): Promise<void> {
  await initDb();
  const now = new Date().toISOString();

  if (mongoDb) {
    const col = mongoDb.collection<TelemetryDoc>('telemetry');
    const existing = await col.findOne({ domain: event.domain });
    const mergedFixers: Record<string, number> = { ...(existing?.fixerCounts || {}) };
    for (const [k, v] of Object.entries(event.fixerCounts)) {
      mergedFixers[k] = (mergedFixers[k] || 0) + v;
    }

    await col.updateOne(
      { domain: event.domain },
      {
        $inc: {
          fixesCount: event.fixesCount,
          aiFixesCount: event.aiFixesCount,
        },
        $set: {
          domain: event.domain,
          fixerCounts: mergedFixers,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
    return;
  }

  const store = readLocalStore();
  const existing = store.telemetry[event.domain];
  const mergedFixers: Record<string, number> = { ...(existing?.fixerCounts || {}) };
  for (const [k, v] of Object.entries(event.fixerCounts)) {
    mergedFixers[k] = (mergedFixers[k] || 0) + v;
  }

  store.telemetry[event.domain] = {
    domain: event.domain,
    fixesCount: (existing?.fixesCount || 0) + event.fixesCount,
    aiFixesCount: (existing?.aiFixesCount || 0) + event.aiFixesCount,
    fixerCounts: mergedFixers,
    updatedAt: now,
  };
  writeLocalStore(store);
}

export async function getTelemetrySummary(): Promise<TelemetrySummary> {
  await initDb();

  let docs: TelemetryDoc[];
  if (mongoDb) {
    docs = await mongoDb
      .collection<TelemetryDoc>('telemetry')
      .find({}, { projection: { _id: 0 } })
      .sort({ updatedAt: -1 })
      .toArray();
  } else {
    const store = readLocalStore();
    docs = Object.values(store.telemetry).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  const byFixer: Record<string, number> = {};
  let totalFixesApplied = 0;
  let totalAiFixesApplied = 0;

  for (const d of docs) {
    totalFixesApplied += d.fixesCount;
    totalAiFixesApplied += d.aiFixesCount;
    for (const [k, v] of Object.entries(d.fixerCounts || {})) {
      byFixer[k] = (byFixer[k] || 0) + v;
    }
  }

  return {
    totalFixesApplied,
    totalAiFixesApplied,
    uniqueDomainsHelped: docs.length,
    byFixer,
    recentDomains: docs.slice(0, 8).map((d) => ({
      domain: d.domain,
      fixes: d.fixesCount,
      updatedAt: d.updatedAt,
    })),
  };
}

export async function seedDefaultTelemetry(): Promise<void> {
  await initDb();
  const now = new Date().toISOString();
  const defaultDoc: TelemetryDoc = {
    domain: 'localhost',
    fixesCount: 56,
    aiFixesCount: 3,
    fixerCounts: {
      'missing-alt': 4,
      'unlabeled-controls': 11,
      contrast: 17,
      'focus-and-keyboard': 12,
    },
    updatedAt: now,
  };

  if (mongoDb) {
    await mongoDb
      .collection<TelemetryDoc>('telemetry')
      .updateOne({ domain: 'localhost' }, { $setOnInsert: defaultDoc }, { upsert: true });
    return;
  }

  const store = readLocalStore();
  if (!store.telemetry['localhost']) {
    store.telemetry['localhost'] = defaultDoc;
    writeLocalStore(store);
  }
}
