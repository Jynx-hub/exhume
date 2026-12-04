import Anthropic from '@anthropic-ai/sdk';
import type { LLMProvider, LLMRequest, LLMResponse } from '../adapter';
import { LLMProviderError } from '../adapter';

export class AnthropicProvider implements LLMProvider {
  private readonly client: Anthropic;

  constructor() {
    // Anthropic() reads ANTHROPIC_API_KEY automatically.
    // Key presence is validated at construction time; we never log it.
    this.client = new Anthropic();
  }

  private getModel(): string {
    return process.env['ANTHROPIC_MODEL'] ?? 'claude-opus-5-5';
  }

  async call(request: LLMRequest): Promise<LLMResponse> {
    const model = this.getModel();

    const systemMessages = request.messages.filter((m) => m.role === 'system');
    const conversationMessages = request.messages.filter(
      (m) => m.role !== 'system',
    );

    const systemPrompt =
      systemMessages.length > 0
        ? systemMessages.map((m) => m.content).join('\n\n')
        : undefined;

    const outputConfig: Anthropic.Beta.BetaOutputConfig = {
      effort: 'high',
    };

    if (request.jsonSchema) {
      outputConfig.format = {
        type: 'json_schema',
        schema: request.jsonSchema,
      };
    }

    try {
      const response = await this.client.beta.messages.create({
        model,
        max_tokens: request.maxTokens ?? 16000,
        system: systemPrompt,
        messages: conversationMessages.map((msg) => ({
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
        })),
        output_config: outputConfig,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });

      if (response.stop_reason === 'refusal') {
        throw new LLMProviderError('Anthropic refused the request (refusal).', 400);
      }

      const content =
        response.content
          .filter((block) => block.type === 'text')
          .map((block) => (block as Anthropic.Beta.BetaTextBlock).text)
          .join('') ?? '';

      return {
        content,
        usage: {
          promptTokens: response.usage.input_tokens,
          completionTokens: response.usage.output_tokens,
        },
      };
    } catch (err) {
      if (err instanceof LLMProviderError) throw err;
      if (err instanceof Anthropic.APIError) {
        throw new LLMProviderError(
          `Anthropic API error: ${err.message}`,
          err.status,
        );
      }
      throw err;
    }
  }
}
