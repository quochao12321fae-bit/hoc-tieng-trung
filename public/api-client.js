/**
 * Nhan Sinh Han Ngu (人生汉语) — Standardized Multi-Provider API Client
 *
 * Architecture:
 * 1. Task-Aware Model Routing (Flexible Downgrade & Auto-Upgrade):
 *    - `assistant` (AI助手): prefers Hydrogen / Flash-Lite (or fast/free Custom models) -> downgrades on 429 -> auto-upgrades when recovered or lower tier returns empty/malformed.
 *    - `story` / `adapt` / `sandbox` / `forge`: prefers standard Flash (or strong Qwen/GLM/Llama-70B/DeepSeek Custom models) -> downgrades to fast/lite tier on 429 -> auto-upgrades when recovered.
 *    - `word_lookup`: prefers Flash-Lite / fast Custom models + anti-storm key cap (max 2 keys) so a single word tap never triggers cascading 429 across all keys.
 * 2. Smart Multi-Key Custom OpenAI-Compatible Pool:
 *    - Auto-detects provider & Base URL from API key prefix (`gsk_`, `sk-or-`, `csk-`, `nvapi-`, `hf_`), label keywords (`Z.ai`/`GLM`, `DeepSeek`, `Mistral`, `OpenAI`), or live `/models` probing.
 *    - Discovers & ranks `/models` per key (prioritizing `:free`, `flash`, `llama`, `qwen`, `glm`) with curated per-provider fallback models.
 *    - Integrates all enabled Custom Keys directly into the unified task router alongside Gemini.
 * 3. Per-(Key + Model) Cooldown Matrix:
 *    - HTTP 429 (`RESOURCE_EXHAUSTED`) ONLY cools down the exact `(Key + Model)` pair that hit quota.
 *    - Immediately switches to the next available model on the SAME API key BEFORE rotating to another key.
 *    - Automatically prunes expired cooldowns so higher-tier models are re-promoted cleanly.
 * 4. Works seamlessly on both GitHub Pages static hosting and Express/AI Studio runtime.
 */
