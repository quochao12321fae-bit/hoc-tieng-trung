import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DEFAULT_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

const TASK_GEMINI_MODELS: Record<string, string[]> = {
  assistant: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
  story: ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  adapt: ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  word_lookup: ['gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen', 'gemini-2.5-flash'],
  sandbox: ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  forge: ['gemini-4-hydrogen', 'gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  pronunciation: ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
  vocab_batch: ['gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
  hsk_lesson: ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
};

const MODEL_NAME_RE = /^[a-zA-Z0-9._-]{2,80}$/;

const deadModels = new Set<string>();
const keyModelCooldowns = new Map<string, number>();
const discoveredCache = new Map<string, { models: string[]; ts: number }>();

function makeKeyModelKey(cacheKey: string, model: string): string {
  return `${cacheKey}::${model}`;
}

function isKeyModelCoolingDown(cacheKey: string, model: string): boolean {
  const k = makeKeyModelKey(cacheKey, model);
  const until = keyModelCooldowns.get(k) || 0;
  if (until <= Date.now()) {
    keyModelCooldowns.delete(k);
    return false;
  }
  return true;
}

function markKeyModelCooldown(cacheKey: string, model: string, ms: number): void {
  keyModelCooldowns.set(makeKeyModelKey(cacheKey, model), Date.now() + ms);
}

const DEFAULT_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
];

const ALLOWED_TTS_VOICES = new Set([
  'Kore',
  'Zephyr',
  'Puck',
  'Charon',
  'Fenrir',
  'Aoede',
  'Leda',
  'Orus',
]);

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated v1beta client for Gemini TTS (speechMetadata & speechConfig require v1beta)
const serverTtsKey = (process.env.GEMINI_API_KEY || '').trim();
const serverTtsAi = serverTtsKey
  ? new GoogleGenAI({
      apiKey: serverTtsKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function getGeminiTtsClient(apiKey: string, source: 'server' | 'custom'): GoogleGenAI {
  if (source === 'server' && serverTtsAi) return serverTtsAi;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function ensureWavBuffer(rawBuf: Buffer, mimeType = ''): Buffer {
  // Gemini 3.8 unary TTS already returns a complete RIFF WAV file; only wrap raw PCM (L16)
  if (
    rawBuf.length >= 12 &&
    rawBuf.toString('ascii', 0, 4) === 'RIFF' &&
    rawBuf.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return rawBuf;
  }
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3') || lowerMime.includes('ogg') || lowerMime.includes('webm')) {
    return rawBuf;
  }
  const rateMatch = lowerMime.match(/rate=(\d{4,6})/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + rawBuf.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(rawBuf.length, 40);
  return Buffer.concat([header, rawBuf]);
}

function resolveApiKey(requestKey: unknown): { apiKey: string; source: 'server' | 'custom' } | null {
  if (typeof requestKey === 'string' && requestKey.trim().length > 0) {
    return { apiKey: requestKey.trim(), source: 'custom' };
  }
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  if (envKey) {
    return { apiKey: envKey, source: 'server' };
  }
  return null;
}

function isDeprecatedOrNonTextModel(name: string): boolean {
  const m = (name || '').toLowerCase();
  if (!m.includes('gemini')) return true;
  if (/(^|-)gemini-(1\.0|1\.5|2\.0|pro-vision)/.test(m)) return true;
  if (m === 'gemini-pro') return true;
  if (/(embedding|aqa|imagen|veo|tts|audio|live|transcribe|image|robotics|computer-use|decision|genie|lyria)/.test(m)) return true;
  return false;
}

function rankModel(name: string): number {
  const m = name.toLowerCase();
  if (m === 'gemini-4-hydrogen') return 1;
  if (m === 'gemini-3.1-flash-lite') return 2;
  if (m === 'gemini-2.5-flash') return 3;
  if (m === 'gemini-2.5-flash-lite') return 4;
  if (m.includes('flash-lite')) return 5;
  if (m.includes('flash') && !m.includes('exp')) return 6;
  if (m.includes('flash')) return 7;
  return 15;
}

function extractErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    if (typeof e.status === 'number') return e.status;
    if (typeof e.statusCode === 'number') return e.statusCode;
    if (e.error && typeof e.error === 'object') {
      const inner = e.error as Record<string, unknown>;
      if (typeof inner.code === 'number') return inner.code;
    }
    const msg = String(e.message || '');
    const m = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (m) return Number(m[1]);
  }
  return 500;
}

function classifyGeminiError(status: number, rawMessage: string): { status: number; code: string; message: string } {
  const raw = String(rawMessage || '').trim();
  if (raw.includes('PROXY_GENERATION_DISABLED')) {
    return { status: status || 403, code: 'PROXY_GENERATION_DISABLED', message: 'PROXY_GENERATION_DISABLED: Endpoint bị tắt quyền tạo nội dung.' };
  }
  if (status === 400 && /API_KEY_INVALID|API key not valid|invalid api key/i.test(raw)) {
    return { status: 400, code: 'INVALID_KEY', message: 'HTTP 400 (API_KEY_INVALID): API Key Gemini không hợp lệ. Vui lòng kiểm tra lại trong Settings > Secrets.' };
  }
  if (status === 401 || status === 403) {
    return { status, code: 'AUTH_DENIED', message: `HTTP ${status}: API Key bị từ chối hoặc chưa mở quyền truy cập model.` };
  }
  if (status === 404) {
    return { status: 404, code: 'MODEL_NOT_FOUND', message: 'HTTP 404: Model không tồn tại hoặc không hỗ trợ generateContent.' };
  }
  if (status === 429) {
    return { status: 429, code: 'QUOTA_429', message: 'HTTP 429 (RESOURCE_EXHAUSTED): API Key đã chạm hạn mức hoặc tốc độ phút.' };
  }
  if (status === 503 || status === 502 || status === 504 || status === 500) {
    return { status, code: 'OVERLOAD_503', message: `HTTP ${status}: Máy chủ model đang quá tải lưu lượng.` };
  }
  return { status: status || 500, code: `HTTP_${status || 500}`, message: raw.slice(0, 220) || 'Không thể kết nối máy chủ Gemini.' };
}

function buildThinkingConfig(model: string, retryIndex: number) {
  if (retryIndex >= 2) return undefined;
  const m = model.toLowerCase();
  if (m.startsWith('gemini-3.1-flash-lite')) {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (m.startsWith('gemini-4-hydrogen') || m.startsWith('gemini-3')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

function tryParseJsonOutput(text: string): boolean {
  let cleaned = text.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) cleaned = fence[1].trim();
  try {
    JSON.parse(cleaned);
    return true;
  } catch {
    // continue
  }
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first !== -1 && last > first) {
    const slice = cleaned.slice(first, last + 1);
    try {
      JSON.parse(slice);
      return true;
    } catch {
      try {
        JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
        return true;
      } catch {
        return false;
      }
    }
  }
  return false;
}

async function discoverModels(ai: GoogleGenAI, cacheKey: string): Promise<string[]> {
  const cached = discoveredCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.models;
  }
  try {
    const pager = await ai.models.list();
    const list: string[] = [];
    for await (const model of pager) {
      const methods = (model as { supportedActions?: string[]; supportedGenerationMethods?: string[] }).supportedActions
        || (model as { supportedGenerationMethods?: string[] }).supportedGenerationMethods
        || [];
      const supportsGen = !methods.length || methods.includes('generateContent');
      const shortName = String(model.name || '').replace(/^models\//, '');
      if (supportsGen && shortName && !isDeprecatedOrNonTextModel(shortName)) {
        list.push(shortName);
      }
      if (list.length >= 25) break;
    }
    const sorted = [...new Set(list)].sort((a, b) => rankModel(a) - rankModel(b));
    discoveredCache.set(cacheKey, { models: sorted, ts: Date.now() });
    return sorted;
  } catch {
    return [];
  }
}

async function getCandidateModels(
  ai: GoogleGenAI,
  cacheKey: string,
  requestedModel?: string,
  taskType = 'default',
): Promise<string[]> {
  const cleanReq = requestedModel && MODEL_NAME_RE.test(requestedModel) && !isDeprecatedOrNonTextModel(requestedModel)
    ? requestedModel
    : '';
  const taskList = TASK_GEMINI_MODELS[taskType] || DEFAULT_GEMINI_MODELS;

  const initialList = [
    ...(cleanReq ? [cleanReq] : []),
    ...taskList,
    ...DEFAULT_GEMINI_MODELS,
  ];
  const dedupedInitial = [...new Set(initialList)];
  const activeInitial = dedupedInitial.filter(
    (m) => !deadModels.has(m) && !isKeyModelCoolingDown(cacheKey, m),
  );

  if (activeInitial.length > 0) {
    return activeInitial;
  }

  const discovered = await discoverModels(ai, cacheKey);
  const merged = [...new Set([...dedupedInitial, ...discovered])];
  const active = merged.filter((m) => !deadModels.has(m) && !isKeyModelCoolingDown(cacheKey, m));
  if (active.length > 0) return active;

  const nonDead = merged.filter((m) => !deadModels.has(m));
  return nonDead.length > 0 ? nonDead : [...taskList];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    res.json({
      serverConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      defaultModel: DEFAULT_GEMINI_MODELS[0],
    });
  });

  app.post('/api/gemini/models', async (req: Request, res: Response) => {
    const resolved = resolveApiKey(req.body?.apiKey);
    if (!resolved) {
      res.status(503).json({
        error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY.',
        code: 'NO_API_KEY',
      });
      return;
    }

    try {
      const ai = createGeminiClient(resolved.apiKey);
      const cacheKey = resolved.source === 'server' ? 'server' : `custom_${resolved.apiKey.slice(-6)}`;
      const models = await discoverModels(ai, cacheKey);
      res.json({
        models: models.length > 0 ? models : DEFAULT_GEMINI_MODELS,
        source: resolved.source,
      });
    } catch (err) {
      const status = extractErrorStatus(err);
      const info = classifyGeminiError(status, err instanceof Error ? err.message : String(err));
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  app.post('/api/gemini/generate', async (req: Request, res: Response) => {
    const body = req.body || {};
    const userPrompt = typeof body.userPrompt === 'string'
      ? body.userPrompt
      : (typeof body.prompt === 'string' ? body.prompt : '');
    const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
    const expectJson = Boolean(body.expectJson);
    const isTest = Boolean(body.isTest);
    const requestedModel = typeof body.customModel === 'string'
      ? body.customModel.trim()
      : (typeof body.model === 'string' ? body.model.trim() : '');
    const rawMaxTokens = Number(body.maxTokens);
    const requestedMaxTokens = Number.isFinite(rawMaxTokens)
      ? Math.max(32, Math.min(16384, Math.floor(rawMaxTokens)))
      : 4096;

    if (!userPrompt.trim() || userPrompt.length > 120000 || systemPrompt.length > 60000) {
      res.status(400).json({ error: 'Yêu cầu prompt không hợp lệ hoặc vượt quá giới hạn.', code: 'INVALID_INPUT' });
      return;
    }

    const resolved = resolveApiKey(body.apiKey);
    if (!resolved) {
      res.status(503).json({
        error: 'Chưa có GEMINI_API_KEY trên máy chủ. Hãy cấu hình trong Settings > Secrets hoặc nạp key.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const rawAudioPart = body.audioPart && typeof body.audioPart === 'object' ? body.audioPart : null;
    let validatedAudioPart: { mimeType: string; data: string } | null = null;
    if (rawAudioPart) {
      const b64 = typeof rawAudioPart.data === 'string' ? rawAudioPart.data.replace(/\s+/g, '') : '';
      const rawMime = typeof rawAudioPart.mimeType === 'string' ? rawAudioPart.mimeType.trim().toLowerCase().split(';')[0].trim() : 'audio/webm';
      const allowedAudioMimes = new Set([
        'audio/webm',
        'audio/mp4',
        'audio/m4a',
        'audio/x-m4a',
        'audio/ogg',
        'audio/wav',
        'audio/mpeg',
        'audio/mp3',
      ]);
      if (!b64 || b64.length > 5_500_000) {
        res.status(400).json({ error: 'Dữ liệu ghi âm không hợp lệ hoặc quá dài.', code: 'INVALID_INPUT' });
        return;
      }
      validatedAudioPart = {
        mimeType: allowedAudioMimes.has(rawMime) ? rawMime : 'audio/webm',
        data: b64,
      };
    }

    const taskType = typeof body.taskType === 'string' ? body.taskType.trim().toLowerCase() : 'default';
    const ai = createGeminiClient(resolved.apiKey);
    const cacheKey = resolved.source === 'server' ? 'server' : `custom_${resolved.apiKey.slice(-6)}`;
    const candidates = await getCandidateModels(ai, cacheKey, requestedModel, taskType);
    let triedDiscovery = false;
    let lastError: { status: number; code: string; message: string } | null = null;

    for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
      const model = candidates[mIdx];
      if (deadModels.has(model)) continue;

      let tokenBudget: number | undefined = isTest ? 64 : requestedMaxTokens;
      let stripThinking = false;

      for (let retry = 0; retry < 3; retry++) {
        const config: Record<string, unknown> = {};
        if (systemPrompt) config.systemInstruction = systemPrompt;
        if (expectJson) config.responseMimeType = 'application/json';
        if (tokenBudget) config.maxOutputTokens = tokenBudget;
        if (!stripThinking && !isTest) {
          const tc = buildThinkingConfig(model, retry);
          if (tc) config.thinkingConfig = tc;
        }

        const contentsPayload = validatedAudioPart
          ? {
              parts: [
                {
                  inlineData: {
                    mimeType: validatedAudioPart.mimeType,
                    data: validatedAudioPart.data,
                  },
                },
                { text: userPrompt },
              ],
            }
          : userPrompt;

        try {
          const response = await ai.models.generateContent({
            model,
            contents: contentsPayload,
            config,
          });

          const text = (response.text ?? '').trim();
          const finishReason = String(response.candidates?.[0]?.finishReason || 'STOP');

          if (finishReason === 'MAX_TOKENS' && !isTest) {
            if (retry < 2) {
              tokenBudget = tokenBudget ? Math.min(16384, Math.round(tokenBudget * 1.8)) : undefined;
              stripThinking = retry >= 1;
              continue;
            }
            if (expectJson && !tryParseJsonOutput(text)) {
              lastError = {
                status: 502,
                code: 'MAX_TOKENS',
                message: `MAX_TOKENS: Model ${model} bị cắt chữ trước khi đóng JSON.`,
              };
              break;
            }
          }

          if (!text) {
            lastError = {
              status: 502,
              code: 'EMPTY_RESPONSE',
              message: `AI trả về nội dung trống (finishReason: ${finishReason}).`,
            };
            break;
          }

          if (expectJson && !isTest && !tryParseJsonOutput(text)) {
            if (retry < 2) {
              tokenBudget = undefined;
              stripThinking = true;
              continue;
            }
            lastError = {
              status: 502,
              code: 'JSON_ERROR',
              message: 'JSON_ERROR: Phản hồi AI chưa trọn vẹn định dạng JSON.',
            };
            break;
          }

          res.json({
            text,
            model,
            finishReason,
            provider: resolved.source === 'server' ? 'Gemini Server' : 'Gemini',
          });
          return;
        } catch (err) {
          const status = extractErrorStatus(err);
          const rawMsg = err instanceof Error ? err.message : String(err);
          const info = classifyGeminiError(status, rawMsg);

          if (status === 400 && !stripThinking && /thinking|budget|level|unknown name/i.test(rawMsg)) {
            stripThinking = true;
            continue;
          }

          if (status === 404) {
            deadModels.add(model);
            lastError = info;
            if (!triedDiscovery) {
              triedDiscovery = true;
              const extra = await discoverModels(ai, cacheKey);
              for (const extraModel of extra) {
                if (!candidates.includes(extraModel) && !deadModels.has(extraModel)) {
                  candidates.push(extraModel);
                }
              }
            }
            break;
          }

          if (status === 503 || status === 502 || status === 504 || status === 500) {
            markKeyModelCooldown(cacheKey, model, 45_000);
            lastError = info;
            break;
          }

          if (status === 429) {
            // Cooldown ONLY this (Key + Model) pair so the next model on the SAME key can execute cleanly
            markKeyModelCooldown(cacheKey, model, 60_000);
            lastError = info;
            break;
          }

          // 400 invalid key, 401, 403 -> propagate immediately
          res.status(info.status).json({ error: info.message, code: info.code });
          return;
        }
      }
    }

    const finalErr = lastError || {
      status: 503,
      code: 'ALL_MODELS_FAILED',
      message: 'Tất cả model Gemini khả dụng đều gặp lỗi hoặc đang quá tải.',
    };
    res.status(finalErr.status).json({ error: finalErr.message, code: finalErr.code });
  });

  app.post('/api/gemini/stream', async (req: Request, res: Response) => {
    const body = req.body || {};
    const userPrompt = typeof body.userPrompt === 'string'
      ? body.userPrompt
      : (typeof body.prompt === 'string' ? body.prompt : '');
    const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
    const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';

    if (!userPrompt.trim() || userPrompt.length > 120000 || systemPrompt.length > 60000) {
      res.status(400).json({ error: 'Yêu cầu prompt không hợp lệ.', code: 'INVALID_INPUT' });
      return;
    }

    const resolved = resolveApiKey(body.apiKey);
    if (!resolved) {
      res.status(503).json({ error: 'Chưa có GEMINI_API_KEY trên máy chủ.', code: 'NO_API_KEY' });
      return;
    }

    const ai = createGeminiClient(resolved.apiKey);
    const cacheKey = resolved.source === 'server' ? 'server' : `custom_${resolved.apiKey.slice(-6)}`;
    const candidates = await getCandidateModels(ai, cacheKey, requestedModel);
    const model = candidates[0] || DEFAULT_GEMINI_MODELS[0];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    try {
      const config: Record<string, unknown> = {};
      if (systemPrompt) config.systemInstruction = systemPrompt;
      const tc = buildThinkingConfig(model, 0);
      if (tc) config.thinkingConfig = tc;

      const stream = await ai.models.generateContentStream({
        model,
        contents: userPrompt,
        config,
      });

      for await (const chunk of stream) {
        const text = chunk.text ?? '';
        if (text) {
          res.write(`data: ${JSON.stringify({ text, model })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true, model })}\n\n`);
      res.end();
    } catch (err) {
      const status = extractErrorStatus(err);
      const info = classifyGeminiError(status, err instanceof Error ? err.message : String(err));
      res.write(`data: ${JSON.stringify({ error: info.message, code: info.code, status: info.status })}\n\n`);
      res.end();
    }
  });

  app.post('/api/gemini/tts', async (req: Request, res: Response) => {
    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const plainText = typeof body.plainText === 'string' && body.plainText.trim() ? body.plainText.trim() : text;
    const rawVoice = typeof body.voiceName === 'string' ? body.voiceName.trim() : 'Aoede';
    const voiceName = ALLOWED_TTS_VOICES.has(rawVoice) ? rawVoice : 'Aoede';
    const style = typeof body.style === 'string' ? body.style.trim().slice(0, 260) : '';
    const rawMulti = body.multiSpeaker || null;

    if (!text || text.length > 3600) {
      res.status(400).json({ error: 'Nội dung phát âm không hợp lệ hoặc vượt quá 3600 ký tự.', code: 'INVALID_INPUT' });
      return;
    }

    const resolved = resolveApiKey(body.apiKey);
    if (!resolved) {
      res.status(503).json({
        error: 'Chưa có GEMINI_API_KEY cho giọng đọc AI.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const ttsClient = getGeminiTtsClient(resolved.apiKey, resolved.source);
    let lastErr: { status: number; code: string; message: string } | null = null;

    // Optional 1-call dual-speaker TTS (Gemini 3.8 Flash TTS requires exactly 2 speakerVoiceConfigs)
    const rawConfigs = Array.isArray(rawMulti)
      ? rawMulti
      : (rawMulti && typeof rawMulti === 'object' && Array.isArray(rawMulti.speakerVoiceConfigs)
          ? rawMulti.speakerVoiceConfigs
          : null);

    if (rawConfigs && rawConfigs.length === 2) {
      const validConfigs = rawConfigs
        .map((c: Record<string, unknown>) => ({
          speaker: String(c?.speaker || '').trim().slice(0, 40),
          voiceName: ALLOWED_TTS_VOICES.has(String(c?.voiceName || '').trim())
            ? String(c.voiceName).trim()
            : 'Aoede',
        }))
        .filter((c: { speaker: string; voiceName: string }) => Boolean(c.speaker));

      const rawParts = (!Array.isArray(rawMulti) && rawMulti && typeof rawMulti === 'object' && Array.isArray(rawMulti.parts))
        ? rawMulti.parts
        : null;

      if (validConfigs.length === 2) {
        try {
          const msModel = 'gemini-3.8-flash-tts';
          const msParts = rawParts && rawParts.length >= 2
            ? rawParts
                .map((p: Record<string, unknown>) => ({
                  text: String(p?.text || '').trim().slice(0, 900),
                  speaker: String(p?.speaker || '').trim().slice(0, 40),
                  style: String(p?.style || '').trim().slice(0, 180),
                }))
                .filter((p: { text: string; speaker: string }) => Boolean(p.text && p.speaker))
                .map((p: { text: string; speaker: string; style: string }) => ({
                  text: p.text,
                  speechMetadata: {
                    speaker: p.speaker,
                    ...(p.style ? { style: p.style } : {}),
                  },
                }))
            : [{ text }];

          const msRes = await ttsClient.models.generateContent({
            model: msModel,
            contents: [{ role: 'user', parts: msParts }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: validConfigs.map((c: { speaker: string; voiceName: string }) => ({
                    speaker: c.speaker,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: c.voiceName },
                    },
                  })),
                },
              },
            },
          });
          const msAudioPart = msRes.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
          const msBase64 = msAudioPart?.inlineData?.data;
          const msMime = msAudioPart?.inlineData?.mimeType || 'audio/wav';
          if (msBase64) {
            const rawBuf = Buffer.from(msBase64, 'base64');
            const playableBuf = ensureWavBuffer(rawBuf, msMime);
            res.json({
              audioBase64: playableBuf.toString('base64'),
              mimeType: 'audio/wav',
              model: msModel,
              voiceName: validConfigs.map((c: { voiceName: string }) => c.voiceName).join('+'),
              multiSpeaker: true,
            });
            return;
          }
        } catch (err) {
          const status = extractErrorStatus(err);
          const rawMsg = err instanceof Error ? err.message : String(err);
          lastErr = classifyGeminiError(status, rawMsg);
          // Fall through seamlessly to single-speaker TTS models on 400/404/429/503
          if (status === 401 || status === 403) {
            res.status(lastErr.status).json({ error: lastErr.message, code: lastErr.code });
            return;
          }
        }
      }
    }

    const singleText = plainText.slice(0, 3600);
    for (const model of DEFAULT_TTS_MODELS) {
      const isGemini38 = model.startsWith('gemini-3.8');
      const parts = isGemini38
        ? [{ text: singleText, ...(style ? { speechMetadata: { style } } : {}) }]
        : [{ text: style ? `[Speaking style: ${style}]\n${singleText}` : singleText }];

      try {
        const response = await ttsClient.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const audioPart = response.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
        const rawBase64 = audioPart?.inlineData?.data;
        const rawMime = audioPart?.inlineData?.mimeType || 'audio/wav';

        if (!rawBase64) {
          lastErr = {
            status: 502,
            code: 'EMPTY_AUDIO',
            message: `Model ${model} không trả về dữ liệu âm thanh.`,
          };
          continue;
        }

        const rawBuf = Buffer.from(rawBase64, 'base64');
        const playableBuf = ensureWavBuffer(rawBuf, rawMime);
        res.json({
          audioBase64: playableBuf.toString('base64'),
          mimeType: 'audio/wav',
          model,
          voiceName,
        });
        return;
      } catch (err) {
        const status = extractErrorStatus(err);
        const rawMsg = err instanceof Error ? err.message : String(err);
        lastErr = classifyGeminiError(status, rawMsg);
        if (status === 404 || status === 400) {
          continue;
        }
        res.status(lastErr.status).json({ error: lastErr.message, code: lastErr.code });
        return;
      }
    }

    const finalErr = lastErr || {
      status: 503,
      code: 'TTS_FAILED',
      message: 'Không thể tạo giọng đọc AI lúc này.',
    };
    res.status(finalErr.status).json({ error: finalErr.message, code: finalErr.code });
  });

  app.post('/api/gemini/transcribe', async (req: Request, res: Response) => {
    const body = req.body || {};
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.replace(/\s+/g, '') : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/webm';
    const baseMime = rawMime.split(';')[0].trim();
    const allowedAudioMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/ogg',
      'audio/wav',
      'audio/mpeg',
      'audio/mp3',
    ]);
    const mimeType = allowedAudioMimes.has(baseMime) ? baseMime : 'audio/webm';

    if (!audioBase64 || audioBase64.length > 3_800_000) {
      res.status(400).json({ error: 'Dữ liệu ghi âm không hợp lệ hoặc quá dài.', code: 'INVALID_INPUT' });
      return;
    }

    const resolved = resolveApiKey(body.apiKey);
    if (!resolved) {
      res.status(503).json({
        error: 'Chưa có GEMINI_API_KEY để nhận diện giọng nói.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const ai = createGeminiClient(resolved.apiKey);
    const transcribeModels = ['gemini-3.5-transcribe', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
    let lastErr: { status: number; code: string; message: string } | null = null;

    for (const model of transcribeModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe the spoken Mainland Mandarin Chinese (zh-CN) in this audio accurately into Simplified Chinese characters only. Return only the spoken text with natural Chinese punctuation, no explanations or translations. If no speech is audible, return an empty string.',
              },
            ],
          },
        });
        const transcript = (response.text ?? '').trim();
        res.json({ transcript, model });
        return;
      } catch (err) {
        const status = extractErrorStatus(err);
        const rawMsg = err instanceof Error ? err.message : String(err);
        lastErr = classifyGeminiError(status, rawMsg);
        if (status === 404 || status === 400) continue;
        res.status(lastErr.status).json({ error: lastErr.message, code: lastErr.code });
        return;
      }
    }

    const finalErr = lastErr || {
      status: 503,
      code: 'TRANSCRIBE_FAILED',
      message: 'Không thể chuyển giọng nói thành văn bản lúc này.',
    };
    res.status(finalErr.status).json({ error: finalErr.message, code: finalErr.code });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
