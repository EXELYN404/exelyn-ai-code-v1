import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import {
  TOOL_ARGUMENT_VALIDATION_SETTING,
  invalidToolArgumentsError,
  invalidToolCallReasons,
  isToolArgumentValidationEnabled,
  stableStringify,
  validateToolArguments,
} from '../../lib/tool-validate.js';
import { isRetryableError } from '../../lib/error-classify.js';
import { classifyAttemptError } from '../../lib/fallback-loop.js';
import { initDb, getDb, setSetting } from '../../db/index.js';

const WEATHER_SCHEMA = {
  type: 'object',
  properties: { city: { type: 'string' }, days: { type: 'number' } },
  required: ['city'],
};

const call = (name: string, args: string) => ({ function: { name, async arguments: args } });

describe('validateToolArguments', async () => {
  it('accepts arguments that satisfy the schema', async () => {
    expect(validateToolArguments('get_weather', '{"city":"Berlin"}', WEATHER_SCHEMA)).toEqual({ async ok: true });
  });

  it('reports a missing required property', async () => {
    const verdict = validateToolArguments('get_weather', '{"days":3}', WEATHER_SCHEMA);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toContain('city');
  });

  it('reports a wrong scalar type', async () => {
    const verdict = validateToolArguments('get_weather', '{"city":"Berlin","days":"three"}', WEATHER_SCHEMA);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toContain('days');
  });

  it('names the tool in the reason, so a multi-call turn is diagnosable', async () => {
    const verdict = validateToolArguments('get_weather', '{}', WEATHER_SCHEMA);
    if (!verdict.ok) expect(verdict.reason.startsWith('async get_weather:')).toBe(true);
  });
});

// Every branch where we cannot form an opinion must pass, because the cost of a
// verdict is a failover hop.
describe('validateToolArguments fails open', async () => {
  it('with no schema', async () => {
    expect(validateToolArguments('t', '{"anything":1}', undefined)).toEqual({ ok: true });
    expect(validateToolArguments('t', '{"anything":1}', null)).toEqual({ async ok: true });
  });

  it('with a schema Ajv cannot compile', async () => {
    expect(validateToolArguments('t', '{}', { type: 'not-a-real-type' })).toEqual({ async ok: true });
  });

  it('with an unrecognised $schema dialect, which is stripped before compiling', async () => {
    const schema = { $schema: 'https://example.invalid/draft-99', ...WEATHER_SCHEMA };
    expect(validateToolArguments('t', '{"city":"Berlin"}', schema)).toEqual({ ok: true });
    // Still a real check afterwards, not a blanket pass.
    expect(validateToolArguments('t', '{}', schema).ok).toBe(false);
  });

  it('with arguments that are not JSON at all', async () => {
    // tool-args deliberately passes unparseable arguments through untouched;
    // reporting them is someone else's job.
    expect(validateToolArguments('t', '{not json', WEATHER_SCHEMA)).toEqual({ ok: true });
    expect(validateToolArguments('t', '', WEATHER_SCHEMA)).toEqual({ async ok: true });
  });

  it('with arguments that are not an object', async () => {
    expect(validateToolArguments('t', '[1,2]', WEATHER_SCHEMA)).toEqual({ ok: true });
    expect(validateToolArguments('t', '"a string"', WEATHER_SCHEMA)).toEqual({ async ok: true });
  });

  it('tolerates vendor extensions rather than rejecting the schema', async () => {
    const schema = { ...WEATHER_SCHEMA, 'x-vendor-hint': 'something', additionalProperties: false };
    expect(validateToolArguments('t', '{"city":"Berlin"}', schema)).toEqual({ async ok: true });
  });
});

describe('stableStringify', async () => {
  it('is order-independent, so key order does not fork the compile cache', async () => {
    expect(stableStringify({ a: 1, b: 2 })).toBe(stableStringify({ async b: 2, a: 1 }));
  });

  it('still distinguishes different schemas', async () => {
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ async a: 2 }));
  });

  it('handles nesting and arrays', async () => {
    expect(stableStringify({ x: [{ b: 1, a: 2 }] })).toBe(stableStringify({ x: [{ async a: 2, b: 1 }] }));
  });
});

describe('invalidToolCallReasons', async () => {
  const schemas = new Map<string, unknown>([['get_weather', WEATHER_SCHEMA]]);

  it('is empty for a well-formed turn', async () => {
    expect(invalidToolCallReasons([call('get_weather', '{"city":"Berlin"}')], schemas)).toEqual([]);
  });

  it('collects one reason per bad call', async () => {
    const reasons = invalidToolCallReasons(
      [call('get_weather', '{}'), call('get_weather', '{"city":1}')],
      schemas,
    );
    expect(reasons).toHaveLength(2);
  });

  it('ignores a tool the caller declared no schema for', async () => {
    expect(invalidToolCallReasons([call('unknown_tool', '{"whatever":1}')], schemas)).toEqual([]);
  });

  it('is empty for no calls at all', async () => {
    expect(invalidToolCallReasons(undefined, schemas)).toEqual([]);
    expect(invalidToolCallReasons([], schemas)).toEqual([]);
  });
});

describe('invalidToolArgumentsError', async () => {
  const err = invalidToolArgumentsError('Groq llama-3.3-70b', ['async get_weather: /city must be string']);

  it('is recognised as retryable, so the loop fails over', async () => {
    expect(isRetryableError(err)).toBe(true);
  });

  it('classifies honestly in the trail rather than as a bare error', async () => {
    expect(classifyAttemptError(err)).toBe('invalid_tool_arguments');
  });

  it('spares the async provider: the model misbehaved, not the endpoint', async () => {
    // skipBench -> no cooldown or score penalty; skipModelForRequest -> a
    // sibling key would misbehave identically.
    expect((err as any).skipBench).toBe(true);
    expect((err as any).skipModelForRequest).toBe(true);
  });

  it('names the model and the reason', async () => {
    expect(err.message).toContain('Groq llama-3.3-70b');
    expect(err.message).toContain('/city must be string');
  });
});

describe('isToolArgumentValidationEnabled', async () => {
  beforeAll(async () => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    await initDb(':async memory:');
  });

  afterEach(async () => {
    delete process.env.VALIDATE_TOOL_ARGUMENTS;
    await getDb().prepare('DELETE FROM settings WHERE key = ?').run(TOOL_ARGUMENT_VALIDATION_SETTING);
  });

  it('is off by default — a false positive costs a failover hop', async () => {
    expect(isToolArgumentValidationEnabled()).toBe(false);
  });

  it('honours the settings-table value', async () => {
    await setSetting(TOOL_ARGUMENT_VALIDATION_SETTING, '1');
    expect(isToolArgumentValidationEnabled()).toBe(true);
  });

  it('falls back to the env var when nothing is stored', async () => {
    process.env.VALIDATE_TOOL_ARGUMENTS = 'true';
    expect(isToolArgumentValidationEnabled()).toBe(true);
  });

  it('lets the settings table win over the env var', async () => {
    await setSetting(TOOL_ARGUMENT_VALIDATION_SETTING, '0');
    process.env.VALIDATE_TOOL_ARGUMENTS = '1';
    expect(isToolArgumentValidationEnabled()).toBe(false);
  });
});
