/**
 * Nhan Sinh Han Ngu (人生汉语) — Standardized Multi-Provider API Client
 * Supports: Gemini, OpenRouter, Groq (+ optional Custom OpenAI-compatible endpoint)
 * Works seamlessly on both:
 *   - GitHub Pages static hosting (./ or /hoc-tieng-trung/) using user-provided localStorage keys
 *   - Full-stack Node/Express runtime (AI Studio preview) using /api/gemini/* server routes
 */
(function initNshnApiClient(global) {
  'use strict';

  const PROVIDER_STORAGE_KEY = 'nshn_api_providers_v1';
  const PROVIDER_IDS = ['gemini', 'openrouter', 'groq'];

  const GEMINI_DEFAULT_MODELS = [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite'
  ];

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
      desc: 'Tự động dò model khả dụng, xoay vòng nhiều Key và né lỗi 404/503. Trên GitHub Pages gọi trực tiếp REST API chính thức bằng header x-goog-api-key.'
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      defaultModel: 'google/gemini-2.5-flash-lite',
      suggestedModels: [
        'google/gemini-2.5-flash-lite',
        'google/gemini-2.5-flash',
        'meta-llama/llama-3.3-70b-instruct:free',
        'qwen/qwen-2.5-72b-instruct'
      ],
      keyPlaceholder: 'sk-or-v1-...',
      desc: 'Cổng đa model chuẩn OpenAI (Gemini, Llama, Qwen, DeepSeek...). Tự gửi đầy đủ header Authorization, HTTP-Referer và X-Title chuẩn ASCII.'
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
    deadModels: new Set(),
    modelCooldowns: Object.create(null),   // model -> expireTimestamp
    logger: null
  };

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

  function rankGeminiModel(name) {
    const m = String(name || '').toLowerCase();
    if (m === 'gemini-4-hydrogen') return 1;
    if (m === 'gemini-3.1-flash-lite') return 2;
    if (m === 'gemini-2.5-flash') return 3;
    if (m === 'gemini-2.5-flash-lite') return 4;
    if (m.includes('flash-lite')) return 5;
    if (m.includes('flash') && !m.includes('exp')) return 6;
    if (m.includes('flash')) return 7;
    return 15;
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

    // Migrate cleanly from legacy appState.settings.api if new storage is empty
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

    // Sanitize endpoints & strings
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

    // Network / CORS failure (status === 0)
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

  function extractCleanJSON(text) {
    if (!text || typeof text !== 'string') {
      const err = new Error('JSON_ERROR: Phản hồi AI rỗng.');
      err.code = 'JSON_ERROR';
      throw err;
    }
    let cleaned = text.trim();
    const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) cleaned = fence[1].trim();

    try {
      return JSON.parse(cleaned);
    } catch (_) {
      // continue
    }

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(slice);
      } catch (_) {
        const noTrailing = slice.replace(/,\s*([}\]])/g, '$1');
        try {
          return JSON.parse(noTrailing);
        } catch (_) {
          // fall through
        }
      }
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
    const fp = 'srv_' + (apiKey ? apiKey.slice(-8) : 'default');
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
    const fp = 'dir_' + apiKey.slice(-8) + '_' + base;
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

  async function getGeminiCandidateModels(apiKey, customModel, endpointBase, useServer, signal) {
    const cleanCustom = String(customModel || '').trim();
    const discovered = useServer
      ? await discoverGeminiModelsServer(apiKey, signal)
      : await discoverGeminiModelsDirect(apiKey, endpointBase, signal);

    const rawList = [
      ...(cleanCustom ? [cleanCustom] : []),
      ...(useServer && runtime.serverDefaultModel ? [runtime.serverDefaultModel] : []),
      ...(discovered.length ? discovered : []),
      ...GEMINI_DEFAULT_MODELS
    ];
    const deduped = [...new Set(rawList.filter(Boolean))];
    const now = Date.now();
    const active = deduped.filter(
      (m) => !runtime.deadModels.has(m) && !((runtime.modelCooldowns[m] || 0) > now)
    );
    if (active.length) return active;
    const nonDead = deduped.filter((m) => !runtime.deadModels.has(m));
    return nonDead.length ? nonDead : [...GEMINI_DEFAULT_MODELS];
  }

  async function callGeminiSingleKey(keyObj, providerCfg, systemPrompt, userPrompt, opts = {}) {
    const {
      expectJson = false,
      maxTokens = 4096,
      timeoutMs = 50000,
      signal = null,
      onProgress = null,
      isTest = false,
      onKeyMutate = null
    } = opts;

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
      signal
    );
    let lastError = null;

    for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
      const model = candidates[mIdx];
      if (runtime.deadModels.has(model)) continue;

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
              expectJson: !!expectJson,
              maxTokens: tokenBudget,
              isTest: !!isTest
            };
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
            const directBody = {
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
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

          if (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
            runtime.modelCooldowns[model] = Date.now() + 90000;
            emitLog('warn', `${providerTag}/${model}`, `HTTP ${res.status} quá tải -> tạm né model 90s.`);
            lastError = makeTaggedError(info.code, providerTag, info.message, res.status);
            break;
          }

          if (res.status === 429) {
            if (isCustomKey && keyObj) {
              keyObj.cooldownUntil = Date.now() + 60000;
              keyObj.status = 'cooldown';
              keyObj.lastError = 'HTTP 429: Vượt hạn mức / nghỉ 60s';
              if (onKeyMutate) onKeyMutate(keyObj);
            }
            emitLog('warn', providerTag, `${info.message} [${model}]`);
            throw makeTaggedError(info.code, providerTag, info.message, 429);
          }

          if (isCustomKey && keyObj) {
            keyObj.status = 'error';
            keyObj.lastError = info.message;
            if (onKeyMutate) onKeyMutate(keyObj);
          }
          emitLog('err', providerTag, `${info.message} [${model}]`);
          throw makeTaggedError(info.code, providerTag, info.message, info.status);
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
              break;
            }
          }
        }

        if (!text) {
          lastError = makeTaggedError('EMPTY_RESPONSE', providerTag, `Phản hồi rỗng (finishReason: ${finish}).`, 502);
          emitLog('warn', `${providerTag}/${usedModel}`, lastError.message);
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
            break;
          }
        }

        if (isCustomKey && keyObj) {
          keyObj.status = 'ok';
          keyObj.lastModel = usedModel;
          keyObj.lastError = '';
          keyObj.cooldownUntil = 0;
          if (onKeyMutate) onKeyMutate(keyObj);
        }
        emitLog('ok', providerTag, `Thành công · ${usedModel} (${finish})`);
        return { text, model: usedModel, provider: providerTag, providerId: 'gemini' };
      }
    }

    throw lastError || makeTaggedError('ALL_MODELS_FAILED', providerTag, 'Tất cả model Gemini khả dụng đều đang quá tải hoặc không phản hồi.', 503);
  }

  async function callOpenAICompatible(providerId, providerLabel, endpoint, apiKey, model, systemPrompt, userPrompt, opts = {}) {
    const {
      expectJson = false,
      maxTokens = 4096,
      timeoutMs = 45000,
      signal = null,
      onProgress = null,
      isTest = false
    } = opts;

    const cleanKey = String(apiKey || '').trim();
    const cleanModel = String(model || '').trim() || PROVIDER_DEFAULTS[providerId]?.defaultModel || '';
    const cleanEndpoint = validateEndpointUrl(endpoint, PROVIDER_DEFAULTS[providerId]?.endpoint || '');

    if (!cleanKey) {
      throw makeTaggedError('NO_API_KEY', providerLabel, `Chưa nhập API Key cho ${providerLabel}.`, 401);
    }
    if (!cleanEndpoint) {
      throw makeTaggedError('INVALID_ENDPOINT', providerLabel, `Endpoint ${providerLabel} không hợp lệ (yêu cầu HTTPS).`, 400);
    }
    if (!cleanModel) {
      throw makeTaggedError('INVALID_MODEL', providerLabel, `Chưa chọn model cho ${providerLabel}.`, 400);
    }

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cleanKey}`
    };

    if (providerId === 'openrouter' || cleanEndpoint.includes('openrouter.ai')) {
      const originPath = (global.location?.origin || 'https://github.io') + (global.location?.pathname || '/');
      headers['HTTP-Referer'] = originPath;
      // Must be strictly ISO-8859-1 / ASCII for Fetch Headers API
      headers['X-Title'] = 'Nhan Sinh Han Ngu';
    }

    // Groq requires the word "JSON" in prompt when response_format=json_object is used
    let effectiveSystem = systemPrompt || '';
    if (expectJson && !isTest && !/json/i.test(effectiveSystem + ' ' + userPrompt)) {
      effectiveSystem = (effectiveSystem ? effectiveSystem + '\n' : '') + 'Return ONLY valid JSON.';
    }

    let allowResponseFormat = !!(expectJson && !isTest);

    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal && signal.aborted) {
        const err = new Error('USER_CANCELLED');
        err.code = 'USER_CANCELLED';
        throw err;
      }

      if (onProgress) {
        onProgress(
          attempt === 0
            ? `Đang gọi ${providerLabel} (${cleanModel})...`
            : `Đang thử lại ${providerLabel} ở chế độ tương thích...`
        );
      }

      const body = {
        model: cleanModel,
        messages: [
          ...(effectiveSystem ? [{ role: 'system', content: effectiveSystem }] : []),
          { role: 'user', content: userPrompt }
        ],
        max_tokens: isTest ? 32 : maxTokens,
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

        // If provider/model rejects response_format: json_object with 400, retry cleanly without it
        if (res.status === 400 && allowResponseFormat && attempt === 0) {
          allowResponseFormat = false;
          emitLog('warn', providerLabel, `Model ${cleanModel} không hỗ trợ response_format -> thử lại JSON thuần.`);
          continue;
        }

        const info = classifyError(providerLabel, res.status, msgRaw);
        emitLog('err', providerLabel, `${info.message} [${cleanModel}]`);
        throw makeTaggedError(info.code, providerLabel, info.message, info.status);
      }

      const data = await res.json();
      const choice = data?.choices?.[0];
      const text = String(choice?.message?.content || '').trim();
      const finish = choice?.finish_reason || 'stop';

      if (!text) {
        throw makeTaggedError('EMPTY_RESPONSE', providerLabel, `Phản hồi rỗng (finish_reason: ${finish}).`, 502);
      }

      if (expectJson && !isTest) {
        extractCleanJSON(text);
      }

      emitLog('ok', providerLabel, `Thành công · ${cleanModel} (${finish})`);
      return { text, model: cleanModel, provider: providerLabel, providerId };
    }

    throw makeTaggedError('FAILED', providerLabel, `Không nhận được phản hồi hợp lệ từ ${providerLabel}.`, 502);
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
    const errors = [];
    const now = Date.now();

    // Build effective key pool: include both multi-key pool and primary gemini.apiKey (deduplicated)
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
      const readyKeys = enabledKeys.filter((k) => !(k.cooldownUntil > now));
      const pool = readyKeys.length > 0 ? readyKeys : enabledKeys;
      const ordered = [];

      if (legacyApiState && legacyApiState.rotationMode === 'round_robin') {
        const start = (legacyApiState.rrIndex || 0) % pool.length;
        legacyApiState.rrIndex = (start + 1) % pool.length;
        for (let i = 0; i < pool.length; i++) ordered.push(pool[(start + i) % pool.length]);
      } else {
        ordered.push(...pool);
      }

      for (const kObj of ordered) {
        if (opts.signal && opts.signal.aborted) {
          const err = new Error('USER_CANCELLED');
          err.code = 'USER_CANCELLED';
          throw err;
        }
        try {
          return await callGeminiSingleKey(kObj, gemCfg, systemPrompt, userPrompt, opts);
        } catch (e) {
          if (e && e.code === 'USER_CANCELLED') throw e;
          errors.push(e.message);
        }
      }
    }

    // Try server-managed Gemini key if running on AI Studio / Express backend
    if (runtime.serverGeminiReady) {
      try {
        return await callGeminiSingleKey(null, gemCfg, systemPrompt, userPrompt, opts);
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        errors.push(e.message);
      }
    }

    if (errors.length) {
      throw new Error(errors.join(' | '));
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

    const order = getExecutionOrder(config);
    const errors = [];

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
        if (isPrimary && order.length === 1) {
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
        if (config.providers[pid]) {
          config.providers[pid].lastStatus = 'error';
          config.providers[pid].lastMessage = e.message;
        }
        errors.push(e.message);
      }
    }

    // Final fallback: Custom OpenAI-compatible Endpoint (if configured & autoFallback enabled)
    const cu = config.custom || {};
    if (config.autoFallback !== false && cu.url && cu.key && cu.model) {
      try {
        return await callOpenAICompatible('custom', 'Custom API', cu.url, cu.key, cu.model, systemPrompt, userPrompt, opts);
      } catch (e) {
        if (e && e.code === 'USER_CANCELLED') throw e;
        errors.push(e.message);
      }
    }

    if (!errors.length) {
      throw makeTaggedError(
        'NO_API_KEY',
        'Hệ thống',
        'Chưa có API Key nào được cấu hình. Hãy mở mục Nhập API (Studio → API & Dữ liệu) để thêm Gemini, OpenRouter hoặc Groq.',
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
          { expectJson: false, maxTokens: 32, timeoutMs, signal, isTest: true }
        );
      } else if (Array.isArray(legacyApiState?.geminiKeys) && legacyApiState.geminiKeys.some((k) => k.enabled !== false && k.key?.trim())) {
        const first = legacyApiState.geminiKeys.find((k) => k.enabled !== false && k.key?.trim());
        res = await callGeminiSingleKey(first, pCfg, '', 'Reply OK only.', {
          expectJson: false,
          maxTokens: 32,
          timeoutMs,
          signal,
          isTest: true
        });
      } else if (runtime.serverGeminiReady) {
        res = await callGeminiSingleKey(null, pCfg, '', 'Reply OK only.', {
          expectJson: false,
          maxTokens: 32,
          timeoutMs,
          signal,
          isTest: true
        });
      } else {
        throw makeTaggedError('NO_API_KEY', 'Gemini', 'Hãy nhập API Key Gemini trước khi bấm Test API.', 401);
      }
    } else {
      const pCfg = config.providers[providerId];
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
    for (const k in runtime.modelCooldowns) delete runtime.modelCooldowns[k];
    for (const k in runtime.discoveredModels) delete runtime.discoveredModels[k];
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
    GEMINI_DEFAULT_MODELS,
    runtime,
    getRuntimeInfo,
    setLogger,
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
})(window);
