import { AiProvider } from './ai.service';
import { buildMessagesBody, parseMessagesResponse } from './ai.assist.rules';
import type { AiTurn } from './ai.assist.rules';

const API = 'https://api.anthropic.com/v1/messages';

/**
 * Calls the Anthropic Messages API. Needs ANTHROPIC_API_KEY and AI_MODEL. Prices come from
 * AI_PRICE_INPUT_PER_MTOK and AI_PRICE_OUTPUT_PER_MTOK (micro-dollars per million tokens), so the
 * cost record matches the provider's current price list rather than a figure written in code.
 */
export class AnthropicProvider implements AiProvider {
  constructor(private readonly apiKey: string, private readonly model: string, readonly price: { inputPerMTok: number; outputPerMTok: number }) {}

  async complete(input: { system?: string; messages: AiTurn[]; maxTokens: number }): Promise<{ text: string; model: string; usage: { inputTokens: number; outputTokens: number } }> {
    const body = buildMessagesBody({ model: this.model, system: input.system, messages: input.messages, maxTokens: input.maxTokens });
    if (!body.ok) throw new Error(body.error);
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(body.value),
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`AI provider returned HTTP ${res.status}`);
    const parsed = parseMessagesResponse(await res.json());
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.value;
  }
}

export function priceFromEnv(): { inputPerMTok: number; outputPerMTok: number } {
  const n = (v: string | undefined) => {
    const x = Number(v ?? '0');
    return Number.isFinite(x) && x >= 0 ? x : 0;
  };
  return { inputPerMTok: n(process.env.AI_PRICE_INPUT_PER_MTOK), outputPerMTok: n(process.env.AI_PRICE_OUTPUT_PER_MTOK) };
}
