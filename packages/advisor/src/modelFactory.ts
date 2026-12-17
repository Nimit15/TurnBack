import { GoogleModel } from '@strands-agents/sdk/models/google';
import { OpenAIModel } from '@strands-agents/sdk/models/openai';
import type { SelectedAdvisorModel } from './types.js';

const DEFAULT_GOOGLE_MODEL_ID = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL_ID = 'gpt-4o-mini';

export function createAdvisorModelFromEnv(
  env: Record<string, string | undefined> = process.env,
): SelectedAdvisorModel | null {
  const geminiKey = env['GEMINI_API_KEY']?.trim();
  if (geminiKey) {
    const modelId = env['STRANDS_GOOGLE_MODEL_ID']?.trim() || DEFAULT_GOOGLE_MODEL_ID;
    return {
      provider: 'google',
      modelId,
      engineLabel: 'AWS Strands SDK v1.29 + GoogleModel',
      model: new GoogleModel({
        apiKey: geminiKey,
        modelId,
        params: { temperature: 0.2, maxOutputTokens: 450 },
      }),
    };
  }

  const openAiKey = env['OPENAI_API_KEY']?.trim();
  if (openAiKey) {
    const modelId = env['STRANDS_OPENAI_MODEL_ID']?.trim() || DEFAULT_OPENAI_MODEL_ID;
    const baseURL = env['OPENAI_BASE_URL']?.trim() || undefined;
    return {
      provider: 'openai',
      modelId,
      engineLabel: 'AWS Strands SDK v1.29 + OpenAIModel',
      model: new OpenAIModel({
        api: 'chat',
        apiKey: openAiKey,
        modelId,
        temperature: 0.2,
        maxTokens: 450,
        ...(baseURL ? { clientConfig: { baseURL } } : {}),
      }),
    };
  }

  return null;
}
