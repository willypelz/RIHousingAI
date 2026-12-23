import { describe, it, expect, afterEach } from 'vitest';
import { getProvider, aiAvailable } from '../src/ai/provider.js';

const KEYS = ['AI_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENAI_MODEL'];
const saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
function env(vars: Record<string, string>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
}
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe('AI provider selection', () => {
  it('uses the fallback with no keys', () => {
    env({});
    expect(aiAvailable()).toBe(false);
    expect(getProvider().name).toBe('fallback');
  });
  it('uses Anthropic when only its key is set', () => {
    env({ ANTHROPIC_API_KEY: 'k' });
    expect(getProvider().name).toBe('anthropic');
  });
  it('uses OpenAI when its key and model are set', () => {
    env({ OPENAI_API_KEY: 'k', OPENAI_MODEL: 'm' });
    expect(getProvider().name).toBe('openai');
  });
  it('honours AI_PROVIDER when both providers are configured', () => {
    env({ AI_PROVIDER: 'openai', ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'k', OPENAI_MODEL: 'm' });
    expect(getProvider().name).toBe('openai');
  });
  it('falls back instead of failing when OpenAI is chosen without a model', () => {
    env({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'k' });
    expect(aiAvailable()).toBe(false);
    expect(() => getProvider()).not.toThrow();
    expect(getProvider().name).toBe('fallback');
  });
  it('does not pick OpenAI automatically without a model', () => {
    env({ OPENAI_API_KEY: 'k' });
    expect(getProvider().name).toBe('fallback');
  });
});
