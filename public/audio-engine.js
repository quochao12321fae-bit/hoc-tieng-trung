/**
 * Nhan Sinh Han Ngu (人生汉语) — Smart Dual-Path Mandarin Audio Engine
 *
 * Architecture:
 * 1. Short words / phrases (<= 4 Hanzi) or Vocab / Word-Inspect context:
 *    -> Instant native zh-CN pronunciation (zero API call, zero latency, crisp 4 tones).
 * 2. Long character dialogue / AI Assistant replies (> 4 Hanzi):
 *    -> Role-aware AI TTS (male/female persona + tone styling via Gemini TTS API),
 *    -> Stored directly as a Blob in IndexedDB (`audio_cache`) keyed by `text + voice + role`,
 *    -> Replayed instantaneously offline with live `audio.playbackRate` (0.7x / 1.0x),
 *    -> Automatic seamless fallback to punctuation-chunked device `zh-CN` speechSynthesis
 *       when offline, missing key, or API is busy/throttled.
 */
(function initNshnAudioEngine(global) {
  'use strict';

  const AUDIO_DB_NAME = 'NhanSinhHanNgu_AudioDB';
  const AUDIO_STORE_NAME = 'audio_cache';
  const MAX_CACHE_ENTRIES = 250;
  const MAX_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB ceiling for mobile safety
  const SHORT_HANZI_LIMIT = 4;

  const GEMINI_TTS_MODELS = [
    'gemini-3.8-flash-lite-tts',
    'gemini-2.5-flash-preview-tts'
  ];

  // Runtime playback state
  let dbPromise = null;
  let currentAudioEl = null;
  let currentObjectUrl = null;
  let currentFetchController = null;
  let currentPlaybackToken = 0;
  let speechChunkTimer = null;
  let currentUtterance = null;
  let onStatusChangeCb = null;
  let onCacheChangeCb = null;

  function setCallbacks(cbs = {}) {
    if (typeof cbs.onStatusChange === 'function') onStatusChangeCb = cbs.onStatusChange;
    if (typeof cbs.onCacheChange === 'function') onCacheChangeCb = cbs.onCacheChange;
  }

  function emitStatus(statusObj) {
    if (typeof onStatusChangeCb === 'function') {
      try {
        onStatusChangeCb(statusObj);
      } catch (_) {
        // ignore UI callback errors
      }
    }
  }

  function emitCacheChanged() {
    if (typeof onCacheChangeCb === 'function') {
      getCacheStats()
        .then((stats) => onCacheChangeCb(stats))
        .catch(() => {});
    }
  }

  /* ==================== TEXT CLEANING & PERSONA ROUTING ==================== */

  function stripRubyMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function countHanzi(text) {
    const matches = String(text || '').match(/[\u4e00-\u9fff]/g);
    return matches ? matches.length : 0;
  }

  function shouldUseApiTts(cleanText, options = {}, audioSettings = {}) {
    if (audioSettings.useApiForLongDialogue === false) {
      return { useApi: false, reason: 'disabled_by_user' };
    }
    const ctx = String(options.context || 'auto').toLowerCase();
    if (ctx === 'vocab' || ctx === 'inspect' || ctx === 'drill' || ctx === 'reflex' || ctx === 'short') {
      return { useApi: false, reason: 'vocab_instant' };
    }
    const hanziCount = countHanzi(cleanText);
    // Suggestion speaker buttons share the exact AI monologue spec as dialogue cards for any complete Chinese sentence
    if (ctx === 'suggestion' && hanziCount >= 2) {
      return { useApi: true, reason: 'suggestion_dialogue', hanziCount };
    }
    if (hanziCount <= SHORT_HANZI_LIMIT) {
      return { useApi: false, reason: 'short_phrase' };
    }
    return { useApi: true, reason: 'long_dialogue', hanziCount };
  }

  function resolveVoicePersona(roleHint = '', toneHint = '', context = 'dialogue', cleanText = '') {
    const h = `${roleHint || ''} ${toneHint || ''}`.toLowerCase();

    const isFemale = /(^|[\s,·(\[-])(nữ|cô|chị|em gái|sư tỷ|sư muội|tiểu thư|bà|mẹ|phu nhân|công chúa|hoàng hậu|thư ký|nữ chính|trợ lý|miss|ms\.?|lady|female|女|姐|妹|阿姨|妈妈|夫人|小姐|师姐|师妹|姑娘)/i.test(h);
    const isMale = /(^|[\s,·(\[-])(nam|anh|sếp|tổng|giám đốc|chủ tịch|sư huynh|sư đệ|lão|ông|sư phụ|trưởng lão|đạo hữu|công tử|thiếu gia|chú|bác|cha|bố|thầy|tiền bối|nam chính|mr\.?|sir|male|男|哥|弟|叔|爷|爸|总|师兄|师弟|公子|少爷|前辈|长老)/i.test(h);
    const isElder = /(trưởng bối|lão|sư phụ|trưởng lão|ông|bà|tiền bối|前辈|长老|老)/i.test(h);
    const isYoung = /(trẻ|em|tiểu|muội|đệ|thiếu|sinh viên|thực tập|cậu|nhóc|小|妹|弟)/i.test(h);
    const isAuthoritative = /(sếp|tổng|giám đốc|chủ tịch|lạnh|nghiêm|uy nghiêm|trầm|sư phụ|trưởng lão|tức giận|cảnh cáo)/i.test(h);
    const isWarm = /(ấm áp|dịu dàng|cười|thân thiện|nhẹ nhàng|vui|trợ lý|assistant)/i.test(h);

    let voiceName = 'Kore';
    let roleBucket = 'female_warm';
    let styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), clear standard 4 tones, warm expressive conversational delivery';

    if (context === 'assistant') {
      voiceName = 'Kore';
      roleBucket = 'assistant_female';
      styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), friendly warm language partner, clear crisp pronunciation';
    } else if (isMale && !isFemale) {
      if (isElder || isAuthoritative) {
        voiceName = isElder ? 'Fenrir' : 'Charon';
        roleBucket = isElder ? 'male_elder' : 'male_calm';
        styleDesc = isElder
          ? 'Natural Mainland Mandarin Chinese (zh-CN), seasoned calm mature male voice, measured deliberate pacing'
          : 'Natural Mainland Mandarin Chinese (zh-CN), composed authoritative male voice, steady natural cadence';
      } else if (isYoung) {
        voiceName = 'Puck';
        roleBucket = 'male_young';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), lively youthful male voice, natural expressive delivery';
      } else {
        voiceName = 'Charon';
        roleBucket = 'male_standard';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), clear natural male voice, realistic dialogue cadence';
      }
    } else if (isFemale) {
      if (isYoung) {
        voiceName = 'Zephyr';
        roleBucket = 'female_young';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), bright youthful female voice, lively natural intonation';
      } else if (isAuthoritative || isElder) {
        voiceName = 'Leda';
        roleBucket = 'female_composed';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), poised refined female voice, calm articulate delivery';
      } else {
        voiceName = 'Kore';
        roleBucket = 'female_warm';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), warm clear female voice, expressive conversational tone';
      }
    }

    // Refine style subtly with emotion/punctuation cue
    const cleanTone = String(toneHint || '').trim();
    if (cleanTone) {
      styleDesc += `, emotional nuance: ${cleanTone.slice(0, 60)}`;
    } else if (/[！!]/.test(cleanText)) {
      styleDesc += ', slightly emphatic and vivid';
    } else if (/[？?]/.test(cleanText)) {
      styleDesc += ', natural inquisitive rising inflection';
    } else if (isWarm) {
      styleDesc += ', gentle and friendly';
    }

    return { voiceName, roleBucket, styleDesc };
  }

  function buildCacheKey(cleanText, voiceName, roleBucket) {
    return `v2|${cleanText}|${voiceName}|${roleBucket}`;
  }

  /* ==================== INDEXEDDB AUDIO CACHE ==================== */

  function openAudioDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(AUDIO_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
          const store = db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'key' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open audio IndexedDB'));
      };
    });
    return dbPromise;
  }

  async function getCachedAudio(key) {
    try {
      const db = await openAudioDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
        const req = tx.objectStore(AUDIO_STORE_NAME).get(key);
        req.onsuccess = () => {
          const rec = req.result;
          resolve(rec && rec.blob instanceof Blob ? rec : null);
        };
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function trimAudioCacheIfNeeded(db) {
    try {
      const records = await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
        const req = tx.objectStore(AUDIO_STORE_NAME).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
      if (!records.length) return;
      let totalBytes = records.reduce((sum, r) => sum + (Number(r.size) || (r.blob ? r.blob.size : 0)), 0);
      if (records.length <= MAX_CACHE_ENTRIES && totalBytes <= MAX_CACHE_BYTES) return;

      records.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const keysToDelete = [];
      let count = records.length;
      for (const rec of records) {
        if (count <= MAX_CACHE_ENTRIES - 15 && totalBytes <= MAX_CACHE_BYTES * 0.85) break;
        keysToDelete.push(rec.key);
        count--;
        totalBytes -= (Number(rec.size) || (rec.blob ? rec.blob.size : 0));
      }
      if (!keysToDelete.length) return;
      await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
        const store = tx.objectStore(AUDIO_STORE_NAME);
        keysToDelete.forEach((k) => store.delete(k));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      // ignore eviction error
    }
  }

  async function putCachedAudio(record) {
    try {
      const db = await openAudioDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
        tx.objectStore(AUDIO_STORE_NAME).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      await trimAudioCacheIfNeeded(db);
      emitCacheChanged();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function getCacheStats() {
    try {
      const db = await openAudioDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
        const req = tx.objectStore(AUDIO_STORE_NAME).getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          const totalBytes = list.reduce((sum, r) => sum + (Number(r.size) || (r.blob ? r.blob.size : 0)), 0);
          resolve({ count: list.length, totalBytes });
        };
        req.onerror = () => resolve({ count: 0, totalBytes: 0 });
      });
    } catch (_) {
      return { count: 0, totalBytes: 0 };
    }
  }

  async function clearAudioCache() {
    try {
      const db = await openAudioDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
        tx.objectStore(AUDIO_STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      emitCacheChanged();
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ==================== BASE64 / WAV CONVERSION ==================== */

  function base64ToUint8Array(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const binary = global.atob(clean);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function hasRiffWaveHeader(bytes) {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45  // WAVE
    );
  }

  function wrapPcmAsWavBlob(bytes, mimeType = '') {
    const lowerMime = String(mimeType || '').toLowerCase();
    if (hasRiffWaveHeader(bytes)) {
      return new Blob([bytes], { type: 'audio/wav' });
    }
    if (lowerMime.includes('mpeg') || lowerMime.includes('mp3')) {
      return new Blob([bytes], { type: 'audio/mpeg' });
    }
    if (lowerMime.includes('ogg')) {
      return new Blob([bytes], { type: 'audio/ogg' });
    }
    if (lowerMime.includes('webm')) {
      return new Blob([bytes], { type: 'audio/webm' });
    }

    // Raw L16 PCM -> prepend standard 44-byte RIFF/WAVE header (24kHz mono 16-bit LE)
    const rateMatch = lowerMime.match(/rate=(\d{4,6})/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);

    const wav = new ArrayBuffer(44 + bytes.length);
    const view = new DataView(wav);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + bytes.length, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, 'data');
    view.setUint32(40, bytes.length, true);
    new Uint8Array(wav, 44).set(bytes);
    return new Blob([wav], { type: 'audio/wav' });
  }

  /* ==================== API TTS SYNTHESIS (SERVER + GITHUB PAGES) ==================== */

  function getStoredGeminiCredentials(apiConfig, legacyApi) {
    const keys = [];
    const primary = String(apiConfig?.providers?.gemini?.apiKey || '').trim();
    if (primary) keys.push(primary);
    if (Array.isArray(legacyApi?.geminiKeys)) {
      legacyApi.geminiKeys.forEach((k) => {
        const val = String(k?.key || '').trim();
        if (val && k?.enabled !== false && !keys.includes(val)) keys.push(val);
      });
    }
    const endpoint = String(
      apiConfig?.providers?.gemini?.endpoint || 'https://generativelanguage.googleapis.com/v1beta/models'
    ).trim().replace(/\/+$/, '');
    return { apiKey: keys[0] || '', apiKeys: keys, endpoint };
  }

  function readApiClientRuntime() {
    const apiClient = global.NshnApiClient;
    if (!apiClient) return { serverChecked: false, serverBackendAvailable: false, serverGeminiReady: false };
    if (typeof apiClient.getRuntimeInfo === 'function') return apiClient.getRuntimeInfo();
    if (apiClient.runtime) return apiClient.runtime;
    return { serverChecked: false, serverBackendAvailable: false, serverGeminiReady: false };
  }

  async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onExtAbort = () => ctrl.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        ctrl.abort();
      } else {
        externalSignal.addEventListener('abort', onExtAbort, { once: true });
      }
    }
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    }
  }

  async function synthesizeViaServerRoute({ text, voiceName, styleDesc, apiKey, signal }) {
    const res = await fetchWithTimeout(
      './api/gemini/tts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceName,
          style: styleDesc,
          apiKey: apiKey || ''
        })
      },
      20000,
      signal
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    if (!data.audioBase64) throw new Error('Không nhận được dữ liệu âm thanh từ máy chủ.');
    const bytes = base64ToUint8Array(data.audioBase64);
    return {
      blob: wrapPcmAsWavBlob(bytes, data.mimeType || 'audio/wav'),
      model: data.model || GEMINI_TTS_MODELS[0],
      source: 'gemini_server'
    };
  }

  async function synthesizeViaDirectGemini({ text, voiceName, styleDesc, apiKey, endpoint, signal }) {
    if (!apiKey) throw new Error('NO_GEMINI_KEY');
    const apiClient = global.NshnApiClient;
    let lastErr = null;
    for (const model of GEMINI_TTS_MODELS) {
      if (apiClient && typeof apiClient.isKeyModelCoolingDown === 'function' && apiClient.isKeyModelCoolingDown(apiKey, model)) {
        continue;
      }
      const isGemini38 = model.startsWith('gemini-3.8');
      const parts = isGemini38
        ? [{ text, ...(styleDesc ? { speechMetadata: { style: styleDesc } } : {}) }]
        : [{ text: styleDesc ? `[Speaking style: ${styleDesc}]\n${text}` : text }];

      const url = `${endpoint}/${encodeURIComponent(model)}:generateContent`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName }
                }
              }
            }
          })
        },
        20000,
        signal
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = new Error(data?.error?.message || `Gemini TTS HTTP ${res.status}`);
        lastErr.status = res.status;
        if (res.status === 429) {
          if (apiClient && typeof apiClient.markKeyModelCooldown === 'function') {
            apiClient.markKeyModelCooldown(apiKey, model, 60000, 'TTS HTTP 429');
          }
          continue; // Try fallback TTS model on the SAME key before rotating
        }
        if (res.status === 404 || res.status === 400 || res.status === 503) {
          continue; // Try fallback TTS model
        }
        throw lastErr;
      }

      const inlineData = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
      if (inlineData?.data) {
        if (apiClient && typeof apiClient.clearKeyModelCooldown === 'function') {
          apiClient.clearKeyModelCooldown(apiKey, model);
        }
        const bytes = base64ToUint8Array(inlineData.data);
        return {
          blob: wrapPcmAsWavBlob(bytes, inlineData.mimeType || 'audio/wav'),
          model,
          source: 'gemini_direct'
        };
      }
      lastErr = new Error('Gemini TTS không trả về dữ liệu âm thanh.');
    }
    throw lastErr || new Error('Không thể tổng hợp giọng đọc AI.');
  }

  async function synthesizeAiSpeech({ text, voiceName, styleDesc, apiConfig, legacyApi, signal }) {
    const apiClient = global.NshnApiClient;
    let info = readApiClientRuntime();
    if (apiClient && !info.serverChecked && typeof apiClient.probeServerBackend === 'function') {
      await apiClient.probeServerBackend(false);
      info = readApiClientRuntime();
    }
    const serverBackendAvailable = !!info.serverBackendAvailable;
    const serverReady = !!info.serverGeminiReady;

    const { apiKeys, endpoint } = getStoredGeminiCredentials(apiConfig, legacyApi);
    // Cap TTS retries to at most 2 keys so 429 never cascades across all 5 user keys before speechSynthesis fallback
    const cappedKeys = apiKeys.slice(0, 2);
    let lastErr = null;

    if (serverBackendAvailable && (serverReady || cappedKeys.length > 0)) {
      const candidates = cappedKeys.length > 0 ? [...cappedKeys, ...(serverReady ? [''] : [])] : [''];
      for (const candidateKey of candidates) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (
          apiClient &&
          typeof apiClient.isKeyModelCoolingDown === 'function' &&
          GEMINI_TTS_MODELS.every((m) => apiClient.isKeyModelCoolingDown(candidateKey, m))
        ) {
          continue;
        }
        try {
          return await synthesizeViaServerRoute({
            text,
            voiceName,
            styleDesc,
            apiKey: candidateKey,
            signal
          });
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          if (err?.status === 429 && apiClient && typeof apiClient.markKeyModelCooldown === 'function') {
            apiClient.markKeyModelCooldown(candidateKey, GEMINI_TTS_MODELS[0], 60000, 'TTS HTTP 429');
          }
          lastErr = err;
        }
      }
      if (lastErr) throw lastErr;
    }

    if (cappedKeys.length > 0) {
      for (const candidateKey of cappedKeys) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
          return await synthesizeViaDirectGemini({
            text,
            voiceName,
            styleDesc,
            apiKey: candidateKey,
            endpoint,
            signal
          });
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          lastErr = err;
        }
      }
      if (lastErr) throw lastErr;
    }

    throw new Error('NO_API_KEY');
  }

  /* ==================== AUDIO PLAYBACK (BLOB + NATIVE FALLBACK) ==================== */

  function stopAll() {
    currentPlaybackToken++;
    if (currentFetchController) {
      try { currentFetchController.abort(); } catch (_) {}
      currentFetchController = null;
    }
    if (speechChunkTimer) {
      clearTimeout(speechChunkTimer);
      speechChunkTimer = null;
    }
    if (currentAudioEl) {
      try {
        currentAudioEl.pause();
        currentAudioEl.src = '';
      } catch (_) {}
      currentAudioEl = null;
    }
    if (currentObjectUrl) {
      try { URL.revokeObjectURL(currentObjectUrl); } catch (_) {}
      currentObjectUrl = null;
    }
    currentUtterance = null;
    if ('speechSynthesis' in global) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function playBlob(blob, rate, token) {
    return new Promise((resolve, reject) => {
      if (token !== currentPlaybackToken) {
        resolve({ cancelled: true });
        return;
      }
      const url = URL.createObjectURL(blob);
      currentObjectUrl = url;
      const audio = new Audio(url);
      currentAudioEl = audio;

      const clampedRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
      audio.playbackRate = clampedRate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;

      const cleanup = () => {
        if (currentAudioEl === audio) currentAudioEl = null;
        if (currentObjectUrl === url) {
          URL.revokeObjectURL(url);
          currentObjectUrl = null;
        }
      };

      audio.onended = () => {
        cleanup();
        resolve({ played: true });
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Audio element playback failed'));
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          cleanup();
          reject(err);
        });
      }
    });
  }

  function splitByChinesePunctuation(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return [];
    // Keep short phrases intact; split long sentences gently on major punctuation for natural breathing
    if (trimmed.length <= 18) return [trimmed];
    const parts = trimmed.match(/[^。！？；!?;]+[。！？；!?;]?/g);
    if (!parts || parts.length <= 1) return [trimmed];
    return parts.map((p) => p.trim()).filter(Boolean);
  }

  function resolveNativeRoleProfile(roleHint, baseRate, basePitch, rolePitchEnabled) {
    const safeBaseRate = Math.max(0.5, Math.min(1.5, Number(baseRate) || 1.0));
    const safeBasePitch = Math.max(0.65, Math.min(1.35, Number(basePitch) || 1.0));
    const isSlowMode = safeBaseRate <= 0.78;
    let rate = safeBaseRate;
    let pitch = safeBasePitch;
    let profileKey = 'default';

    if (rolePitchEnabled && roleHint) {
      const h = String(roleHint).toLowerCase();
      if (/tiền bối|trưởng bối|lão|sư phụ|trưởng lão|đạo trưởng|ông|前辈|长老/.test(h)) {
        profileKey = 'elder';
        pitch = safeBasePitch - 0.14;
        rate = isSlowMode ? safeBaseRate : safeBaseRate - 0.08;
      } else if (/đối thủ|âm hiểm|sát khí|nguy hiểm|thích khách|kẻ địch|lục sư huynh|陆师兄/.test(h)) {
        profileKey = 'rival';
        pitch = safeBasePitch - 0.11;
        rate = isSlowMode ? safeBaseRate : safeBaseRate + 0.04;
      } else if (/chưởng quầy|thương nhân|lão bản|chủ tiệm|tiểu nhị|掌柜|老板/.test(h)) {
        profileKey = 'merchant';
        pitch = safeBasePitch - 0.05;
        rate = isSlowMode ? safeBaseRate : safeBaseRate + 0.05;
      } else if (/nữ|cô|chị|sư tỷ|muội|tiểu thư|bà|mẹ|assistant|trợ lý|师姐|师妹|姑娘/.test(h)) {
        profileKey = 'female';
        pitch = safeBasePitch + 0.12;
        rate = isSlowMode ? safeBaseRate : safeBaseRate + 0.02;
      } else if (/hàn lập|韩立|nhân vật chính|tại hạ|vãn bối/.test(h)) {
        profileKey = 'protagonist';
        pitch = safeBasePitch - 0.07;
        rate = isSlowMode ? safeBaseRate : safeBaseRate - 0.02;
      } else if (/dẫn chuyện|narrator|người kể/.test(h)) {
        profileKey = 'narrator';
        pitch = safeBasePitch;
        rate = isSlowMode ? safeBaseRate : safeBaseRate - 0.04;
      } else if (/nam|anh|sếp|tổng|sư huynh|tán tu|đạo hữu|师兄/.test(h)) {
        profileKey = 'male';
        pitch = safeBasePitch - 0.09;
      }
    }

    return {
      profileKey,
      pitch: Math.max(0.65, Math.min(1.35, Number(pitch.toFixed(2)))),
      rate: Math.max(0.5, Math.min(1.5, Number(rate.toFixed(2))))
    };
  }

  function speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, chunkLong, onNativeEnd) {
    if (!('speechSynthesis' in global)) {
      if (typeof onNativeEnd === 'function') onNativeEnd({ ok: false });
      return { ok: false, error: 'Trình duyệt không hỗ trợ phát âm Web Speech.' };
    }
    const profile = resolveNativeRoleProfile(
      roleHint,
      rate,
      audioSettings?.pitch || 1.0,
      audioSettings?.rolePitch !== false
    );
    const adjustedRate = profile.rate;
    const pitch = profile.pitch;

    const voices = Array.isArray(availableVoices) ? availableVoices : [];
    const chosen = voices.find((v) => v.voiceURI === audioSettings?.voiceURI) || voices[0] || null;
    // Speak the full sentence in a single utterance (only chunk very long passages > 140 chars)
    // so iOS Safari / mobile browsers never drop trailing clauses after onend.
    const segments = (chunkLong && cleanText.length > 140) ? splitByChinesePunctuation(cleanText) : [cleanText];
    let endedNotified = false;
    const notifyDone = (ok) => {
      if (endedNotified) return;
      endedNotified = true;
      if (typeof onNativeEnd === 'function') {
        try { onNativeEnd({ ok, profileKey: profile.profileKey }); } catch (_) {}
      }
    };

    const speakSegment = (idx) => {
      if (token !== currentPlaybackToken || idx >= segments.length) {
        notifyDone(true);
        return;
      }
      const u = new SpeechSynthesisUtterance(segments[idx]);
      u.lang = 'zh-CN';
      u.rate = adjustedRate;
      u.pitch = pitch;
      if (chosen) u.voice = chosen;
      currentUtterance = u;
      u.onend = () => {
        if (currentUtterance === u) currentUtterance = null;
        if (token !== currentPlaybackToken) return;
        if (idx + 1 < segments.length) {
          speechChunkTimer = setTimeout(() => speakSegment(idx + 1), 90);
        } else {
          notifyDone(true);
        }
      };
      u.onerror = () => {
        if (currentUtterance === u) currentUtterance = null;
        notifyDone(false);
      };
      global.speechSynthesis.speak(u);
    };

    try {
      global.speechSynthesis.cancel();
      speakSegment(0);
      return { ok: true, profile };
    } catch (e) {
      notifyDone(false);
      return { ok: false, error: e?.message || 'SpeechSynthesis error' };
    }
  }

  /* ==================== MAIN ENTRY POINT ==================== */

  async function speak(params = {}) {
    const cleanText = stripRubyMarkup(params.text);
    if (!cleanText) return { route: 'empty' };

    stopAll();
    const token = currentPlaybackToken;

    const audioSettings = params.audioSettings || {};
    const rate = params.rate != null ? Number(params.rate) : Number(audioSettings.rate || 1.0);
    const roleHint = String(params.roleHint || '');
    const toneHint = String(params.toneHint || '');
    const context = String(params.context || 'auto');
    const availableVoices = params.availableVoices || [];
    const onNativeEnd = typeof params.onNativeEnd === 'function' ? params.onNativeEnd : null;

    const decision = shouldUseApiTts(cleanText, { context }, audioSettings);

    // PATH 1: Short word / phrase (<= 4 Hanzi) or Vocab/Inspect/Reflex -> Instant zh-CN (0 API calls)
    if (!decision.useApi) {
      emitStatus({
        state: 'playing',
        route: 'short_instant',
        label: context === 'reflex'
          ? 'Phát âm luyện phản xạ (zh-CN · 0 tốn quota AI)'
          : 'Phát âm từ vựng tức thì (zh-CN · không tốn API)'
      });
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, false, onNativeEnd);
      return { route: 'short_instant', ok: res.ok, error: res.error, profile: res.profile };
    }

    // PATH 2: Long dialogue / Assistant (> 4 Hanzi) -> IndexedDB Cache -> AI TTS -> Fallback
    const persona = resolveVoicePersona(roleHint, toneHint, context, cleanText);
    const cacheKey = buildCacheKey(cleanText, persona.voiceName, persona.roleBucket);

    // 2A. Instant offline replay from IndexedDB (`audio_cache`) with live playbackRate (0.7x / 1.0x)
    const cached = params.forceRefresh ? null : await getCachedAudio(cacheKey);
    if (token !== currentPlaybackToken) return { route: 'cancelled' };

    if (cached && cached.blob && cached.blob.size >= 1200 && cached.text === cleanText) {
      emitStatus({
        state: 'playing',
        route: 'indexeddb_cache',
        voice: persona.voiceName,
        role: persona.roleBucket,
        label: `Phát từ bộ nhớ offline (${persona.voiceName} · ${rate.toFixed(1)}×)`
      });
      try {
        await playBlob(cached.blob, rate, token);
        return { route: 'indexeddb_cache', ok: true, voice: persona.voiceName };
      } catch (_) {
        if (token !== currentPlaybackToken) return { route: 'cancelled' };
      }
    }

    // 2B. If offline, fall back immediately without waiting for network failure
    if (global.navigator && global.navigator.onLine === false) {
      emitStatus({
        state: 'playing',
        route: 'device_fallback_offline',
        label: 'Đang ngoại tuyến — đọc bằng giọng zh-CN trên thiết bị'
      });
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, true);
      return { route: 'device_fallback_offline', ok: res.ok };
    }

    // 2C. Call AI TTS API & persist Blob directly into IndexedDB
    const ctrl = new AbortController();
    currentFetchController = ctrl;
    emitStatus({
      state: 'loading',
      route: 'api_tts_generating',
      voice: persona.voiceName,
      label: `Đang tạo giọng AI (${persona.voiceName})...`
    });

    try {
      const synth = await synthesizeAiSpeech({
        text: cleanText,
        voiceName: persona.voiceName,
        styleDesc: persona.styleDesc,
        apiConfig: params.apiConfig,
        legacyApi: params.legacyApi,
        signal: ctrl.signal
      });
      if (currentFetchController === ctrl) currentFetchController = null;
      if (token !== currentPlaybackToken) return { route: 'cancelled' };

      // Save Blob immediately into IndexedDB (`audio_cache`)
      await putCachedAudio({
        key: cacheKey,
        blob: synth.blob,
        mimeType: synth.blob.type || 'audio/wav',
        text: cleanText,
        voice: persona.voiceName,
        role: persona.roleBucket,
        model: synth.model,
        size: synth.blob.size,
        createdAt: Date.now()
      });

      emitStatus({
        state: 'playing',
        route: 'api_tts',
        voice: persona.voiceName,
        role: persona.roleBucket,
        model: synth.model,
        label: `Giọng AI ${persona.voiceName} · đã lưu offline (${rate.toFixed(1)}×)`
      });

      await playBlob(synth.blob, rate, token);
      return { route: 'api_tts', ok: true, voice: persona.voiceName, model: synth.model };
    } catch (err) {
      if (currentFetchController === ctrl) currentFetchController = null;
      if (token !== currentPlaybackToken || err?.name === 'AbortError') {
        return { route: 'cancelled' };
      }

      // 2D. Seamless fallback to punctuation-chunked native zh-CN
      const isNoKey = err?.message === 'NO_API_KEY' || err?.message === 'NO_GEMINI_KEY';
      emitStatus({
        state: 'playing',
        route: 'device_fallback',
        reason: err?.message || 'fallback',
        label: isNoKey
          ? 'Chưa nhập Gemini Key — đọc bằng giọng zh-CN trên thiết bị'
          : 'API tạm bận — tự chuyển sang giọng zh-CN trên thiết bị'
      });
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, true);
      return { route: 'device_fallback', ok: res.ok, fallbackReason: err?.message || '' };
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(reader.error || new Error('Không đọc được dữ liệu ghi âm.'));
      reader.readAsDataURL(blob);
    });
  }

  function hasGeminiAudioCapability(apiConfig, legacyApi) {
    const { apiKey } = getStoredGeminiCredentials(apiConfig, legacyApi);
    if (apiKey) return true;
    const info = readApiClientRuntime();
    if (info.serverBackendAvailable && info.serverGeminiReady) return true;
    return false;
  }

  async function transcribeAudioBlob({ blob, apiConfig, legacyApi, signal } = {}) {
    if (!blob || !(blob instanceof Blob) || blob.size < 200) {
      throw new Error('Đoạn ghi âm quá ngắn, chưa nghe rõ giọng nói.');
    }
    const audioBase64 = await blobToBase64(blob);
    const mimeType = String(blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';

    const apiClient = global.NshnApiClient;
    let info = readApiClientRuntime();
    if (apiClient && !info.serverChecked && typeof apiClient.probeServerBackend === 'function') {
      await apiClient.probeServerBackend(false);
      info = readApiClientRuntime();
    }
    const serverBackendAvailable = !!info.serverBackendAvailable;
    const serverReady = !!info.serverGeminiReady;

    const { apiKey, endpoint } = getStoredGeminiCredentials(apiConfig, legacyApi);

    if (serverBackendAvailable && (serverReady || apiKey)) {
      const res = await fetchWithTimeout(
        './api/gemini/transcribe',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType, apiKey: apiKey || '' })
        },
        25000,
        signal
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return { transcript: String(data.transcript || '').trim(), model: data.model || 'gemini-3.5-transcribe' };
    }

    if (!apiKey) throw new Error('NO_GEMINI_KEY');

    const models = ['gemini-3.5-transcribe', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
    let lastErr = null;
    for (const model of models) {
      const url = `${endpoint}/${encodeURIComponent(model)}:generateContent`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { inlineData: { mimeType, data: audioBase64 } },
                { text: 'Transcribe the spoken Mainland Mandarin Chinese (zh-CN) in this audio accurately into Simplified Chinese characters only. Return only the spoken text, no translation or explanation.' }
              ]
            }]
          })
        },
        25000,
        signal
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = new Error(data?.error?.message || `Gemini Audio HTTP ${res.status}`);
        lastErr.status = res.status;
        if (res.status === 404 || res.status === 400) continue;
        throw lastErr;
      }
      const txt = String(data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '').trim();
      return { transcript: txt, model };
    }
    throw lastErr || new Error('Không thể nhận diện giọng nói bằng Gemini.');
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  global.NshnAudioEngine = {
    SHORT_HANZI_LIMIT,
    AUDIO_DB_NAME,
    AUDIO_STORE_NAME,
    setCallbacks,
    stripRubyMarkup,
    countHanzi,
    shouldUseApiTts,
    resolveVoicePersona,
    resolveNativeRoleProfile,
    buildCacheKey,
    speak,
    stopAll,
    getCacheStats,
    clearAudioCache,
    hasGeminiAudioCapability,
    transcribeAudioBlob,
    formatBytes
  };
})(typeof window !== 'undefined' ? window : globalThis);
