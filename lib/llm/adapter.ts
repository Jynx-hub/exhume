import { FixtureProvider } from './providers/fixture';
import { AnthropicProvider } from './providers/anthropic';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMRequest {
  messages: LLMMessage[];
  maxTokens?: number;
  responseFormat?: 'text' | 'json';
  /** JSON Schema object for structured output. When set, the Anthropic provider
   *  sends output_config.format = { type: 'json_schema', schema: <value> }. */
  jsonSchema?: Record<string, unknown>;
}

export interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
}

export interface LLMProvider {
  call(request: LLMRequest): Promise<LLMResponse>;
}

export class LLMProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'LLMProviderError';
  }
}

export class UnknownProviderError extends Error {
  constructor(provider: string) {
    super(
      `Unknown LLM provider: "${provider}". Supported providers: anthropic, fixture.`,
    );
    this.name = 'UnknownProviderError';
  }
}

export function getProvider(): LLMProvider {
  const name = process.env['LLM_PROVIDER'] ?? 'fixture';

  if (name === 'fixture') {
    return new FixtureProvider();
  }

  if (name === 'anthropic') {
    return new AnthropicProvider();
  }

  throw new UnknownProviderError(name);
}
