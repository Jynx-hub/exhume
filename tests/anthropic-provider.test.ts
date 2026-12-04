import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LLMProviderError } from '../lib/llm/adapter';

// vi.mock is hoisted to the top of the file. The factory must be self-contained.
// We define APIError inside the factory and return a class-based Anthropic mock.
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = 'APIError';
      this.status = status;
    }
  }

  // We can't close over mockCreate here (hoisting), but the factory runs once
  // and creates a stable reference. We work around it by assigning to a
  // shared variable on a module-global object that the test body also holds.
  const state = { create: vi.fn() };
  // Export state so tests can read the reference after import.
  (globalThis as unknown as Record<string, unknown>)['__anthropicMockState__'] = state;

  class Anthropic {
    beta = {
      messages: {
        create: state.create,
      },
    };
    static APIError = APIError;
  }

  return { default: Anthropic };
});

// Convenience alias that tests use to configure return values.
function getCreate(): ReturnType<typeof vi.fn> {
  const state = (globalThis as unknown as Record<string, unknown>)[
    '__anthropicMockState__'
  ] as { create: ReturnType<typeof vi.fn> };
  return state.create;
}

// Import after mock is registered.
const { AnthropicProvider } = await import('../lib/llm/providers/anthropic');
const AnthropicModule = await import('@anthropic-ai/sdk');
const MockAPIError = (
  AnthropicModule.default as unknown as { APIError: new (msg: string, status: number) => Error & { status: number } }
).APIError;

function makeSuccessResponse(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: '{"ok":true}' }],
    usage: { input_tokens: 10, output_tokens: 20 },
    ...overrides,
  };
}

describe('AnthropicProvider', () => {
  const originalKey = process.env['ANTHROPIC_API_KEY'];
  const originalModel = process.env['ANTHROPIC_MODEL'];

  beforeEach(() => {
    process.env['ANTHROPIC_API_KEY'] = 'test-key';
    delete process.env['ANTHROPIC_MODEL'];
    getCreate().mockReset();
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env['ANTHROPIC_API_KEY'];
    else process.env['ANTHROPIC_API_KEY'] = originalKey;
    if (originalModel === undefined) delete process.env['ANTHROPIC_MODEL'];
    else process.env['ANTHROPIC_MODEL'] = originalModel;
  });

  it('request body has no temperature, top_p, or top_k', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hello' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
    expect(body).not.toHaveProperty('top_k');
  });

  it('uses default model claude-opus-5-5 when ANTHROPIC_MODEL is unset', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body['model']).toBe('claude-opus-5-5');
  });

  it('uses ANTHROPIC_MODEL override when set', async () => {
    process.env['ANTHROPIC_MODEL'] = 'claude-haiku-custom';
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body['model']).toBe('claude-haiku-custom');
  });

  it('sends output_config with effort high', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    const oc = body['output_config'] as Record<string, unknown>;
    expect(oc['effort']).toBe('high');
  });

  it('includes output_config.format with json_schema when jsonSchema is set', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    const schema: Record<string, unknown> = { type: 'object', properties: {} };
    await provider.call({
      messages: [{ role: 'user', content: 'hi' }],
      jsonSchema: schema,
    });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    const oc = body['output_config'] as Record<string, unknown>;
    expect(oc['format']).toMatchObject({ type: 'json_schema', schema });
  });

  it('does not send output_config.format when jsonSchema is absent', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    const oc = body['output_config'] as Record<string, unknown>;
    expect(oc).not.toHaveProperty('format');
  });

  it('sends max_tokens 16000 by default', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body['max_tokens']).toBe(16000);
  });

  it('sends beta header and default fallbacks', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse());
    const provider = new AnthropicProvider();
    await provider.call({ messages: [{ role: 'user', content: 'hi' }] });
    const body = getCreate().mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body['betas']).toContain('server-side-fallback-2026-07-01');
    expect(body['fallbacks']).toBe('default');
  });

  it('throws LLMProviderError when stop_reason is refusal', async () => {
    getCreate().mockResolvedValue(makeSuccessResponse({ stop_reason: 'refusal' }));
    const provider = new AnthropicProvider();
    await expect(
      provider.call({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toThrow(LLMProviderError);
  });

  it('maps APIError to LLMProviderError with status', async () => {
    const apiErr = new MockAPIError('overloaded', 529);
    getCreate().mockRejectedValue(apiErr);
    const provider = new AnthropicProvider();
    const err = await provider
      .call({ messages: [{ role: 'user', content: 'hi' }] })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LLMProviderError);
    expect((err as LLMProviderError).status).toBe(529);
  });

  it('reads only text content blocks', async () => {
    getCreate().mockResolvedValue({
      stop_reason: 'end_turn',
      content: [
        { type: 'thinking', thinking: 'internal thoughts' },
        { type: 'text', text: 'actual output' },
      ],
      usage: { input_tokens: 5, output_tokens: 5 },
    });
    const provider = new AnthropicProvider();
    const result = await provider.call({
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(result.content).toBe('actual output');
  });
});
