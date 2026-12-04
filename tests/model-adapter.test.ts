import { describe, it, expect, afterEach } from 'vitest';
import { getProvider, UnknownProviderError } from '../lib/llm/adapter';

describe('Model Adapter', () => {
  const originalProvider = process.env['LLM_PROVIDER'];

  afterEach(() => {
    if (originalProvider === undefined) {
      delete process.env['LLM_PROVIDER'];
    } else {
      process.env['LLM_PROVIDER'] = originalProvider;
    }
  });

  it('defaults to fixture when LLM_PROVIDER is unset', () => {
    delete process.env['LLM_PROVIDER'];
    const provider = getProvider();
    expect(provider).toBeTruthy();
    expect(provider.constructor.name).toBe('FixtureProvider');
  });

  it('returns fixture provider when LLM_PROVIDER=fixture', () => {
    process.env['LLM_PROVIDER'] = 'fixture';
    const provider = getProvider();
    expect(provider.constructor.name).toBe('FixtureProvider');
  });

  it('throws UnknownProviderError for unrecognised provider', () => {
    process.env['LLM_PROVIDER'] = 'unknown-provider';
    expect(() => getProvider()).toThrow(UnknownProviderError);
  });

  it('fixture provider returns canned responses for known patent', async () => {
    process.env['LLM_PROVIDER'] = 'fixture';
    const provider = getProvider();
    const response = await provider.call({
      messages: [
        { role: 'user', content: 'Autopsy for patentNumber: SAMPLE-0001' },
      ],
    });
    const parsed = JSON.parse(response.content);
    expect(parsed.patentNumber).toBe('SAMPLE-0001');
    expect(parsed.summary).toBeTruthy();
  });

  it('fixture provider returns generic fallback for unknown patent', async () => {
    process.env['LLM_PROVIDER'] = 'fixture';
    const provider = getProvider();
    const response = await provider.call({
      messages: [{ role: 'user', content: 'Autopsy for patentNumber: UNKNOWN' }],
    });
    const parsed = JSON.parse(response.content);
    expect(parsed.patentNumber).toBe('UNKNOWN');
    expect(parsed.prosecutionRecordAvailable).toBe(false);
  });
});
