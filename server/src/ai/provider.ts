/** AI provider abstraction. AI_PROVIDER=openai or AI_PROVIDER=anthropic picks one explicitly;
 *  otherwise Anthropic is used when ANTHROPIC_API_KEY is set, then OpenAI when OPENAI_API_KEY is set,
 *  and otherwise a deterministic fallback so the app works without a key. */

export interface AIProvider {
  readonly name: string;
  complete(system: string, user: string, maxTokens?: number): Promise<string>;
}

class AnthropicProvider implements AIProvider {
  readonly name = 'anthropic';
  constructor(private apiKey: string, private model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5') {}

  async complete(system: string, user: string, maxTokens = 2048): Promise<string> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: user }],
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Anthropic API error ${res.status}: ${body.slice(0, 300)}`);
    }
    const data: any = await res.json();
    return (data.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n');
  }
}

class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
  constructor(private apiKey: string, private model = process.env.OPENAI_MODEL || '') {
    if (!this.model) throw new Error('Set OPENAI_MODEL to the OpenAI model to use.');
  }

  async complete(system: string, user: string, maxTokens = 2048): Promise<string> {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_completion_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`OpenAI API error ${res.status}: ${body.slice(0, 300)}`);
    }
    const data: any = await res.json();
    return data.choices?.[0]?.message?.content ?? '';
  }
}

class FallbackProvider implements AIProvider {
  readonly name = 'fallback';
  async complete(_system: string, _user: string): Promise<string> {
    return '';
  }
}

/** OpenAI needs both a key and a model name; with either missing it is treated as not configured,
 *  so the app uses the deterministic fallback instead of failing at request time. */
function chosenProvider(): 'anthropic' | 'openai' | null {
  const pick = (process.env.AI_PROVIDER || '').toLowerCase();
  const openaiReady = !!(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL);
  if (pick === 'openai') return openaiReady ? 'openai' : null;
  if (pick === 'anthropic') return process.env.ANTHROPIC_API_KEY ? 'anthropic' : null;
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (openaiReady) return 'openai';
  return null;
}

export function getProvider(): AIProvider {
  const which = chosenProvider();
  if (which === 'anthropic') return new AnthropicProvider(process.env.ANTHROPIC_API_KEY!);
  if (which === 'openai') return new OpenAIProvider(process.env.OPENAI_API_KEY!);
  return new FallbackProvider();
}

export function aiAvailable(): boolean {
  return chosenProvider() !== null;
}