(function initNshnApiClient(global) {
  'use strict';

  const PROVIDER_STORAGE_KEY = 'nshn_api_providers_v1';
  const COOLDOWN_SESSION_KEY = 'nshn_km_cooldowns_v1';
  const PROVIDER_IDS = ['gemini', 'openrouter', 'groq'];

  const GEMINI_DEFAULT_MODELS = [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite'
  ];

  // Task-specific routing profiles (valid, non-deprecated Gemini models only)
  const TASK_MODEL_PROFILES = {
    assistant: {
      label: 'AI助手',
      models: [
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash'
      ],
      upgradeOrder: ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      preferFastCustom: true,
      maxKeysToTry: 3
    },
    story: {
      label: 'Sinh chương truyện',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 5
    },
    adapt: {
      label: 'Chuyển đổi HSK / % Hán',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 3
    },
    word_lookup: {
      label: 'Tra ngữ cảnh từ vựng',
      models: [
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-2.5-flash'
      ],
      upgradeOrder: ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      preferFastCustom: true,
      // Anti-storm cap: never blast all keys on a single word lookup
      maxKeysToTry: 2
    },
    sandbox: {
      label: 'Mô phỏng tự do',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 4
    },
    forge: {
      label: 'Kiến tạo cuộc đời',
      models: [
        'gemini-4-hydrogen',
        'gemini-2.5-flash',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      preferFastCustom: false,
      maxKeysToTry: 3
    },
    pronunciation: {
      label: 'Soi lỗi phát âm',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      requiresAudioInput: true,
      maxKeysToTry: 3
    },
    vocab_batch: {
      label: 'Phân tích 20 từ vựng chương',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 4
    },
    grammar_deep: {
      label: 'Phân tích ngữ pháp sâu',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 3
    },
    short_qa: {
      label: 'Hỏi đáp nhanh',
      models: [
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-2.5-flash'
      ],
      upgradeOrder: ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      preferFastCustom: true,
      maxKeysToTry: 2
    },
    hsk_lesson: {
      label: 'Tạo bài học HSK chi tiết',
      models: [
        'gemini-2.5-flash',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash-lite'
      ],
      upgradeOrder: ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      preferFastCustom: false,
      maxKeysToTry: 3
    },
    default: {
      label: 'Mặc định',
      models: [...GEMINI_DEFAULT_MODELS],
      upgradeOrder: ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      preferFastCustom: false,
      maxKeysToTry: 4
    }
  };

  const FAL_UUID_SECRET_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:.+$/i;

  // Curated OpenAI-compatible provider registry for automatic detection & 2-layer model fallback
  const CUSTOM_PROVIDER_PRESETS = {
    xai: {
      id: 'xai',
      label: 'Grok (xAI)',
      prefixes: ['xai-'],
      keywords: ['grok', 'xai', 'x.ai'],
      hostHints: ['api.x.ai'],
      baseUrl: 'https://api.x.ai/v1',
      bigModel: 'grok-4.7',
      fallbackModel: 'grok-4.3',
      authScheme: 'Bearer',
      fallbackModels: [
        'grok-4.7',
        'grok-4.3'
      ],
      fastModels: [
        'grok-4.3',
        'grok-4.7'
      ]
    },
    fal: {
      id: 'fal',
      label: 'Fal.ai',
      prefixes: ['fal_sk_', 'fal_', 'key-'],
      keyRegex: FAL_UUID_SECRET_RE,
      keywords: ['fal.ai', 'fal.run', 'fal '],
      hostHints: ['fal.run', 'fal.ai'],
      baseUrl: 'https://fal.run/openrouter/router/openai/v1',
      directAnyLlmUrl: 'https://fal.run/fal-ai/any-llm',
      bigModel: 'anthropic/claude-3.5-sonnet',
      fallbackModel: 'google/gemini-2.5-flash',
      authScheme: 'Key',
      fallbackModels: [
        'anthropic/claude-3.5-sonnet',
        'openai/gpt-4o',
        'google/gemini-2.5-flash',
        'openai/gpt-4o-mini'
      ],
      fastModels: [
        'google/gemini-2.5-flash',
        'openai/gpt-4o-mini',
        'anthropic/claude-3.5-sonnet',
        'openai/gpt-4o'
      ]
    },
    groq: {
      id: 'groq',
      label: 'Groq',
      prefixes: ['gsk_'],
      keywords: ['groq'],
      hostHints: ['api.groq.com'],
      baseUrl: 'https://api.groq.com/openai/v1',
      bigModel: 'llama-3.3-70b-versatile',
      fallbackModel: 'llama-3.1-8b-instant',
      authScheme: 'Bearer',
      fallbackModels: [
        'llama-3.3-70b-versatile',
        'qwen/qwen3-32b',
        'llama-3.1-8b-instant',
        'meta-llama/llama-4-scout-17b-16e-instruct'
      ],
      fastModels: [
        'llama-3.1-8b-instant',
        'qwen/qwen3-32b',
        'llama-3.3-70b-versatile'
      ]
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      prefixes: ['sk-or-'],
      keywords: ['openrouter', 'open router'],
      hostHints: ['openrouter.ai'],
      baseUrl: 'https://openrouter.ai/api/v1',
      fallbackModels: [
        'qwen/qwen3-235b-a22b:free',
        'qwen/qwen3-32b:free',
        'deepseek/deepseek-chat-v3-0324:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'openai/gpt-oss-120b:free',
        'openai/gpt-oss-20b:free',
        'google/gemma-3-27b-it:free',
        'mistralai/mistral-small-3.1-24b-instruct:free',
        'openrouter/free'
      ],
      fastModels: [
        'openrouter/free',
        'google/gemma-3-12b-it:free',
        'openai/gpt-oss-20b:free',
        'mistralai/mistral-small-3.1-24b-instruct:free',
        'google/gemma-3-4b-it:free',
        'meta-llama/llama-3.2-3b-instruct:free',
        'qwen/qwen3-32b:free',
        'meta-llama/llama-3.3-70b-instruct:free'
      ]
    },
    cerebras: {
      id: 'cerebras',
      label: 'Cerebras',
      prefixes: ['csk-'],
      keywords: ['cerebras'],
      hostHints: ['api.cerebras.ai'],
      baseUrl: 'https://api.cerebras.ai/v1',
      fallbackModels: [
        'qwen-3-32b',
        'llama-3.3-70b',
        'llama3.1-8b'
      ],
      fastModels: [
        'llama3.1-8b',
        'qwen-3-32b',
        'llama-3.3-70b'
      ]
    },
    nvidia: {
      id: 'nvidia',
      label: 'NVIDIA NIM',
      prefixes: ['nvapi-'],
      keywords: ['nvidia', 'nim'],
      hostHints: ['integrate.api.nvidia.com'],
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      fallbackModels: [
        'qwen/qwen2.5-72b-instruct',
        'meta/llama-3.3-70b-instruct',
        'deepseek-ai/deepseek-v3',
        'meta/llama-3.1-8b-instruct'
      ],
      fastModels: [
        'meta/llama-3.1-8b-instruct',
        'qwen/qwen2.5-72b-instruct',
        'meta/llama-3.3-70b-instruct'
      ]
    },
    huggingface: {
      id: 'huggingface',
      label: 'Hugging Face',
      prefixes: ['hf_'],
      keywords: ['huggingface', 'hugging face', 'hf '],
      hostHints: ['router.huggingface.co', 'api-inference.huggingface.co'],
      baseUrl: 'https://router.huggingface.co/v1',
      fallbackModels: [
        'Qwen/Qwen2.5-72B-Instruct',
        'meta-llama/Llama-3.3-70B-Instruct',
        'Qwen/Qwen2.5-7B-Instruct'
      ],
      fastModels: [
        'Qwen/Qwen2.5-7B-Instruct',
        'Qwen/Qwen2.5-72B-Instruct',
        'meta-llama/Llama-3.3-70B-Instruct'
      ]
    },
    zai: {
      id: 'zai',
      label: 'Z.ai (GLM)',
      prefixes: [],
      keywords: ['z.ai', 'zai', 'glm', 'zhipu', 'bigmodel'],
      hostHints: ['api.z.ai', 'open.bigmodel.cn'],
      baseUrl: 'https://api.z.ai/api/paas/v4',
      fallbackModels: [
        'glm-4.5-flash',
        'glm-4-flash',
        'glm-4.5-air',
        'glm-4-plus'
      ],
      fastModels: [
        'glm-4.5-flash',
        'glm-4-flash',
        'glm-4.5-air'
      ]
    },
    deepseek: {
      id: 'deepseek',
      label: 'DeepSeek',
      prefixes: [],
      keywords: ['deepseek', 'deep seek'],
      hostHints: ['api.deepseek.com'],
      baseUrl: 'https://api.deepseek.com/v1',
      fallbackModels: [
        'deepseek-chat',
        'deepseek-reasoner'
      ],
      fastModels: [
        'deepseek-chat'
      ]
    },
    mistral: {
      id: 'mistral',
      label: 'Mistral',
      prefixes: [],
      keywords: ['mistral'],
      hostHints: ['api.mistral.ai'],
      baseUrl: 'https://api.mistral.ai/v1',
      fallbackModels: [
        'mistral-small-latest',
        'open-mistral-nemo',
        'mistral-large-latest'
      ],
      fastModels: [
        'mistral-small-latest',
        'open-mistral-nemo'
      ]
    },
    openai: {
      id: 'openai',
      label: 'OpenAI',
      prefixes: [],
      keywords: ['openai', 'chatgpt', 'gpt'],
      hostHints: ['api.openai.com'],
      baseUrl: 'https://api.openai.com/v1',
      fallbackModels: [
        'gpt-4o-mini',
        'gpt-4.1-mini',
        'gpt-4o'
      ],
      fastModels: [
        'gpt-4o-mini',
        'gpt-4.1-mini'
      ]
    }
  };

  // Probe order for keys that have no distinctive prefix or matching label keyword
  const AUTO_PROBE_PROVIDER_IDS = ['zai', 'deepseek', 'mistral', 'openai'];

  const PROVIDER_DEFAULTS = {
    gemini: {
      id: 'gemini',
      label: 'Gemini',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
      defaultModel: 'gemini-4-hydrogen',
      suggestedModels: [
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite'
      ],
      keyPlaceholder: 'AIzaSy...',
      desc: 'Định tuyến model tối ưu theo tác vụ, hạ/nâng cấp linh hoạt và cooldown riêng theo từng cặp Key + Model (không khóa oan cả Key khi 1 model gặp 429).'
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      defaultModel: 'openrouter/free',
      suggestedModels: [
        'openrouter/free',
        'qwen/qwen3-32b:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemma-3-27b-it:free',
        'openai/gpt-oss-20b:free'
      ],
      keyPlaceholder: 'sk-or-v1-...',
      desc: 'Cổng đa model chuẩn OpenAI ưu tiên model :free (Qwen, Gemma, Llama, GPT-OSS, DeepSeek...). Tự định tuyến theo tác vụ, tránh lỗi 402 và gửi đủ header chuẩn.'
    },
    groq: {
      id: 'groq',
      label: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      defaultModel: 'llama-3.3-70b-versatile',
      suggestedModels: [
        'llama-3.3-70b-versatile',
        'llama-3.1-8b-instant',
        'qwen/qwen3-32b'
      ],
      keyPlaceholder: 'gsk_...',
      desc: 'Tốc độ suy luận siêu nhanh theo chuẩn OpenAI Chat Completions, hỗ trợ JSON mode có cơ chế tự phục hồi nếu model không hỗ trợ response_format.'
    }
  };

  // Runtime state (never persisted as secrets)
  const runtime = {
    serverChecked: false,
    serverBackendAvailable: false,
    serverGeminiReady: false,
    serverDefaultModel: 'gemini-4-hydrogen',
    discoveredModels: Object.create(null), // fingerprint -> { models: string[], ts: number }
    deadModels: new Set(),                 // global 404 non-existent Gemini models
    keyModelDead: new Set(),               // `${keyFp}::${model}` dead/403/404 for a specific key
    keyModelNoAudio: new Set(),            // `${keyFp}::${model}` rejects input_audio modality
    falDirectAnyLlmKeys: new Set(),        // keyFp where fal openrouter/router returned 404 -> use fal-ai/any-llm directly
    keyModelCooldowns: Object.create(null),// `${keyFp}::${model}` -> { until: number, reason: string }
    modelCooldowns: Object.create(null),   // legacy alias kept for compatibility
    logger: null,
    fallbackNotifier: null
  };

  function setFallbackNotifier(fn) {
    runtime.fallbackNotifier = typeof fn === 'function' ? fn : null;
  }

  function notifyFallback(detail) {
    if (!detail || typeof detail !== 'object') return;
    const payload = { ts: Date.now(), ...detail };
    if (typeof runtime.fallbackNotifier === 'function') {
      try { runtime.fallbackNotifier(payload); } catch (_) {}
    }
    try {
      if (global && typeof global.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        global.dispatchEvent(new CustomEvent('nshn-api-fallback', { detail: payload }));
      }
    } catch (_) {}
  }

  // Restore unexpired Key+Model cooldowns within current tab session so quick reloads respect 429 backoff
  (function hydrateSessionCooldowns() {
    try {
      const raw = global.sessionStorage && global.sessionStorage.getItem(COOLDOWN_SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const now = Date.now();
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach((k) => {
          const rec = parsed[k];
          if (rec && Number(rec.until) > now) {
            runtime.keyModelCooldowns[k] = {
              until: Number(rec.until),
              reason: String(rec.reason || '429')
            };
          }
        });
      }
    } catch (_) {
      // ignore sessionStorage error
    }
  })();

  function persistSessionCooldowns() {
    try {
      if (!global.sessionStorage) return;
      const now = Date.now();
      const clean = {};
      Object.keys(runtime.keyModelCooldowns).forEach((k) => {
        const rec = runtime.keyModelCooldowns[k];
        if (rec && rec.until > now) clean[k] = rec;
        else delete runtime.keyModelCooldowns[k];
      });
      global.sessionStorage.setItem(COOLDOWN_SESSION_KEY, JSON.stringify(clean));
    } catch (_) {
      // ignore
    }
  }

  function keyFingerprint(apiKey) {
    const clean = String(apiKey || '').trim();
    if (!clean) return 'server';
    let hash = 2166136261;
    for (let i = 0; i < clean.length; i++) {
      hash ^= clean.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'k_' + (hash >>> 0).toString(36) + '_' + clean.slice(-4);
  }

  function makeKeyModelPair(apiKey, model) {
    return `${keyFingerprint(apiKey)}::${String(model || '').trim()}`;
  }

  function isKeyModelCoolingDown(apiKey, model) {
    const pair = makeKeyModelPair(apiKey, model);
    const rec = runtime.keyModelCooldowns[pair];
    if (!rec) return false;
    if (rec.until <= Date.now()) {
      delete runtime.keyModelCooldowns[pair];
      persistSessionCooldowns();
      return false;
    }
    return true;
  }

  function getKeyModelCooldownRemainingMs(apiKey, model) {
    const pair = makeKeyModelPair(apiKey, model);
    const rec = runtime.keyModelCooldowns[pair];
    if (!rec) return 0;
    const rem = rec.until - Date.now();
    if (rem <= 0) {
      delete runtime.keyModelCooldowns[pair];
      persistSessionCooldowns();
      return 0;
    }
    return rem;
  }

  function markKeyModelCooldown(apiKey, model, durationMs = 60000, reason = 'HTTP 429') {
    const pair = makeKeyModelPair(apiKey, model);
    const ms = Math.max(5000, Math.min(30 * 60 * 1000, Number(durationMs) || 60000));
    runtime.keyModelCooldowns[pair] = {
      until: Date.now() + ms,
      reason: String(reason || 'HTTP 429')
    };
    persistSessionCooldowns();
  }

  function clearKeyModelCooldown(apiKey, model) {
    const pair = makeKeyModelPair(apiKey, model);
    if (runtime.keyModelCooldowns[pair]) {
      delete runtime.keyModelCooldowns[pair];
      persistSessionCooldowns();
    }
  }

  function getKeyCooldownSummary(apiKey, taskType = 'default') {
    const profile = getTaskProfile(taskType);
    const now = Date.now();
    const cooling = [];
    const available = [];
    profile.models.forEach((m) => {
      if (runtime.deadModels.has(m)) return;
      const pair = makeKeyModelPair(apiKey, m);
      if (runtime.keyModelDead.has(pair)) return;
      const rec = runtime.keyModelCooldowns[pair];
      if (rec && rec.until > now) {
        cooling.push({ model: m, remainSec: Math.ceil((rec.until - now) / 1000), reason: rec.reason });
      } else {
        available.push(m);
      }
    });
    return { available, cooling, allCooling: available.length === 0 && cooling.length > 0 };
  }

  function parseRetryAfterMs(res, rawMsg, fallbackMs = 60000) {
    try {
      const hdr = res && res.headers ? res.headers.get('retry-after') : null;
      if (hdr) {
        const secs = Number(hdr);
        if (Number.isFinite(secs) && secs > 0) {
          return Math.max(10000, Math.min(180000, Math.round(secs * 1000)));
        }
      }
    } catch (_) {}
    const msg = String(rawMsg || '');
    const m = msg.match(/retry\s*(?:in|after)\s*(\d+(?:\.\d+)?)\s*s/i);
    if (m) {
      const secs = parseFloat(m[1]);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.max(10000, Math.min(180000, Math.round(secs * 1000)));
      }
    }
    if (/per\s*day|daily|rpd/i.test(msg)) {
      return 180000;
    }
    return fallbackMs;
  }

  function getTaskProfile(taskType) {
    const key = String(taskType || 'default').toLowerCase();
    return TASK_MODEL_PROFILES[key] || TASK_MODEL_PROFILES.default;
  }

  function emitLog(level, provider, detail) {
    if (typeof runtime.logger === 'function') {
      try {
        runtime.logger(level, provider, detail);
      } catch (_) {
        // ignore logger callback error
      }
    }
  }

  function setLogger(fn) {
    runtime.logger = typeof fn === 'function' ? fn : null;
  }

  function maskKey(k) {
    const clean = String(k || '').trim();
    if (!clean) return '';
    if (clean.length <= 10) return '••••';
    return clean.slice(0, 6) + '…' + clean.slice(-4);
  }

  function validateEndpointUrl(rawUrl, fallbackUrl) {
    const candidate = String(rawUrl || '').trim();
    if (!candidate) return fallbackUrl;
    try {
      const parsed = new URL(candidate);
      const isHttps = parsed.protocol === 'https:';
      const isLocalHttp =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (!isHttps && !isLocalHttp) return fallbackUrl;
      return parsed.href.replace(/\/+$/, '');
    } catch (_) {
      return fallbackUrl;
    }
  }

  /**
   * Normalize any OpenAI-compatible Base URL or full chat/completions URL into:
   * - baseUrl: e.g. https://api.groq.com/openai/v1
   * - chatCompletionsUrl: e.g. https://api.groq.com/openai/v1/chat/completions
   * - modelsUrl: e.g. https://api.groq.com/openai/v1/models
   */
  function normalizeOpenAIBaseUrl(rawUrl) {
    const validated = validateEndpointUrl(rawUrl, '');
    if (!validated) {
      return { baseUrl: '', chatCompletionsUrl: '', modelsUrl: '' };
    }
    let base = validated
      .replace(/\/chat\/completions$/i, '')
      .replace(/\/models$/i, '')
      .replace(/\/+$/, '');
    return {
      baseUrl: base,
      chatCompletionsUrl: `${base}/chat/completions`,
      modelsUrl: `${base}/models`
    };
  }

  /**
   * Auto-detect OpenAI-compatible provider from:
   * 1. Explicit Base URL (if supplied in Advanced Options)
   * 2. API Key prefix (`gsk_`, `sk-or-`, `csk-`, `nvapi-`, `hf_`)
   * 3. Keywords in label (`Z.ai`/`GLM`, `DeepSeek`, `Mistral`, `Groq`, `OpenRouter`, `Cerebras`, `NVIDIA`, `Hugging Face`, `OpenAI`)
   * 4. Otherwise mark `needsProbe: true` so Test / Add can auto-probe common providers.
   */
  function detectCustomProvider(apiKey = '', label = '', explicitBaseUrl = '') {
    const cleanKey = String(apiKey || '').trim();
    const cleanLabel = String(label || '').trim();
    const lowerLabel = cleanLabel.toLowerCase();
    const normalizedExplicit = normalizeOpenAIBaseUrl(explicitBaseUrl);

    const buildDetected = (preset, urls, source) => {
      const urlLower = String(urls.chatCompletionsUrl || urls.baseUrl || '').toLowerCase();
      const authScheme = (preset && preset.authScheme) || (urlLower.includes('fal.run') ? 'Key' : 'Bearer');
      return {
        providerId: preset ? preset.id : 'custom',
        providerLabel: preset ? preset.label : 'Custom Server',
        baseUrl: urls.baseUrl,
        chatCompletionsUrl: urls.chatCompletionsUrl,
        modelsUrl: urls.modelsUrl,
        bigModel: preset?.bigModel || preset?.fallbackModels?.[0] || '',
        fallbackModel: preset?.fallbackModel || preset?.fastModels?.[0] || '',
        authScheme,
        fallbackModels: preset ? [...preset.fallbackModels] : [],
        fastModels: preset ? [...preset.fastModels] : [],
        source,
        needsProbe: false
      };
    };

    // 1. Explicit Base URL wins for endpoint, while still identifying known brand if possible
    if (normalizedExplicit.baseUrl) {
      const hostLower = normalizedExplicit.baseUrl.toLowerCase();
      for (const preset of Object.values(CUSTOM_PROVIDER_PRESETS)) {
        if ((preset.hostHints || []).some((h) => hostLower.includes(h))) {
          return buildDetected(preset, normalizedExplicit, 'url');
        }
      }
      let hostLabel = 'Custom Server';
      try {
        hostLabel = new URL(normalizedExplicit.baseUrl).hostname;
      } catch (_) {}
      const customOut = buildDetected(null, normalizedExplicit, 'url');
      customOut.providerLabel = hostLabel;
      return customOut;
    }

    // 2. Prefix or Regex match on API key (e.g. xai-, key-, fal_, UUID:secret, gsk_, sk-or-, csk-, nvapi-, hf_)
    if (cleanKey) {
      for (const preset of Object.values(CUSTOM_PROVIDER_PRESETS)) {
        const hitPrefix = (preset.prefixes || []).some((pf) => cleanKey.startsWith(pf));
        const hitRegex = preset.keyRegex instanceof RegExp && preset.keyRegex.test(cleanKey);
        if (hitPrefix || hitRegex) {
          const urls = normalizeOpenAIBaseUrl(preset.baseUrl);
          return buildDetected(preset, urls, hitRegex && !hitPrefix ? 'regex' : 'prefix');
        }
      }
    }

    // 3. Keyword match on user label
    if (lowerLabel) {
      for (const preset of Object.values(CUSTOM_PROVIDER_PRESETS)) {
        const hitKw =
          (preset.keywords || []).some((kw) => lowerLabel.includes(kw)) ||
          (preset.id === 'fal' && lowerLabel === 'fal');
        if (hitKw) {
          const urls = normalizeOpenAIBaseUrl(preset.baseUrl);
          return buildDetected(preset, urls, 'label');
        }
      }
    }

    // 4. Unknown provider without prefix or keyword -> auto-probe when testing
    return {
      providerId: 'unknown',
      providerLabel: 'Tự dò khi Thử',
      baseUrl: '',
      chatCompletionsUrl: '',
      modelsUrl: '',
      bigModel: '',
      fallbackModel: '',
      authScheme: 'Bearer',
      fallbackModels: [],
      fastModels: [],
      source: 'probe',
      needsProbe: true
    };
  }

  function isLikelyAudioCapableCustomModel(modelId) {
    const m = String(modelId || '').toLowerCase();
    if (!m) return false;
    return /(gemini-2\.5|gemini-3|gemini-4|gpt-4o-audio|gpt-audio|qwen.*omni|voxtral|gemma-3n|ultravox|phi-4-multimodal)/.test(m);
  }

  function isNonChatCustomModel(modelId, allowAudioInput = false) {
    const m = String(modelId || '').toLowerCase();
    if (!m) return true;
    if (allowAudioInput && isLikelyAudioCapableCustomModel(m) && !/(tts|whisper|realtime|transcribe)/.test(m)) {
      return false;
    }
    return /(whisper|tts|audio|speech|embed|embedding|rerank|moderation|guard|shield|flux|stable-diffusion|dall-e|imagen|sora|veo|video|ocr|vision-preview-only|transcribe|realtime|bge-|e5-|nomic-embed|text-embedding|jina-embeddings|distil-whisper|playai-tts|kokoro|orpheus)/.test(m);
  }

  function inferOpenAIAudioFormat(mimeType) {
    const m = String(mimeType || '').toLowerCase();
    if (m.includes('wav')) return 'wav';
    if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
    if (m.includes('mp4') || m.includes('m4a')) return 'mp4';
    if (m.includes('ogg')) return 'ogg';
    if (m.includes('webm')) return 'webm';
    return 'wav';
  }

  function isFreeOpenRouterModel(itemOrId) {
    if (!itemOrId) return false;
    const id = typeof itemOrId === 'string'
      ? itemOrId.trim().toLowerCase()
      : String(itemOrId.id || itemOrId.name || '').trim().toLowerCase();
    if (!id) return false;
    if (id === 'openrouter/free' || id.endsWith(':free')) return true;
    if (typeof itemOrId === 'object' && itemOrId.pricing && typeof itemOrId.pricing === 'object') {
      const pPrompt = parseFloat(itemOrId.pricing.prompt);
      const pComp = parseFloat(itemOrId.pricing.completion);
      if (Number.isFinite(pPrompt) && Number.isFinite(pComp) && pPrompt === 0 && pComp === 0) {
        return true;
      }
    }
    return false;
  }

  function rankCustomModel(modelId, taskType = 'default', providerId = '') {
    const m = String(modelId || '').toLowerCase();
    const profile = getTaskProfile(taskType);
    const preferFast = !!profile.preferFastCustom;
    const requiresAudio = !!profile.requiresAudioInput;
    const preset = CUSTOM_PROVIDER_PRESETS[providerId];
    let score = 60;

    if (requiresAudio) {
      if (isLikelyAudioCapableCustomModel(m)) score -= 70;
      else score += 45;
    }

    // On OpenRouter, ALWAYS rank :free / openrouter/free models strictly ahead of any paid model
    if (providerId === 'openrouter') {
      if (isFreeOpenRouterModel(m)) {
        score -= 50;
      } else {
        score += 120;
      }
    } else if (m.includes(':free')) {
      score -= 24;
    }

    // Curated preset boost
    if (preset) {
      const list = preferFast ? (preset.fastModels || preset.fallbackModels) : preset.fallbackModels;
      const idx = (list || []).findIndex((x) => x.toLowerCase() === m);
      if (idx >= 0) score -= (28 - Math.min(20, idx * 3));
    }

    // OpenRouter auto-free router: #1 for fast tasks, reliable safety-net for story tasks
    if (m === 'openrouter/free') {
      score -= preferFast ? 36 : 12;
    }

    // Task-specific capability tiering
    if (preferFast) {
      // Lightweight tasks (`assistant`, `word_lookup`): prioritize fast, low-latency, responsive models
      if (/(flash-lite|4\.5-flash|4-flash|instant|gemma-3-12b|gemma-3-4b|gemma-2-9b|llama-3\.1-8b|llama-3\.2-3b|gpt-oss-20b|mistral-small|nemo|qwen.*(7b|8b|14b))/.test(m)) {
        score -= 24;
      } else if (/(flash|mini|small|lite|air|haiku|8b|9b|12b|14b|20b|24b)/.test(m)) {
        score -= 16;
      }
      if (m.includes('qwen') || m.includes('gemma') || m.includes('glm') || m.includes('llama') || m.includes('gpt-oss')) {
        score -= 8;
      }
      // Keep heavy/slow reasoning giants in the upgrade tier (tried if fast tier fails/empty)
      if (/(235b|405b|120b|reasoner|deepseek-r1|qwq|thinking|opus)/.test(m)) {
        score += 18;
      } else if (/(70b|72b)/.test(m)) {
        score += 6;
      }
    } else {
      // Heavy narrative/adaptation/reasoning tasks (`story`, `adapt`, `sandbox`, `forge`):
      // Prioritize strong long-context & Chinese-fluent models (Qwen, DeepSeek, Llama-70B/4, GPT-OSS, Gemma-27B)
      if (/(qwen3-235b|qwen.*(72b|32b|30b|235b)|qwen-2\.5-72b|qwen2\.5-72b)/.test(m)) score -= 28;
      else if (m.includes('qwen')) score -= 18;

      if (/(deepseek-chat|deepseek-v3|deepseek-r1)/.test(m)) score -= 24;
      else if (m.includes('deepseek')) score -= 16;

      if (/(llama-3\.3-70b|llama-3\.1-70b|llama-4)/.test(m)) score -= 22;
      else if (m.includes('llama')) score -= 10;

      if (/(gpt-oss-120b|gpt-oss-20b|gpt-4o|gpt-4\.1)/.test(m)) score -= 20;
      if (/(gemma-3-27b|gemma-2-27b)/.test(m)) score -= 19;
      else if (m.includes('gemma')) score -= 11;

      if (/(glm-4\.5|glm-4-plus|glm-4-air|glm)/.test(m)) score -= 17;
      if (/(mistral-large|mistral-small-3\.1|mistral-small-24b)/.test(m)) score -= 15;

      // Strong size / instruction-following bonus
      if (/(235b|120b|72b|70b|32b|27b|24b|plus|large|versatile|pro|v3)/.test(m)) score -= 8;
      // Keep tiny models as downgrade fallback only
      if (/(1b|3b|4b|7b|8b|instant)/.test(m)) score += 14;
      // Pure thinking-only models slightly below standard chat models to avoid token budget exhaustion
      if (/(reasoner|deepseek-r1|qwq|thinking)/.test(m)) score += 8;
    }

    // Penalize deprecated or experimental preview suffixes slightly
    if (/(deprecated|legacy|preview-0\d|beta|free-beta)/.test(m)) score += 6;
    return score;
  }

  function buildOpenAIHeaders(apiKey, providerId, endpointUrl) {
    const cleanKey = String(apiKey || '').trim();
    const urlLower = String(endpointUrl || '').toLowerCase();
    const isFal = providerId === 'fal' || urlLower.includes('fal.run');
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': isFal ? `Key ${cleanKey}` : `Bearer ${cleanKey}`
    };
    if (providerId === 'openrouter' || urlLower.includes('openrouter.ai')) {
      const originPath = (global.location?.origin || 'https://github.io') + (global.location?.pathname || '/');
      headers['HTTP-Referer'] = originPath;
      headers['X-Title'] = 'Nhan Sinh Han Ngu';
    }
    return headers;
  }

  function parseModelsListResponse(data, providerId, taskType = 'default') {
    const rawArr = Array.isArray(data?.data)
      ? data.data
      : (Array.isArray(data?.models) ? data.models : (Array.isArray(data) ? data : []));

    const freeIds = [];
    const otherIds = [];

    rawArr.forEach((item) => {
      const id = typeof item === 'string'
        ? item.trim()
        : String(item?.id || item?.name || '').trim();
      if (!id || isNonChatCustomModel(id)) return;
      if (providerId === 'openrouter') {
        if (isFreeOpenRouterModel(item)) freeIds.push(id);
        else otherIds.push(id);
      } else {
        otherIds.push(id);
      }
    });

    // On OpenRouter, strictly prioritize FREE models (:free / openrouter/free / $0 pricing)
    // and exclude paid models whenever free models are present so we never trigger HTTP 402.
    let pool;
    if (providerId === 'openrouter' && freeIds.length > 0) {
      pool = [...new Set(freeIds)];
    } else {
      pool = [...new Set([...freeIds, ...otherIds])];
    }

    const sorted = pool.sort(
      (a, b) => rankCustomModel(a, taskType, providerId) - rankCustomModel(b, taskType, providerId)
    );
    // Keep up to 24 ranked models per key (covers full 20-model OpenRouter free catalog + fallbacks)
    return sorted.slice(0, 24);
  }

  async function fetchModelsFromEndpoint(baseUrl, apiKey, providerId, signal, timeoutMs = 8000) {
    const urls = normalizeOpenAIBaseUrl(baseUrl);
    if (!urls.modelsUrl || !apiKey) return { ok: false, status: 0, models: [] };
    try {
      const res = await fetchWithTimeout(
        urls.modelsUrl,
        {
          method: 'GET',
          headers: buildOpenAIHeaders(apiKey, providerId, urls.modelsUrl)
        },
        timeoutMs,
        signal
      );
      if (!res.ok) {
        return { ok: false, status: res.status, models: [] };
      }
      const data = await res.json().catch(() => null);
      const models = parseModelsListResponse(data, providerId, 'default');
      return { ok: true, status: res.status, models };
    } catch (e) {
      if (e && e.code === 'USER_CANCELLED') throw e;
      return { ok: false, status: 0, models: [], error: e };
    }
  }

  /**
   * Discover available models for a Custom Key (and auto-probe provider if Base URL is unknown).
   * Mutates/updates key metadata fields (`providerId`, `providerLabel`, `baseUrl`, `discoveredModels`, `modelsUpdatedAt`) cleanly.
   */
  async function discoverCustomModels(customKeyObj, signal = null, opts = {}) {
    if (!customKeyObj || !String(customKeyObj.key || '').trim()) {
      return { ok: false, models: [], providerId: 'unknown', providerLabel: 'Chưa nhận diện', baseUrl: '' };
    }
    const apiKey = String(customKeyObj.key).trim();
    const force = !!opts.force;
    const detected = detectCustomProvider(apiKey, customKeyObj.label, customKeyObj.customBaseUrl || customKeyObj.baseUrl || '');

    let resolvedProviderId = customKeyObj.providerId && customKeyObj.providerId !== 'unknown'
      ? customKeyObj.providerId
      : detected.providerId;
    let resolvedLabel = customKeyObj.providerLabel && customKeyObj.providerId !== 'unknown'
      ? customKeyObj.providerLabel
      : detected.providerLabel;
    let resolvedBaseUrl = normalizeOpenAIBaseUrl(customKeyObj.customBaseUrl || customKeyObj.baseUrl || detected.baseUrl).baseUrl;

    // Auto-probe when key has no prefix/keyword/explicit URL
    if (!resolvedBaseUrl) {
      emitLog('info', `Custom (${customKeyObj.label || 'Key'})`, 'Không có tiền tố riêng -> tự động dò nhà cung cấp qua /models...');
      for (const probePid of AUTO_PROBE_PROVIDER_IDS) {
        const preset = CUSTOM_PROVIDER_PRESETS[probePid];
        if (!preset) continue;
        const probeRes = await fetchModelsFromEndpoint(preset.baseUrl, apiKey, probePid, signal, 6500);
        if (probeRes.ok) {
          resolvedProviderId = preset.id;
          resolvedLabel = preset.label;
          resolvedBaseUrl = preset.baseUrl;
          customKeyObj.providerId = resolvedProviderId;
          customKeyObj.providerLabel = resolvedLabel;
          customKeyObj.baseUrl = resolvedBaseUrl;
          const mergedProbe = [...new Set([...probeRes.models, ...preset.fallbackModels])];
          customKeyObj.discoveredModels = mergedProbe;
          customKeyObj.modelsUpdatedAt = Date.now();
          runtime.discoveredModels['cu_' + keyFingerprint(apiKey) + '_' + resolvedBaseUrl] = {
            models: mergedProbe,
            ts: Date.now()
          };
          emitLog('ok', `Custom (${customKeyObj.label || resolvedLabel})`, `Tự dò thành công ${resolvedLabel} (${mergedProbe.length} model).`);
          return {
            ok: true,
            models: mergedProbe,
            providerId: resolvedProviderId,
            providerLabel: resolvedLabel,
            baseUrl: resolvedBaseUrl
          };
        }
      }
      return {
        ok: false,
        models: [],
        providerId: 'unknown',
        providerLabel: 'Không rõ nhà cung cấp',
        baseUrl: ''
      };
    }

    // Keep metadata synced
    customKeyObj.providerId = resolvedProviderId;
    customKeyObj.providerLabel = resolvedLabel;
    customKeyObj.baseUrl = resolvedBaseUrl;

    const fp = 'cu_' + keyFingerprint(apiKey) + '_' + resolvedBaseUrl;
    const cached = runtime.discoveredModels[fp];
    if (!force && cached && Date.now() - cached.ts < 15 * 60 * 1000 && cached.models.length) {
      return {
        ok: true,
        models: cached.models,
        providerId: resolvedProviderId,
        providerLabel: resolvedLabel,
        baseUrl: resolvedBaseUrl
      };
    }

    const preset = CUSTOM_PROVIDER_PRESETS[resolvedProviderId];
    const presetFallbacks = preset ? [...preset.fallbackModels] : [];
    const isFalProvider = resolvedProviderId === 'fal' || /fal\.run|fal\.ai/i.test(resolvedBaseUrl);

    // Fal.ai does not expose an OpenAI /models listing endpoint (returns 404); use curated defaults directly
    if (isFalProvider) {
      const pinnedModel = String(customKeyObj.customModel || '').trim();
      const deduped = [
        ...new Set([
          ...(pinnedModel && pinnedModel !== 'google/gemini-2.5-pro' ? [pinnedModel] : []),
          ...presetFallbacks
        ].filter(Boolean))
      ];
      customKeyObj.discoveredModels = deduped;
      customKeyObj.modelsUpdatedAt = Date.now();
      runtime.discoveredModels[fp] = { models: deduped, ts: Date.now() };
      return {
        ok: true,
        status: 200,
        models: deduped,
        providerId: 'fal',
        providerLabel: resolvedLabel || 'Fal.ai',
        baseUrl: resolvedBaseUrl
      };
    }

    const fetched = await fetchModelsFromEndpoint(resolvedBaseUrl, apiKey, resolvedProviderId, signal, 8000);

    const combined = [
      ...(customKeyObj.customModel ? [String(customKeyObj.customModel).trim()] : []),
      ...(fetched.models || []),
      ...presetFallbacks
    ].filter(Boolean);
    const deduped = [...new Set(combined)];

    if (deduped.length) {
      customKeyObj.discoveredModels = deduped;
      customKeyObj.modelsUpdatedAt = Date.now();
      runtime.discoveredModels[fp] = { models: deduped, ts: Date.now() };
      if (fetched.ok && fetched.models.length) {
        emitLog('info', `Custom (${customKeyObj.label || resolvedLabel})`, `Đã lấy ${fetched.models.length} model từ /models (${resolvedLabel}).`);
      }
    }

    return {
      ok: fetched.ok || deduped.length > 0,
      status: fetched.status,
      models: deduped,
      providerId: resolvedProviderId,
      providerLabel: resolvedLabel,
      baseUrl: resolvedBaseUrl
    };
  }

  function getCustomKeyAllModels(customKeyObj, taskType = 'default') {
    if (!customKeyObj) return [];
    const detected = detectCustomProvider(customKeyObj.key, customKeyObj.label, customKeyObj.customBaseUrl || customKeyObj.baseUrl || '');
    const providerId = customKeyObj.providerId && customKeyObj.providerId !== 'unknown'
      ? customKeyObj.providerId
      : detected.providerId;
    const preset = CUSTOM_PROVIDER_PRESETS[providerId];
    const profile = getTaskProfile(taskType);

    const pinned = String(customKeyObj.customModel || '').trim();
    const discovered = Array.isArray(customKeyObj.discoveredModels) ? customKeyObj.discoveredModels : [];
    const presetList = preset
      ? (profile.preferFastCustom ? [...(preset.fastModels || []), ...preset.fallbackModels] : [...preset.fallbackModels])
      : [];

    const allowAudio = !!profile.requiresAudioInput;
    let discoveredClean = [...new Set(discovered)].filter((m) => m && !isNonChatCustomModel(m, allowAudio));
    let presetClean = [...new Set(presetList)].filter((m) => m && !isNonChatCustomModel(m, allowAudio) && !discoveredClean.includes(m));

    // On OpenRouter, auto-filter out stale paid models (e.g. google/gemini-2.5-flash-lite without :free)
    // whenever free models are available, unless the user explicitly pinned that model in Advanced Options.
    if (providerId === 'openrouter') {
      const freeDisc = discoveredClean.filter((m) => isFreeOpenRouterModel(m));
      if (freeDisc.length > 0) {
        discoveredClean = freeDisc;
      }
      presetClean = presetClean.filter((m) => isFreeOpenRouterModel(m));
    }

    // On Fal.ai, strip deprecated google/gemini-2.5-pro from stale cached lists (causes HTTP 404)
    if (providerId === 'fal') {
      discoveredClean = discoveredClean.filter((m) => m !== 'google/gemini-2.5-pro');
      presetClean = presetClean.filter((m) => m !== 'google/gemini-2.5-pro');
    }

    // For explicit 2-tier providers (Grok xAI, Fal.ai), strictly enforce Big -> Fallback (heavy tasks)
    // and Fallback -> Big (light tasks) right at the front of the queue.
    if (preset && preset.bigModel && preset.fallbackModel && (providerId === 'xai' || providerId === 'fal')) {
      const primaryTier = profile.preferFastCustom
        ? [...(preset.fastModels || [preset.fallbackModel, preset.bigModel])]
        : [...(preset.fallbackModels || [preset.bigModel, preset.fallbackModel])];
      const extras = [...discoveredClean, ...presetClean].filter((m) => !primaryTier.includes(m));
      const tieredPool = [...new Set([...primaryTier, ...extras])];
      if (pinned) {
        return [pinned, ...tieredPool.filter((m) => m !== pinned)];
      }
      return tieredPool;
    }

    // Prioritize live /models discovered on this key ahead of unverified static preset fallbacks
    discoveredClean.sort((a, b) => rankCustomModel(a, taskType, providerId) - rankCustomModel(b, taskType, providerId));
    presetClean.sort((a, b) => rankCustomModel(a, taskType, providerId) - rankCustomModel(b, taskType, providerId));
    const pool = [...discoveredClean, ...presetClean];

    if (pinned) {
      const withoutPinned = pool.filter((m) => m !== pinned);
      return [pinned, ...withoutPinned];
    }
    return pool;
  }

  function getCustomKeyCooldownSummary(customKeyObj, taskType = 'default') {
    if (!customKeyObj || !customKeyObj.key) {
      return { available: [], cooling: [], allCooling: false, totalModels: 0 };
    }
    const apiKey = String(customKeyObj.key).trim();
    const models = getCustomKeyAllModels(customKeyObj, taskType);
    const now = Date.now();
    const cooling = [];
    const available = [];

    models.forEach((m) => {
      const pair = makeKeyModelPair(apiKey, m);
      if (runtime.keyModelDead.has(pair)) return;
      const rec = runtime.keyModelCooldowns[pair];
      if (rec && rec.until > now) {
        cooling.push({ model: m, remainSec: Math.ceil((rec.until - now) / 1000), reason: rec.reason });
      } else {
        available.push(m);
      }
    });

    return {
      available,
      cooling,
      allCooling: available.length === 0 && cooling.length > 0,
      totalModels: models.length
    };
  }

  function updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, extra = {}) {
    if (!customKeyObj) return;
    const summary = getCustomKeyCooldownSummary(customKeyObj, taskType);
    if (extra.status) {
      customKeyObj.status = extra.status;
    } else if (summary.allCooling) {
      customKeyObj.status = 'cooldown';
    } else if (summary.cooling.length > 0 && summary.available.length > 0) {
      customKeyObj.status = 'ok';
    }
    if (typeof extra.lastModel === 'string' && extra.lastModel) {
      customKeyObj.lastModel = extra.lastModel;
    }
    if (typeof extra.lastError === 'string') {
      customKeyObj.lastError = extra.lastError;
    }
    if (summary.allCooling) {
      const minRemain = Math.min(...summary.cooling.map((c) => c.remainSec)) * 1000;
      customKeyObj.cooldownUntil = Date.now() + Math.max(10000, minRemain);
    } else {
      customKeyObj.cooldownUntil = 0;
    }
    if (typeof onKeyMutate === 'function') onKeyMutate(customKeyObj);
  }

  async function getCustomCandidateModels(customKeyObj, signal, taskType = 'default', allowDiscover = true) {
    const apiKey = String(customKeyObj?.key || '').trim();
    const isEligible = (m) => {
      const pair = makeKeyModelPair(apiKey, m);
      if (runtime.keyModelDead.has(pair)) return false;
      return !isKeyModelCoolingDown(apiKey, m);
    };

    let allModels = getCustomKeyAllModels(customKeyObj, taskType);
    let active = allModels.filter(isEligible);
    if (active.length > 0 || !allowDiscover) {
      return active;
    }

    await discoverCustomModels(customKeyObj, signal, { force: false });
    allModels = getCustomKeyAllModels(customKeyObj, taskType);
    return allModels.filter(isEligible);
  }

  function promoteCustomHigherTier(queue, triedModels, customKeyObj, failedModel) {
    const apiKey = String(customKeyObj?.key || '').trim();
    // Pick strongest story-grade models on this key that aren't cooling/dead/tried
    const strongOrder = getCustomKeyAllModels(customKeyObj, 'story').slice(0, 4);
    for (let i = strongOrder.length - 1; i >= 0; i--) {
      const up = strongOrder[i];
      if (!up || up === failedModel || triedModels.has(up)) continue;
      if (runtime.keyModelDead.has(makeKeyModelPair(apiKey, up))) continue;
      if (isKeyModelCoolingDown(apiKey, up)) continue;
      const existingIdx = queue.indexOf(up);
      if (existingIdx >= 0) queue.splice(existingIdx, 1);
      queue.unshift(up);
      emitLog('info', `Custom (${customKeyObj.label || customKeyObj.providerLabel || 'Key'})`, `Tự động nâng cấp lên ${up} sau khi ${failedModel} gặp lỗi/rỗng.`);
    }
  }

  function isDeprecatedOrNonTextGeminiModel(name) {
    const m = String(name || '').toLowerCase();
    if (!m.includes('gemini')) return true;
    if (/(^|-)gemini-(1\.0|1\.5|2\.0|pro-vision)/.test(m)) return true;
    if (m === 'gemini-pro') return true;
    if (/(embedding|aqa|imagen|veo|tts|audio|live|transcribe|image|robotics|computer-use|decision|genie|lyria)/.test(m)) {
      return true;
    }
    return false;
  }

  function rankGeminiModel(name, taskType = 'default') {
    const m = String(name || '').toLowerCase();
    const profile = getTaskProfile(taskType);
    const idx = profile.models.indexOf(m);
    if (idx >= 0) return idx;
    if (m === 'gemini-4-hydrogen') return 10;
    if (m === 'gemini-3.1-flash-lite') return 11;
    if (m === 'gemini-2.5-flash') return 12;
    if (m === 'gemini-2.5-flash-lite') return 13;
    if (m.includes('flash-lite')) return 14;
    if (m.includes('flash') && !m.includes('exp')) return 15;
    if (m.includes('flash')) return 16;
    return 25;
  }

  function createDefaultConfig() {
    return {
      activeProvider: 'gemini',
      autoFallback: true,
      providers: {
        gemini: {
          apiKey: '',
          model: '',
          endpoint: PROVIDER_DEFAULTS.gemini.endpoint,
          lastStatus: 'ready',
          lastMessage: ''
        },
        openrouter: {
          apiKey: '',
          model: PROVIDER_DEFAULTS.openrouter.defaultModel,
          endpoint: PROVIDER_DEFAULTS.openrouter.endpoint,
          lastStatus: 'ready',
          lastMessage: ''
        },
        groq: {
          apiKey: '',
          model: PROVIDER_DEFAULTS.groq.defaultModel,
          endpoint: PROVIDER_DEFAULTS.groq.endpoint,
          lastStatus: 'ready',
          lastMessage: ''
        }
      },
      custom: {
        url: '',
        key: '',
        model: ''
      }
    };
  }

  function normalizeConfig(raw, legacyApi) {
    const def = createDefaultConfig();
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {
      activeProvider: PROVIDER_IDS.includes(src.activeProvider) ? src.activeProvider : def.activeProvider,
      autoFallback: src.autoFallback !== false,
      providers: {
        gemini: { ...def.providers.gemini, ...(src.providers?.gemini || {}) },
        openrouter: { ...def.providers.openrouter, ...(src.providers?.openrouter || {}) },
        groq: { ...def.providers.groq, ...(src.providers?.groq || {}) }
      },
      custom: { ...def.custom, ...(src.custom || {}) }
    };

    if (legacyApi && typeof legacyApi === 'object') {
      if (!out.providers.gemini.model && legacyApi.geminiCustomModel) {
        out.providers.gemini.model = String(legacyApi.geminiCustomModel).trim();
      }
      if (!out.providers.gemini.apiKey && Array.isArray(legacyApi.geminiKeys)) {
        const firstEnabled = legacyApi.geminiKeys.find((k) => k && k.enabled !== false && String(k.key || '').trim());
        if (firstEnabled) out.providers.gemini.apiKey = String(firstEnabled.key).trim();
      }
      const fb = legacyApi.fallback || {};
      if (!out.providers.openrouter.apiKey && fb.openrouterKey) {
        out.providers.openrouter.apiKey = String(fb.openrouterKey).trim();
      }
      if (fb.openrouterModel && out.providers.openrouter.model === def.providers.openrouter.model) {
        out.providers.openrouter.model = String(fb.openrouterModel).trim();
      }
      if (!out.providers.groq.apiKey && fb.groqKey) {
        out.providers.groq.apiKey = String(fb.groqKey).trim();
      }
      if (fb.groqModel && out.providers.groq.model === def.providers.groq.model) {
        out.providers.groq.model = String(fb.groqModel).trim();
      }
      if (!out.custom.url && legacyApi.custom?.url) out.custom.url = String(legacyApi.custom.url).trim();
      if (!out.custom.key && legacyApi.custom?.key) out.custom.key = String(legacyApi.custom.key).trim();
      if (!out.custom.model && legacyApi.custom?.model) out.custom.model = String(legacyApi.custom.model).trim();
    }

    PROVIDER_IDS.forEach((pid) => {
      const p = out.providers[pid];
      p.apiKey = String(p.apiKey || '').trim();
      p.model = String(p.model || '').trim();
      p.endpoint = validateEndpointUrl(p.endpoint, PROVIDER_DEFAULTS[pid].endpoint);
      if (p.lastStatus === 'testing') p.lastStatus = 'ready';
    });
    out.custom.url = out.custom.url ? validateEndpointUrl(out.custom.url, '') : '';
    out.custom.key = String(out.custom.key || '').trim();
    out.custom.model = String(out.custom.model || '').trim();

    return out;
  }

  function loadConfig(legacyApi) {
    try {
      const raw = global.localStorage.getItem(PROVIDER_STORAGE_KEY);
      if (raw) {
        return normalizeConfig(JSON.parse(raw), legacyApi);
      }
    } catch (_) {
      // ignore corrupted localStorage entry
    }
    return normalizeConfig(null, legacyApi);
  }

  function saveConfig(cfg) {
    const clean = normalizeConfig(cfg, null);
    try {
      global.localStorage.setItem(PROVIDER_STORAGE_KEY, JSON.stringify(clean));
    } catch (_) {
      // ignore storage quota errors
    }
    return clean;
  }

  function clearProviderKey(cfg, providerId) {
    const next = normalizeConfig(cfg, null);
    if (next.providers[providerId]) {
      next.providers[providerId].apiKey = '';
      next.providers[providerId].lastStatus = 'ready';
      next.providers[providerId].lastMessage = 'Đã xóa API Key khỏi thiết bị.';
    }
    return saveConfig(next);
  }

  function clearAllKeys(cfg) {
    const next = normalizeConfig(cfg, null);
    PROVIDER_IDS.forEach((pid) => {
      next.providers[pid].apiKey = '';
      next.providers[pid].lastStatus = 'ready';
      next.providers[pid].lastMessage = '';
    });
    next.custom.key = '';
    next.custom.url = '';
    next.custom.model = '';
    return saveConfig(next);
  }

  function makeTaggedError(code, providerLabel, message, status = 0) {
    const prefix = providerLabel ? `[${providerLabel}] ` : '';
    const finalMsg = message.startsWith('[') ? message : `${prefix}${message}`;
    const err = new Error(finalMsg);
    err.code = code;
    err.status = status;
    err.provider = providerLabel || '';
    return err;
  }

  function classifyError(providerLabel, status, bodyText, rawErr) {
    if (rawErr && rawErr.code === 'USER_CANCELLED') {
      return { code: 'USER_CANCELLED', status: 0, message: 'Người dùng đã hủy yêu cầu.' };
    }
    if (rawErr && rawErr.code === 'TIMEOUT') {
      return {
        code: 'TIMEOUT',
        status: 408,
        message: `[${providerLabel}] Hết thời gian chờ phản hồi (${rawErr.timeoutSec || 45}s). Vui lòng kiểm tra mạng hoặc thử lại.`
      };
    }

    const raw = String(bodyText || rawErr?.message || '').trim();
    const lower = raw.toLowerCase();

    if (
      !status &&
      (rawErr instanceof TypeError ||
        lower.includes('failed to fetch') ||
        lower.includes('networkerror') ||
        lower.includes('load failed') ||
        lower.includes('cors'))
    ) {
      return {
        code: 'NETWORK_CORS',
        status: 0,
        message: `[${providerLabel}] Lỗi kết nối mạng hoặc bị chặn CORS khi gọi tới máy chủ. Kiểm tra mạng Internet hoặc Endpoint.`
      };
    }

    if (lower.includes('proxy_generation_disabled')) {
      return {
        code: 'PROXY_GENERATION_DISABLED',
        status: status || 403,
        message: `[${providerLabel}] Endpoint proxy hiện tắt quyền tạo nội dung.`
      };
    }

    if (
      status === 401 ||
      (status === 400 &&
        (lower.includes('api_key_invalid') ||
          lower.includes('api key not valid') ||
          lower.includes('invalid api key') ||
          lower.includes('incorrect api key')))
    ) {
      return {
        code: 'AUTH_401',
        status: status || 401,
        message: `[${providerLabel}] API Key không hợp lệ hoặc đã hết hạn (HTTP ${status || 401}). Vui lòng kiểm tra lại key.`
      };
    }

    if (
      status === 402 ||
      lower.includes('insufficient credits') ||
      lower.includes('payment required') ||
      lower.includes('requires more credits')
    ) {
      return {
        code: 'PAYMENT_402',
        status: 402,
        message: `[${providerLabel}] Model yêu cầu trả phí / hết credit (HTTP 402).`
      };
    }

    if (status === 403) {
      return {
        code: 'AUTH_403',
        status: 403,
        message: `[${providerLabel}] API Key bị từ chối quyền truy cập hoặc chưa bật quyền cho model này (HTTP 403).`
      };
    }

    if (status === 404) {
      return {
        code: 'MODEL_404',
        status: 404,
        message: `[${providerLabel}] Không tìm thấy model hoặc đường dẫn endpoint không đúng (HTTP 404).`
      };
    }

    if (status === 429) {
      return {
        code: 'QUOTA_429',
        status: 429,
        message: `[${providerLabel}] Vượt giới hạn tốc độ hoặc hết hạn mức quota (HTTP 429).`
      };
    }

    if (status === 400) {
      return {
        code: 'BAD_REQUEST_400',
        status: 400,
        message: `[${providerLabel}] Yêu cầu không hợp lệ (HTTP 400): ${raw.slice(0, 150) || 'Kiểm tra tên model hoặc định dạng JSON.'}`
      };
    }

    if (status === 500 || status === 502 || status === 503 || status === 504) {
      return {
        code: 'OVERLOAD_5XX',
        status,
        message: `[${providerLabel}] Máy chủ đang quá tải hoặc bảo trì tạm thời (HTTP ${status}).`
      };
    }

    return {
      code: `HTTP_${status || 'ERR'}`,
      status: status || 0,
      message: `[${providerLabel}] Lỗi kết nối (HTTP ${status || 'Network'}): ${raw.slice(0, 160) || 'Không nhận được phản hồi hợp lệ.'}`
    };
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 45000, externalSignal = null) {
    const ctrl = new AbortController();
    let timedOut = false;
    const sec = Math.max(1, Math.round(timeoutMs / 1000));
    const timer = setTimeout(() => {
      timedOut = true;
      try { ctrl.abort(); } catch (_) {}
    }, timeoutMs);

    const onExternalAbort = () => {
      try { ctrl.abort(); } catch (_) {}
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        const err = new Error('USER_CANCELLED');
        err.code = 'USER_CANCELLED';
        throw err;
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } catch (e) {
      if (e && e.name === 'AbortError') {
        if (externalSignal && externalSignal.aborted) {
          const err = new Error('USER_CANCELLED');
          err.code = 'USER_CANCELLED';
          throw err;
        }
        if (timedOut) {
          const err = new Error(`Hết thời gian chờ (${sec}s).`);
          err.code = 'TIMEOUT';
          err.timeoutSec = sec;
          throw err;
        }
      }
      throw e;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  function stripReasoningTags(text) {
    let s = String(text || '');
    if (!s) return '';
    // Remove closed <think>...</think> or <reasoning>...</reasoning> blocks from reasoning models (Qwen3, DeepSeek-R1, GPT-OSS)
    s = s.replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '').trim();
    // Handle unclosed leading <think>... before a JSON block
    if (/^<(?:think|reasoning)>/i.test(s)) {
      const jsonStart = s.search(/```(?:json)?\s*\{|\{\s*"/);
      if (jsonStart > 0) {
        s = s.slice(jsonStart).trim();
      }
    }
    return s;
  }

  function extractCleanJSON(text) {
    if (!text || typeof text !== 'string') {
      const err = new Error('JSON_ERROR: Phản hồi AI rỗng.');
      err.code = 'JSON_ERROR';
      throw err;
    }
    let cleaned = stripReasoningTags(text).trim();
    const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) cleaned = fence[1].trim();

    try {
      return JSON.parse(cleaned);
    } catch (_) {
      // continue
    }

    const tryParseSlice = (openCh, closeCh) => {
      const first = cleaned.indexOf(openCh);
      const last = cleaned.lastIndexOf(closeCh);
      if (first === -1 || last <= first) return null;
      const slice = cleaned.slice(first, last + 1);
      try {
        return JSON.parse(slice);
      } catch (_) {
        const noTrailing = slice.replace(/,\s*([}\]])/g, '$1');
        try {
          return JSON.parse(noTrailing);
        } catch (_) {
          return null;
        }
      }
    };

    const firstArr = cleaned.indexOf('[');
    const firstObj = cleaned.indexOf('{');
    const order = firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)
      ? [['[', ']'], ['{', '}']]
      : [['{', '}'], ['[', ']']];
    for (const [o, c] of order) {
      const parsed = tryParseSlice(o, c);
      if (parsed !== null) return parsed;
    }

    const err = new Error('JSON_ERROR: Phản hồi AI chưa đúng cấu trúc JSON hoặc bị cắt giữa chừng.');
    err.code = 'JSON_ERROR';
    throw err;
  }

  let probePromise = null;

  async function probeServerBackend(force = false) {
    if (!force && runtime.serverChecked) {
      return {
        serverBackendAvailable: runtime.serverBackendAvailable,
        serverGeminiReady: runtime.serverGeminiReady,
        serverDefaultModel: runtime.serverDefaultModel
      };
    }
    if (!force && probePromise) return probePromise;
    probePromise = (async () => {
      try {
        const res = await fetchWithTimeout('./api/gemini/status', { method: 'GET' }, 4000);
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !ctype.includes('application/json')) {
          runtime.serverBackendAvailable = false;
          runtime.serverGeminiReady = false;
          runtime.serverChecked = true;
          return { serverBackendAvailable: false, serverGeminiReady: false };
        }
        const data = await res.json();
        if (typeof data?.serverConfigured === 'boolean') {
          runtime.serverBackendAvailable = true;
          runtime.serverGeminiReady = !!data.serverConfigured;
          if (data.defaultModel) runtime.serverDefaultModel = String(data.defaultModel);
        } else {
          runtime.serverBackendAvailable = false;
          runtime.serverGeminiReady = false;
        }
      } catch (_) {
        runtime.serverBackendAvailable = false;
        runtime.serverGeminiReady = false;
      }
      runtime.serverChecked = true;
      return {
        serverBackendAvailable: runtime.serverBackendAvailable,
        serverGeminiReady: runtime.serverGeminiReady,
        serverDefaultModel: runtime.serverDefaultModel
      };
    })();
    try {
      return await probePromise;
    } finally {
      probePromise = null;
    }
  }

  async function discoverGeminiModelsServer(apiKey, signal) {
    const fp = 'srv_' + keyFingerprint(apiKey);
    const cached = runtime.discoveredModels[fp];
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.models;

    try {
      const res = await fetchWithTimeout(
        './api/gemini/models',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(apiKey ? { apiKey } : {})
        },
        8000,
        signal
      );
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ctype.includes('application/json')) return [];
      const data = await res.json();
      const list = (Array.isArray(data.models) ? data.models : [])
        .map((n) => String(n || '').replace(/^models\//, ''))
        .filter((n) => n && !isDeprecatedOrNonTextGeminiModel(n));
      const sorted = [...new Set(list)].sort((a, b) => rankGeminiModel(a) - rankGeminiModel(b));
      runtime.discoveredModels[fp] = { models: sorted, ts: Date.now() };
      return sorted;
    } catch (_) {
      return [];
    }
  }

  async function discoverGeminiModelsDirect(apiKey, endpointBase, signal) {
    if (!apiKey) return [];
    const base = validateEndpointUrl(endpointBase, PROVIDER_DEFAULTS.gemini.endpoint);
    const fp = 'dir_' + keyFingerprint(apiKey) + '_' + base;
    const cached = runtime.discoveredModels[fp];
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.models;

    try {
      const res = await fetchWithTimeout(
        `${base}?pageSize=50`,
        {
          method: 'GET',
          headers: { 'x-goog-api-key': apiKey }
        },
        8000,
        signal
      );
      if (!res.ok) return [];
      const data = await res.json();
      const rawModels = Array.isArray(data.models) ? data.models : [];
      const list = rawModels
        .filter((m) => {
          const methods = m.supportedGenerationMethods || [];
          return !methods.length || methods.includes('generateContent');
        })
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((n) => n && !isDeprecatedOrNonTextGeminiModel(n));
      const sorted = [...new Set(list)].sort((a, b) => rankGeminiModel(a) - rankGeminiModel(b));
      runtime.discoveredModels[fp] = { models: sorted, ts: Date.now() };
      return sorted;
    } catch (_) {
      return [];
    }
  }

  async function getGeminiCandidateModels(apiKey, customModel, endpointBase, useServer, signal, taskType = 'default', skipDiscovery = false) {
    const cleanCustom = String(customModel || '').trim();
    const profile = getTaskProfile(taskType);

    const baseList = [
      ...(cleanCustom ? [cleanCustom] : []),
      ...profile.models,
      ...(useServer && runtime.serverDefaultModel ? [runtime.serverDefaultModel] : []),
      ...GEMINI_DEFAULT_MODELS
    ].filter((m) => m && !isDeprecatedOrNonTextGeminiModel(m));

    const dedupedBase = [...new Set(baseList)];
    const isEligible = (m) => {
      if (runtime.deadModels.has(m)) return false;
      const pair = makeKeyModelPair(apiKey, m);
      if (runtime.keyModelDead.has(pair)) return false;
      return !isKeyModelCoolingDown(apiKey, m);
    };

    const activeBase = dedupedBase.filter(isEligible);
    if (activeBase.length > 0 || skipDiscovery) {
      return activeBase;
    }

    // If all configured Gemini base models on this key are currently in 429/5xx cooldown (not 404 dead),
    // do NOT spam /models discovery with extra preview models — return [] immediately so router fails over fast!
    const allCoolingOnBase = dedupedBase.length > 0 && dedupedBase.some((m) => isKeyModelCoolingDown(apiKey, m));
    if (allCoolingOnBase) {
      return [];
    }

    const discovered = useServer
      ? await discoverGeminiModelsServer(apiKey, signal)
      : await discoverGeminiModelsDirect(apiKey, endpointBase, signal);

    const merged = [...new Set([...dedupedBase, ...discovered])]
      .sort((a, b) => rankGeminiModel(a, taskType) - rankGeminiModel(b, taskType));

    return merged.filter(isEligible);
  }

  function updateKeyUiStatus(keyObj, apiKey, taskType, onKeyMutate, extra = {}) {
    if (!keyObj) return;
    const summary = getKeyCooldownSummary(apiKey, taskType);
    if (extra.status) {
      keyObj.status = extra.status;
    } else if (summary.allCooling) {
      keyObj.status = 'cooldown';
    } else if (summary.cooling.length > 0 && summary.available.length > 0) {
      keyObj.status = 'ok';
    }
    if (typeof extra.lastModel === 'string' && extra.lastModel) {
      keyObj.lastModel = extra.lastModel;
    }
    if (typeof extra.lastError === 'string') {
      keyObj.lastError = extra.lastError;
    }
    if (summary.allCooling) {
      const minRemain = Math.min(...summary.cooling.map((c) => c.remainSec)) * 1000;
      keyObj.cooldownUntil = Date.now() + Math.max(10000, minRemain);
    } else {
      keyObj.cooldownUntil = 0;
    }
    if (typeof onKeyMutate === 'function') onKeyMutate(keyObj);
  }

  async function callGeminiSingleKey(keyObj, providerCfg, systemPrompt, userPrompt, opts = {}) {
    const {
      expectJson = false,
      maxTokens = 4096,
      timeoutMs = 50000,
      signal = null,
      onProgress = null,
      isTest = false,
      onKeyMutate = null,
      taskType = 'default',
      audioPart = null
    } = opts;

    const profile = getTaskProfile(taskType);
    const apiKey = keyObj && keyObj.key ? String(keyObj.key).trim() : '';
    const isCustomKey = !!apiKey;
    const keyLabel = isCustomKey ? (keyObj.label || 'Gemini') : 'Server';
    const providerTag = isCustomKey ? `Gemini (${keyLabel})` : 'Gemini Server';
    const endpointBase = validateEndpointUrl(providerCfg?.endpoint, PROVIDER_DEFAULTS.gemini.endpoint);
    const hasCustomEndpoint = endpointBase !== PROVIDER_DEFAULTS.gemini.endpoint;
    const useServer = runtime.serverBackendAvailable && !hasCustomEndpoint && (!isCustomKey || runtime.serverBackendAvailable);

    if (!useServer && !isCustomKey) {
      throw makeTaggedError(
        'NO_API_KEY',
        'Gemini',
        'Chưa nhập API Key Gemini. Mở Studio → API & Dữ liệu để dán key của bạn.',
        401
      );
    }

    const candidates = await getGeminiCandidateModels(
      apiKey,
      providerCfg?.model || '',
      endpointBase,
      useServer,
      signal,
      taskType,
      isTest || taskType === 'word_lookup'
    );

    if (!candidates.length) {
      const summary = getKeyCooldownSummary(apiKey, taskType);
      const minSec = summary.cooling.length ? Math.min(...summary.cooling.map((c) => c.remainSec)) : 45;
      updateKeyUiStatus(keyObj, apiKey, taskType, onKeyMutate, {
        status: 'cooldown',
        lastError: `Tất cả model trên key này đang nghỉ (~${minSec}s)`
      });
      throw makeTaggedError(
        'QUOTA_429',
        providerTag,
        `Tất cả model trên ${providerTag} đang tạm nghỉ hạn mức (~${minSec}s).`,
        429
      );
    }

    const queue = [...candidates];
    const triedModels = new Set();
    let lastError = null;

    while (queue.length > 0) {
      const model = queue.shift();
      if (!model || triedModels.has(model)) continue;
      if (runtime.deadModels.has(model) || runtime.keyModelDead.has(makeKeyModelPair(apiKey, model))) continue;
      if (isKeyModelCoolingDown(apiKey, model)) continue;
      triedModels.add(model);

      let tokenBudget = isTest ? 64 : maxTokens;

      for (let retry = 0; retry < 3; retry++) {
        if (signal && signal.aborted) {
          const err = new Error('USER_CANCELLED');
          err.code = 'USER_CANCELLED';
          throw err;
        }

        if (onProgress) {
          onProgress(
            retry === 0
              ? `Đang gọi ${providerTag} · ${model}...`
              : `Đang thử lại ${providerTag} · ${model} (lần ${retry + 1})...`
          );
        }

        let res;
        try {
          if (useServer) {
            const payload = {
              userPrompt,
              systemPrompt: systemPrompt || '',
              model,
              taskType,
              expectJson: !!expectJson,
              maxTokens: tokenBudget,
              isTest: !!isTest
            };
            if (audioPart && audioPart.data) {
              payload.audioPart = {
                mimeType: String(audioPart.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm',
                data: String(audioPart.data)
              };
            }
            if (isCustomKey) payload.apiKey = apiKey;

            res = await fetchWithTimeout(
              './api/gemini/generate',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              },
              timeoutMs,
              signal
            );
          } else {
            const directUrl = `${endpointBase}/${encodeURIComponent(model)}:generateContent`;
            const userParts = [];
            if (audioPart && audioPart.data) {
              userParts.push({
                inlineData: {
                  mimeType: String(audioPart.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm',
                  data: String(audioPart.data)
                }
              });
            }
            userParts.push({ text: userPrompt });
            const directBody = {
              contents: [{ role: 'user', parts: userParts }],
              generationConfig: {
                ...(expectJson ? { responseMimeType: 'application/json' } : {}),
                ...(tokenBudget ? { maxOutputTokens: tokenBudget } : {})
              }
            };
            if (systemPrompt) {
              directBody.systemInstruction = { parts: [{ text: systemPrompt }] };
            }

            res = await fetchWithTimeout(
              directUrl,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': apiKey
                },
                body: JSON.stringify(directBody)
              },
              timeoutMs,
              signal
            );
          }
        } catch (netErr) {
          if (netErr && netErr.code === 'USER_CANCELLED') throw netErr;
          const info = classifyError(providerTag, 0, '', netErr);
          emitLog('err', providerTag, `${info.message} [${model}]`);
          const remNet = queue.filter((m) => !triedModels.has(m) && !isKeyModelCoolingDown(apiKey, m));
          if (remNet.length > 0 && !isTest) {
            notifyFallback({
              layer: 'model_downgrade',
              provider: providerTag,
              fromModel: model,
              toModel: remNet[0],
              reason: info.code === 'TIMEOUT' ? 'Timeout' : 'Lỗi mạng'
            });
          }
          lastError = makeTaggedError(info.code, providerTag, info.message, info.status);
          break;
        }

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          let msgRaw = errText;
          try {
            const parsed = JSON.parse(errText);
            msgRaw = parsed?.error?.message || parsed?.error || errText;
          } catch (_) {}
          const info = classifyError(providerTag, res.status, msgRaw);

          if (res.status === 404) {
            runtime.deadModels.add(model);
            emitLog('warn', `${providerTag}/${model}`, 'HTTP 404 -> bỏ qua model này, chuyển model kế tiếp.');
            lastError = makeTaggedError(info.code, providerTag, info.message, 404);
            break;
          }

          if (res.status === 403) {
            runtime.keyModelDead.add(makeKeyModelPair(apiKey, model));
            emitLog('warn', `${providerTag}/${model}`, 'HTTP 403 -> khóa riêng cặp Key+Model này, thử model khác.');
            lastError = makeTaggedError(info.code, providerTag, info.message, 403);
            break;
          }

          if (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
            markKeyModelCooldown(apiKey, model, 45000, `HTTP ${res.status}`);
            const rem5xx = queue.filter((m) => !triedModels.has(m) && !isKeyModelCoolingDown(apiKey, m));
            emitLog('warn', `${providerTag}/${model}`, `HTTP ${res.status} quá tải -> tạm né cặp Key+Model 45s, chuyển model kế tiếp.`);
            if (rem5xx.length > 0 && !isTest) {
              notifyFallback({
                layer: 'model_downgrade',
                provider: providerTag,
                fromModel: model,
                toModel: rem5xx[0],
                reason: `HTTP ${res.status}`
              });
            }
            lastError = makeTaggedError(info.code, providerTag, info.message, res.status);
            break;
          }

          if (res.status === 429) {
            const cooldownMs = parseRetryAfterMs(res, msgRaw, 60000);
            markKeyModelCooldown(apiKey, model, cooldownMs, 'HTTP 429');
            const sec = Math.ceil(cooldownMs / 1000);
            const remaining = queue.filter((m) => !triedModels.has(m) && !isKeyModelCoolingDown(apiKey, m));
            emitLog(
              'warn',
              `${providerTag}/${model}`,
              remaining.length > 0
                ? `HTTP 429 -> cooldown riêng [${model}] ${sec}s, chuyển ngay sang ${remaining[0]} trên cùng Key.`
                : `HTTP 429 -> cooldown riêng [${model}] ${sec}s, đã hết model dự phòng trên Key này.`
            );
            if (remaining.length > 0 && !isTest) {
              notifyFallback({
                layer: 'model_downgrade',
                provider: providerTag,
                fromModel: model,
                toModel: remaining[0],
                reason: 'HTTP 429'
              });
            }
            updateKeyUiStatus(keyObj, apiKey, taskType, onKeyMutate, {
              lastError: `${model} nghỉ ${sec}s${remaining.length ? ` (đã chuyển ${remaining[0]})` : ''}`
            });
            lastError = makeTaggedError(info.code, providerTag, info.message, 429);
            break;
          }

          if (res.status === 401 || info.code === 'AUTH_401') {
            if (isCustomKey && keyObj) {
              keyObj.status = 'error';
              keyObj.lastError = info.message;
              if (onKeyMutate) onKeyMutate(keyObj);
            }
            emitLog('err', providerTag, `${info.message} [${model}]`);
            throw makeTaggedError(info.code, providerTag, info.message, info.status);
          }

          emitLog('warn', `${providerTag}/${model}`, `${info.message} -> thử model khác.`);
          lastError = makeTaggedError(info.code, providerTag, info.message, info.status);
          break;
        }

        const data = await res.json();
        let text = '';
        let finish = 'STOP';
        let usedModel = model;

        if (useServer) {
          usedModel = data.model || model;
          finish = data.finishReason || 'STOP';
          text = String(data.text || '').trim();
        } else {
          const cand = data?.candidates?.[0];
          finish = cand?.finishReason || 'STOP';
          const parts = cand?.content?.parts || [];
          text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
        }

        if (finish === 'MAX_TOKENS' && !isTest) {
          emitLog('warn', `${providerTag}/${usedModel}`, `Gặp MAX_TOKENS (${tokenBudget}) -> tự tăng giới hạn token.`);
          tokenBudget = Math.min(16384, Math.round(tokenBudget * 1.8));
          if (retry < 2) continue;
          if (expectJson) {
            try {
              extractCleanJSON(text);
            } catch (_) {
              lastError = makeTaggedError('MAX_TOKENS', providerTag, `Model ${usedModel} bị cắt chữ trước khi đóng JSON.`, 502);
              promoteHigherTierIfAvailable(queue, triedModels, apiKey, profile, usedModel);
              break;
            }
          }
        }

        if (!text) {
          lastError = makeTaggedError('EMPTY_RESPONSE', providerTag, `Phản hồi rỗng (finishReason: ${finish}).`, 502);
          emitLog('warn', `${providerTag}/${usedModel}`, `${lastError.message} -> thử nâng/chuyển model dự phòng.`);
          promoteHigherTierIfAvailable(queue, triedModels, apiKey, profile, usedModel);
          break;
        }

        if (expectJson && !isTest) {
          try {
            extractCleanJSON(text);
          } catch (je) {
            emitLog('warn', `${providerTag}/${usedModel}`, `JSON chưa trọn vẹn -> tăng token & thử lại.`);
            tokenBudget = Math.min(16384, tokenBudget + 3072);
            lastError = makeTaggedError('JSON_ERROR', providerTag, je.message, 502);
            if (retry < 2) continue;
            promoteHigherTierIfAvailable(queue, triedModels, apiKey, profile, usedModel);
            break;
          }
        }

        clearKeyModelCooldown(apiKey, usedModel);
        updateKeyUiStatus(keyObj, apiKey, taskType, onKeyMutate, {
          status: 'ok',
          lastModel: usedModel,
          lastError: ''
        });
        emitLog('ok', providerTag, `Thành công · ${usedModel} [${profile.label}] (${finish})`);
        return { text, model: usedModel, provider: providerTag, providerId: 'gemini', taskType };
      }
    }

    throw lastError || makeTaggedError('ALL_MODELS_FAILED', providerTag, 'Tất cả model Gemini khả dụng đều đang nghỉ hạn mức hoặc không phản hồi.', 503);
  }

  function promoteHigherTierIfAvailable(queue, triedModels, apiKey, profile, failedModel) {
    const upgrades = Array.isArray(profile?.upgradeOrder) ? profile.upgradeOrder : [];
    for (let i = upgrades.length - 1; i >= 0; i--) {
      const up = upgrades[i];
      if (!up || up === failedModel || triedModels.has(up)) continue;
      if (runtime.deadModels.has(up) || runtime.keyModelDead.has(makeKeyModelPair(apiKey, up))) continue;
      if (isKeyModelCoolingDown(apiKey, up)) continue;
      const existingIdx = queue.indexOf(up);
      if (existingIdx >= 0) queue.splice(existingIdx, 1);
      queue.unshift(up);
      emitLog('info', 'Router', `Tự động nâng cấp lên ${up} sau khi ${failedModel} gặp lỗi/rỗng.`);
    }
  }

  function extractOpenAIMessageText(choice) {
    const content = choice?.message?.content;
    if (typeof content === 'string') {
      return content;
    }
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part.text === 'string') return part.text;
          if (part && part.text && typeof part.text.value === 'string') return part.text.value;
          return '';
        })
        .join('');
    }
    return '';
  }

  const FAL_ANY_LLM_ENDPOINT = 'https://fal.run/fal-ai/any-llm';

  function extractMessageTextPlain(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .map((part) => (typeof part === 'string' ? part : (part?.text || '')))
        .filter(Boolean)
        .join('\n');
    }
    return '';
  }

  /**
   * Direct Fal.ai `fal-ai/any-llm` endpoint adapter (used as automatic 404 fallback when
   * `fal.run/openrouter/router` returns HTTP 404, or when endpoint directly points to `fal-ai/any-llm`).
   */
  async function callFalAnyLlmDirect(providerLabel, apiKey, messages, opts = {}) {
    const {
      expectJson = false,
      timeoutMs = 45000,
      signal = null,
      onProgress = null,
      isTest = false,
      taskType = 'default',
      model = 'google/gemini-2.5-flash'
    } = opts;

    const cleanKey = String(apiKey || '').trim();
    const anyLlmModel = String(model || 'google/gemini-2.5-flash').trim() || 'google/gemini-2.5-flash';
    const headers = buildOpenAIHeaders(cleanKey, 'fal', FAL_ANY_LLM_ENDPOINT);

    const sysParts = [];
    const convParts = [];
    const msgList = Array.isArray(messages) ? messages : [];
    for (const m of msgList) {
      if (!m) continue;
      const role = String(m.role || 'user').toLowerCase();
      const txt = extractMessageTextPlain(m.content).trim();
      if (!txt) continue;
      if (role === 'system') {
        sysParts.push(txt);
      } else {
        convParts.push({ role, text: txt });
      }
    }

    const systemPromptText = sysParts.join('\n\n').trim();
    const promptText =
      convParts.length === 1 && convParts[0].role === 'user'
        ? convParts[0].text
        : convParts.map((c) => `${c.role === 'assistant' ? 'Assistant' : 'User'}: ${c.text}`).join('\n\n');

    const payload = {
      model: anyLlmModel,
      prompt: promptText || 'Hi'
    };
    if (systemPromptText) {
      payload.system_prompt = systemPromptText;
    }

    if (onProgress) {
      onProgress(`Đang gọi trực tiếp Fal.ai (any-llm · ${anyLlmModel})...`);
    }

    let res;
    try {
      res = await fetchWithTimeout(
        FAL_ANY_LLM_ENDPOINT,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        },
        timeoutMs,
        signal
      );
    } catch (netErr) {
      if (netErr && netErr.code === 'USER_CANCELLED') throw netErr;
      const info = classifyError(providerLabel, 0, '', netErr);
      emitLog('err', providerLabel, `${info.message} [fal-ai/any-llm]`);
      throw makeTaggedError(info.code, providerLabel, info.message, info.status);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let msgRaw = errText;
      try {
        const parsed = JSON.parse(errText);
        msgRaw = parsed?.error?.message || parsed?.detail || parsed?.message || errText;
      } catch (_) {}
      const info = classifyError(providerLabel, res.status, msgRaw);
      const err = makeTaggedError(info.code, providerLabel, info.message, info.status);
      err.rawMessage = msgRaw;
      err.response = res;
      throw err;
    }

    const data = await res.json();
    const rawOut =
      typeof data?.output === 'string' && data.output.trim()
        ? data.output
        : (extractOpenAIMessageText(data?.choices?.[0]) || String(data?.text || data?.response || ''));
    const text = stripReasoningTags(rawOut).trim();

    if (!text) {
      throw makeTaggedError('EMPTY_RESPONSE', providerLabel, 'Phản hồi rỗng từ Fal.ai (any-llm).', 502);
    }

    if (expectJson && !isTest) {
      extractCleanJSON(text);
    }

    const profile = getTaskProfile(taskType);
    emitLog('ok', providerLabel, `Thành công · fal-ai/any-llm (${anyLlmModel}) [${profile.label}]`);
    return {
      text,
      model: `fal-ai/any-llm (${anyLlmModel})`,
      provider: providerLabel,
      providerId: 'fal',
      taskType,
      usedFalAnyLlm: true
    };
  }

  async function callOpenAICompatible(providerId, providerLabel, endpoint, apiKey, model, systemPrompt, userPrompt, opts = {}) {
    const {
      expectJson = false,
      maxTokens = 4096,
      timeoutMs = 45000,
      signal = null,
      onProgress = null,
      isTest = false,
      taskType = 'default',
      audioPart = null
    } = opts;

    const cleanKey = String(apiKey || '').trim();
    const cleanModel = String(model || '').trim() || PROVIDER_DEFAULTS[providerId]?.defaultModel || '';
    const rawEndpointStr = String(endpoint || PROVIDER_DEFAULTS[providerId]?.endpoint || '').trim();

    // Direct call to Fal.ai any-llm if explicitly configured as endpoint
    if (/fal\.run\/fal-ai\/any-llm/i.test(rawEndpointStr)) {
      let effSys = systemPrompt || '';
      if (expectJson && !isTest && !/json/i.test(effSys + ' ' + userPrompt)) {
        effSys = (effSys ? effSys + '\n' : '') + 'Return ONLY valid JSON without markdown explanation.';
      }
      const msgs = [
        ...(effSys ? [{ role: 'system', content: effSys }] : []),
        { role: 'user', content: userPrompt }
      ];
      return callFalAnyLlmDirect(providerLabel, cleanKey, msgs, {
        expectJson,
        timeoutMs,
        signal,
        onProgress,
        isTest,
        taskType,
        model: cleanModel === 'google/gemini-2.5-pro' ? 'google/gemini-2.5-flash' : (cleanModel || 'google/gemini-2.5-flash')
      });
    }

    const normUrls = normalizeOpenAIBaseUrl(rawEndpointStr);
    const cleanEndpoint = normUrls.chatCompletionsUrl;

    if (!cleanKey) {
      throw makeTaggedError('NO_API_KEY', providerLabel, `Chưa nhập API Key cho ${providerLabel}.`, 401);
    }
    if (!cleanEndpoint) {
      throw makeTaggedError('INVALID_ENDPOINT', providerLabel, `Endpoint ${providerLabel} không hợp lệ (yêu cầu HTTPS).`, 400);
    }
    if (!cleanModel) {
      throw makeTaggedError('INVALID_MODEL', providerLabel, `Chưa chọn model cho ${providerLabel}.`, 400);
    }

    const headers = buildOpenAIHeaders(cleanKey, providerId, cleanEndpoint);

    let effectiveSystem = systemPrompt || '';
    if (expectJson && !isTest && !/json/i.test(effectiveSystem + ' ' + userPrompt)) {
      effectiveSystem = (effectiveSystem ? effectiveSystem + '\n' : '') + 'Return ONLY valid JSON without markdown explanation.';
    }

    let allowResponseFormat = !!(expectJson && !isTest);
    let mergeSystemIntoUser = false;
    let tokenBudget = isTest ? 16 : maxTokens;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal && signal.aborted) {
        const err = new Error('USER_CANCELLED');
        err.code = 'USER_CANCELLED';
        throw err;
      }

      if (onProgress) {
        onProgress(
          attempt === 0
            ? `Đang gọi ${providerLabel} · ${cleanModel}...`
            : `Đang thử lại ${providerLabel} (${cleanModel}) ở chế độ tương thích...`
        );
      }

      const buildUserContent = (txt) => {
        if (audioPart && (audioPart.wavBase64 || audioPart.data)) {
          const audioData = String(audioPart.wavBase64 || audioPart.data);
          const audioFormat = audioPart.wavBase64
            ? 'wav'
            : (audioPart.format || inferOpenAIAudioFormat(audioPart.mimeType));
          return [
            { type: 'text', text: txt },
            { type: 'input_audio', input_audio: { data: audioData, format: audioFormat } }
          ];
        }
        return txt;
      };

      const messages = mergeSystemIntoUser && effectiveSystem
        ? [{ role: 'user', content: buildUserContent(`${effectiveSystem}\n\n${userPrompt}`) }]
        : [
            ...(effectiveSystem ? [{ role: 'system', content: effectiveSystem }] : []),
            { role: 'user', content: buildUserContent(userPrompt) }
          ];

      const body = {
        model: cleanModel,
        messages,
        max_tokens: tokenBudget,
        temperature: expectJson ? 0.65 : 0.8
      };
      if (allowResponseFormat) {
        body.response_format = { type: 'json_object' };
      }

      let res;
      try {
        res = await fetchWithTimeout(
          cleanEndpoint,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
          },
          timeoutMs,
          signal
        );
      } catch (netErr) {
        if (netErr && netErr.code === 'USER_CANCELLED') throw netErr;
        const info = classifyError(providerLabel, 0, '', netErr);
        emitLog('err', providerLabel, `${info.message} [${cleanModel}]`);
        throw makeTaggedError(info.code, providerLabel, info.message, info.status);
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        let msgRaw = errText;
        try {
          const parsed = JSON.parse(errText);
          msgRaw = parsed?.error?.message || parsed?.message || errText;
        } catch (_) {}
        const rawLower = String(msgRaw || '').toLowerCase();

        // Detect text-only models rejecting audio input immediately (do not loop uselessly)
        if (
          audioPart &&
          (res.status === 400 || res.status === 422) &&
          /(input_audio|audio|modality|multimodal|content.*array|unsupported.*type|invalid.*part)/i.test(rawLower)
        ) {
          const audioErr = makeTaggedError(
            'UNSUPPORTED_AUDIO',
            providerLabel,
            `Model ${cleanModel} chưa hỗ trợ nhận file ghi âm trực tiếp.`,
            res.status
          );
          audioErr.rawMessage = msgRaw;
          audioErr.response = res;
          throw audioErr;
        }

        // Compatibility retry 1: model does not support response_format: json_object
        if ((res.status === 400 || res.status === 422) && allowResponseFormat && attempt < 2) {
          allowResponseFormat = false;
          emitLog('warn', providerLabel, `Model ${cleanModel} không hỗ trợ response_format -> thử lại JSON thuần.`);
          continue;
        }

        // Compatibility retry 2: model (e.g. Gemma 3 :free on OpenRouter) rejects developer/system role
        if (
          res.status === 400 &&
          effectiveSystem &&
          !mergeSystemIntoUser &&
          attempt < 2 &&
          /(developer instruction|system\s*role|system\s*message|not enabled|unsupported\s*role)/i.test(rawLower)
        ) {
          mergeSystemIntoUser = true;
          emitLog('warn', providerLabel, `Model ${cleanModel} không nhận role system -> gộp prompt vào user message và thử lại.`);
          continue;
        }

        const info = classifyError(providerLabel, res.status, msgRaw);
        const err = makeTaggedError(info.code, providerLabel, info.message, info.status);
        err.rawMessage = msgRaw;
        err.response = res;
        throw err;
      }

      const data = await res.json();
      const choice = data?.choices?.[0];
      const rawText =
        (typeof data?.output === 'string' && data.output.trim() ? data.output : '') ||
        extractOpenAIMessageText(choice);
      const text = stripReasoningTags(rawText).trim();
      const finish = choice?.finish_reason || 'stop';

      if (!text) {
        throw makeTaggedError('EMPTY_RESPONSE', providerLabel, `Phản hồi rỗng (finish_reason: ${finish}).`, 502);
      }

      if (expectJson && !isTest) {
        try {
          extractCleanJSON(text);
        } catch (je) {
          if (attempt < 1) {
            if (finish === 'length') {
              tokenBudget = Math.min(12288, Math.round(tokenBudget * 1.6));
              emitLog('warn', `${providerLabel}/${cleanModel}`, `JSON bị cắt ngắn (finish_reason=length) -> tăng max_tokens lên ${tokenBudget} và thử lại.`);
            } else if (allowResponseFormat) {
              allowResponseFormat = false;
              emitLog('warn', `${providerLabel}/${cleanModel}`, `JSON chưa chuẩn khi bật response_format -> thử lại JSON thuần.`);
            } else {
              throw je;
            }
            continue;
          }
          throw je;
        }
      }

      const profile = getTaskProfile(taskType);
      emitLog('ok', providerLabel, `Thành công · ${cleanModel} [${profile.label}] (${finish})`);
      return { text, model: cleanModel, provider: providerLabel, providerId, taskType };
    }

    throw makeTaggedError('FAILED', providerLabel, `Không nhận được phản hồi hợp lệ từ ${providerLabel}.`, 502);
  }

  /**
   * Call a single Custom OpenAI-Compatible Key with full multi-model task routing,
   * per-(Key + Model) HTTP 429/402/503 cooldown isolation, automatic downgrade & upgrade.
   */
  async function callCustomSingleKey(customKeyObj, systemPrompt, userPrompt, opts = {}) {
    const {
      expectJson = false,
      maxTokens = 4096,
      timeoutMs = 45000,
      signal = null,
      onProgress = null,
      isTest = false,
      onKeyMutate = null,
      taskType = 'default',
      audioPart = null
    } = opts;

    const apiKey = String(customKeyObj?.key || '').trim();
    const detected = detectCustomProvider(apiKey, customKeyObj?.label, customKeyObj?.customBaseUrl || customKeyObj?.baseUrl || '');
    const providerId = customKeyObj?.providerId && customKeyObj.providerId !== 'unknown'
      ? customKeyObj.providerId
      : detected.providerId;
    const providerBrand = customKeyObj?.providerLabel && customKeyObj.providerId !== 'unknown'
      ? customKeyObj.providerLabel
      : detected.providerLabel;
    const keyTitle = customKeyObj?.label ? `${providerBrand} (${customKeyObj.label})` : providerBrand;

    if (!apiKey) {
      throw makeTaggedError('NO_API_KEY', keyTitle, 'Custom API Key bị trống.', 401);
    }

    // Ensure Base URL & models are resolved (auto-probe if unknown)
    let baseUrl = normalizeOpenAIBaseUrl(customKeyObj?.customBaseUrl || customKeyObj?.baseUrl || detected.baseUrl).baseUrl;
    if (!baseUrl || (isTest && (!Array.isArray(customKeyObj.discoveredModels) || !customKeyObj.discoveredModels.length))) {
      const disc = await discoverCustomModels(customKeyObj, signal, { force: isTest });
      baseUrl = disc.baseUrl || baseUrl;
      if (onKeyMutate) onKeyMutate(customKeyObj);
    }

    if (!baseUrl) {
      const msg = 'Không tự nhận diện được nhà cung cấp. Hãy đặt Tên gợi nhớ (VD: Z.ai, DeepSeek, Mistral) hoặc mở Tùy chọn nâng cao nhập Base URL.';
      customKeyObj.status = 'error';
      customKeyObj.lastError = msg;
      if (onKeyMutate) onKeyMutate(customKeyObj);
      throw makeTaggedError('INVALID_ENDPOINT', keyTitle, msg, 400);
    }

    const activeProviderId = customKeyObj.providerId || providerId;
    const activeBrand = customKeyObj.providerLabel || providerBrand;
    const activeTag = customKeyObj.label ? `${activeBrand} (${customKeyObj.label})` : activeBrand;
    const profile = getTaskProfile(taskType);
    const isFalKeyEarly = activeProviderId === 'fal' || /fal\.run/i.test(baseUrl);

    // If this Fal.ai key previously saw 404 on openrouter/router, route directly to fal-ai/any-llm
    if (isFalKeyEarly && !audioPart && runtime.falDirectAnyLlmKeys.has(keyFingerprint(apiKey))) {
      let effSys = systemPrompt || '';
      if (expectJson && !isTest && !/json/i.test(effSys + ' ' + userPrompt)) {
        effSys = (effSys ? effSys + '\n' : '') + 'Return ONLY valid JSON without markdown explanation.';
      }
      const directMsgs = [
        ...(effSys ? [{ role: 'system', content: effSys }] : []),
        { role: 'user', content: userPrompt }
      ];
      const directRes = await callFalAnyLlmDirect(activeTag, apiKey, directMsgs, {
        expectJson,
        timeoutMs,
        signal,
        onProgress,
        isTest,
        taskType,
        model: 'google/gemini-2.5-flash'
      });
      updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
        status: 'ok',
        lastModel: directRes.model,
        lastError: ''
      });
      return {
        ...directRes,
        provider: activeTag,
        providerId: 'fal',
        customKeyId: customKeyObj.id
      };
    }

    const candidates = await getCustomCandidateModels(customKeyObj, signal, taskType, !isTest);
    if (!candidates.length) {
      const summary = getCustomKeyCooldownSummary(customKeyObj, taskType);
      if (summary.allCooling) {
        const minSec = Math.min(...summary.cooling.map((c) => c.remainSec));
        updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
          status: 'cooldown',
          lastError: `Tất cả model trên key này đang nghỉ (~${minSec}s)`
        });
        throw makeTaggedError('QUOTA_429', activeTag, `Tất cả model trên ${activeTag} đang tạm nghỉ hạn mức (~${minSec}s).`, 429);
      }
      const msg = 'Chưa tìm thấy model khả dụng. Hãy bấm Thử để dò /models hoặc nhập Model cố định trong Tùy chọn nâng cao.';
      updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, { status: 'error', lastError: msg });
      throw makeTaggedError('INVALID_MODEL', activeTag, msg, 400);
    }

    const queue = [...candidates];
    const triedModels = new Set();
    let lastError = null;
    let saw404OnFalRouter = false;
    const isFalKey = activeProviderId === 'fal' || /fal\.run/i.test(baseUrl);
    const maxModelsPerKey = isTest ? 5 : (audioPart ? 5 : 10);

    emitLog(
      'info',
      activeTag,
      `Định tuyến [${profile.label}] · ưu tiên ${queue[0]} (sẵn sàng ${queue.length} model).`
    );

    while (queue.length > 0 && triedModels.size < maxModelsPerKey) {
      const model = queue.shift();
      if (!model || triedModels.has(model)) continue;
      const pair = makeKeyModelPair(apiKey, model);
      if (runtime.keyModelDead.has(pair)) continue;
      if (audioPart && runtime.keyModelNoAudio.has(pair)) continue;
      if (isKeyModelCoolingDown(apiKey, model)) continue;
      triedModels.add(model);

      try {
        const res = await callOpenAICompatible(
          activeProviderId,
          activeTag,
          baseUrl,
          apiKey,
          model,
          systemPrompt,
          userPrompt,
          {
            expectJson,
            maxTokens,
            timeoutMs,
            signal,
            onProgress,
            isTest,
            taskType,
            audioPart
          }
        );

        clearKeyModelCooldown(apiKey, model);
        updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
          status: 'ok',
          lastModel: res.model || model,
          lastError: ''
        });
        return {
          ...res,
          provider: activeTag,
          providerId: activeProviderId,
          customKeyId: customKeyObj.id
        };
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        lastError = e;

        if (e && e.code === 'UNSUPPORTED_AUDIO') {
          runtime.keyModelNoAudio.add(pair);
          emitLog('warn', `${activeTag}/${model}`, `Model ${model} không hỗ trợ nhận âm thanh -> thử model hỗ trợ audio kế tiếp.`);
          continue;
        }

        const remaining = queue.filter(
          (m) => !triedModels.has(m) && !runtime.keyModelDead.has(makeKeyModelPair(apiKey, m)) && !isKeyModelCoolingDown(apiKey, m)
        );

        if (e.status === 429 || e.code === 'QUOTA_429') {
          const cooldownMs = parseRetryAfterMs(e.response, e.rawMessage || e.message, 60000);
          markKeyModelCooldown(apiKey, model, cooldownMs, 'HTTP 429');
          const sec = Math.ceil(cooldownMs / 1000);
          emitLog(
            'warn',
            `${activeTag}/${model}`,
            remaining.length > 0
              ? `HTTP 429 -> cooldown riêng [${model}] ${sec}s, hạ/chuyển ngay sang ${remaining[0]} trên cùng Key.`
              : `HTTP 429 -> cooldown riêng [${model}] ${sec}s, đã hết model dự phòng trên Key này.`
          );
          updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
            lastError: `${model} nghỉ ${sec}s${remaining.length ? ` (đã hạ xuống ${remaining[0]})` : ''}`
          });
          if (remaining.length > 0 && opts.autoFallback !== false && !isTest) {
            notifyFallback({
              layer: 'model_downgrade',
              provider: activeTag,
              fromModel: model,
              toModel: remaining[0],
              reason: 'HTTP 429'
            });
          }
          if (opts.autoFallback === false && !isTest) throw e;
          continue;
        }

        if (e.status === 401 || e.code === 'AUTH_401' || e.status === 403 || e.code === 'AUTH_403') {
          customKeyObj.status = 'error';
          customKeyObj.lastError = e.message;
          if (onKeyMutate) onKeyMutate(customKeyObj);
          emitLog('err', activeTag, `Lỗi xác thực/quyền truy cập (HTTP ${e.status || 401}) -> chuyển sang nhà cung cấp dự phòng.`);
          throw e;
        }

        if (e.status === 402 || e.code === 'PAYMENT_402') {
          runtime.keyModelDead.add(makeKeyModelPair(apiKey, model));
          markKeyModelCooldown(apiKey, model, 30 * 60 * 1000, 'HTTP 402');
          const hasFreeNext = activeProviderId === 'openrouter' && remaining.some((m) => isFreeOpenRouterModel(m));
          if (!hasFreeNext) {
            customKeyObj.status = 'error';
            customKeyObj.lastError = `Hết hạn mức/cần thanh toán (HTTP 402)`;
            if (onKeyMutate) onKeyMutate(customKeyObj);
            emitLog('warn', `${activeTag}/${model}`, `HTTP 402 (hết hạn mức) -> chuyển ngay sang nhà cung cấp dự phòng kế tiếp.`);
            throw e;
          }
          emitLog('warn', `${activeTag}/${model}`, `HTTP 402 (model trả phí) -> chuyển sang model miễn phí ${remaining[0]}.`);
          if (!isTest) {
            notifyFallback({
              layer: 'model_downgrade',
              provider: activeTag,
              fromModel: model,
              toModel: remaining[0],
              reason: 'HTTP 402'
            });
          }
          continue;
        }

        if (e.status === 404 || e.code === 'MODEL_404') {
          runtime.keyModelDead.add(makeKeyModelPair(apiKey, model));
          if (isFalKey && /openrouter\/router/i.test(baseUrl)) {
            saw404OnFalRouter = true;
          }
          emitLog(
            'warn',
            `${activeTag}/${model}`,
            remaining.length > 0
              ? `HTTP 404 -> bỏ qua [${model}] trên Key, chuyển sang ${remaining[0]}.`
              : `HTTP 404 -> bỏ qua [${model}] trên Key.`
          );
          if (remaining.length > 0 && opts.autoFallback !== false && !isTest) {
            notifyFallback({
              layer: 'model_downgrade',
              provider: activeTag,
              fromModel: model,
              toModel: remaining[0],
              reason: 'HTTP 404'
            });
          }
          continue;
        }

        if (e.code === 'EMPTY_RESPONSE' || e.code === 'JSON_ERROR' || e.code === 'MAX_TOKENS') {
          emitLog('warn', `${activeTag}/${model}`, `${e.message} -> tự chuyển model dự phòng.`);
          promoteCustomHigherTier(queue, triedModels, customKeyObj, model);
          continue;
        }

        const isServerOrTimeout =
          e.status === 500 ||
          e.status === 502 ||
          e.status === 503 ||
          e.status >= 500 ||
          e.status === 408 ||
          e.code === 'OVERLOAD_5XX' ||
          e.code === 'TIMEOUT';
        if (isServerOrTimeout) {
          const reasonLabel = e.code === 'TIMEOUT' || e.status === 408 ? 'Timeout' : `HTTP ${e.status || 503}`;
          markKeyModelCooldown(apiKey, model, 45000, reasonLabel);
          emitLog(
            'warn',
            `${activeTag}/${model}`,
            remaining.length > 0
              ? `${reasonLabel} -> hạ cấp ngay từ [${model}] xuống [${remaining[0]}] trên cùng Key.`
              : `${reasonLabel} -> đã hết model hạ cấp trên Key này.`
          );
          if (remaining.length > 0 && opts.autoFallback !== false && !isTest) {
            notifyFallback({
              layer: 'model_downgrade',
              provider: activeTag,
              fromModel: model,
              toModel: remaining[0],
              reason: reasonLabel
            });
          }
          if (opts.autoFallback === false && !isTest) throw e;
          continue;
        }

        emitLog(
          'warn',
          `${activeTag}/${model}`,
          remaining.length > 0
            ? `${e.message} -> chuyển ngay sang ${remaining[0]} trên cùng Key.`
            : `${e.message} -> thử model/key khác.`
        );
        if (remaining.length > 0 && opts.autoFallback !== false && !isTest) {
          notifyFallback({
            layer: 'model_downgrade',
            provider: activeTag,
            fromModel: model,
            toModel: remaining[0],
            reason: e.code || 'Lỗi mạng'
          });
        }
      }
    }

    // Automatic Fal.ai direct `fal-ai/any-llm` fallback if `openrouter/router` returned HTTP 404
    if (isFalKey && saw404OnFalRouter && !audioPart) {
      emitLog('warn', activeTag, 'Cổng openrouter/router trả về HTTP 404 -> tự động chuyển sang endpoint gốc fal-ai/any-llm.');
      if (!isTest) {
        notifyFallback({
          layer: 'model_downgrade',
          provider: activeTag,
          fromModel: 'openrouter/router',
          toModel: 'fal-ai/any-llm (google/gemini-2.5-flash)',
          reason: 'HTTP 404'
        });
      }
      try {
        let effSys = systemPrompt || '';
        if (expectJson && !isTest && !/json/i.test(effSys + ' ' + userPrompt)) {
          effSys = (effSys ? effSys + '\n' : '') + 'Return ONLY valid JSON without markdown explanation.';
        }
        const directMsgs = [
          ...(effSys ? [{ role: 'system', content: effSys }] : []),
          { role: 'user', content: userPrompt }
        ];
        const directRes = await callFalAnyLlmDirect(activeTag, apiKey, directMsgs, {
          expectJson,
          timeoutMs,
          signal,
          onProgress,
          isTest,
          taskType,
          model: 'google/gemini-2.5-flash'
        });
        runtime.falDirectAnyLlmKeys.add(keyFingerprint(apiKey));
        updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
          status: 'ok',
          lastModel: directRes.model,
          lastError: ''
        });
        return {
          ...directRes,
          provider: activeTag,
          providerId: 'fal',
          customKeyId: customKeyObj.id
        };
      } catch (directErr) {
        lastError = directErr;
      }
    }

    if (lastError && lastError.status !== 429) {
      updateCustomKeyUiStatus(customKeyObj, taskType, onKeyMutate, {
        status: 'error',
        lastError: lastError.message
      });
    }
    throw lastError || makeTaggedError('ALL_MODELS_FAILED', activeTag, `Tất cả model trên ${activeTag} đều đang nghỉ hoặc không phản hồi.`, 503);
  }

  function hasAnyCustomKeyConfigured(config, legacyApiState) {
    const list = Array.isArray(legacyApiState?.customKeys) ? legacyApiState.customKeys : [];
    if (list.some((k) => k && k.enabled !== false && String(k.key || '').trim())) {
      return true;
    }
    const cu = config?.custom || {};
    return !!(cu.url && cu.key && cu.model);
  }

  async function executeCustomPool(config, legacyApiState, systemPrompt, userPrompt, opts = {}) {
    const taskType = opts.taskType || 'default';
    const profile = getTaskProfile(taskType);
    const maxKeysToTry = Number(opts.maxKeysToTry) || profile.maxKeysToTry || 4;
    const errors = [];

    const pool = Array.isArray(legacyApiState?.customKeys)
      ? legacyApiState.customKeys.filter((k) => k && k.enabled !== false && String(k.key || '').trim())
      : [];

    if (pool.length > 0) {
      const scored = pool.map((kObj, idx) => {
        const sum = getCustomKeyCooldownSummary(kObj, taskType);
        const allM = getCustomKeyAllModels(kObj, taskType);
        const topAvailable = sum.available.length > 0 && allM.length > 0 && sum.available[0] === allM[0];
        return { kObj, idx, availableCount: sum.available.length, topAvailable };
      });

      const usable = scored.filter((s) => s.availableCount > 0 || s.kObj.providerId === 'unknown');
      const basePool = usable.length > 0 ? usable : scored;

      const ordered = [];
      if (legacyApiState && legacyApiState.rotationMode === 'round_robin') {
        const sortedByHealth = [...basePool].sort((a, b) => {
          if (a.topAvailable !== b.topAvailable) return a.topAvailable ? -1 : 1;
          return b.availableCount - a.availableCount;
        });
        const start = (legacyApiState.customRrIndex || 0) % sortedByHealth.length;
        legacyApiState.customRrIndex = (start + 1) % sortedByHealth.length;
        for (let i = 0; i < sortedByHealth.length; i++) {
          ordered.push(sortedByHealth[(start + i) % sortedByHealth.length].kObj);
        }
      } else {
        basePool
          .sort((a, b) => {
            if (a.topAvailable !== b.topAvailable) return a.topAvailable ? -1 : 1;
            if (a.availableCount !== b.availableCount) return b.availableCount - a.availableCount;
            return a.idx - b.idx;
          })
          .forEach((s) => ordered.push(s.kObj));
      }

      const capped = ordered.slice(0, Math.max(1, maxKeysToTry));
      const allowFallback = config?.autoFallback !== false && opts.autoFallback !== false;
      for (let ki = 0; ki < capped.length; ki++) {
        const kObj = capped[ki];
        if (opts.signal && opts.signal.aborted) {
          const err = new Error('USER_CANCELLED');
          err.code = 'USER_CANCELLED';
          throw err;
        }
        try {
          return await callCustomSingleKey(kObj, systemPrompt, userPrompt, { ...opts, autoFallback: allowFallback });
        } catch (e) {
          if (e && e.code === 'USER_CANCELLED') throw e;
          errors.push(e.message);
          if (!allowFallback) break;
          const nextObj = capped[ki + 1];
          if (nextObj) {
            const fromName = kObj.label || kObj.providerLabel || 'Custom Key';
            const toName = nextObj.label || nextObj.providerLabel || 'Custom Key';
            emitLog('warn', 'Router', `Key [${fromName}] thất bại -> chuyển sang nhà cung cấp dự phòng [${toName}].`);
            notifyFallback({
              layer: 'provider_fallback',
              fromProvider: fromName,
              toProvider: toName,
              reason: e.status ? `HTTP ${e.status}` : (e.code || 'Lỗi')
            });
          }
        }
      }
    }

    // Legacy single custom endpoint backward compatibility
    const cu = config?.custom || {};
    if (cu.url && cu.key && cu.model && !pool.some((k) => k.key === cu.key)) {
      try {
        return await callOpenAICompatible('custom', 'Custom API', cu.url, cu.key, cu.model, systemPrompt, userPrompt, opts);
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        errors.push(e.message);
      }
    }

    if (errors.length) {
      throw new Error(errors.join(' | '));
    }
    throw makeTaggedError('NO_API_KEY', 'Custom API', 'Chưa có Custom API Key nào đang bật.', 401);
  }

  async function testCustomKey(customKeyObj, opts = {}) {
    const start = Date.now();
    const signal = opts.signal || null;
    const timeoutMs = opts.timeoutMs || 18000;
    const onKeyMutate = opts.onKeyMutate || null;

    const detected = detectCustomProvider(
      customKeyObj?.key || '',
      customKeyObj?.label || '',
      customKeyObj?.customBaseUrl || customKeyObj?.baseUrl || ''
    );
    const isFal =
      customKeyObj?.providerId === 'fal' ||
      detected.providerId === 'fal' ||
      /fal\.run|fal\.ai/i.test(customKeyObj?.customBaseUrl || customKeyObj?.baseUrl || detected.baseUrl || '');

    let resolvedBaseUrl = normalizeOpenAIBaseUrl(
      customKeyObj?.customBaseUrl || customKeyObj?.baseUrl || detected.baseUrl
    ).baseUrl;

    if (isFal) {
      // Skip /models for Fal.ai completely; verify directly with a minimal chat/completions ("Hi") request
      customKeyObj.providerId = 'fal';
      customKeyObj.providerLabel = 'Fal.ai';
      customKeyObj.baseUrl = resolvedBaseUrl || CUSTOM_PROVIDER_PRESETS.fal.baseUrl;
      const falDefaults = CUSTOM_PROVIDER_PRESETS.fal.fallbackModels;
      const pinned = String(customKeyObj.customModel || '').trim();
      customKeyObj.discoveredModels = [
        ...new Set([...(pinned && pinned !== 'google/gemini-2.5-pro' ? [pinned] : []), ...falDefaults])
      ];
      customKeyObj.modelsUpdatedAt = Date.now();
      if (onKeyMutate) onKeyMutate(customKeyObj);
    } else {
      // Step 1: Discover /models (and auto-probe if unknown) for standard OpenAI-compatible providers
      const disc = await discoverCustomModels(customKeyObj, signal, { force: true });
      if (onKeyMutate) onKeyMutate(customKeyObj);
      resolvedBaseUrl = disc.baseUrl || resolvedBaseUrl;

      if (!resolvedBaseUrl) {
        const msg = 'Không tự nhận diện được nhà cung cấp. Hãy đặt Tên gợi nhớ (VD: Z.ai, DeepSeek, Mistral) hoặc mở Tùy chọn nâng cao để nhập Base URL.';
        customKeyObj.status = 'error';
        customKeyObj.lastError = msg;
        if (onKeyMutate) onKeyMutate(customKeyObj);
        throw makeTaggedError('INVALID_ENDPOINT', customKeyObj.label || 'Custom Key', msg, 400);
      }
    }

    // Step 2: Live minimal ping ("Hi") through chat/completions (with automatic fal-ai/any-llm 404 fallback for Fal.ai)
    const res = await callCustomSingleKey(customKeyObj, '', 'Hi', {
      expectJson: false,
      maxTokens: 16,
      timeoutMs,
      signal,
      isTest: true,
      taskType: 'assistant',
      onKeyMutate
    });

    const totalModels = getCustomKeyAllModels(customKeyObj, 'default').length;
    return {
      ok: true,
      providerId: customKeyObj.providerId || res.providerId,
      providerLabel: customKeyObj.providerLabel || res.provider,
      baseUrl: customKeyObj.baseUrl || resolvedBaseUrl,
      model: res.model,
      modelCount: totalModels,
      latencyMs: Date.now() - start,
      message: `${customKeyObj.providerLabel || 'Custom'} hoạt động tốt (${res.model} · ${totalModels} model · ${Date.now() - start}ms)`
    };
  }

  function hasProviderConfigured(providerId, config, geminiKeyPool) {
    if (providerId === 'gemini') {
      const poolActive = Array.isArray(geminiKeyPool) && geminiKeyPool.some((k) => k && k.enabled !== false && String(k.key || '').trim());
      const singleKey = !!String(config?.providers?.gemini?.apiKey || '').trim();
      return runtime.serverGeminiReady || poolActive || singleKey;
    }
    if (providerId === 'openrouter') {
      return !!String(config?.providers?.openrouter?.apiKey || '').trim();
    }
    if (providerId === 'groq') {
      return !!String(config?.providers?.groq?.apiKey || '').trim();
    }
    return false;
  }

  function getExecutionOrder(config) {
    const primary = PROVIDER_IDS.includes(config?.activeProvider) ? config.activeProvider : 'gemini';
    if (config?.autoFallback === false) {
      return [primary];
    }
    return [primary, ...PROVIDER_IDS.filter((p) => p !== primary)];
  }

  async function executeGeminiPool(config, legacyApiState, systemPrompt, userPrompt, opts) {
    const gemCfg = config.providers.gemini;
    const taskType = opts.taskType || 'default';
    const profile = getTaskProfile(taskType);
    const maxKeysToTry = Number(opts.maxKeysToTry) || profile.maxKeysToTry || 5;
    const errors = [];

    const poolRaw = Array.isArray(legacyApiState?.geminiKeys)
      ? legacyApiState.geminiKeys.filter((k) => k && k.enabled !== false && String(k.key || '').trim())
      : [];
    const enabledKeys = [...poolRaw];
    if (gemCfg.apiKey && !enabledKeys.some((k) => k.key === gemCfg.apiKey)) {
      enabledKeys.unshift({
        id: 'gk_primary',
        label: 'Gemini Chính',
        key: gemCfg.apiKey,
        enabled: true,
        status: 'ready',
        cooldownUntil: 0
      });
    }

    if (enabledKeys.length > 0) {
      const scored = enabledKeys.map((kObj, idx) => {
        const sum = getKeyCooldownSummary(kObj.key, taskType);
        const topAvailable = sum.available.length > 0 && sum.available[0] === profile.models[0];
        return { kObj, idx, sum, availableCount: sum.available.length, topAvailable };
      });

      const usable = scored.filter((s) => s.availableCount > 0);

      // Fast-skip when EVERY enabled Gemini key already has all task models cooling down (HTTP 429)
      if (usable.length === 0) {
        const minRemainSec = scored.reduce((min, s) => {
          const kMin = s.sum.cooling.length ? Math.min(...s.sum.cooling.map((c) => c.remainSec)) : 60;
          return Math.min(min, kMin);
        }, 60);
        scored.forEach((s) => {
          updateKeyUiStatus(s.kObj, s.kObj.key, taskType, opts.onKeyMutate, {
            status: 'cooldown',
            lastError: `Tất cả model đang nghỉ (~${minRemainSec}s)`
          });
        });
        const coolMsg = `Toàn bộ ${enabledKeys.length} Key Gemini đều đang nghỉ hạn mức HTTP 429 (~${minRemainSec}s).`;
        emitLog('warn', 'Gemini', coolMsg);
        errors.push(`[Gemini] ${coolMsg}`);
      } else {
        const ordered = [];
        if (legacyApiState && legacyApiState.rotationMode === 'round_robin') {
          const sortedByHealth = [...usable].sort((a, b) => {
            if (a.topAvailable !== b.topAvailable) return a.topAvailable ? -1 : 1;
            return b.availableCount - a.availableCount;
          });
          const start = (legacyApiState.rrIndex || 0) % sortedByHealth.length;
          legacyApiState.rrIndex = (start + 1) % sortedByHealth.length;
          for (let i = 0; i < sortedByHealth.length; i++) {
            ordered.push(sortedByHealth[(start + i) % sortedByHealth.length].kObj);
          }
        } else {
          usable
            .sort((a, b) => {
              if (a.topAvailable !== b.topAvailable) return a.topAvailable ? -1 : 1;
              if (a.availableCount !== b.availableCount) return b.availableCount - a.availableCount;
              return a.idx - b.idx;
            })
            .forEach((s) => ordered.push(s.kObj));
        }

        const cappedKeys = ordered.slice(0, Math.max(1, maxKeysToTry));
        for (const kObj of cappedKeys) {
          if (opts.signal && opts.signal.aborted) {
            const err = new Error('USER_CANCELLED');
            err.code = 'USER_CANCELLED';
            throw err;
          }
          if (legacyApiState && kObj && kObj.key) {
            legacyApiState.lastUsedGeminiKey = kObj.key;
          }
          try {
            const result = await callGeminiSingleKey(kObj, gemCfg, systemPrompt, userPrompt, opts);
            if (legacyApiState && kObj && kObj.key) {
              legacyApiState.lastUsedGeminiKey = kObj.key;
            }
            return result;
          } catch (e) {
            if (e && e.code === 'USER_CANCELLED') throw e;
            errors.push(e.message);
          }
        }
      }
    }

    if (runtime.serverGeminiReady) {
      const serverSum = getKeyCooldownSummary('', taskType);
      if (serverSum.available.length > 0) {
        try {
          return await callGeminiSingleKey(null, gemCfg, systemPrompt, userPrompt, opts);
        } catch (e) {
          if (e && e.code === 'USER_CANCELLED') throw e;
          errors.push(e.message);
        }
      } else if (serverSum.allCooling) {
        const minSec = Math.min(...serverSum.cooling.map((c) => c.remainSec));
        errors.push(`[Gemini Server] Đang nghỉ hạn mức HTTP 429 (~${minSec}s).`);
      }
    }

    if (errors.length) {
      const combined = errors.join(' | ');
      const err = new Error(combined);
      if (/429|hạn mức|quota/i.test(combined)) {
        err.code = 'QUOTA_429';
        err.status = 429;
      }
      throw err;
    }
    throw makeTaggedError(
      'NO_API_KEY',
      'Gemini',
      'Chưa có API Key Gemini khả dụng.',
      401
    );
  }

  async function generate(config, legacyApiState, systemPrompt, userPrompt, opts = {}) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const err = makeTaggedError('OFFLINE', 'Mạng', 'Thiết bị đang ngoại tuyến (không có Internet).', 0);
      emitLog('err', 'Network', err.message);
      throw err;
    }

    if (!runtime.serverChecked) {
      await probeServerBackend();
    }

    const taskType = opts.taskType || 'default';
    const profile = getTaskProfile(taskType);
    const order = getExecutionOrder(config);
    const hasCustomPool = hasAnyCustomKeyConfigured(config, legacyApiState);
    const errors = [];
    let geminiFailedOver = false;

    for (let i = 0; i < order.length; i++) {
      const pid = order[i];
      if (opts.signal && opts.signal.aborted) {
        const err = new Error('USER_CANCELLED');
        err.code = 'USER_CANCELLED';
        throw err;
      }

      const isPrimary = i === 0;
      const configured = hasProviderConfigured(pid, config, legacyApiState?.geminiKeys);
      if (!configured) {
        if (isPrimary && order.length === 1 && !hasCustomPool) {
          throw makeTaggedError(
            'NO_API_KEY',
            PROVIDER_DEFAULTS[pid].label,
            `Chưa cấu hình API Key cho ${PROVIDER_DEFAULTS[pid].label}. Mở Studio → API & Dữ liệu để nhập Key.`,
            401
          );
        }
        continue;
      }

      try {
        if (pid === 'gemini') {
          const res = await executeGeminiPool(config, legacyApiState, systemPrompt, userPrompt, opts);
          config.providers.gemini.lastStatus = 'ok';
          config.providers.gemini.lastMessage = `Hoạt động (${res.model})`;
          return res;
        }
        const pCfg = config.providers[pid];
        const preset = PROVIDER_DEFAULTS[pid];

        // Route OpenRouter / Groq single-tab keys through multi-model task-tiered ladder too
        if (pid === 'openrouter' || pid === 'groq') {
          const rawPinned = String(pCfg.model || '').trim();
          const isLegacyPaidOpenRouter =
            pid === 'openrouter' &&
            (rawPinned === 'google/gemini-2.5-flash-lite' || rawPinned === 'google/gemini-2.5-flash');
          const syntheticKeyObj = {
            id: `tab_${pid}`,
            label: preset.label,
            key: pCfg.apiKey,
            providerId: pid,
            providerLabel: preset.label,
            baseUrl: normalizeOpenAIBaseUrl(pCfg.endpoint || preset.endpoint).baseUrl,
            customModel: isLegacyPaidOpenRouter ? '' : rawPinned,
            discoveredModels: []
          };
          const res = await callCustomSingleKey(syntheticKeyObj, systemPrompt, userPrompt, opts);
          pCfg.lastStatus = 'ok';
          pCfg.lastMessage = `Hoạt động (${res.model})`;
          return res;
        }

        const res = await callOpenAICompatible(
          pid,
          preset.label,
          pCfg.endpoint || preset.endpoint,
          pCfg.apiKey,
          pCfg.model || preset.defaultModel,
          systemPrompt,
          userPrompt,
          opts
        );
        pCfg.lastStatus = 'ok';
        pCfg.lastMessage = `Hoạt động (${res.model})`;
        return res;
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        if (pid === 'gemini') geminiFailedOver = true;
        if (config.providers[pid]) {
          config.providers[pid].lastStatus = 'error';
          config.providers[pid].lastMessage = e.message;
        }
        errors.push(e.message);
        const nextPid = order[i + 1];
        if (nextPid && config.autoFallback !== false && hasProviderConfigured(nextPid, config, legacyApiState?.geminiKeys)) {
          notifyFallback({
            layer: 'provider_fallback',
            fromProvider: PROVIDER_DEFAULTS[pid]?.label || pid,
            toProvider: PROVIDER_DEFAULTS[nextPid]?.label || nextPid,
            reason: e.status ? `HTTP ${e.status}` : (e.code || 'Lỗi')
          });
        }
      }
    }

    // Failover to enabled Custom OpenAI-Compatible Keys when autoFallback is enabled (or primary isn't configured)
    if (hasCustomPool && (config.autoFallback !== false || errors.length === 0)) {
      if (errors.length > 0) {
        const firstCustom = Array.isArray(legacyApiState?.customKeys)
          ? legacyApiState.customKeys.find((k) => k && k.enabled !== false && String(k.key || '').trim())
          : null;
        const targetName = firstCustom
          ? `${firstCustom.providerLabel || 'Custom'} (${firstCustom.label || 'Key'})`
          : 'Custom OpenAI-Compatible API';
        emitLog(
          'warn',
          'Router',
          geminiFailedOver
            ? `Toàn bộ Gemini đang quá tải/HTTP 429 -> tự động chuyển tiếp ngay sang ${targetName} [${profile.label}].`
            : `Provider chính gặp lỗi -> tự động chuyển tiếp ngay sang ${targetName} [${profile.label}].`
        );
        notifyFallback({
          layer: 'provider_fallback',
          fromProvider: geminiFailedOver ? 'Gemini' : (PROVIDER_DEFAULTS[config.activeProvider]?.label || 'Provider chính'),
          toProvider: targetName,
          reason: geminiFailedOver ? '429/Quá tải' : 'Lỗi nhà cung cấp'
        });
        if (typeof opts.onProgress === 'function') {
          opts.onProgress(`Đang chuyển sang dự phòng ${targetName}...`);
        }
      }
      try {
        return await executeCustomPool(config, legacyApiState, systemPrompt, userPrompt, {
          ...opts,
          autoFallback: config.autoFallback !== false
        });
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        errors.push(e.message);
      }
    }

    if (!errors.length) {
      throw makeTaggedError(
        'NO_API_KEY',
        'Hệ thống',
        'Chưa có API Key nào được cấu hình. Hãy mở mục Nhập API (Cài đặt → API & Dữ liệu) để thêm Gemini hoặc Custom API Key.',
        401
      );
    }
    throw new Error(errors.join(' | '));
  }

  async function testProvider(providerId, config, legacyApiState, opts = {}) {
    if (!runtime.serverChecked) {
      await probeServerBackend();
    }
    const start = Date.now();
    const signal = opts.signal || null;
    const timeoutMs = opts.timeoutMs || 16000;
    const preset = PROVIDER_DEFAULTS[providerId];
    if (!preset) {
      throw makeTaggedError('INVALID_PROVIDER', 'API', `Nhà cung cấp không hợp lệ: ${providerId}`, 400);
    }

    let res;
    if (providerId === 'gemini') {
      const pCfg = config.providers.gemini;
      if (pCfg.apiKey) {
        res = await callGeminiSingleKey(
          { id: 'test_primary', label: 'Gemini Chính', key: pCfg.apiKey },
          pCfg,
          '',
          'Reply OK only.',
          { expectJson: false, maxTokens: 32, timeoutMs, signal, isTest: true, taskType: 'assistant' }
        );
      } else if (Array.isArray(legacyApiState?.geminiKeys) && legacyApiState.geminiKeys.some((k) => k.enabled !== false && k.key?.trim())) {
        const first = legacyApiState.geminiKeys.find((k) => k.enabled !== false && k.key?.trim());
        res = await callGeminiSingleKey(first, pCfg, '', 'Reply OK only.', {
          expectJson: false,
          maxTokens: 32,
          timeoutMs,
          signal,
          isTest: true,
          taskType: 'assistant'
        });
      } else if (runtime.serverGeminiReady) {
        res = await callGeminiSingleKey(null, pCfg, '', 'Reply OK only.', {
          expectJson: false,
          maxTokens: 32,
          timeoutMs,
          signal,
          isTest: true,
          taskType: 'assistant'
        });
      } else {
        throw makeTaggedError('NO_API_KEY', 'Gemini', 'Hãy nhập API Key Gemini trước khi bấm Test API.', 401);
      }
    } else {
      const pCfg = config.providers[providerId];
      if (providerId === 'openrouter' || providerId === 'groq') {
        const rawPinned = String(pCfg.model || '').trim();
        const isLegacyPaidOpenRouter =
          providerId === 'openrouter' &&
          (rawPinned === 'google/gemini-2.5-flash-lite' || rawPinned === 'google/gemini-2.5-flash');
        const syntheticKeyObj = {
          id: `test_${providerId}`,
          label: preset.label,
          key: pCfg.apiKey,
          providerId,
          providerLabel: preset.label,
          baseUrl: normalizeOpenAIBaseUrl(pCfg.endpoint || preset.endpoint).baseUrl,
          customModel: isLegacyPaidOpenRouter ? '' : rawPinned,
          discoveredModels: []
        };
        res = await callCustomSingleKey(syntheticKeyObj, '', 'Reply OK only.', {
          expectJson: false,
          maxTokens: 32,
          timeoutMs,
          signal,
          isTest: true,
          taskType: 'assistant'
        });
      } else {
        res = await callOpenAICompatible(
          providerId,
          preset.label,
          pCfg.endpoint || preset.endpoint,
          pCfg.apiKey,
          pCfg.model || preset.defaultModel,
          '',
          'Reply OK only.',
          { expectJson: false, maxTokens: 32, timeoutMs, signal, isTest: true }
        );
      }
    }

    return {
      ok: true,
      providerId,
      provider: res.provider,
      model: res.model,
      latencyMs: Date.now() - start,
      message: `Kết nối ${preset.label} thành công (${res.model} · ${Date.now() - start}ms)`
    };
  }

  function resetRuntimeCooldowns() {
    runtime.deadModels.clear();
    runtime.keyModelDead.clear();
    runtime.keyModelNoAudio.clear();
    runtime.falDirectAnyLlmKeys.clear();
    for (const k in runtime.keyModelCooldowns) delete runtime.keyModelCooldowns[k];
    for (const k in runtime.modelCooldowns) delete runtime.modelCooldowns[k];
    for (const k in runtime.discoveredModels) delete runtime.discoveredModels[k];
    persistSessionCooldowns();
  }

  function getRuntimeInfo() {
    return {
      serverChecked: !!runtime.serverChecked,
      serverBackendAvailable: !!runtime.serverBackendAvailable,
      serverGeminiReady: !!runtime.serverGeminiReady,
      serverDefaultModel: runtime.serverDefaultModel
    };
  }

  global.NshnApiClient = {
    PROVIDER_STORAGE_KEY,
    PROVIDER_IDS,
    PROVIDER_DEFAULTS,
    CUSTOM_PROVIDER_PRESETS,
    GEMINI_DEFAULT_MODELS,
    TASK_MODEL_PROFILES,
    runtime,
    getTaskProfile,
    keyFingerprint,
    makeKeyModelPair,
    isKeyModelCoolingDown,
    getKeyModelCooldownRemainingMs,
    markKeyModelCooldown,
    clearKeyModelCooldown,
    getKeyCooldownSummary,
    getCustomKeyCooldownSummary,
    normalizeOpenAIBaseUrl,
    detectCustomProvider,
    isFreeOpenRouterModel,
    rankCustomModel,
    parseModelsListResponse,
    discoverCustomModels,
    getCustomKeyAllModels,
    getCustomCandidateModels,
    callCustomSingleKey,
    executeCustomPool,
    testCustomKey,
    hasAnyCustomKeyConfigured,
    getRuntimeInfo,
    setLogger,
    setFallbackNotifier,
    buildOpenAIHeaders,
    maskKey,
    validateEndpointUrl,
    createDefaultConfig,
    normalizeConfig,
    loadConfig,
    saveConfig,
    clearProviderKey,
    clearAllKeys,
    classifyError,
    fetchWithTimeout,
    stripReasoningTags,
    extractCleanJSON,
    probeServerBackend,
    hasProviderConfigured,
    getExecutionOrder,
    callGeminiSingleKey,
    callOpenAICompatible,
    generate,
    testProvider,
    resetRuntimeCooldowns
  };
})(typeof window !== 'undefined' ? window : globalThis);
