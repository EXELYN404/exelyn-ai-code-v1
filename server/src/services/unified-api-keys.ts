import crypto from 'crypto';
import { getDb } from '../db/index.js';

export interface UnifiedApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}
export async function hashUnifiedKey(key: string): Promise<string> {
  return crypto.createHash('sha256').update(key).digest('hex');
}
export async function mintUnifiedKey(): Promise<string> {
  return `exelyn-${crypto.randomBytes(24).toString('hex')}`;
}
export async function createUnifiedApiKey(userId: string, name = 'Default'): Promise<{ id: string; key: string; name: string; keyPrefix: string }> {
  const db = getDb();
  const key = mintUnifiedKey();
  const keyHash = hashUnifiedKey(key);
  const keyPrefix = `${key.slice(0, 12)}...`;
  const id = crypto.randomUUID();
  await db.prepare(`
    INSERT INTO unified_api_keys (id, user_id, name, key_hash, key_prefix)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, userId, name, keyHash, keyPrefix);
  return { id, key, name, keyPrefix };
}
export async function listUnifiedApiKeys(userId: string): Promise<UnifiedApiKeyRow[]> {
  return getDb().prepare(`
    SELECT id, user_id, name, key_prefix, created_at, last_used_at, revoked_at
    FROM unified_api_keys
    WHERE user_id = ? AND revoked_at IS NULL
    ORDER BY created_at DESC
  `).all<UnifiedApiKeyRow>(userId);
}
export async function revokeUnifiedApiKey(userId: string, id: string): Promise<boolean> {
  const result = await getDb().prepare(`
    UPDATE unified_api_keys SET revoked_at = NOW()
    WHERE id = ? AND user_id = ? AND revoked_at IS NULL
  `).run(id, userId);
  return (result.changes ?? 0) > 0;
}
export async function resolveUnifiedApiKey(token: string): Promise<{ userId: string; keyId: string } | null> {
  const row = await getDb().prepare(`
    SELECT id, user_id
    FROM unified_api_keys
    WHERE key_hash = ? AND revoked_at IS NULL
    LIMIT 1
  `).get<{ id: string; user_id: string }>(hashUnifiedKey(token));
  if (!row) return null;
  // best-effort last_used_at
  void getDb().prepare(`UPDATE unified_api_keys SET last_used_at = NOW() WHERE id = ?`).run(row.id).catch(async () => {});
  return { userId: row.user_id, keyId: row.id };
}
