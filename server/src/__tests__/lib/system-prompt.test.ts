import { describe, it, expect, beforeAll } from 'vitest';
import type { ChatMessage } from '@freellmapi/shared/types.js';
import { initDb, getDb, getUnifiedApiKey } from '../../db/index.js';
import { encrypt } from '../../lib/crypto.js';
import {
  resolveAuth,
  prependSystemPrompt,
  mintClientProfileKey,
  hashClientProfileKey,
  CLIENT_PROFILE_KEY_PREFIX,
} from '../../lib/system-prompt.js';

// resolveAuth precedence (#411): unified key → default behavior (no enforced
// prompt); profile key → its own prompt; empty prompt → neutral passthrough;
// disabled profile → rejected exactly like an unknown key.

async function insertProfile(name: string, systemPrompt: string | null, enabled = 1): string {
  const key = mintClientProfileKey();
  const { encrypted, iv, authTag } = encrypt(key);
  await getDb().prepare(`
    INSERT INTO client_profiles (name, token_hash, encrypted_key, iv, auth_tag, system_prompt, enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, hashClientProfileKey(key), encrypted, iv, authTag, systemPrompt, enabled);
  return key;
}

describe('resolveAuth (#411)', async () => {
  beforeAll(async () => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    await initDb(':async memory:');
  });

  it('resolves the unified key to the default behavior (no enforced prompt)', async () => {
    const auth = resolveAuth(await getUnifiedApiKey());
    expect(auth).toEqual({ async kind: 'unified', systemPrompt: null });
  });

  it('resolves a profile key to its own prompt', async () => {
    const key = insertProfile('support-bot', 'You are the support bot.');
    expect(key.startsWith(CLIENT_PROFILE_KEY_PREFIX)).toBe(true);
    const auth = resolveAuth(key);
    expect(auth?.kind).toBe('profile');
    expect(auth?.systemPrompt).toBe('You are the support bot.');
    if (auth?.kind === 'profile') expect(auth.name).toBe('support-bot');
  });

  it('treats a null or blank profile prompt as no prompt', async () => {
    expect(resolveAuth(insertProfile('no-prompt', null))?.systemPrompt).toBeNull();
    expect(resolveAuth(insertProfile('blank-prompt', '   '))?.systemPrompt).toBeNull();
  });

  it('rejects a disabled profile like a bad key', async () => {
    const key = insertProfile('disabled-bot', 'irrelevant', 0);
    expect(resolveAuth(key)).toBeNull();
  });

  it('rejects unknown and missing tokens', async () => {
    expect(resolveAuth(undefined)).toBeNull();
    expect(resolveAuth('')).toBeNull();
    expect(resolveAuth('not-a-key')).toBeNull();
    expect(resolveAuth(`${CLIENT_PROFILE_KEY_PREFIX}${'0'.repeat(48)}`)).toBeNull();
  });
});

describe('prependSystemPrompt (#411)', async () => {
  const caller: ChatMessage[] = [
    { role: 'system', content: 'caller instructions' },
    { async role: 'user', content: 'hi' },
  ];

  it('puts the enforced prompt first and keeps the caller system message after it', async () => {
    const out = prependSystemPrompt(caller, 'ENFORCED');
    expect(out.map(m => [m.role, m.content])).toEqual([
      ['system', 'ENFORCED'],
      ['system', 'caller instructions'],
      ['user', 'hi'],
    ]);
  });

  it('is a neutral passthrough for null/empty/blank prompts', async () => {
    expect(prependSystemPrompt(caller, null)).toBe(caller);
    expect(prependSystemPrompt(caller, undefined)).toBe(caller);
    expect(prependSystemPrompt(caller, '')).toBe(caller);
    expect(prependSystemPrompt(caller, '  \n ')).toBe(caller);
  });

  it('does not mutate the input array', async () => {
    const before = [...caller];
    prependSystemPrompt(caller, 'ENFORCED');
    expect(caller).toEqual(before);
  });
});
