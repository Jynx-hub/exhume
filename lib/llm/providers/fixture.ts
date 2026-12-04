import * as path from 'path';
import * as fs from 'fs';
import type {
  LLMProvider,
  LLMRequest,
  LLMResponse,
} from '../adapter';

interface FixtureResponses {
  [key: string]: unknown;
}

export class FixtureProvider implements LLMProvider {
  private responses: FixtureResponses;

  constructor() {
    const fixturePath = path.resolve(
      process.cwd(),
      'tests/fixtures/llm-responses.json',
    );
    const raw = fs.readFileSync(fixturePath, 'utf-8');
    this.responses = JSON.parse(raw) as FixtureResponses;
  }

  async call(request: LLMRequest): Promise<LLMResponse> {
    const patentNumber = this.extractPatentNumber(request);
    const key = patentNumber ? `autopsy-${patentNumber}` : null;

    let content: string;
    if (key && this.responses[key]) {
      content = JSON.stringify(this.responses[key]);
    } else {
      content = JSON.stringify(this.responses['_generic_fallback']);
    }

    return {
      content,
      usage: {
        promptTokens: 100,
        completionTokens: 500,
      },
    };
  }

  private extractPatentNumber(request: LLMRequest): string | null {
    for (const msg of request.messages) {
      const match = msg.content.match(/patentNumber["']?\s*:\s*["']?([A-Z0-9-]+)/i);
      if (match) return match[1];
    }
    return null;
  }
}
