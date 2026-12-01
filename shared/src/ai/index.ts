import { GeminiAIProvider } from './gemini.js';
import { HeuristicFallbackProvider } from './heuristicFallback.js';
import type { AIProvider } from './provider.js';

export * from './provider.js';
export * from './gemini.js';
export * from './heuristicFallback.js';

export function createAIProviderFromEnv(
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {},
): AIProvider {
  const providerName = (env.AI_PROVIDER || 'gemini').toLowerCase();
  if (providerName === 'heuristic' || providerName === 'offline') {
    return new HeuristicFallbackProvider();
  }
  return new GeminiAIProvider({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL || 'gemini-2.5-flash',
  });
}
