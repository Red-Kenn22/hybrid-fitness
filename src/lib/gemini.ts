import { pickModel } from '../engines/aiParse';

/**
 * Bring-your-own-key Gemini client. The key is kept only in this browser's localStorage
 * (never in Firestore) and requests go straight from the phone to Google — no server.
 */

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const STORAGE_KEY = 'hybrid:gemini';

export interface GeminiConfig {
  key: string;
  model: string;
}

export function getGeminiConfig(): GeminiConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as GeminiConfig | null;
    return c?.key && c.model ? c : null;
  } catch {
    return null;
  }
}

export function setGeminiConfig(c: GeminiConfig | null): void {
  try {
    if (c) localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage blocked — the key just won't persist */
  }
  window.dispatchEvent(new Event('hybrid:gemini'));
}

export class GeminiError extends Error {}

const REQUEST_TIMEOUT_MS = 45_000;

async function request<T>(path: string, key: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new GeminiError('The AI took too long to respond. Try again.');
    }
    throw new GeminiError(navigator.onLine ? 'Couldn’t reach Google’s AI service. Try again in a moment.' : 'You’re offline. AI features need a connection.');
  } finally {
    globalThis.clearTimeout(timer);
  }
  if (res.ok) return (await res.json()) as T;
  let msg = '';
  try {
    msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? '';
  } catch {
    /* no body */
  }
  if (res.status === 400 && /api key/i.test(msg)) throw new GeminiError('That API key isn’t valid. Check it in Settings.');
  if (res.status === 403) throw new GeminiError('This key isn’t allowed to use the Gemini API. Check it in Google AI Studio.');
  if (res.status === 404) throw new GeminiError('The AI model isn’t available for this key. Re-test your key in Settings to pick another.');
  if (res.status === 429) throw new GeminiError('You’ve hit the free usage limit for now. Try again in a few minutes.');
  throw new GeminiError(msg ? `AI request failed: ${msg}` : `AI request failed (${res.status}).`);
}

/** Check a key and choose the best available Flash model for it. */
export async function testKey(key: string): Promise<{ model: string; models: string[] }> {
  const data = await request<{ models?: { name: string; supportedGenerationMethods?: string[] }[] }>('models?pageSize=200', key);
  const models = (data.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  const model = pickModel(models);
  if (!model) throw new GeminiError('No suitable Gemini model is available for this key.');
  return { model, models: models.filter((m) => m.startsWith('gemini')) };
}

export interface GenerateOptions {
  prompt: string;
  images?: { data: string; mimeType: string }[];
  /** Ask for a JSON reply (not combinable with tools on every model). */
  json?: boolean;
  /** Let the model fetch the URLs mentioned in the prompt. */
  urlContext?: boolean;
}

export async function generate(opts: GenerateOptions): Promise<string> {
  const cfg = getGeminiConfig();
  if (!cfg) throw new GeminiError('Add your free Gemini API key in Settings to use AI features.');
  const parts: unknown[] = [{ text: opts.prompt }, ...(opts.images ?? []).map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))];
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.2, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (opts.urlContext) body.tools = [{ url_context: {} }];
  const data = await request<{ candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }>(
    `models/${encodeURIComponent(cfg.model)}:generateContent`,
    cfg.key,
    body,
  );
  if (data.promptFeedback?.blockReason) throw new GeminiError('The AI declined that request.');
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) throw new GeminiError('The AI didn’t return an answer. Try again.');
  return text;
}
