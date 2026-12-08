/**
 * Nhan Sinh Han Ngu (人生汉语) — PWA Persistent Cache Manager, Batch Vocab Analyzer,
 * Single-Track Chapter Audio Seeker (Dialogues + Hán 100% Narratives) & Passive Listening Auto-Player.
 *
 * Strictly separates Regenerable Caches (`NhanSinhHanNgu_CacheDB`) from Core User Data
 * (`NhanSinhHanNgu_IDB`: Sổ Tay, Điểm yếu phát âm, Tiến độ viết, Lịch sử chương, API Keys).
 */
(function initNshnPwaCacheManager(global) {
  'use strict';

  const CACHE_DB_NAME = 'NhanSinhHanNgu_CacheDB';
  const CACHE_DB_VERSION = 1;
  const STORE_CHAPTER_AUDIO = 'chapter_audio_cache';
  const STORE_VOCAB_BATCH = 'vocab_batch_cache';

  const DEFAULT_CHAPTER_AUDIO_LIMIT = 50;
  const VALID_AUDIO_LIMITS = [25, 50, 100];
  const VOCAB_BATCH_LRU_LIMIT = 1000;
  const MAX_BATCH_WORDS_PER_CALL = 28;
  const MAX_CHAPTER_TTS_CHARS = 3400;

  let cacheDbPromise = null;
  let chapterAudioLimit = DEFAULT_CHAPTER_AUDIO_LIMIT;
  let storagePersistedState = null;

  // Strict sequential locks (never fire parallel batch/audio API calls)
  let activeVocabBatchPromise = null;
  let activeChapterAudioPromise = null;

  // Shared chapter audio playback state (single ObjectURL cleanly revoked on swap/stop)
  let segmentAudioEl = null;
  let segmentObjectUrl = null;
  let segmentChapterKey = '';
  let segmentMonitorTimer = null;
  let segmentPlayToken = 0;

  /* ==================== HELPERS ==================== */

  function stripMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeAudioLimit(limit) {
    const n = Number(limit);
    if (VALID_AUDIO_LIMITS.includes(n)) return n;
    return DEFAULT_CHAPTER_AUDIO_LIMIT;
  }

  function setChapterAudioLimit(limit) {
    chapterAudioLimit = normalizeAudioLimit(limit);
    enforceLruEviction(STORE_CHAPTER_AUDIO, chapterAudioLimit).catch(() => {});
    return chapterAudioLimit;
  }

  function getChapterAudioLimit() {
    return chapterAudioLimit;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function isPureOrDenseChineseNarrative(rawText, density = 0) {
    const clean = stripMarkup(rawText);
    if (!clean) return false;
    const hanziCount = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
    if (hanziCount < 4) return false;
    const latinCount = (clean.match(/[A-Za-zÀ-ỹ]/g) || []).length;
    if (Number(density) >= 100 && hanziCount >= latinCount) return true;
    const totalLetters = hanziCount + latinCount;
    return totalLetters > 0 && (hanziCount / totalLetters) >= 0.62;
  }

  /* ==================== PWA PERSISTENT STORAGE ==================== */

  async function requestPersistentStorage() {
    try {
      if (!global.navigator || !global.navigator.storage) {
        storagePersistedState = false;
        return { supported: false, persisted: false };
      }
      let already = false;
      if (typeof global.navigator.storage.persisted === 'function') {
        already = await global.navigator.storage.persisted();
      }
      if (already) {
        storagePersistedState = true;
        return { supported: true, persisted: true };
      }
      if (typeof global.navigator.storage.persist === 'function') {
        const granted = await global.navigator.storage.persist();
        storagePersistedState = Boolean(granted);
        return { supported: true, persisted: Boolean(granted) };
      }
      storagePersistedState = false;
      return { supported: true, persisted: false };
    } catch (_) {
      storagePersistedState = false;
      return { supported: false, persisted: false };
    }
  }

  /* ==================== SEPARATE CACHE INDEXEDDB (LRU) ==================== */

  function openCacheDb() {
    if (cacheDbPromise) return cacheDbPromise;
    cacheDbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
        return;
      }
      const req = global.indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CHAPTER_AUDIO)) {
          const s1 = db.createObjectStore(STORE_CHAPTER_AUDIO, { keyPath: 'key' });
          s1.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_VOCAB_BATCH)) {
          const s2 = db.createObjectStore(STORE_VOCAB_BATCH, { keyPath: 'key' });
          s2.createIndex('lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        cacheDbPromise = null;
        reject(req.error || new Error('Không mở được Cache IndexedDB.'));
      };
    });
    return cacheDbPromise;
  }

  async function idbGetAll(storeName) {
    try {
      const db = await openCacheDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
    } catch (_) {
      return [];
    }
  }

  async function idbGetOne(storeName, key) {
    try {
      const db = await openCacheDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function idbPutMany(storeName, records) {
    if (!Array.isArray(records) || !records.length) return true;
    try {
      const db = await openCacheDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const rec of records) {
          store.put(rec);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function idbClearStore(storeName) {
    try {
      const db = await openCacheDb();
      await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Pure LRU eviction helper (also exported for unit testing).
   */
  function selectLruKeysToEvict(records, maxEntries) {
    const cap = Math.max(1, Number(maxEntries) || 1);
    if (!Array.isArray(records) || records.length <= cap) return [];
    const sorted = [...records].sort((a, b) => {
      const ta = Number(a.lastAccessedAt || a.createdAt || 0);
      const tb = Number(b.lastAccessedAt || b.createdAt || 0);
      return ta - tb;
    });
    const excess = sorted.length - cap;
    return sorted.slice(0, excess).map((r) => r.key).filter(Boolean);
  }

  async function enforceLruEviction(storeName, maxEntries) {
    try {
      const records = await idbGetAll(storeName);
      const toDelete = selectLruKeysToEvict(records, maxEntries);
      if (!toDelete.length) return 0;
      const db = await openCacheDb();
      await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const key of toDelete) {
          store.delete(key);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
      return toDelete.length;
    } catch (_) {
      return 0;
    }
  }

  async function touchRecordAccess(storeName, record) {
    if (!record || !record.key) return;
    try {
      const updated = { ...record, lastAccessedAt: Date.now() };
      await idbPutMany(storeName, [updated]);
    } catch (_) {
      // non-fatal
    }
  }

  /* ==================== STORAGE STATS & CLEANUP ==================== */

  async function getStorageStats() {
    const [chapterTracks, vocabEntries] = await Promise.all([
      idbGetAll(STORE_CHAPTER_AUDIO),
      idbGetAll(STORE_VOCAB_BATCH)
    ]);

    let chapterAudioBytes = 0;
    for (const r of chapterTracks) {
      chapterAudioBytes += Number(r.size) || (r.blob ? r.blob.size : 0);
    }

    let legacyAudioCount = 0;
    let legacyAudioBytes = 0;
    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.getCacheStats === 'function') {
      try {
        const legacy = await global.NshnAudioEngine.getCacheStats();
        legacyAudioCount = Number(legacy?.count) || 0;
        legacyAudioBytes = Number(legacy?.totalBytes ?? legacy?.bytes) || 0;
      } catch (_) {}
    }

    let estimateUsage = 0;
    let estimateQuota = 0;
    let persisted = storagePersistedState;
    try {
      if (global.navigator && global.navigator.storage) {
        if (typeof global.navigator.storage.estimate === 'function') {
          const est = await global.navigator.storage.estimate();
          estimateUsage = Number(est?.usage) || 0;
          estimateQuota = Number(est?.quota) || 0;
        }
        if (persisted === null && typeof global.navigator.storage.persisted === 'function') {
          persisted = await global.navigator.storage.persisted();
          storagePersistedState = Boolean(persisted);
        }
      }
    } catch (_) {}

    return {
      persisted: Boolean(persisted),
      chapterAudioCount: chapterTracks.length,
      chapterAudioBytes,
      chapterAudioLimit,
      legacyAudioCount,
      legacyAudioBytes,
      totalAudioBytes: chapterAudioBytes + legacyAudioBytes,
      vocabBatchCount: vocabEntries.length,
      vocabBatchLimit: VOCAB_BATCH_LRU_LIMIT,
      estimateUsage,
      estimateQuota
    };
  }

  async function clearChapterAudioCache() {
    stopChapterSegmentPlayback();
    const ok1 = await idbClearStore(STORE_CHAPTER_AUDIO);
    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.clearAudioCache === 'function') {
      await global.NshnAudioEngine.clearAudioCache().catch(() => {});
    }
    return ok1;
  }

  async function clearVocabBatchCache() {
    return idbClearStore(STORE_VOCAB_BATCH);
  }

  /* ==================== 1-CALL BATCH CHAPTER VOCABULARY ANALYSIS ==================== */

  function makeVocabBatchKey(zh, hsk) {
    const cleanZh = stripMarkup(zh);
    const cleanHsk = String(hsk || 'HSK 2').trim().toUpperCase();
    return `${cleanZh}|${cleanHsk}`;
  }

  function extractChapterUniqueWords(chapter) {
    if (!chapter || typeof chapter !== 'object') return [];
    const seen = new Map();
    const addWord = (zh, py = '', vi = '') => {
      const clean = stripMarkup(zh).replace(/[^\u4e00-\u9fff]/g, '');
      if (!clean || clean.length > 8) return;
      if (!seen.has(clean)) {
        seen.set(clean, { zh: clean, py: String(py || '').trim(), vi: String(vi || '').trim() });
      }
    };

    const scanMarkup = (raw) => {
      const str = String(raw || '');
      const re = /\{\{([^|{}]+)\|([^|{}]*)\|([^|{}]*)\}\}/g;
      let m;
      while ((m = re.exec(str)) !== null) {
        addWord(m[1], m[2], m[3]);
      }
    };

    scanMarkup(chapter.title);
    scanMarkup(chapter.sensory);
    scanMarkup(chapter.innerThought);
    for (const b of (chapter.blocks || [])) {
      if (b.type === 'dialogue') {
        scanMarkup(b.zh);
      } else {
        scanMarkup(b.text);
      }
    }
    for (const s of (chapter.suggestions || [])) {
      scanMarkup(s.zh);
    }

    if (seen.size < 4) {
      const rawPool = [];
      for (const b of (chapter.blocks || [])) {
        if (b.type === 'dialogue') rawPool.push(stripMarkup(b.zhRaw || b.zh || ''));
        else rawPool.push(stripMarkup(b.text || ''));
      }
      const runs = rawPool.join(' ').match(/[\u4e00-\u9fff]{2,4}/g) || [];
      for (const r of runs) {
        addWord(r, '', '');
        if (seen.size >= MAX_BATCH_WORDS_PER_CALL) break;
      }
    }

    return Array.from(seen.values()).slice(0, MAX_BATCH_WORDS_PER_CALL);
  }

  async function getCachedVocabBatchEntry(zh, hsk) {
    const cleanZh = stripMarkup(zh);
    if (!cleanZh) return null;
    const key = makeVocabBatchKey(cleanZh, hsk);
    const exact = await idbGetOne(STORE_VOCAB_BATCH, key);
    if (exact && Array.isArray(exact.contexts) && exact.contexts.length) {
      touchRecordAccess(STORE_VOCAB_BATCH, exact);
      return exact;
    }
    return null;
  }

  async function putVocabBatchEntries(entries, hsk) {
    if (!Array.isArray(entries) || !entries.length) return 0;
    const now = Date.now();
    const cleanHsk = String(hsk || 'HSK 2').trim().toUpperCase();
    const records = [];
    for (const item of entries) {
      const zh = stripMarkup(item?.zh || '').replace(/[^\u4e00-\u9fff]/g, '');
      if (!zh) continue;
      const contexts = Array.isArray(item.contexts)
        ? item.contexts.filter((c) => c && (c.zh || c.vi)).slice(0, 4)
        : [];
      records.push({
        key: makeVocabBatchKey(zh, cleanHsk),
        zh,
        hsk: cleanHsk,
        py: String(item.py || '').trim(),
        vi: String(item.vi || '').trim(),
        nuance: String(item.nuance || '').trim(),
        contexts,
        createdAt: now,
        lastAccessedAt: now
      });
    }
    if (!records.length) return 0;
    await idbPutMany(STORE_VOCAB_BATCH, records);
    await enforceLruEviction(STORE_VOCAB_BATCH, VOCAB_BATCH_LRU_LIMIT);
    return records.length;
  }

  async function analyzeChapterVocabBatch(params = {}) {
    if (activeVocabBatchPromise) {
      return activeVocabBatchPromise;
    }

    const runner = (async () => {
      const {
        chapter,
        hsk = 'HSK 2',
        apiConfig,
        legacyApi,
        signal = null,
        onProgress = null,
        onKeyMutate = null
      } = params;

      const words = extractChapterUniqueWords(chapter);
      if (!words.length) {
        return { total: 0, fromCache: 0, analyzed: 0, entries: {}, skipped: true };
      }

      const cleanHsk = String(hsk || 'HSK 2').trim().toUpperCase();
      const entriesMap = {};
      const missing = [];

      for (const w of words) {
        const cached = await getCachedVocabBatchEntry(w.zh, cleanHsk);
        if (cached && Array.isArray(cached.contexts) && cached.contexts.length) {
          entriesMap[w.zh] = cached;
        } else {
          missing.push(w);
        }
      }

      if (!missing.length) {
        return {
          total: words.length,
          fromCache: words.length,
          analyzed: 0,
          entries: entriesMap,
          skipped: false
        };
      }

      const apiClient = global.NshnApiClient;
      if (!apiClient || typeof apiClient.generate !== 'function') {
        throw new Error('Chưa tải được bộ điều phối API (api-client.js).');
      }

      if (typeof onProgress === 'function') {
        onProgress(`Đang phân tích trọn gói ${missing.length} từ vựng của chương trong 1 lượt gọi API...`);
      }

      const wordListLines = missing
        .map((w, i) => `${i + 1}. ${w.zh}${w.py ? ` (${w.py})` : ''}${w.vi ? ` - ${w.vi}` : ''}`)
        .join('\n');

      const sys = `Bạn là từ điển ngữ dụng học tiếng Trung bản xứ. Hãy phân tích TRỌN GÓI toàn bộ danh sách từ/cụm từ trong 1 JSON duy nhất, ví dụ ngắn gọn tự nhiên đúng trình độ ${cleanHsk}. Không trả markdown hay lời giải thích ngoài JSON.`;
      const usr = `Phân tích danh sách ${missing.length} từ/cụm từ tiếng Trung sau cho người học Việt Nam ở trình độ ${cleanHsk}:
${wordListLines}

Trả về DUY NHẤT JSON đúng cấu trúc:
{
  "words": [
    {
      "zh": "chữ Hán đúng như danh sách",
      "py": "pinyin chuẩn có dấu thanh",
      "vi": "nghĩa tiếng Việt ngắn gọn, chính xác",
      "nuance": "sắc thái / lưu ý dùng trong ngữ cảnh (1 câu ngắn)",
      "contexts": [
        { "tag": "Đời thường", "tone": "Tự nhiên", "zh": "câu ví dụ ngắn đúng trình độ ${cleanHsk}", "py": "pinyin", "vi": "dịch Việt" },
        { "tag": "Giao tiếp", "tone": "Lịch sự", "zh": "câu ví dụ thứ 2 đúng trình độ ${cleanHsk}", "py": "pinyin", "vi": "dịch Việt" }
      ]
    }
  ]
}`;

      const res = await apiClient.generate(apiConfig, legacyApi, sys, usr, {
        taskType: 'vocab_batch',
        expectJson: true,
        maxTokens: 3600,
        timeoutMs: 45000,
        signal,
        onProgress,
        onKeyMutate
      });

      const parsed = apiClient.extractCleanJSON(res.text);
      const rawList = Array.isArray(parsed?.words) ? parsed.words : (Array.isArray(parsed) ? parsed : []);

      const normalizedList = [];
      for (const item of rawList) {
        if (!item || !item.zh) continue;
        const zh = stripMarkup(item.zh).replace(/[^\u4e00-\u9fff]/g, '');
        if (!zh) continue;
        const orig = missing.find((m) => m.zh === zh);
        const entry = {
          zh,
          hsk: cleanHsk,
          py: String(item.py || orig?.py || '').trim(),
          vi: String(item.vi || orig?.vi || '').trim(),
          nuance: String(item.nuance || '').trim(),
          contexts: Array.isArray(item.contexts) ? item.contexts.filter((c) => c && (c.zh || c.vi)).slice(0, 4) : []
        };
        if (entry.nuance && entry.contexts.length && !entry.contexts[0].note) {
          entry.contexts[0].tone = entry.contexts[0].tone || entry.nuance;
        }
        normalizedList.push(entry);
        entriesMap[zh] = entry;
      }

      await putVocabBatchEntries(normalizedList, cleanHsk);

      return {
        total: words.length,
        fromCache: words.length - missing.length,
        analyzed: normalizedList.length,
        entries: entriesMap,
        model: res.model || '',
        provider: res.provider || ''
      };
    })();

    activeVocabBatchPromise = runner;
    try {
      return await runner;
    } finally {
      if (activeVocabBatchPromise === runner) activeVocabBatchPromise = null;
    }
  }

  /* ==================== SINGLE CHAPTER AUDIO TRACK & TIMESTAMP SEEKER ==================== */

  function extractChapterAudioLines(chapter, opts = {}) {
    if (!chapter || !Array.isArray(chapter.blocks)) return [];
    const density = Number(opts.density || 0);
    const includeNarrative = opts.includeNarrative !== false;
    const lines = [];

    chapter.blocks.forEach((b, blockIdx) => {
      if (!b) return;
      if (b.type === 'dialogue') {
        const text = stripMarkup(b.zhRaw || b.zh || '');
        if (!text || !/[\u4e00-\u9fff]/.test(text)) return;
        lines.push({
          idx: lines.length,
          blockIdx,
          kind: 'dialogue',
          speaker: stripMarkup(b.speaker || 'Nhân vật'),
          speakerRole: stripMarkup(b.speakerRole || ''),
          tone: stripMarkup(b.tone || ''),
          text,
          vi: stripMarkup(b.vi || '')
        });
      } else if (includeNarrative && b.type === 'narrative') {
        const text = stripMarkup(b.text || '');
        if (!text || !isPureOrDenseChineseNarrative(text, density)) return;
        lines.push({
          idx: lines.length,
          blockIdx,
          kind: 'narrative',
          speaker: 'Dẫn chuyện',
          speakerRole: 'narrator',
          tone: 'kể chuyện tự nhiên',
          text,
          vi: ''
        });
      }
    });
    return lines;
  }

  // Backward-compatible alias
  function extractChapterDialogueLines(chapter, opts = {}) {
    return extractChapterAudioLines(chapter, opts);
  }

  function makeChapterAudioKey(lifeId, chapter, idx, opts = {}) {
    const chId = chapter?.id || `ch_${idx}`;
    const lines = extractChapterAudioLines(chapter, opts);
    const voiceMode = String(opts?.audioSettings?.voiceMode || 'auto').toLowerCase();
    const manualVoice = voiceMode === 'manual' ? String(opts?.audioSettings?.manualVoice || 'Aoede') : 'auto';
    const sig = `${voiceMode}|${manualVoice}|` + lines.map((l) => `${l.kind}:${l.speaker}:${l.text}`).join('|');
    let hash = 2166136261;
    for (let i = 0; i < sig.length; i++) {
      hash ^= sig.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `chap_audio_v2|${lifeId || 'life'}|${chId}|${(hash >>> 0).toString(36)}`;
  }

  function parseWavDurationSeconds(arrayBuffer) {
    try {
      if (!arrayBuffer || arrayBuffer.byteLength < 44) return 0;
      const view = new DataView(arrayBuffer);
      const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
      if (riff !== 'RIFF') return 0;
      const byteRate = view.getUint32(28, true);
      if (!byteRate) return 0;
      let offset = 12;
      while (offset + 8 <= arrayBuffer.byteLength) {
        const id = String.fromCharCode(
          view.getUint8(offset),
          view.getUint8(offset + 1),
          view.getUint8(offset + 2),
          view.getUint8(offset + 3)
        );
        const chunkSize = view.getUint32(offset + 4, true);
        if (id === 'data') {
          return chunkSize / byteRate;
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }
      return (arrayBuffer.byteLength - 44) / byteRate;
    } catch (_) {
      return 0;
    }
  }

  /**
   * Computes sentence-level startTime/endTime timestamps across a single combined audio track.
   * Explicitly normalizes estimated durations via `scale = actualAudioDuration / estimatedTotalDuration`,
   * then snaps interior boundaries to detected silence gaps when available.
   */
  function computeSentenceTimestamps(lines, actualAudioDurationSec, silenceMidpointsSec = []) {
    const actualDuration = Math.max(0.5, Number(actualAudioDurationSec) || 0);
    if (!Array.isArray(lines) || !lines.length) return [];

    // Estimate each line duration in seconds (~0.24s/Hanzi + punctuation pauses + breathing margin)
    const estimatedDurations = lines.map((line) => {
      const text = String(line.text || '');
      const hanzi = (text.match(/[\u4e00-\u9fff]/g) || []).length;
      const commas = (text.match(/[，,、；;：:]/g) || []).length;
      const ends = (text.match(/[。！？!?…]/g) || []).length;
      return Math.max(0.6, hanzi * 0.24 + commas * 0.22 + ends * 0.36 + 0.42);
    });
    const estimatedTotalDuration = estimatedDurations.reduce((s, d) => s + d, 0) || 1;
    const scale = actualDuration / estimatedTotalDuration;

    const boundaries = [0];
    let accEst = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      accEst += estimatedDurations[i];
      const expected = accEst * scale;
      let chosen = expected;
      if (Array.isArray(silenceMidpointsSec) && silenceMidpointsSec.length) {
        let bestDist = 1.35;
        for (const sp of silenceMidpointsSec) {
          const d = Math.abs(sp - expected);
          if (d < bestDist && sp > boundaries[boundaries.length - 1] + 0.32 && sp < actualDuration - 0.32) {
            bestDist = d;
            chosen = sp;
          }
        }
      }
      boundaries.push(Number(chosen.toFixed(3)));
    }
    boundaries.push(Number(actualDuration.toFixed(3)));

    return lines.map((line, i) => ({
      idx: i,
      blockIdx: line.blockIdx,
      kind: line.kind || 'dialogue',
      speaker: line.speaker,
      speakerRole: line.speakerRole,
      text: line.text,
      vi: line.vi,
      startTime: boundaries[i],
      endTime: boundaries[i + 1]
    }));
  }

  async function detectAudioDurationAndSilences(blob) {
    let duration = 0;
    let silenceMidpoints = [];

    try {
      const arrayBuf = await blob.arrayBuffer();
      duration = parseWavDurationSeconds(arrayBuf);

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          duration = decoded.duration || duration;
          const data = decoded.getChannelData(0);
          const sr = decoded.sampleRate || 24000;
          const winSamples = Math.max(256, Math.floor(sr * 0.04)); // 40ms frames
          let silenceStart = -1;
          const threshold = 0.012;
          for (let i = 0; i < data.length; i += winSamples) {
            let sum = 0;
            const end = Math.min(data.length, i + winSamples);
            for (let j = i; j < end; j++) {
              sum += Math.abs(data[j]);
            }
            const avg = sum / Math.max(1, end - i);
            const t = i / sr;
            if (avg < threshold) {
              if (silenceStart < 0) silenceStart = t;
            } else if (silenceStart >= 0) {
              const gapDur = t - silenceStart;
              if (gapDur >= 0.22) {
                silenceMidpoints.push((silenceStart + t) / 2);
              }
              silenceStart = -1;
            }
          }
        } finally {
          try { await ctx.close(); } catch (_) {}
        }
      }
    } catch (_) {
      // Fall back to proportional timestamps if AudioContext unavailable
    }

    return { duration, silenceMidpoints };
  }

  async function getCachedChapterAudio(chapterKey) {
    if (!chapterKey) return null;
    const rec = await idbGetOne(STORE_CHAPTER_AUDIO, chapterKey);
    if (rec && rec.blob instanceof Blob && rec.blob.size > 1000) {
      touchRecordAccess(STORE_CHAPTER_AUDIO, rec);
      return rec;
    }
    return null;
  }

  /**
   * Generates ONE single AI audio track for all Chinese dialogues (+ pure-Chinese narratives at Hán 100%),
   * attempts dual-speaker `gemini-3.8-flash-tts` when 2 distinct speakers appear in `auto` mode,
   * normalizes timestamps via `actualDuration / estimatedTotalDuration`, and stores in `chapter_audio_cache` LRU.
   */
  async function buildChapterAudioTrack(params = {}) {
    if (activeChapterAudioPromise) {
      return activeChapterAudioPromise;
    }

    const runner = (async () => {
      const {
        lifeId = '',
        chapter,
        chapterIdx = 0,
        density = 0,
        audioSettings = {},
        apiConfig,
        legacyApi,
        signal = null,
        forceRefresh = false,
        onProgress = null,
        onSpeakerVoiceMapUpdate = null
      } = params;

      if (String(audioSettings?.voiceMode || 'auto').toLowerCase() === 'device_only') {
        throw new Error('Đang chọn chế độ chỉ dùng giọng thiết bị zh-CN (không gọi AI TTS).');
      }

      const lines = extractChapterAudioLines(chapter, { density });
      if (!lines.length) {
        throw new Error('Chương hiện tại chưa có câu tiếng Trung để tạo âm thanh.');
      }

      const chapterKey = makeChapterAudioKey(lifeId, chapter, chapterIdx, { density, audioSettings });
      if (!forceRefresh) {
        const cached = await getCachedChapterAudio(chapterKey);
        if (cached) {
          return { cached: true, record: cached };
        }
      }

      const audioEngine = global.NshnAudioEngine;
      if (!audioEngine || typeof audioEngine.synthesizeAiSpeech !== 'function') {
        throw new Error('Chưa tải được bộ tổng hợp giọng nói (audio-engine.js).');
      }

      if (typeof onProgress === 'function') {
        onProgress(`Đang ghép ${lines.length} đoạn tiếng Trung thành 1 bản audio chương (chỉ 1 lượt gọi API)...`);
      }

      // Build clean single-speaker text (never includes speaker labels)
      const cleanLines = lines.map((l) => {
        const clean = l.text.trim();
        return /[。！？!?…]$/.test(clean) ? clean : `${clean}。`;
      });
      let plainScript = cleanLines.join('\n');
      if (plainScript.length > MAX_CHAPTER_TTS_CHARS) {
        plainScript = plainScript.slice(0, MAX_CHAPTER_TTS_CHARS);
      }

      // Resolve voice persona per speaker & check if 2 distinct speakers qualify for 1-call dual-speaker TTS
      const voiceMode = String(audioSettings?.voiceMode || 'auto').toLowerCase();
      const speakerVoiceMap = audioSettings?.speakerVoiceMap && typeof audioSettings.speakerVoiceMap === 'object'
        ? { ...audioSettings.speakerVoiceMap }
        : {};
      let mapChanged = false;

      const distinctSpeakers = [];
      const speakerLabelByKey = new Map();
      const speakerVoiceByKey = new Map();

      lines.forEach((line) => {
        const persona = audioEngine.resolveVoicePersona
          ? audioEngine.resolveVoicePersona(
              line.speakerRole || line.speaker,
              line.tone,
              line.kind === 'narrative' ? 'narrative' : 'dialogue',
              line.text,
              { ...audioSettings, speakerName: line.speaker, speakerVoiceMap }
            )
          : { voiceName: 'Aoede', styleDesc: 'Natural Mainland Mandarin Chinese (zh-CN)', newlyAssigned: false };
        if (persona.newlyAssigned) mapChanged = true;

        const key = (audioEngine.normalizeSpeakerKey ? audioEngine.normalizeSpeakerKey(line.speaker) : line.speaker.toLowerCase()) || 'speaker';
        if (!speakerVoiceByKey.has(key)) {
          const safeAlias = `Speaker${distinctSpeakers.length + 1}`;
          speakerLabelByKey.set(key, safeAlias);
          speakerVoiceByKey.set(key, persona.voiceName || 'Aoede');
          distinctSpeakers.push({ key, alias: safeAlias, voiceName: persona.voiceName || 'Aoede', persona });
        }
      });

      if (mapChanged && typeof onSpeakerVoiceMapUpdate === 'function') {
        try { onSpeakerVoiceMapUpdate(speakerVoiceMap); } catch (_) {}
      }

      const firstPersona = distinctSpeakers[0]?.persona || {
        voiceName: audioSettings?.manualVoice || 'Aoede',
        styleDesc: 'Natural Mainland Mandarin Chinese (zh-CN), clear standard 4 tones'
      };

      // Dual-speaker 1-call mode when voiceMode === 'auto' and exact 2 distinct speakers
      let multiSpeaker = null;
      let ttsScript = plainScript;
      if (voiceMode === 'auto' && distinctSpeakers.length === 2) {
        const s1 = distinctSpeakers[0];
        const s2 = distinctSpeakers[1];
        // Guarantee distinct voices for the 2 speakers
        let v2 = s2.voiceName;
        if (v2 === s1.voiceName) {
          v2 = s1.voiceName === 'Charon' ? 'Aoede' : 'Charon';
        }
        multiSpeaker = [
          { speaker: s1.alias, voiceName: s1.voiceName },
          { speaker: s2.alias, voiceName: v2 }
        ];
        const dialogScript = lines
          .map((l, i) => {
            const key = (audioEngine.normalizeSpeakerKey ? audioEngine.normalizeSpeakerKey(l.speaker) : l.speaker.toLowerCase()) || 'speaker';
            const alias = speakerLabelByKey.get(key) || s1.alias;
            return `${alias}: ${cleanLines[i]}`;
          })
          .join('\n');
        ttsScript = dialogScript.length <= MAX_CHAPTER_TTS_CHARS ? dialogScript : dialogScript.slice(0, MAX_CHAPTER_TTS_CHARS);
      }

      const synth = await audioEngine.synthesizeAiSpeech({
        text: ttsScript,
        plainText: plainScript,
        voiceName: firstPersona.voiceName || 'Aoede',
        styleDesc: `${firstPersona.styleDesc || 'Natural Mainland Mandarin Chinese (zh-CN)'}. Pause briefly between each line.`,
        multiSpeaker,
        apiConfig,
        legacyApi,
        signal
      });

      if (!synth || !(synth.blob instanceof Blob)) {
        throw new Error('Không nhận được dữ liệu âm thanh cho chương.');
      }

      const { duration, silenceMidpoints } = await detectAudioDurationAndSilences(synth.blob);
      const fallbackDur = Math.max(lines.length * 2.2, plainScript.length * 0.17);
      const finalDuration = duration > 0.5 ? duration : fallbackDur;
      const timestamps = computeSentenceTimestamps(lines, finalDuration, silenceMidpoints);

      const now = Date.now();
      const voiceLabel = synth.multiSpeaker && multiSpeaker
        ? `${multiSpeaker[0].voiceName} + ${multiSpeaker[1].voiceName}`
        : (firstPersona.voiceName || 'Aoede');

      const record = {
        key: chapterKey,
        lifeId,
        chapterId: chapter?.id || `ch_${chapterIdx}`,
        title: stripMarkup(chapter?.title || `Chương ${chapterIdx + 1}`),
        blob: synth.blob,
        mimeType: synth.blob.type || 'audio/wav',
        size: synth.blob.size,
        duration: finalDuration,
        timestamps,
        voiceName: voiceLabel,
        multiSpeaker: Boolean(synth.multiSpeaker),
        model: synth.model || '',
        createdAt: now,
        lastAccessedAt: now
      };

      await idbPutMany(STORE_CHAPTER_AUDIO, [record]);
      await enforceLruEviction(STORE_CHAPTER_AUDIO, chapterAudioLimit);
      return { cached: false, record };
    })();

    activeChapterAudioPromise = runner;
    try {
      return await runner;
    } finally {
      if (activeChapterAudioPromise === runner) activeChapterAudioPromise = null;
    }
  }

  function isPlayingChapterAudioElement() {
    return Boolean(segmentAudioEl && !segmentAudioEl.paused && !segmentAudioEl.ended);
  }

  function isPlayingChapterAudio() {
    if (isPlayingChapterAudioElement()) return true;
    if (autoPlayerState.active && !autoPlayerState.paused) return true;
    return false;
  }

  function revokeSegmentResources(expectedAudio = null, expectedUrl = null) {
    if (segmentMonitorTimer) {
      clearInterval(segmentMonitorTimer);
      segmentMonitorTimer = null;
    }
    const targetAudio = expectedAudio || segmentAudioEl;
    if (targetAudio) {
      try {
        targetAudio.onended = null;
        targetAudio.onerror = null;
        targetAudio.onloadedmetadata = null;
        targetAudio.pause();
        targetAudio.src = '';
      } catch (_) {}
      if (!expectedAudio || segmentAudioEl === expectedAudio) segmentAudioEl = null;
    }
    const targetUrl = expectedUrl || segmentObjectUrl;
    if (targetUrl) {
      try { URL.revokeObjectURL(targetUrl); } catch (_) {}
      if (!expectedUrl || segmentObjectUrl === expectedUrl) segmentObjectUrl = null;
    }
    if (!expectedAudio && !expectedUrl) segmentChapterKey = '';
  }

  function stopChapterSegmentPlayback() {
    segmentPlayToken++;
    revokeSegmentResources();
    segmentChapterKey = '';
  }

  /**
   * Plays a specific sentence/narrative block from the cached single chapter audio track by seeking startTime..endTime.
   * Supports live playbackRate (0.7x, 1.0x, 1.15x) with 0 API calls.
   * Always revokes the Blob Object URL immediately once finished, errored, or stopped to protect mobile Safari RAM.
   */
  async function playCachedChapterSentence(params = {}) {
    const {
      chapterKey,
      blockIdx = -1,
      lineIdx = -1,
      textMatch = '',
      rate = 1.0
    } = params;

    const record = await getCachedChapterAudio(chapterKey);
    if (!record || !Array.isArray(record.timestamps) || !record.timestamps.length) {
      return { hit: false };
    }

    let seg = null;
    if (lineIdx >= 0) {
      seg = record.timestamps[lineIdx] || null;
    } else if (blockIdx >= 0) {
      seg = record.timestamps.find((t) => t.blockIdx === blockIdx) || null;
    } else if (textMatch) {
      const target = stripMarkup(textMatch);
      seg = record.timestamps.find((t) => t.text === target || (target.length >= 6 && t.text.includes(target))) || null;
    }

    if (!seg) return { hit: false };

    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.stopAll === 'function') {
      global.NshnAudioEngine.stopAll();
    }

    revokeSegmentResources();
    const token = ++segmentPlayToken;

    const url = URL.createObjectURL(record.blob);
    segmentObjectUrl = url;
    const audio = new Audio(url);
    segmentAudioEl = audio;
    segmentChapterKey = chapterKey;

    const clampedRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    audio.playbackRate = clampedRate;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;

    const startSec = Math.max(0, Number(seg.startTime) || 0);
    const endSec = Math.max(startSec + 0.25, Number(seg.endTime) || record.duration || startSec + 2);

    return new Promise((resolve) => {
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        revokeSegmentResources(audio, url);
        if (segmentChapterKey === chapterKey && !segmentObjectUrl) {
          segmentChapterKey = '';
        }
        resolve(res);
      };

      const startPlayback = () => {
        if (token !== segmentPlayToken) {
          finish({ hit: true, cancelled: true });
          return;
        }
        try {
          audio.currentTime = startSec;
        } catch (_) {}
        audio.onended = () => finish({ hit: true, played: true, seg, voiceName: record.voiceName });
        audio.onerror = () => finish({ hit: false, error: true });

        segmentMonitorTimer = setInterval(() => {
          if (token !== segmentPlayToken || segmentAudioEl !== audio) {
            finish({ hit: true, cancelled: true });
            return;
          }
          if (audio.currentTime >= endSec - 0.04) {
            finish({ hit: true, played: true, seg, voiceName: record.voiceName });
          }
        }, 45);

        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => finish({ hit: false, error: true }));
        }
      };

      if (audio.readyState >= 1) {
        startPlayback();
      } else {
        audio.onloadedmetadata = startPlayback;
        audio.onerror = () => finish({ hit: false, error: true });
      }
    });
  }

  /* ==================== PASSIVE LISTENING AUTO-PLAYER + MEDIA SESSION API ==================== */

  let autoPlayWakeLock = null;

  const autoPlayerState = {
    active: false,
    paused: false,
    lifeId: '',
    chapterKey: '',
    chapterTitle: '',
    lines: [],
    currentIdx: 0,
    rate: 1.0,
    shadowPause: true,
    repeat2x: false,
    readVi: false,
    token: 0,
    pauseTimer: null,
    audioSettings: {},
    availableVoices: [],
    onStateChange: null
  };

  async function acquireAutoPlayWakeLock() {
    try {
      if (!autoPlayerState.active || autoPlayerState.paused) return false;
      if (!global.navigator || !('wakeLock' in global.navigator) || typeof global.navigator.wakeLock?.request !== 'function') {
        return false;
      }
      if (autoPlayWakeLock && !autoPlayWakeLock.released) return true;
      const sentinel = await global.navigator.wakeLock.request('screen');
      if (!autoPlayerState.active || autoPlayerState.paused) {
        try { await sentinel.release(); } catch (_) {}
        return false;
      }
      autoPlayWakeLock = sentinel;
      try {
        sentinel.addEventListener('release', () => {
          if (autoPlayWakeLock === sentinel) autoPlayWakeLock = null;
        });
      } catch (_) {}
      return true;
    } catch (_) {
      return false;
    }
  }

  async function releaseAutoPlayWakeLock() {
    const sentinel = autoPlayWakeLock;
    autoPlayWakeLock = null;
    if (!sentinel) return;
    try {
      await sentinel.release();
    } catch (_) {}
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (autoPlayerState.active && !autoPlayerState.paused) {
          acquireAutoPlayWakeLock();
        }
      } else {
        releaseAutoPlayWakeLock();
      }
    });
  }

  function emitAutoPlayerState() {
    updateMediaSessionState();
    if (typeof autoPlayerState.onStateChange === 'function') {
      try {
        autoPlayerState.onStateChange({
          active: autoPlayerState.active,
          paused: autoPlayerState.paused,
          currentIdx: autoPlayerState.currentIdx,
          total: autoPlayerState.lines.length,
          currentLine: autoPlayerState.lines[autoPlayerState.currentIdx] || null,
          rate: autoPlayerState.rate,
          shadowPause: autoPlayerState.shadowPause,
          repeat2x: autoPlayerState.repeat2x,
          readVi: autoPlayerState.readVi,
          chapterTitle: autoPlayerState.chapterTitle
        });
      } catch (_) {}
    }
  }

  function updateMediaSessionState() {
    try {
      if (!global.navigator || !('mediaSession' in global.navigator)) return;
      const ms = global.navigator.mediaSession;
      if (!autoPlayerState.active) {
        ms.playbackState = 'none';
        return;
      }
      const line = autoPlayerState.lines[autoPlayerState.currentIdx];
      if (typeof global.MediaMetadata === 'function') {
        ms.metadata = new global.MediaMetadata({
          title: line ? `${line.speaker}: ${line.text.slice(0, 36)}` : (autoPlayerState.chapterTitle || 'Nghe thụ động'),
          artist: autoPlayerState.chapterTitle || '人生汉语',
          album: '人生汉语 · Nghe thụ động',
          artwork: [
            { src: './icon-192.png?v=7', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png?v=7', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      ms.playbackState = autoPlayerState.paused ? 'paused' : 'playing';

      const safeSetHandler = (action, fn) => {
        try { ms.setActionHandler(action, fn); } catch (_) {}
      };
      safeSetHandler('play', () => resumeAutoPlay());
      safeSetHandler('pause', () => pauseAutoPlay());
      safeSetHandler('previoustrack', () => stepAutoPlay(-1));
      safeSetHandler('nexttrack', () => stepAutoPlay(1));
      safeSetHandler('stop', () => stopAutoPlay());
    } catch (_) {
      // MediaSession optional
    }
  }

  function speakUtterancePromise(text, lang, rate, pitch, voice, token) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in global) || !text) {
        resolve(false);
        return;
      }
      if (token !== autoPlayerState.token) {
        resolve(false);
        return;
      }
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      try {
        global.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
        u.pitch = Math.max(0.65, Math.min(1.35, Number(pitch) || 1.0));
        if (voice) u.voice = voice;
        u.onend = () => done(true);
        u.onerror = () => done(false);
        global.speechSynthesis.speak(u);
      } catch (_) {
        done(false);
      }
    });
  }

  function sleepWithToken(ms, token) {
    return new Promise((resolve) => {
      clearTimeout(autoPlayerState.pauseTimer);
      autoPlayerState.pauseTimer = setTimeout(() => {
        autoPlayerState.pauseTimer = null;
        resolve(token === autoPlayerState.token);
      }, ms);
    });
  }

  async function runAutoPlayLoop(token) {
    const audioEngine = global.NshnAudioEngine;

    while (
      autoPlayerState.active &&
      !autoPlayerState.paused &&
      token === autoPlayerState.token &&
      autoPlayerState.currentIdx < autoPlayerState.lines.length
    ) {
      const idx = autoPlayerState.currentIdx;
      const line = autoPlayerState.lines[idx];
      emitAutoPlayerState();

      const repeats = autoPlayerState.repeat2x ? 2 : 1;
      for (let r = 0; r < repeats; r++) {
        if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

        // 1. Prefer cached single chapter audio track (0 API calls, seeks exact timestamp)
        const seekRes = await playCachedChapterSentence({
          chapterKey: autoPlayerState.chapterKey,
          lineIdx: idx,
          rate: autoPlayerState.rate
        });

        if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

        // 2. Fallback to device zh-CN speechSynthesis with role-differentiated pitch/rate (0 API calls)
        if (!seekRes.hit) {
          const roleHint = [line.speaker, line.speakerRole].filter(Boolean).join(' · ');
          const profile = audioEngine?.resolveNativeRoleProfile
            ? audioEngine.resolveNativeRoleProfile(
                roleHint,
                autoPlayerState.rate,
                autoPlayerState.audioSettings?.pitch || 1.0,
                autoPlayerState.audioSettings?.rolePitch !== false
              )
            : { rate: autoPlayerState.rate, pitch: 1.0 };
          const zhVoices = Array.isArray(autoPlayerState.availableVoices) ? autoPlayerState.availableVoices : [];
          const chosenZh = zhVoices.find((v) => v.voiceURI === autoPlayerState.audioSettings?.voiceURI) || zhVoices[0] || null;
          await speakUtterancePromise(line.text, 'zh-CN', profile.rate, profile.pitch, chosenZh, token);
        }

        if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

        // Optional 1.5s shadowing pause after each spoken pass
        if (autoPlayerState.shadowPause) {
          const ok = await sleepWithToken(1500, token);
          if (!ok || !autoPlayerState.active || autoPlayerState.paused) return;
        } else if (r + 1 < repeats) {
          const ok = await sleepWithToken(380, token);
          if (!ok || !autoPlayerState.active || autoPlayerState.paused) return;
        }
      }

      // Optional Vietnamese meaning readout (vi-VN)
      if (autoPlayerState.readVi && line.vi && autoPlayerState.active && !autoPlayerState.paused && token === autoPlayerState.token) {
        const allVoices = ('speechSynthesis' in global && global.speechSynthesis.getVoices)
          ? global.speechSynthesis.getVoices()
          : [];
        const viVoice = allVoices.find((v) => /^vi/i.test(v.lang || '')) || null;
        await speakUtterancePromise(line.vi, 'vi-VN', 1.0, 1.0, viVoice, token);
        if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;
        await sleepWithToken(450, token);
      }

      if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;
      autoPlayerState.currentIdx += 1;
    }

    if (token === autoPlayerState.token && autoPlayerState.currentIdx >= autoPlayerState.lines.length) {
      autoPlayerState.active = false;
      autoPlayerState.paused = false;
      autoPlayerState.currentIdx = 0;
      releaseAutoPlayWakeLock();
      emitAutoPlayerState();
    }
  }

  function startAutoPlay(opts = {}) {
    const {
      lifeId = '',
      chapter,
      chapterIdx = 0,
      density = 0,
      startLineIdx = 0,
      rate = 1.0,
      shadowPause = true,
      repeat2x = false,
      readVi = false,
      audioSettings = {},
      availableVoices = [],
      onStateChange = null
    } = opts;

    const lines = extractChapterAudioLines(chapter, { density });
    if (!lines.length) {
      return { ok: false, error: 'Chương này chưa có câu tiếng Trung để phát tự động.' };
    }

    stopAutoPlay();
    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.stopAll === 'function') {
      global.NshnAudioEngine.stopAll();
    }

    autoPlayerState.active = true;
    autoPlayerState.paused = false;
    autoPlayerState.lifeId = lifeId;
    autoPlayerState.chapterKey = makeChapterAudioKey(lifeId, chapter, chapterIdx, { density, audioSettings });
    autoPlayerState.chapterTitle = stripMarkup(chapter?.title || `Chương ${chapterIdx + 1}`);
    autoPlayerState.lines = lines;
    autoPlayerState.currentIdx = Math.max(0, Math.min(lines.length - 1, Number(startLineIdx) || 0));
    autoPlayerState.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    autoPlayerState.shadowPause = Boolean(shadowPause);
    autoPlayerState.repeat2x = Boolean(repeat2x);
    autoPlayerState.readVi = Boolean(readVi);
    autoPlayerState.audioSettings = audioSettings || {};
    autoPlayerState.availableVoices = availableVoices || [];
    if (typeof onStateChange === 'function') autoPlayerState.onStateChange = onStateChange;

    const token = ++autoPlayerState.token;
    acquireAutoPlayWakeLock();
    emitAutoPlayerState();
    runAutoPlayLoop(token);
    return { ok: true, total: lines.length };
  }

  function pauseAutoPlay() {
    if (!autoPlayerState.active || autoPlayerState.paused) return;
    autoPlayerState.paused = true;
    autoPlayerState.token++;
    clearTimeout(autoPlayerState.pauseTimer);
    autoPlayerState.pauseTimer = null;
    stopChapterSegmentPlayback();
    releaseAutoPlayWakeLock();
    if ('speechSynthesis' in global) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
    emitAutoPlayerState();
  }

  function resumeAutoPlay() {
    if (!autoPlayerState.active || !autoPlayerState.paused) return;
    autoPlayerState.paused = false;
    const token = ++autoPlayerState.token;
    acquireAutoPlayWakeLock();
    emitAutoPlayerState();
    runAutoPlayLoop(token);
  }

  function stopAutoPlay() {
    autoPlayerState.active = false;
    autoPlayerState.paused = false;
    autoPlayerState.token++;
    clearTimeout(autoPlayerState.pauseTimer);
    autoPlayerState.pauseTimer = null;
    stopChapterSegmentPlayback();
    releaseAutoPlayWakeLock();
    if ('speechSynthesis' in global) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
    emitAutoPlayerState();
  }

  function stepAutoPlay(delta) {
    if (!autoPlayerState.active || !autoPlayerState.lines.length) return;
    const next = Math.max(0, Math.min(autoPlayerState.lines.length - 1, autoPlayerState.currentIdx + delta));
    autoPlayerState.currentIdx = next;
    const wasPaused = autoPlayerState.paused;
    autoPlayerState.token++;
    clearTimeout(autoPlayerState.pauseTimer);
    autoPlayerState.pauseTimer = null;
    stopChapterSegmentPlayback();
    if ('speechSynthesis' in global) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
    emitAutoPlayerState();
    if (!wasPaused) {
      runAutoPlayLoop(autoPlayerState.token);
    }
  }

  function updateAutoPlayOptions(patch = {}) {
    if (patch.rate != null) autoPlayerState.rate = Math.max(0.5, Math.min(1.5, Number(patch.rate) || 1.0));
    if (patch.shadowPause != null) autoPlayerState.shadowPause = Boolean(patch.shadowPause);
    if (patch.repeat2x != null) autoPlayerState.repeat2x = Boolean(patch.repeat2x);
    if (patch.readVi != null) autoPlayerState.readVi = Boolean(patch.readVi);
    if (segmentAudioEl) {
      try { segmentAudioEl.playbackRate = autoPlayerState.rate; } catch (_) {}
    }
    emitAutoPlayerState();
  }

  function getAutoPlaySnapshot() {
    return {
      active: autoPlayerState.active,
      paused: autoPlayerState.paused,
      currentIdx: autoPlayerState.currentIdx,
      total: autoPlayerState.lines.length,
      currentLine: autoPlayerState.lines[autoPlayerState.currentIdx] || null,
      rate: autoPlayerState.rate,
      shadowPause: autoPlayerState.shadowPause,
      repeat2x: autoPlayerState.repeat2x,
      readVi: autoPlayerState.readVi,
      chapterTitle: autoPlayerState.chapterTitle
    };
  }

  global.NshnPwaCache = {
    CACHE_DB_NAME,
    STORE_CHAPTER_AUDIO,
    STORE_VOCAB_BATCH,
    VALID_AUDIO_LIMITS,
    VOCAB_BATCH_LRU_LIMIT,
    isPureOrDenseChineseNarrative,
    requestPersistentStorage,
    setChapterAudioLimit,
    getChapterAudioLimit,
    selectLruKeysToEvict,
    getStorageStats,
    clearChapterAudioCache,
    clearVocabBatchCache,
    formatBytes,
    makeVocabBatchKey,
    extractChapterUniqueWords,
    getCachedVocabBatchEntry,
    putVocabBatchEntries,
    analyzeChapterVocabBatch,
    makeChapterAudioKey,
    extractChapterAudioLines,
    extractChapterDialogueLines,
    computeSentenceTimestamps,
    getCachedChapterAudio,
    buildChapterAudioTrack,
    playCachedChapterSentence,
    isPlayingChapterAudioElement,
    isPlayingChapterAudio,
    stopChapterSegmentPlayback,
    startAutoPlay,
    pauseAutoPlay,
    resumeAutoPlay,
    stopAutoPlay,
    stepAutoPlay,
    updateAutoPlayOptions,
    getAutoPlaySnapshot
  };
})(typeof window !== 'undefined' ? window : globalThis);
