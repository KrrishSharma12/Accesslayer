import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH || './data/accesslayer.db';
  return path.isAbsolute(configured) ? configured : path.resolve(serverRoot, configured);
}

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scans (
      scan_id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      score INTEGER NOT NULL,
      projected_score INTEGER NOT NULL,
      total_issues INTEGER NOT NULL,
      critical_count INTEGER NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telemetry (
      domain TEXT PRIMARY KEY,
      fixes_count INTEGER NOT NULL DEFAULT 0,
      ai_fixes_count INTEGER NOT NULL DEFAULT 0,
      fixer_counts_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

export function getAiCache<T>(cacheKey: string): T | null {
  const db = getDb();
  const row = db
    .prepare('SELECT response_json FROM ai_cache WHERE cache_key = ?')
    .get(cacheKey) as { response_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.response_json) as T;
  } catch {
    return null;
  }
}

export function setAiCache(cacheKey: string, kind: string, value: unknown): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO ai_cache (cache_key, kind, response_json, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET
       response_json = excluded.response_json,
       created_at = excluded.created_at`,
  ).run(cacheKey, kind, JSON.stringify(value), new Date().toISOString());
}
