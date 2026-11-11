import type { OpenRouterConfig } from '../../config.js';

import type { CoachMessage } from './coach.service.js';

type OpenRouterResponse = {
  choices?: Array<{
    finish_reason?: unknown;
    message?: { content?: unknown; refusal?: unknown };
  }>;
};

export type CoachProviderError = 'not_configured' | 'rate_limited' |
  'payment_required' | 'invalid_key' | 'model_unavailable' | 'unavailable' | 'invalid_response';
export type CoachProviderResult = { content: string; error: null } | { content: null; error: CoachProviderError };

export type OpenRouterRequest = Readonly<{
  systemInstruction: string;
  message: string;
  history: readonly CoachMessage[];
}>;

function orderedHistory(history: readonly CoachMessage[], latestMessage: string): CoachMessage[] {
  const ordered: CoachMessage[] = [];
  let hasUser = false;
  const recent = history.at(-1)?.role === 'user' && history.at(-1)?.content.trim() === latestMessage.trim()
    ? history.slice(0, -1) : history;
  for (const item of recent.slice(-16)) {
    if (item.role === 'user') {
      hasUser = true;
      ordered.push(item);
    } else if (hasUser) {
      ordered.push(item);
    }
  }
  return ordered;
}

function providerError(status: number): CoachProviderError {
  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 402) return 'payment_required';
  if (status === 429) return 'rate_limited';
  if (status === 404) return 'model_unavailable';
  if (status >= 500 || status === 408) return 'unavailable';
  return 'invalid_response';
}

export async function generateOpenRouterCoachResponse(
  config: OpenRouterConfig | null,
  input: OpenRouterRequest
): Promise<CoachProviderResult> {
  if (!config) return { content: null, error: 'not_configured' };
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        'content-type': 'application/json',
        'http-referer': 'https://breaksy-1.vercel.app',
        'x-openrouter-title': 'Breaksy Buddy'
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: input.systemInstruction },
          ...orderedHistory(input.history, input.message).map((item) => ({ role: item.role, content: item.content })),
          { role: 'user', content: input.message }
        ],
        max_completion_tokens: 450,
        reasoning: { enabled: false },
        temperature: 0.7,
        stream: false
      }),
      signal: AbortSignal.timeout(config.timeoutMs)
    });

    if (!response.ok) return { content: null, error: providerError(response.status) };
    const payload = await response.json() as OpenRouterResponse;
    const choice = payload.choices?.[0];
    if (choice?.finish_reason !== 'stop' || choice.message?.refusal || typeof choice.message?.content !== 'string') {
      return { content: null, error: 'invalid_response' };
    }
    const content = choice.message.content.trim();
    return content ? { content, error: null } : { content: null, error: 'invalid_response' };
  } catch {
    return { content: null, error: 'unavailable' };
  }
}
