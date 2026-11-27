import crypto from 'crypto';
import type { ChatMessage } from '@freellmapi/shared/types.js';
import { getDb } from '../db/index.js';
import { resolveUnifiedApiKey } from '../services/unified-api-keys.js';

// Per-client API keys with server-enforced system prompts (#411). A client
// profile authenticates ONLY the /v1 inference surface.

export const CLIENT_PROFILE_KEY_PREFIX = 'sk-cp-';

export async function timingSafeStringEqual(provided: string, expected: string): Promise<boolean> {
  const key = Buffer.alloc(32);
  const a = crypto.createHmac('sha256', key).update(provided).digest();
  const b = crypto.createHmac('sha256', key).update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}
export async function mintClientProfileKey(): Promise<string> {
  return `${CLIENT_PROFILE_KEY_PREFIX}${crypto.randomBytes(24).toString('hex')}`;
}
export async function hashClientProfileKey(key: string): Promise<string> {
  return crypto.createHash('sha256').update(key).digest('hex');
}
export type ResolvedAuth =
  | { kind: 'unified'; userId: string; apiKeyId: string; systemPrompt: null }
  | { kind: 'profile'; userId: string; profileId: number; name: string; systemPrompt: string | null };

interface ProfileRow {
  id: number;
  user_id: string;
  name: string;
  system_prompt: string | null;
  enabled: number | boolean;
}
export async function invalidApiKeyMessage(token: string | undefined): Promise<string> {
  if (token?.trim().toLowerCase().startsWith('fla_')) {
    return 'Invalid API key: this is an EXELYN AI licence key (fla_...). It is not an API key. '
      + 'Use a Unified API key from the Keys page (it starts with "exelyn-").';
  }
  return 'Invalid API key';
}
export async function resolveAuth(token: string | undefined): Promise<ResolvedAuth | null> {
  if (!token) return null;

  // Unified exelyn-... key (multi-tenant)
  if (token.startsWith('exelyn-')) {
    const resolved = await resolveUnifiedApiKey(token);
    if (resolved) {
      return { kind: 'unified', userId: resolved.userId, apiKeyId: resolved.keyId, systemPrompt: null };
    }
    return null;
  }

  // Legacy freellmapi-... keys no longer valid in public multi-tenant mode.
  if (token.startsWith('freellmapi-')) return null;

  if (!token.startsWith(CLIENT_PROFILE_KEY_PREFIX)) return null;
  const row = await getDb().prepare(
    'SELECT id, user_id, name, system_prompt, enabled FROM client_profiles WHERE token_hash = ?',
  ).get<ProfileRow>(hashClientProfileKey(token));
  if (!row || !row.enabled) return null;
  const prompt = row.system_prompt != null && String(row.system_prompt).trim().length > 0
    ? row.system_prompt
    : null;
  return { kind: 'profile', userId: row.user_id, profileId: row.id, name: row.name, systemPrompt: prompt };
}
export async function prependSystemPrompt(messages: ChatMessage[], prompt: string | null | undefined): Promise<ChatMessage[]> {
  if (prompt == null || prompt.trim().length === 0) return messages;
  return [{ role: 'system', content: prompt }, ...messages];
}
