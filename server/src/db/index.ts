import crypto from 'crypto';
import { Pool, type PoolClient } from 'pg';
import { initEncryptionKey, isEncryptionKeyInitialized, probeStoredSecrets } from '../lib/crypto.js';
import type { Db, DbFactory, DbStatement } from './types.js';

export type { Db, DbFactory, DbStatement } from './types.js';

let db: Db;
let pool: Pool | null = null;
let keyStoreDecryptable: boolean | null = null;
const settingsCache = new Map<string, string>();

export function getDb(): Db {
  if (!db) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return db;
}
export function getPool(): Pool {
  if (!pool) throw new Error('Database pool not initialized. Call initDb() first.');
  return pool;
}
export function getDefaultDbPath(): string {
  return process.env.DATABASE_URL?.trim() || '';
}
function convertPlaceholders(sql: string): string {
  // Convert SQLite ? placeholders to Postgres $n, ignoring ? inside quotes.
  let i = 0;
  let out = '';
  let inSingle = false;
  let inDouble = false;
  let inDollar: string | null = null;
  for (let idx = 0; idx < sql.length; idx++) {
    const ch = sql[idx];
    const next = sql[idx + 1];
    if (inDollar) {
      out += ch;
      if (ch === '$') {
        const tag = sql.slice(idx).match(/^\$[A-Za-z_0-9]*\$/)?.[0];
        if (tag === inDollar) { inDollar = null; out += sql.slice(idx + 1, idx + tag.length); idx += tag.length - 1; }
      }
      continue;
    }
    if (!inSingle && !inDouble && ch === '$') {
      const tag = sql.slice(idx).match(/^\$[A-Za-z_0-9]*\$/)?.[0];
      if (tag) { inDollar = tag; out += tag; idx += tag.length - 1; continue; }
    }
    if (ch === "'" && !inDouble) {
      out += ch;
      if (inSingle && next === "'") { out += next; idx++; }
      else inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) { inDouble = !inDouble; out += ch; continue; }
    if (ch === '?' && !inSingle && !inDouble) { i += 1; out += `$${i}`; continue; }
    out += ch;
  }
  return out;
}
function normalizeSql(sql: string): string {
  let s = sql;
  // SQLite -> Postgres common idioms
  s = s.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO');
  s = s.replace(/\bdatetime\(\s*'now'\s*\)/gi, 'NOW()');
  s = s.replace(/\bdate\(\s*'now'\s*\)/gi, 'CURRENT_DATE');
  // INSERT OR REPLACE is not directly equivalent; keep as-is marker for manual review where used.
  s = convertPlaceholders(s);
  return s;
}
function hasInsertOrIgnore(original: string): boolean {
  return /\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(original);
}
function hasInsertOrReplace(original: string): boolean {
  return /\bINSERT\s+OR\s+REPLACE\s+INTO\b/i.test(original);
}
function makeStatement(sql: string, executor: Pick<Pool, 'query'> | PoolClient): DbStatement {
  const original = sql;
  const converted = normalizeSql(sql);
  return {
    async get<T = unknown>(...params: unknown[]): Promise<T | undefined> {
      let q = converted;
      if (hasInsertOrIgnore(original) && !/ON CONFLICT/i.test(q)) q += ' ON CONFLICT DO NOTHING';
      if (hasInsertOrReplace(original)) {
        // Best-effort: caller should handle explicitly; fallback to plain insert.
        q = q.replace(/\bINSERT\s+OR\s+REPLACE\s+INTO\b/i, 'INSERT INTO');
      }
const res = await executor.query(q, params);
      return (res.rows[0] as T | undefined);
    },
    async all<T = unknown>(...params: unknown[]): Promise<T[]> {
      let q = converted;
      if (hasInsertOrIgnore(original) && !/ON CONFLICT/i.test(q)) q += ' ON CONFLICT DO NOTHING';
      if (hasInsertOrReplace(original)) {
        q = q.replace(/\bINSERT\s+OR\s+REPLACE\s+INTO\b/i, 'INSERT INTO');
      }
const res = await executor.query(q, params);
      return res.rows as T[];
    },
    async run(...params: unknown[]): Promise<{ lastInsertRowid?: number | bigint; changes: number }> {
      let q = converted;
      const isInsert = /^\s*INSERT\b/i.test(original);
      const hasReturning = /\bRETURNING\b/i.test(q);
      if (hasInsertOrIgnore(original) && !/ON CONFLICT/i.test(q)) q += ' ON CONFLICT DO NOTHING';
      if (hasInsertOrReplace(original)) {
        q = q.replace(/\bINSERT\s+OR\s+REPLACE\s+INTO\b/i, 'INSERT INTO');
      }
      if (isInsert && !hasReturning) q += ' RETURNING id';
      const res = await executor.query(q, params);
      const id = res.rows[0]?.id;
      return { lastInsertRowid: id, changes: res.rowCount ?? 0 };
    },
  };
}
function wrapExecutor(executor: Pick<Pool, 'query'> | PoolClient): Db {
  const dbObj: Db = {
    prepare(sql: string) { return makeStatement(sql, executor); },
    async exec(sql: string) {
      const statements = sql
        .split(/;\s*\n/)
        .map(s => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await executor.query(normalizeSql(stmt));
      }
    },
    transaction<F extends (...args: any[]) => any>(fn: F) {
      return (async (...args: Parameters<F>) => {
        const client = ('connect' in executor) ? await (executor as unknown as Pool).connect() : null;
        const cx = client ?? (executor as PoolClient);
        const txDb = wrapExecutor(cx);
        try {
          await cx.query('BEGIN');
          const result = await fn.call(txDb, ...args);
          await cx.query('COMMIT');
          return result;
        } catch (err) {
          try { await cx.query('ROLLBACK'); } catch {}
          throw err;
        } finally {
          client?.release();
        }
      }) as (...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>;
    },
    pragma(_source: string) { return []; },
    async query<T = unknown>(sql: string, params: unknown[] = []) {
      const res = await executor.query(normalizeSql(sql), params);
      return res.rows as T[];
    },
    async queryOne<T = unknown>(sql: string, params: unknown[] = []) {
      const res = await executor.query(normalizeSql(sql), params);
      return res.rows[0] as T | undefined;
    },
    async close() {
      if ('end' in executor) await (executor as unknown as Pool).end();
    },
  };
  return dbObj;
}
export async function connectDb(
  dbPath?: string,
  opts?: { ensureDir?: boolean; factory?: DbFactory },
): Promise<Db> {
  const connectionString = (dbPath ?? process.env.DATABASE_URL ?? '').trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for Postgres/Supabase connection.');
  }
  if (opts?.factory) {
    db = await opts.factory(connectionString);
    return db;
  }
  pool = new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
    max: Number(process.env.PG_POOL_MAX ?? 10),
  });
  pool.on('error', (err) => console.error('[db] pool error', err.message));
  db = wrapExecutor(pool);
  console.log('[db] connected to postgres');
  return db;
}
export async function initDb(
  dbPath?: string,
  opts?: { ensureDir?: boolean; factory?: DbFactory },
): Promise<Db> {
  const database = await connectDb(dbPath, opts);
  // Ensure basic settings table exists for crypto bootstrap; full schema should be
  // managed by Supabase migrations.
  await database.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  try {
    const rows = await database.query<{ key: string; value: string }>('SELECT key, value FROM settings');
    settingsCache.clear();
    for (const r of rows) settingsCache.set(r.key, r.value);
  } catch { /* ignore during bootstrap */ }

  try {
    if (!isEncryptionKeyInitialized()) initEncryptionKey(database as any);
  } catch (err: any) {
    console.warn('[db] encryption key init warning:', err?.message ?? err);
  }

  try {
    keyStoreDecryptable = await Promise.resolve(probeStoredSecrets(database as any));
  } catch {
    keyStoreDecryptable = null;
  }
  if (keyStoreDecryptable === false) {
    console.error('[crypto] ENCRYPTION_KEY cannot decrypt stored provider keys. Restore the correct key.');
  }

  return database;
}
export function isKeyStoreDecryptable(): boolean | null {
  return keyStoreDecryptable;
}
export async function getUnifiedApiKey(): Promise<string | null> {
  const row = await getDb().prepare("SELECT value FROM settings WHERE key = 'unified_api_key'").get<{ value: string }>();
  return row?.value ?? null;
}
export async function regenerateUnifiedKey(): Promise<string> {
  const key = `exelyn-${crypto.randomBytes(24).toString('hex')}`;
  settingsCache.set('unified_api_key', key);
  await getDb().prepare("UPDATE settings SET value = ? WHERE key = 'unified_api_key'").run(key);
  return key;
}
export function getSetting(key: string): string | undefined {
  return settingsCache.get(key);
}
export async function getSettingAsync(key: string): Promise<string | undefined> {
  const row = await getDb().prepare('SELECT value FROM settings WHERE key = ?').get<{ value: string }>(key);
  if (row?.value !== undefined) settingsCache.set(key, row.value);
  return row?.value;
}
export async function setSetting(key: string, value: string): Promise<void> {
  settingsCache.set(key, value);
  await getDb().prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}
