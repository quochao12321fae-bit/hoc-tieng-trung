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
  const VOCAB_BATCH_LRU_LIMIT = 1500;
  const MAX_BATCH_WORDS_PER_CALL = 20;
  const VOCAB_BATCH_TIMEOUT_MS = 30000;
  const MAX_CHAPTER_TTS_CHARS = 5600;
  const ANALYZED_WORDS_LS_KEY = 'analyzed_words_cache';
  const ANALYZED_WORDS_MAX_ENTRIES = 2500;
  const CHAPTER_BATCHES_LS_KEY = 'nshn_chapter_vocab_batches_v1';
  const CHAPTER_BATCHES_MAX_CHAPTERS = 80;

  let analyzedWordsMemoryCache = null;
  let chapterVocabBatchesMemory = null;

  let cacheDbPromise = null;
  let chapterAudioLimit = DEFAULT_CHAPTER_AUDIO_LIMIT;
  let storagePersistedState = null;

  // Strict sequential locks (never fire parallel batch/audio API calls)
  let activeVocabBatchPromise = null;
  let activeChapterAudioPromise = null;

  // Reusable chapter audio playback state (single ObjectURL reused for the active chapter & revoked on swap/stop)
  let segmentAudioEl = null;
  let segmentObjectUrl = null;
  let segmentChapterKey = '';
  let segmentRafId = null;
  let segmentFadeTimer = null;
  let segmentPlayToken = 0;

  // Continuous playback & 80% next-chapter preload state
  let continuousAudioEl = null;
  let continuousObjectUrl = null;
  let continuousChapterKey = '';
  let continuousSyncTimer = null;
  let preloadedNextTrack = null; // { chapterKey, url, audio, record }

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
    clearAnalyzedWordsCache();
    clearAllChapterVocabTrackers();
    return idbClearStore(STORE_VOCAB_BATCH);
  }

  /* ==================== PERSISTENT GLOBAL ANALYZED WORDS CACHE ==================== */

  function normalizeAnalyzedWordEntry(raw, fallbackZh = '') {
    if (!raw || typeof raw !== 'object') return null;
    const zh = stripMarkup(raw.zh || fallbackZh || '').replace(/[^\u4e00-\u9fff]/g, '');
    if (!zh || zh.length > 8) return null;
    const hskRaw = raw.hsk;
    let hskNum = null;
    if (typeof hskRaw === 'number' && Number.isFinite(hskRaw) && hskRaw >= 1 && hskRaw <= 6) {
      hskNum = Math.round(hskRaw);
    } else if (typeof hskRaw === 'string') {
      const m = hskRaw.match(/([1-6])/);
      if (m) hskNum = Number(m[1]);
    }
    const contexts = Array.isArray(raw.contexts)
      ? raw.contexts.filter((c) => c && (c.zh || c.vi)).slice(0, 4)
      : [];
    return {
      zh,
      py: String(raw.py || '').trim(),
      hv: String(raw.hv || raw.hanViet || '').trim(),
      vi: String(raw.vi || '').trim(),
      pos: String(raw.pos || raw.partOfSpeech || '').trim(),
      hsk: hskNum,
      nuance: String(raw.nuance || '').trim(),
      contexts,
      updatedAt: Number(raw.updatedAt || raw.createdAt) || Date.now()
    };
  }

  function loadAnalyzedWordsCache() {
    if (analyzedWordsMemoryCache && typeof analyzedWordsMemoryCache === 'object') {
      return analyzedWordsMemoryCache;
    }
    const store = {};
    try {
      const raw = global.localStorage ? global.localStorage.getItem(ANALYZED_WORDS_LS_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            const norm = normalizeAnalyzedWordEntry(v, k);
            if (norm && (norm.py || norm.vi)) {
              store[norm.zh] = norm;
            }
          }
        }
      }
    } catch (_) {}
    analyzedWordsMemoryCache = store;
    return analyzedWordsMemoryCache;
  }

  function persistAnalyzedWordsCacheToLocalStorage(cacheObj) {
    if (!global.localStorage) return false;
    try {
      const keys = Object.keys(cacheObj);
      if (keys.length > ANALYZED_WORDS_MAX_ENTRIES) {
        keys.sort((a, b) => (cacheObj[a]?.updatedAt || 0) - (cacheObj[b]?.updatedAt || 0));
        const excess = keys.length - ANALYZED_WORDS_MAX_ENTRIES;
        for (let i = 0; i < excess; i++) {
          delete cacheObj[keys[i]];
        }
      }
      global.localStorage.setItem(ANALYZED_WORDS_LS_KEY, JSON.stringify(cacheObj));
      return true;
    } catch (_) {
      // If localStorage quota is tight, trim oldest 20% and retry once without heavy contexts
      try {
        const keys = Object.keys(cacheObj).sort(
          (a, b) => (cacheObj[a]?.updatedAt || 0) - (cacheObj[b]?.updatedAt || 0)
        );
        const dropCount = Math.max(10, Math.floor(keys.length * 0.2));
        for (let i = 0; i < dropCount; i++) delete cacheObj[keys[i]];
        const compact = {};
        for (const [k, v] of Object.entries(cacheObj)) {
          compact[k] = {
            zh: v.zh,
            py: v.py,
            hv: v.hv || '',
            vi: v.vi,
            pos: v.pos || '',
            hsk: v.hsk || null,
            nuance: v.nuance || '',
            updatedAt: v.updatedAt || Date.now()
          };
        }
        global.localStorage.setItem(ANALYZED_WORDS_LS_KEY, JSON.stringify(compact));
        return true;
      } catch (_) {
        return false;
      }
    }
  }

  function saveAnalyzedWordsCache(entries) {
    const cacheObj = loadAnalyzedWordsCache();
    const list = Array.isArray(entries)
      ? entries
      : (entries && typeof entries === 'object' ? Object.values(entries) : []);
    let savedCount = 0;
    const now = Date.now();
    for (const item of list) {
      const norm = normalizeAnalyzedWordEntry(item);
      if (!norm || (!norm.py && !norm.vi)) continue;
      const prev = cacheObj[norm.zh];
      cacheObj[norm.zh] = {
        zh: norm.zh,
        py: norm.py || prev?.py || '',
        hv: norm.hv || prev?.hv || '',
        vi: norm.vi || prev?.vi || '',
        pos: norm.pos || prev?.pos || '',
        hsk: norm.hsk || prev?.hsk || null,
        nuance: norm.nuance || prev?.nuance || '',
        contexts: norm.contexts.length ? norm.contexts : (prev?.contexts || []),
        updatedAt: now
      };
      savedCount++;
    }
    if (savedCount > 0) {
      persistAnalyzedWordsCacheToLocalStorage(cacheObj);
    }
    return savedCount;
  }

  function getAnalyzedWordEntry(zh) {
    const cleanZh = stripMarkup(zh || '').replace(/[^\u4e00-\u9fff]/g, '');
    if (!cleanZh) return null;
    const cacheObj = loadAnalyzedWordsCache();
    return cacheObj[cleanZh] || null;
  }

  function getAnalyzedWordsCount() {
    return Object.keys(loadAnalyzedWordsCache()).length;
  }

  function clearAnalyzedWordsCache() {
    analyzedWordsMemoryCache = {};
    try {
      global.localStorage?.removeItem(ANALYZED_WORDS_LS_KEY);
    } catch (_) {}
  }

  async function hydrateAnalyzedWordsFromIdb(offlineDictMap = null) {
    const cacheObj = loadAnalyzedWordsCache();
    let hydratedCount = 0;
    try {
      const idbRows = await idbGetAll(STORE_VOCAB_BATCH);
      for (const row of idbRows) {
        const norm = normalizeAnalyzedWordEntry(row);
        if (!norm || !norm.vi) continue;
        if (!norm.py && global.NshnPinyin?.toPinyin) {
          norm.py = global.NshnPinyin.toPinyin(norm.zh);
        }
        const prev = cacheObj[norm.zh];
        if (!prev || !prev.vi || (norm.updatedAt > (prev.updatedAt || 0))) {
          cacheObj[norm.zh] = {
            ...norm,
            py: norm.py || prev?.py || '',
            hv: norm.hv || prev?.hv || '',
            pos: norm.pos || prev?.pos || '',
            hsk: norm.hsk || prev?.hsk || null,
            nuance: norm.nuance || prev?.nuance || '',
            contexts: norm.contexts.length ? norm.contexts : (prev?.contexts || [])
          };
          hydratedCount++;
        }
      }
      if (hydratedCount > 0) {
        persistAnalyzedWordsCacheToLocalStorage(cacheObj);
      }
    } catch (_) {}

    if (offlineDictMap && typeof offlineDictMap.set === 'function') {
      for (const entry of Object.values(cacheObj)) {
        if (entry?.zh && entry.vi && !offlineDictMap.has(entry.zh)) {
          offlineDictMap.set(entry.zh, {
            zh: entry.zh,
            py: entry.py || (global.NshnPinyin?.toPinyin ? global.NshnPinyin.toPinyin(entry.zh) : ''),
            vi: entry.vi,
            hsk: entry.hsk || 4,
            fromAiCache: true
          });
        }
      }
    }
    return Object.keys(cacheObj).length;
  }

  /* ==================== 1-CALL SMART DELTA CHAPTER VOCABULARY ANALYSIS ==================== */

  const DELTA_TRIVIAL_SINGLE_HANZI = new Set([
    '我', '你', '您', '他', '她', '它', '们', '咱', '谁', '啥', '咋',
    '的', '得', '地', '了', '着', '过',
    '吗', '呢', '吧', '啊', '呀', '哦', '嗯', '哈', '嘛', '啦', '呗', '哇', '哟', '嘿', '喂', '哎', '唉', '哼', '呸', '咦', '呜', '呵', '噢', '咳', '啧', '哒', '呐', '咯',
    '是', '在', '有', '没', '不', '也', '都', '很', '太', '就', '才', '还', '又', '再', '更', '最', '只', '全', '刚', '别', '真', '挺', '蛮', '快',
    '和', '与', '而', '但', '却', '或', '并', '这', '那', '哪', '个', '些', '几', '每', '各', '某', '本', '该',
    '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '百', '千', '万', '亿', '两', '零', '第', '半',
    '把', '被', '让', '给', '向', '往', '从', '到', '对', '于', '为', '以', '之', '其', '跟', '比', '按', '离',
    '去', '来', '上', '下', '里', '外', '中', '前', '后', '左', '右', '内', '间', '旁', '边',
    '说', '道', '看', '听', '想', '要', '会', '能', '可', '请', '问', '好', '大', '小', '多', '少', '人', '事', '时',
    '天', '日', '月', '年', '点', '分', '秒', '次', '回', '位', '条', '件', '张', '块', '只', '名', '句', '声', '眼', '手', '头', '心', '白', '黑', '红', '蓝', '绿', '黄', '新', '旧', '高', '低', '长', '短', '远', '近', '早', '晚', '慢', '忙', '累', '冷', '热'
  ]);

  const INTERJECTION_SLANG_SET = new Set([
    '啊', '哦', '吧', '呢', '嘛', '咋', '呀', '啦', '哇', '哟', '呗', '哈', '嘿', '喂', '哎', '唉', '嗯', '哼', '呸', '咦', '呜', '呵', '噢', '咳', '啧', '哒', '呐', '咯',
    '卧槽', '我槽', '我靠', '我去', '妈呀', '天哪', '天呐', '哎呀', '哎哟', '哎呦', '哇塞', '哇噻',
    '哈哈', '哈哈哈', '呵呵', '嘿嘿', '哼哼', '嘻嘻', '切', '呃', '唔', '啥呀', '咋办', '咋了', '咋回事'
  ]);

  const INTERJECTION_MULTI_LIST = Array.from(INTERJECTION_SLANG_SET)
    .filter((w) => w.length >= 2)
    .sort((a, b) => b.length - a.length);

  const PURE_NUMERAL_RE = /^[零一二两三四五六七八九十百千万亿第几半]+$/;

  // Fallback grammar boundary sets when global.NshnPinyin.segmentHanziRun is not loaded
  const FALLBACK_PROTECTED_COMPOUNDS = new Set([
    '不是', '不错', '不要', '不能', '不会', '不用', '不对', '不好', '不知', '不如', '不仅', '不过',
    '不客气', '对不起', '不好意思', '不知道', '不得不', '不得了', '了不起', '来不及', '怪不得',
    '忍不住', '舍不得', '恨不得', '说不定', '不去', '不来', '不了', '不到', '不住', '不动', '不起',
    '不下', '不上', '不出', '不进', '不开', '不完', '不清', '不懂', '不见', '不着', '不掉', '不成',
    '没有', '没关系', '没问题', '没事', '没错', '了解', '为了', '除了', '着急', '接着', '随着',
    '过去', '经过', '通过', '超过', '难过', '错过', '目的', '的确', '地方', '得到', '觉得', '值得',
    '记得', '懂得', '获得', '取得', '得体', '得意', '都市', '首都', '很多', '很少', '太阳', '太空', '太太', '太平'
  ]);
  const FALLBACK_TRAILING_PARTICLES = new Set(['了', '着', '过', '的', '地', '得']);
  const FALLBACK_LEADING_MODIFIERS = new Set(['没', '不', '都', '很', '太']);
  const FALLBACK_MEDIAL_PARTICLES = new Set(['了', '着', '过', '的', '地']);
  const FALLBACK_GRAMMAR_CHARS = new Set(['了', '着', '过', '的', '地', '得', '没', '不', '都', '很', '太']);
  const FALLBACK_FUSED_PRONOUN_ADVERBS = new Set(['我', '你', '您', '他', '她', '它', '还', '也', '就', '才', '又', '再', '全', '快', '刚']);
  const FALLBACK_COMPOUND_HINTS = new Set([
    '蓝屏', '重启', '保存', '死机', '卡顿', '闪退', '弹窗', '插件', '截图', '录屏', '备份', '云盘',
    '文档', '表格', '汇报', '打卡', '加班', '摸鱼', '内卷', '甩锅', '复盘', '排期', '上线', '报错',
    '乱码', '断网', '掉线', '静音', '闭麦', '开麦', '投屏', '群聊', '私聊', '转发', '撤回', '点赞',
    '热搜', '刷屏', '扫码', '转账', '报销', '审批', '合同', '发票', '甲方', '乙方', '需求', '对接',
    '跟进', '落地', '催促', '拖延', '搞定', '靠谱', '崩溃', '无语', '离谱', '尴尬', '纠结', '焦虑',
    '社恐', '熬夜', '通宵', '外卖', '奶茶', '堵车', '迟到', '请假', '调休', '离职', '跳槽', '转正',
    '实习', '绩效', '考核', '晋升', '裁员', '底薪', '提成', '奖金', '鼠标', '键盘', '屏幕', '充电',
    '开机', '关机', '黑屏', '白屏', '联网', '密码', '账号', '登录', '退出', '下载', '上传', '压缩',
    '解压', '格式', '兼容', '内存', '硬盘', '显卡', '主板', '网卡', '驱动', '系统', '软件', '固件',
    '灵气', '灵石', '修为', '筑基', '结丹', '元婴', '化神', '炼气', '功法', '法宝', '丹药', '符箓',
    '阵法', '宗门', '长老', '掌门', '弟子', '师兄', '师姐', '师弟', '师妹', '散修', '坊市', '秘境',
    '储物袋', '传音符', '石板路', '药草香'
  ]);
  const FALLBACK_POTENTIAL_RE =
    /^([\u4e00-\u9fff]{1,2})([不得](?:去|来|了|到|住|动|起|下|上|出|进|开|完|清|懂|见|着|掉|好|成|过|回|通|透|明|醒|死|破|断|及|出来|起来|下去|上去|进来|过去|过来))$/;

  let zhWordSegmenter = null;
  function getZhWordSegmenter() {
    if (zhWordSegmenter !== null) return zhWordSegmenter;
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        zhWordSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
      } else {
        zhWordSegmenter = false;
      }
    } catch (_) {
      zhWordSegmenter = false;
    }
    return zhWordSegmenter;
  }

  function isSafeWordForFallbackMerge(word, isKnownWordFn) {
    if (!word || word.length < 2 || word.length > 4) return false;
    if (FALLBACK_PROTECTED_COMPOUNDS.has(word) || FALLBACK_COMPOUND_HINTS.has(word)) return true;
    for (const ch of word) {
      if (FALLBACK_GRAMMAR_CHARS.has(ch)) return false;
    }
    return typeof isKnownWordFn === 'function' ? Boolean(isKnownWordFn(word)) : false;
  }

  function fallbackSplitToken(token, depth = 0) {
    const clean = String(token || '').replace(/[^\u4e00-\u9fff]/g, '');
    if (!clean) return [];
    if (clean.length === 1 || depth > 8 || FALLBACK_PROTECTED_COMPOUNDS.has(clean)) return [clean];
    const lastChar = clean[clean.length - 1];
    if (FALLBACK_TRAILING_PARTICLES.has(lastChar)) {
      return [...fallbackSplitToken(clean.slice(0, -1), depth + 1), lastChar];
    }
    const pm = clean.match(FALLBACK_POTENTIAL_RE);
    if (pm) {
      const vParts = pm[1].length > 1 ? fallbackSplitToken(pm[1], depth + 1) : [pm[1]];
      return [...vParts, pm[2]];
    }
    const firstChar = clean[0];
    if (FALLBACK_LEADING_MODIFIERS.has(firstChar)) {
      return [firstChar, ...fallbackSplitToken(clean.slice(1), depth + 1)];
    }
    if (clean.length >= 2 && FALLBACK_FUSED_PRONOUN_ADVERBS.has(firstChar)) {
      const rest = clean.slice(1);
      if (
        rest.length >= 1 &&
        (FALLBACK_LEADING_MODIFIERS.has(rest[0]) ||
          (rest.length >= 2 && FALLBACK_FUSED_PRONOUN_ADVERBS.has(rest[0]) && FALLBACK_LEADING_MODIFIERS.has(rest[1])))
      ) {
        return [firstChar, ...fallbackSplitToken(rest, depth + 1)];
      }
    }
    if (clean.length >= 3) {
      for (let i = 1; i < clean.length - 1; i++) {
        if (FALLBACK_MEDIAL_PARTICLES.has(clean[i])) {
          return [
            ...fallbackSplitToken(clean.slice(0, i), depth + 1),
            clean[i],
            ...fallbackSplitToken(clean.slice(i + 1), depth + 1)
          ];
        }
      }
    }
    return [clean];
  }

  function mergeFallbackCompounds(tokens, isKnownWordFn) {
    if (!Array.isArray(tokens) || tokens.length < 2) return tokens || [];
    const out = [];
    let i = 0;
    while (i < tokens.length) {
      let merged = '';
      let advance = 1;
      for (let span = Math.min(3, tokens.length - i); span >= 2; span--) {
        const slice = tokens.slice(i, i + span);
        if (slice.some((t) => t.length === 1 && FALLBACK_GRAMMAR_CHARS.has(t))) continue;
        const cand = slice.join('');
        if (cand.length >= 2 && cand.length <= 4 && isSafeWordForFallbackMerge(cand, isKnownWordFn)) {
          merged = cand;
          advance = span;
          break;
        }
      }
      if (merged) {
        out.push(merged);
        i += advance;
      } else {
        out.push(tokens[i]);
        i += 1;
      }
    }
    return out;
  }

  function segmentHanziRunAccurate(run, isKnownWordFn) {
    const cleanRun = String(run || '').replace(/[^\u4e00-\u9fff]/g, '');
    if (!cleanRun) return [];
    if (global.NshnPinyin && typeof global.NshnPinyin.segmentHanziRun === 'function') {
      const res = global.NshnPinyin.segmentHanziRun(cleanRun, isKnownWordFn);
      if (Array.isArray(res) && res.length) return res;
    }
    const segmenter = getZhWordSegmenter();
    const rawTokens = [];
    if (segmenter) {
      try {
        for (const seg of segmenter.segment(cleanRun)) {
          if (seg && seg.segment && /[\u4e00-\u9fff]/.test(seg.segment)) {
            rawTokens.push(seg.segment);
          }
        }
      } catch (_) {}
    }
    if (!rawTokens.length) {
      for (let i = 0; i < cleanRun.length; ) {
        let matched = '';
        for (let len = Math.min(4, cleanRun.length - i); len >= 2; len--) {
          const sub = cleanRun.slice(i, i + len);
          if (isSafeWordForFallbackMerge(sub, isKnownWordFn)) {
            matched = sub;
            break;
          }
        }
        if (matched) {
          rawTokens.push(matched);
          i += matched.length;
        } else {
          rawTokens.push(cleanRun[i]);
          i += 1;
        }
      }
    }
    const refined = [];
    for (const tk of rawTokens) {
      refined.push(...fallbackSplitToken(tk, 0));
    }
    return mergeFallbackCompounds(refined, isKnownWordFn);
  }

  function collectStoryProperNames(life, chapter, extraNames = []) {
    const names = new Set();
    const addName = (raw) => {
      const str = String(raw || '').trim();
      if (!str) return;
      const runs = str.match(/[\u4e00-\u9fff]{2,5}/g) || [];
      for (const r of runs) {
        // Avoid accidentally treating generic titles alone as proper names
        if (!/^(主角|人物|系统|旁白|路人|同事|老板|经理|师兄|师姐|师弟|师妹|前辈|掌柜)$/.test(r)) {
          names.add(r);
        }
      }
    };
    if (life && typeof life === 'object') {
      addName(life.player?.nameZh);
      addName(life.player?.name);
      if (Array.isArray(life.npcs)) {
        for (const npc of life.npcs) {
          addName(npc?.nameZh);
          addName(npc?.name);
        }
      }
    }
    if (chapter && Array.isArray(chapter.blocks)) {
      for (const b of chapter.blocks) {
        if (b?.speaker) addName(b.speaker);
      }
    }
    if (Array.isArray(extraNames)) {
      for (const n of extraNames) addName(n);
    }
    return names;
  }

  function maskExcludedPhrases(text, properNamesSet) {
    let out = String(text || '');
    if (!out) return '';
    // Mask multi-char interjections/slang first
    for (const phrase of INTERJECTION_MULTI_LIST) {
      if (out.includes(phrase)) {
        out = out.split(phrase).join(' ');
      }
    }
    // Mask character proper names (longest first)
    if (properNamesSet && properNamesSet.size) {
      const sortedNames = Array.from(properNamesSet).sort((a, b) => b.length - a.length);
      for (const name of sortedNames) {
        if (name.length >= 2 && out.includes(name)) {
          out = out.split(name).join(' ');
        }
      }
    }
    return out;
  }

  function makeVocabBatchKey(zh, hsk) {
    const cleanZh = stripMarkup(zh);
    const cleanHsk = String(hsk || 'HSK 2').trim().toUpperCase();
    return `${cleanZh}|${cleanHsk}`;
  }

  function makeUniversalVocabKey(zh) {
    return stripMarkup(zh).replace(/[^\u4e00-\u9fff]/g, '');
  }

  function lookupKnownInMap(mapOrObj, zh) {
    if (!mapOrObj || !zh) return null;
    if (typeof mapOrObj.get === 'function') return mapOrObj.get(zh) || null;
    return mapOrObj[zh] || null;
  }

  function hasCompleteMeaning(entry) {
    if (!entry || typeof entry !== 'object') return false;
    const py = String(entry.py || '').trim();
    const vi = String(entry.vi || '').trim();
    return Boolean(py && vi);
  }

  function isExcludedVocabCandidate(word, properNamesSet) {
    if (!word) return true;
    if (word.length > 6) return true;
    if (INTERJECTION_SLANG_SET.has(word)) return true;
    if (PURE_NUMERAL_RE.test(word)) return true;
    if (properNamesSet && properNamesSet.has(word)) return true;
    if (word.length === 1 && DELTA_TRIVIAL_SINGLE_HANZI.has(word)) return true;
    // Exclude potential complement fragments like 不去 / 不来 / 不到 / 不动 from AI vocab list
    if (/^[不得][去来了到住动起下上出进开完清懂见着掉好成过回通透明醒死破断及]$/.test(word)) return true;
    // Exclude fused particle/modifier artifacts if any slipped through
    if (word.length >= 2 && /^[没不都很太]/.test(word) && !FALLBACK_PROTECTED_COMPOUNDS.has(word)) return true;
    if (word.length >= 2 && /[了着过的地得]$/.test(word) && !FALLBACK_PROTECTED_COMPOUNDS.has(word)) return true;
    return false;
  }

  /**
   * Scans ALL Chinese text of a chapter (title -> sensory -> narrative & dialogue blocks -> frames),
   * masks proper names & interjections, applies Intl.Segmenter + Mandarin grammar boundary splitting,
   * and returns ranked unique Chinese words paired with their source sentence.
   */
  function extractChapterUniqueWords(chapter, opts = {}) {
    if (!chapter || typeof chapter !== 'object') return [];
    const offlineDictMap = opts.offlineDictMap || null;
    const savedVocabMap = opts.savedVocabMap || null;
    const analyzedCache = loadAnalyzedWordsCache();
    const properNamesSet = collectStoryProperNames(opts.life || null, chapter, opts.properNames || []);

    const isKnownInLocalSources = (w) => {
      if (!w) return false;
      if (hasCompleteMeaning(lookupKnownInMap(offlineDictMap, w))) return true;
      if (hasCompleteMeaning(analyzedCache[w])) return true;
      if (hasCompleteMeaning(lookupKnownInMap(savedVocabMap, w))) return true;
      return false;
    };

    const seen = new Map();
    const recordWord = (rawZh, py = '', vi = '', sentence = '', sectionBonus = 0) => {
      const clean = stripMarkup(rawZh).replace(/[^\u4e00-\u9fff]/g, '');
      if (isExcludedVocabCandidate(clean, properNamesSet)) return;
      const cleanSentence = String(sentence || '').trim().slice(0, 120);

      // Value score: 4-char idioms > 2-3 char practical compounds >> single chars
      let baseScore = sectionBonus;
      if (clean.length === 4) baseScore += 42;
      else if (clean.length === 2 || clean.length === 3) baseScore += 34;
      else baseScore += 6;

      const prev = seen.get(clean);
      if (!prev) {
        seen.set(clean, {
          zh: clean,
          py: String(py || '').trim(),
          vi: String(vi || '').trim(),
          sentence: cleanSentence,
          freq: 1,
          priority: baseScore
        });
      } else {
        prev.freq += 1;
        if (!prev.py && py) prev.py = String(py).trim();
        if (!prev.vi && vi) prev.vi = String(vi).trim();
        if (!prev.sentence && cleanSentence) prev.sentence = cleanSentence;
        // Repeated chapter keywords gain priority (up to +14)
        prev.priority = Math.max(prev.priority, baseScore) + Math.min((prev.freq - 1) * 5, 14);
      }
    };

    const scanSegmentText = (rawText, sectionBonus = 0) => {
      const str = String(rawText || '');
      if (!str || !/[\u4e00-\u9fff]/.test(str)) return;
      const plainSentence = stripMarkup(str);
      const maskedText = maskExcludedPhrases(plainSentence, properNamesSet);

      // 1. Scan explicit {{zh|py|vi}} tags if legacy chapters contain them
      const tagRe = /\{\{([^|{}]+)\|([^|{}]*)(?:\|([^{}]*))?\}\}/g;
      let m;
      while ((m = tagRe.exec(str)) !== null) {
        const tZh = String(m[1] || '').trim();
        const tPy = String(m[2] || '').trim();
        const tVi = String(m[3] || '').split('|')[0].trim();
        const pureZh = tZh.replace(/[^\u4e00-\u9fff]/g, '');
        if (!pureZh || properNamesSet.has(pureZh)) continue;
        const subTokens = segmentHanziRunAccurate(pureZh, isKnownInLocalSources);
        for (const sub of subTokens) {
          recordWord(sub, sub === pureZh ? tPy : '', sub === pureZh ? tVi : '', plainSentence, sectionBonus + 6);
        }
      }

      // 2. Scan plain Hanzi runs (stripping punctuation, digits, Latin like USB/PPT)
      const hanziRuns = maskedText.match(/[\u4e00-\u9fff]+/g) || [];
      for (const run of hanziRuns) {
        if (!run) continue;
        const tokens = segmentHanziRunAccurate(run, isKnownInLocalSources);
        for (const tok of tokens) {
          recordWord(tok, '', '', plainSentence, sectionBonus);
        }
      }
    };

    // Scan exact chapter content in display order (title -> sensory -> narrative & dialogue -> frames)
    scanSegmentText(chapter.title, 8);
    scanSegmentText(chapter.sensory, 2);
    for (const b of (chapter.blocks || [])) {
      if (!b || isInnerMonologueBlock(b)) continue;
      if (b.type === 'dialogue') {
        scanSegmentText(b.zh || b.zhRaw || '', 10);
      } else {
        scanSegmentText(b.text || '', 4);
      }
    }
    for (const f of (chapter.frames || [])) {
      scanSegmentText(f.pattern || '', 12);
      scanSegmentText(f.example || '', 10);
    }

    return Array.from(seen.values())
      .sort((a, b) => b.priority - a.priority || b.zh.length - a.zh.length || b.freq - a.freq);
  }

  async function getCachedVocabBatchEntry(zh, hsk) {
    const cleanZh = makeUniversalVocabKey(zh);
    if (!cleanZh) return null;
    const localHit = getAnalyzedWordEntry(cleanZh);
    if (localHit) return localHit;
    const universalHit = await idbGetOne(STORE_VOCAB_BATCH, cleanZh);
    if (universalHit && (universalHit.py || universalHit.vi)) {
      touchRecordAccess(STORE_VOCAB_BATCH, universalHit);
      saveAnalyzedWordsCache([universalHit]);
      return universalHit;
    }
    const key = makeVocabBatchKey(cleanZh, hsk);
    const exact = await idbGetOne(STORE_VOCAB_BATCH, key);
    if (exact && (exact.py || exact.vi)) {
      touchRecordAccess(STORE_VOCAB_BATCH, exact);
      saveAnalyzedWordsCache([exact]);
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
      const zh = makeUniversalVocabKey(item?.zh || item?.w || '');
      if (!zh) continue;
      const contexts = Array.isArray(item.contexts)
        ? item.contexts.filter((c) => c && (c.zh || c.vi)).slice(0, 4)
        : [];
      const py = String(item.py || item.p || '').trim() || (global.NshnPinyin?.toPinyin ? global.NshnPinyin.toPinyin(zh) : '');
      const vi = String(item.vi || item.m || '').trim();
      // Store by universal word key so future chapters across ANY HSK level hit IndexedDB immediately
      records.push({
        key: zh,
        zh,
        hsk: item.hsk || cleanHsk,
        py,
        hv: String(item.hv || '').trim(),
        vi,
        pos: String(item.pos || '').trim(),
        nuance: String(item.nuance || '').trim(),
        contexts,
        createdAt: now,
        lastAccessedAt: now
      });
    }
    if (!records.length) return 0;
    saveAnalyzedWordsCache(records);
    await idbPutMany(STORE_VOCAB_BATCH, records);
    await enforceLruEviction(STORE_VOCAB_BATCH, VOCAB_BATCH_LRU_LIMIT);
    return records.length;
  }

  /* ==================== PER-CHAPTER 20-WORD BATCH TRACKING ==================== */

  function makeChapterVocabTrackerKey(life, chapter, chapterIdx = 0) {
    const lifeId = String(life?.id || 'life').trim();
    const chId = String(chapter?.id || `ch_${chapter?.number || (Number(chapterIdx) + 1)}`).trim();
    return `${lifeId}:${chId}`;
  }

  function loadChapterVocabTrackers() {
    if (chapterVocabBatchesMemory && typeof chapterVocabBatchesMemory === 'object') {
      return chapterVocabBatchesMemory;
    }
    const store = {};
    try {
      const raw = global.localStorage ? global.localStorage.getItem(CHAPTER_BATCHES_LS_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (!v || typeof v !== 'object') continue;
            const analyzedWords = Array.isArray(v.analyzedWords)
              ? Array.from(new Set(v.analyzedWords.map((w) => makeUniversalVocabKey(w)).filter(Boolean)))
              : [];
            const batches = Array.isArray(v.batches)
              ? v.batches
                  .filter((b) => b && Array.isArray(b.items) && b.items.length)
                  .map((b, i) => ({
                    batchNumber: Number(b.batchNumber) || (i + 1),
                    createdAt: Number(b.createdAt) || Date.now(),
                    provider: String(b.provider || ''),
                    model: String(b.model || ''),
                    apiCalled: Boolean(b.apiCalled),
                    items: b.items
                      .map((it) => normalizeAnalyzedWordEntry(it))
                      .filter((it) => it && it.zh)
                  }))
                  .filter((b) => b.items.length > 0)
              : [];
            store[k] = {
              analyzedWords,
              batches,
              activeBatchIndex: Number.isInteger(v.activeBatchIndex) ? v.activeBatchIndex : Math.max(0, batches.length - 1),
              updatedAt: Number(v.updatedAt) || Date.now()
            };
          }
        }
      }
    } catch (_) {}
    chapterVocabBatchesMemory = store;
    return chapterVocabBatchesMemory;
  }

  function persistChapterVocabTrackers(store) {
    if (!global.localStorage || !store) return false;
    try {
      const keys = Object.keys(store);
      if (keys.length > CHAPTER_BATCHES_MAX_CHAPTERS) {
        keys.sort((a, b) => (store[a]?.updatedAt || 0) - (store[b]?.updatedAt || 0));
        const excess = keys.length - CHAPTER_BATCHES_MAX_CHAPTERS;
        for (let i = 0; i < excess; i++) delete store[keys[i]];
      }
      global.localStorage.setItem(CHAPTER_BATCHES_LS_KEY, JSON.stringify(store));
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearAllChapterVocabTrackers() {
    chapterVocabBatchesMemory = {};
    try {
      global.localStorage?.removeItem(CHAPTER_BATCHES_LS_KEY);
    } catch (_) {}
  }

  function resetChapterVocabProgress(chapterKey) {
    if (!chapterKey) return false;
    const store = loadChapterVocabTrackers();
    if (store[chapterKey]) {
      delete store[chapterKey];
      persistChapterVocabTrackers(store);
      return true;
    }
    return false;
  }

  function setChapterActiveBatchIndex(chapterKey, batchIdx) {
    if (!chapterKey) return;
    const store = loadChapterVocabTrackers();
    const rec = store[chapterKey];
    if (!rec) return;
    const idx = Number(batchIdx);
    // -1 represents "Tất cả" view
    if (idx === -1 || (Number.isInteger(idx) && idx >= 0 && idx < rec.batches.length)) {
      rec.activeBatchIndex = idx;
      rec.updatedAt = Date.now();
      persistChapterVocabTrackers(store);
    }
  }

  function getChapterVocabProgress(chapter, opts = {}) {
    const chapterKey = opts.chapterKey || makeChapterVocabTrackerKey(opts.life || null, chapter, opts.chapterIdx || 0);
    const words = Array.isArray(opts.preExtractedWords)
      ? opts.preExtractedWords
      : extractChapterUniqueWords(chapter, {
          life: opts.life || null,
          properNames: opts.properNames || [],
          offlineDictMap: opts.offlineDictMap || null,
          savedVocabMap: opts.savedVocabMap || null
        });
    const store = loadChapterVocabTrackers();
    const rec = store[chapterKey] || { analyzedWords: [], batches: [], activeBatchIndex: 0, updatedAt: 0 };
    const chapterWordSet = new Set(words.map((w) => w.zh));
    const analyzedInChapterSet = new Set(
      (rec.analyzedWords || []).filter((zh) => chapterWordSet.has(zh))
    );
    const remainingWords = words.filter((w) => !analyzedInChapterSet.has(w.zh));
    const totalWords = words.length;
    const analyzedCount = analyzedInChapterSet.size;
    const remainingCount = remainingWords.length;
    const nextBatchSize = Math.min(MAX_BATCH_WORDS_PER_CALL, remainingCount);
    const batches = Array.isArray(rec.batches) ? rec.batches : [];
    const activeBatchIndex =
      rec.activeBatchIndex === -1
        ? -1
        : Math.min(Math.max(0, Number(rec.activeBatchIndex) || 0), Math.max(0, batches.length - 1));

    return {
      chapterKey,
      totalWords,
      analyzedCount,
      remainingCount,
      nextBatchSize,
      allDone: totalWords > 0 && remainingCount === 0,
      hasBatches: batches.length > 0,
      batches,
      activeBatchIndex,
      analyzedWords: Array.from(analyzedInChapterSet)
    };
  }

  /**
   * 20-Word Progressive Chapter Vocabulary Analysis (Per-Chapter Batch Tracker + Multi-API Fallback):
   * 1. Scans chapter with Intl.Segmenter + Mandarin grammar rules (masking proper names, digits, Latin, interjections).
   * 2. Excludes words already analyzed in previous batches of THIS chapter (unless `reset: true`).
   * 3. Picks up to 20 unanalyzed words (prioritizing words not yet in local dicts/cache, then remaining unanalyzed chapter words).
   * 4. Resolves locally-known words in that 20-word batch at 0 API cost and sends ONLY missing words (up to 20, numbered 1..N)
   *    in ONE API call (`maxTokens: 2048`, `taskType: 'vocab_batch'`) through the Multi-API 2-layer fallback router.
   * 5. Appends the newly analyzed batch (`Lô K`) to the chapter's persistent tracker + global cache + IndexedDB.
   */
  async function analyzeChapterVocabBatch(params = {}) {
    if (activeVocabBatchPromise) {
      return activeVocabBatchPromise;
    }

    const runner = (async () => {
      const {
        chapter,
        life = null,
        chapterIdx = 0,
        chapterKey: explicitChapterKey = '',
        reset = false,
        properNames = [],
        hsk = 'HSK 2',
        apiConfig,
        legacyApi,
        offlineDictMap = null,
        savedVocabMap = null,
        appWordCache = null,
        hasApi = true,
        timeoutMs = VOCAB_BATCH_TIMEOUT_MS,
        signal = null,
        onUnknownFound = null,
        onProgress = null,
        onKeyMutate = null
      } = params;

      const chapterKey = explicitChapterKey || makeChapterVocabTrackerKey(life, chapter, chapterIdx);
      if (reset) {
        resetChapterVocabProgress(chapterKey);
      }

      const words = extractChapterUniqueWords(chapter, {
        life,
        properNames,
        offlineDictMap,
        savedVocabMap
      });
      if (!words.length) {
        return {
          chapterKey,
          total: 0,
          fromCache: 0,
          unknownCount: 0,
          analyzed: 0,
          batchNumber: 0,
          batchItems: [],
          totalChapterWords: 0,
          analyzedInChapter: 0,
          remainingInChapter: 0,
          allDone: true,
          entries: {},
          newEntries: [],
          apiCalled: false,
          skipped: true
        };
      }

      const store = loadChapterVocabTrackers();
      const tracker = store[chapterKey] || {
        analyzedWords: [],
        batches: [],
        activeBatchIndex: 0,
        updatedAt: Date.now()
      };
      const prevAnalyzedSet = new Set(Array.isArray(tracker.analyzedWords) ? tracker.analyzedWords : []);
      const unanalyzedChapterWords = words.filter((w) => !prevAnalyzedSet.has(w.zh));

      if (!unanalyzedChapterWords.length) {
        return {
          chapterKey,
          total: words.length,
          fromCache: words.length,
          unknownCount: 0,
          analyzed: 0,
          batchNumber: tracker.batches.length,
          batchItems: [],
          totalChapterWords: words.length,
          analyzedInChapter: words.length,
          remainingInChapter: 0,
          allDone: true,
          entries: {},
          newEntries: [],
          apiCalled: false,
          skipped: false
        };
      }

      const cleanHsk = String(hsk || 'HSK 2').trim().toUpperCase();
      const analyzedCache = loadAnalyzedWordsCache();
      const entriesMap = {};
      const localKnownCandidates = [];
      const unknownCandidates = [];

      for (const w of unanalyzedChapterWords) {
        const dictHit = lookupKnownInMap(offlineDictMap, w.zh);
        const globalHit = analyzedCache[w.zh] || null;
        const savedHit = lookupKnownInMap(savedVocabMap, w.zh);
        const appCacheHit = appWordCache ? (appWordCache[`${w.zh}|${cleanHsk}`] || appWordCache[w.zh] || null) : null;
        let idbHit = null;
        if (!hasCompleteMeaning(dictHit) && !hasCompleteMeaning(globalHit) && !hasCompleteMeaning(savedHit) && !hasCompleteMeaning(appCacheHit)) {
          idbHit =
            (await idbGetOne(STORE_VOCAB_BATCH, w.zh)) ||
            (await idbGetOne(STORE_VOCAB_BATCH, makeVocabBatchKey(w.zh, cleanHsk)));
        }

        const bestLocal = [dictHit, globalHit, savedHit, appCacheHit, idbHit].find((e) => hasCompleteMeaning(e)) || null;
        if (bestLocal) {
          const resolved = {
            zh: w.zh,
            py: String(bestLocal.py || w.py || '').trim() || (global.NshnPinyin?.toPinyin ? global.NshnPinyin.toPinyin(w.zh) : ''),
            hv: String(bestLocal.hv || '').trim(),
            vi: String(bestLocal.vi || w.vi || '').trim(),
            pos: String(bestLocal.pos || '').trim(),
            hsk: bestLocal.hsk || null,
            nuance: String(bestLocal.nuance || '').trim(),
            contexts: Array.isArray(bestLocal.contexts) ? bestLocal.contexts : [],
            updatedAt: Date.now()
          };
          entriesMap[w.zh] = resolved;
          if (!globalHit && (idbHit || appCacheHit)) {
            saveAnalyzedWordsCache([resolved]);
          }
          if (offlineDictMap && typeof offlineDictMap.set === 'function' && !offlineDictMap.has(w.zh)) {
            offlineDictMap.set(w.zh, {
              zh: w.zh,
              py: resolved.py,
              vi: resolved.vi,
              hsk: resolved.hsk || 4,
              fromAiCache: true
            });
          }
          localKnownCandidates.push({ word: w, entry: resolved });
        } else {
          unknownCandidates.push(w);
        }
      }

      // Prioritize multi-char unknown words first, then single-char unknown words, then locally-known unanalyzed chapter words
      const multiUnknown = unknownCandidates.filter((w) => w.zh.length >= 2);
      const singleUnknown = unknownCandidates.filter((w) => w.zh.length === 1);
      const orderedUnknown = [...multiUnknown, ...singleUnknown];

      const selectedApiWords = orderedUnknown.slice(0, MAX_BATCH_WORDS_PER_CALL);
      const remainingSlots = Math.max(0, MAX_BATCH_WORDS_PER_CALL - selectedApiWords.length);
      const selectedLocalKnown = remainingSlots > 0 ? localKnownCandidates.slice(0, remainingSlots) : [];

      const batchItems = [];
      const newlyAnalyzedAi = [];
      let apiCalled = false;
      let usedModel = '';
      let usedProvider = '';

      if (selectedApiWords.length > 0) {
        if (!hasApi) {
          if (selectedLocalKnown.length === 0) {
            const noKeyErr = new Error(`Còn ${selectedApiWords.length} từ mới chưa có dữ liệu cục bộ, nhưng bạn chưa cấu hình API Key.`);
            noKeyErr.code = 'NO_API_KEY';
            noKeyErr.unknownCount = selectedApiWords.length;
            throw noKeyErr;
          }
        } else {
          if (typeof onUnknownFound === 'function') {
            onUnknownFound(selectedApiWords.length, selectedLocalKnown.length, selectedApiWords);
          }

          const apiClient = global.NshnApiClient;
          if (!apiClient || typeof apiClient.generate !== 'function') {
            throw new Error('Chưa tải được bộ điều phối API (api-client.js).');
          }

          if (typeof onProgress === 'function') {
            onProgress(`Đang phân tích ${selectedApiWords.length} từ mới...`);
          }

          const wordListLines = selectedApiWords
            .map((w, i) => `${i + 1}. ${w.zh}${w.sentence ? ` | "${w.sentence}"` : ''}`)
            .join('\n');

          const sys = `Từ điển Trung-Việt chính xác, siêu gọn (${cleanHsk}). BẮT BUỘC phân tích ĐẦY ĐỦ TẤT CẢ ${selectedApiWords.length} từ được liệt kê, KHÔNG ĐƯỢC cắt bớt hay bỏ sót bất kỳ từ nào. Chỉ trả về MỘT mảng JSON hợp lệ gồm đúng 3 trường ngắn: w (từ Hán gốc), p (pinyin có dấu thanh chuẩn), m (nghĩa tiếng Việt ngắn gọn sát ngữ cảnh). Không markdown, không giải thích thêm.`;
          const usr = `Phân tích ĐỦ CẢ ${selectedApiWords.length} từ sau theo đúng danh sách (không bỏ sót):\n${wordListLines}\n\nĐịnh dạng JSON bắt buộc (đủ ${selectedApiWords.length} phần tử):\n[{"w":"蓝屏","p":"lán píng","m":"màn hình xanh (lỗi máy tính)"}]`;

          const effectiveTimeout = Math.max(8000, Number(timeoutMs) || VOCAB_BATCH_TIMEOUT_MS);
          const timeoutCtrl = new AbortController();
          let timedOut = false;
          const onExternalAbort = () => {
            try { timeoutCtrl.abort(); } catch (_) {}
          };
          if (signal) {
            if (signal.aborted) {
              onExternalAbort();
            } else if (typeof signal.addEventListener === 'function') {
              signal.addEventListener('abort', onExternalAbort, { once: true });
            }
          }

          let timerId = null;
          const hardTimeoutPromise = new Promise((_, reject) => {
            timerId = setTimeout(() => {
              timedOut = true;
              try { timeoutCtrl.abort(); } catch (_) {}
              const sec = Math.round(effectiveTimeout / 1000);
              const err = new Error(`Quá thời gian chờ (${sec} giây) khi phân tích từ mới. Vui lòng thử lại!`);
              err.code = 'VOCAB_BATCH_TIMEOUT';
              reject(err);
            }, effectiveTimeout);
          });

          let res;
          try {
            const apiPromise = apiClient.generate(apiConfig, legacyApi, sys, usr, {
              taskType: 'vocab_batch',
              expectJson: true,
              maxTokens: 2048,
              timeoutMs: effectiveTimeout,
              signal: timeoutCtrl.signal,
              onProgress,
              onKeyMutate
            });
            res = await Promise.race([apiPromise, hardTimeoutPromise]);
          } catch (err) {
            if (timedOut || err?.code === 'VOCAB_BATCH_TIMEOUT') {
              const sec = Math.round(effectiveTimeout / 1000);
              const tErr = new Error(`Quá thời gian chờ (${sec} giây) khi phân tích từ mới. Vui lòng thử lại!`);
              tErr.code = 'VOCAB_BATCH_TIMEOUT';
              throw tErr;
            }
            throw err;
          } finally {
            if (timerId) clearTimeout(timerId);
            if (signal && typeof signal.removeEventListener === 'function') {
              signal.removeEventListener('abort', onExternalAbort);
            }
          }

          apiCalled = true;
          usedModel = res.model || '';
          usedProvider = res.provider || '';

          const parsed = apiClient.extractCleanJSON(res.text);
          const rawList = Array.isArray(parsed)
            ? parsed
            : (Array.isArray(parsed?.items) ? parsed.items : (Array.isArray(parsed?.words) ? parsed.words : []));

          const seenAiZh = new Set();
          for (const item of rawList) {
            if (!item || typeof item !== 'object') continue;
            const rawW = item.w ?? item.zh ?? item.word ?? '';
            const zh = makeUniversalVocabKey(rawW);
            if (!zh || seenAiZh.has(zh)) continue;
            const orig = selectedApiWords.find((m) => m.zh === zh);
            const py =
              String(item.p ?? item.py ?? orig?.py ?? '').trim() ||
              (global.NshnPinyin?.toPinyin ? global.NshnPinyin.toPinyin(zh) : '');
            const vi = String(item.m ?? item.vi ?? item.meaning ?? orig?.vi ?? '').trim();
            if (!vi) continue;

            let hskNum = null;
            if (typeof item.hsk === 'number' && item.hsk >= 1 && item.hsk <= 6) hskNum = Math.round(item.hsk);
            else {
              const hm = cleanHsk.match(/([1-6])/);
              if (hm) hskNum = Number(hm[1]);
            }

            const entry = {
              zh,
              py,
              hv: String(item.hv || item.hanViet || '').trim(),
              vi,
              pos: String(item.pos || item.partOfSpeech || '').trim(),
              hsk: hskNum,
              nuance: String(item.nuance || '').trim(),
              contexts: Array.isArray(item.contexts) ? item.contexts.filter((c) => c && (c.zh || c.vi)).slice(0, 4) : [],
              updatedAt: Date.now()
            };
            seenAiZh.add(zh);
            newlyAnalyzedAi.push(entry);
            batchItems.push(entry);
            entriesMap[zh] = entry;

            if (offlineDictMap && typeof offlineDictMap.set === 'function') {
              offlineDictMap.set(zh, {
                zh,
                py,
                vi,
                hsk: hskNum || 4,
                fromAiCache: true
              });
            }
          }

          if (!newlyAnalyzedAi.length && !selectedLocalKnown.length) {
            throw new Error('AI trả về dữ liệu phân tích rỗng hoặc chưa đúng định dạng JSON. Vui lòng thử lại.');
          }

          if (newlyAnalyzedAi.length) {
            await putVocabBatchEntries(newlyAnalyzedAi, cleanHsk);
          }
        }
      }

      // Append locally-known unanalyzed chapter words to complete this 20-word batch
      const batchZhSet = new Set(batchItems.map((it) => it.zh));
      for (const localObj of selectedLocalKnown) {
        if (!batchZhSet.has(localObj.entry.zh)) {
          batchItems.push(localObj.entry);
          batchZhSet.add(localObj.entry.zh);
        }
      }

      // Persist newly analyzed batch in chapter tracker
      for (const item of batchItems) {
        prevAnalyzedSet.add(item.zh);
      }
      const nextBatchNumber = tracker.batches.length + 1;
      if (batchItems.length > 0) {
        tracker.batches.push({
          batchNumber: nextBatchNumber,
          createdAt: Date.now(),
          provider: usedProvider,
          model: usedModel,
          apiCalled,
          items: batchItems
        });
        tracker.analyzedWords = Array.from(prevAnalyzedSet);
        tracker.activeBatchIndex = tracker.batches.length - 1;
        tracker.updatedAt = Date.now();
        store[chapterKey] = tracker;
        persistChapterVocabTrackers(store);
      }

      const chapterWordSet = new Set(words.map((w) => w.zh));
      const analyzedInChapter = Array.from(prevAnalyzedSet).filter((zh) => chapterWordSet.has(zh)).length;
      const remainingInChapter = Math.max(0, words.length - analyzedInChapter);

      return {
        chapterKey,
        total: words.length,
        fromCache: selectedLocalKnown.length,
        unknownCount: selectedApiWords.length,
        remainingUnknown: Math.max(0, orderedUnknown.length - newlyAnalyzedAi.length),
        analyzed: batchItems.length,
        aiAnalyzed: newlyAnalyzedAi.length,
        batchNumber: tracker.batches.length,
        batchItems,
        batches: tracker.batches,
        totalChapterWords: words.length,
        analyzedInChapter,
        remainingInChapter,
        allDone: remainingInChapter === 0,
        entries: entriesMap,
        newEntries: newlyAnalyzedAi,
        apiCalled,
        model: usedModel,
        provider: usedProvider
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

  function countHanziChars(str) {
    const m = String(str || '').match(/[\u4e00-\u9fff]/g);
    return m ? m.length : 0;
  }

  /**
   * Extracts pure spoken Mandarin Chinese text from any block (title, sensory, innerThought, narrative, dialogue, frame).
   * - Removes {{zh|py|vi}} annotations while keeping Chinese characters.
   * - Never leaves Vietnamese translations or Pinyin letters for zh-CN TTS to stumble over.
   * - Preserves full Chinese sentences (including Chinese punctuation & numbers) when the block is Chinese-dominant;
   *   extracts Chinese clauses cleanly when a block mixes Vietnamese and Chinese (e.g., Hán 10%-50% modes).
   */
  function extractChineseOnlyForTts(rawText) {
    const stripped = stripMarkup(rawText);
    if (!stripped) return '';
    const hanziCount = countHanziChars(stripped);
    if (hanziCount === 0) return '';

    // Remove parenthetical Latin/Vietnamese glosses that contain no Hanzi
    const noLatinParens = stripped.replace(/[（(][^（）()\u4e00-\u9fff]+[）)]/g, ' ').replace(/\s+/g, ' ').trim();
    const latinCount = (noLatinParens.match(/[A-Za-zÀ-ỹ]/g) || []).length;

    // Chinese-dominant or pure Chinese text: keep the complete Chinese text intact
    if (latinCount === 0 || hanziCount >= latinCount) {
      return noLatinParens
        .replace(/[A-Za-zÀ-ỹ]+/g, ' ')
        .replace(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1')
        .replace(/\s+/g, ' ')
        .replace(/^[\s，,、；;：:—\-–]+|[\s—\-–]+$/g, '')
        .trim();
    }

    // Mixed Vietnamese + Chinese (e.g. Hán 10%-30%): extract Chinese runs cleanly without Vietnamese
    const runs = noLatinParens.match(/[\u4e00-\u9fff][\u4e00-\u9fff0-9\u3000-\u303f\uff00-\uffef·]*/g) || [];
    const cleanedRuns = runs
      .map((r) => r.replace(/^[，,、；;：:。！？!?…·]+|[，,、；;：:·]+$/g, '').trim())
      .filter((r) => countHanziChars(r) > 0);
    if (!cleanedRuns.length) return '';
    return cleanedRuns.join('，');
  }

  function isInnerMonologueBlock(block) {
    if (!block || typeof block !== 'object') return false;
    const rawType = String(block.type || '').trim();
    if (/thought|monologue|inner|nội\s*tâm|độc\s*thoại/i.test(rawType)) return true;
    const rawSpeaker = String(block.speaker || '').trim();
    if (/^(nội\s*tâm|độc\s*thoại|suy\s*nghĩ|inner\s*thought|monologue)/i.test(rawSpeaker)) return true;
    return false;
  }

  /**
   * Collects ALL spoken Chinese segments of a chapter in exact on-screen display order:
   * 1. Chapter title
   * 2. Scene / atmosphere (sensory)
   * 3. All narrative & dialogue blocks (in exact array order, strictly excluding inner monologue/thought blocks)
   * 4. Practical sentence frames ("Khung câu thực chiến")
   *
   * Explicitly EXCLUDES: innerThought/monologue blocks, "Từ vựng trọng tâm chương" summary cards, causal summary, user feedback, and Vietnamese/Pinyin.
   */
  function extractChapterAudioLines(chapter, opts = {}) {
    if (!chapter || typeof chapter !== 'object') return [];
    const lines = [];

    const pushSeg = (seg) => {
      const text = extractChineseOnlyForTts(seg.rawText);
      if (!text || countHanziChars(text) === 0) return;
      lines.push({
        idx: lines.length,
        segId: seg.segId,
        blockIdx: seg.blockIdx,
        frameIdx: seg.frameIdx != null ? seg.frameIdx : -1,
        kind: seg.kind,
        speaker: seg.speaker || 'Dẫn chuyện',
        speakerRole: seg.speakerRole || '',
        tone: seg.tone || '',
        text,
        vi: stripMarkup(seg.vi || '')
      });
    };

    // 1. Tiêu đề chương
    if (chapter.title) {
      pushSeg({
        segId: 'title',
        blockIdx: -1,
        kind: 'title',
        speaker: 'Tiêu đề chương',
        speakerRole: 'narrator',
        tone: 'rõ ràng, trang trọng',
        rawText: chapter.title,
        vi: ''
      });
    }

    // 2. Không gian / bối cảnh xung quanh (sensory)
    if (chapter.sensory) {
      pushSeg({
        segId: 'sensory',
        blockIdx: -2,
        kind: 'sensory',
        speaker: 'Bối cảnh',
        speakerRole: 'narrator',
        tone: 'miêu tả không gian nhẹ nhàng',
        rawText: chapter.sensory,
        vi: ''
      });
    }

    // 3. Các khối nội dung trong chương (Dẫn chuyện + Hội thoại theo đúng thứ tự hiển thị; bỏ hoàn toàn độc thoại nội tâm)
    (Array.isArray(chapter.blocks) ? chapter.blocks : []).forEach((b, blockIdx) => {
      if (!b || isInnerMonologueBlock(b)) return;
      if (b.type === 'dialogue') {
        pushSeg({
          segId: `blk-${blockIdx}`,
          blockIdx,
          kind: 'dialogue',
          speaker: stripMarkup(b.speaker || 'Nhân vật'),
          speakerRole: stripMarkup(b.speakerRole || ''),
          tone: stripMarkup(b.tone || ''),
          rawText: b.zhRaw || b.zh || '',
          vi: b.vi || ''
        });
      } else if (b.type === 'narrative') {
        pushSeg({
          segId: `blk-${blockIdx}`,
          blockIdx,
          kind: 'narrative',
          speaker: 'Dẫn chuyện',
          speakerRole: 'narrator',
          tone: 'kể chuyện tự nhiên',
          rawText: b.text || '',
          vi: b.vi || ''
        });
      }
    });

    // 5. Câu ví dụ tiếng Trung trong "Khung câu thực chiến rút ra từ chương này"
    (Array.isArray(chapter.frames) ? chapter.frames : []).forEach((f, frameIdx) => {
      if (!f) return;
      const candidate = extractChineseOnlyForTts(f.example || '') || extractChineseOnlyForTts(f.pattern || '');
      if (!candidate) return;
      pushSeg({
        segId: `frame-${frameIdx}`,
        blockIdx: 1000 + frameIdx,
        frameIdx,
        kind: 'frame',
        speaker: 'Khung câu thực chiến',
        speakerRole: 'narrator',
        tone: 'đọc mẫu câu rõ chữ',
        rawText: candidate,
        vi: f.vi || ''
      });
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
    const sig = `${voiceMode}|${manualVoice}|` + lines.map((l) => `${l.segId}:${l.speaker}:${l.text}`).join('|');
    let hash = 2166136261;
    for (let i = 0; i < sig.length; i++) {
      hash ^= sig.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `chap_audio_v4|${lifeId || 'life'}|${chId}|${(hash >>> 0).toString(36)}`;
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
   * Computes syllable-weighted [startTime, endTime] timestamps across a single combined chapter audio track.
   * Accounts for Mandarin syllable count, punctuation pauses, and standard 0.4s inter-segment pauses,
   * normalized onto actual decoded AudioBuffer.duration and snapped to real detected silence gaps.
   */
  function computeSentenceTimestamps(lines, actualAudioDurationSec, silenceMidpointsSec = []) {
    const actualDuration = Math.max(0.5, Number(actualAudioDurationSec) || 0);
    if (!Array.isArray(lines) || !lines.length) return [];

    const INTER_SEG_PAUSE = 0.4;
    const estimatedDurations = lines.map((line, i) => {
      const text = String(line.text || '');
      const hanzi = countHanziChars(text);
      const digits = (text.match(/\d/g) || []).length;
      const commas = (text.match(/[，,、；;：:]/g) || []).length;
      const ends = (text.match(/[。！？!?…]/g) || []).length;
      const pauseTail = i < lines.length - 1 ? INTER_SEG_PAUSE : 0.15;
      return Math.max(0.55, (hanzi + digits * 0.8) * 0.235 + commas * 0.2 + ends * 0.34 + pauseTail);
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
        const searchWindow = Math.min(1.6, Math.max(0.85, estimatedDurations[i] * scale * 0.35));
        let bestDist = searchWindow;
        for (const sp of silenceMidpointsSec) {
          const d = Math.abs(sp - expected);
          if (d < bestDist && sp > boundaries[boundaries.length - 1] + 0.28 && sp < actualDuration - 0.25) {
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
      segId: line.segId || `blk-${line.blockIdx}`,
      blockIdx: line.blockIdx,
      frameIdx: line.frameIdx != null ? line.frameIdx : -1,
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
    let decodedOk = false;

    try {
      const arrayBuf = await blob.arrayBuffer();
      duration = parseWavDurationSeconds(arrayBuf);

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          if (decoded && Number.isFinite(decoded.duration) && decoded.duration > 0) {
            duration = decoded.duration;
            decodedOk = true;
          }
          const data = decoded.getChannelData(0);
          const sr = decoded.sampleRate || 24000;
          const winSamples = Math.max(256, Math.floor(sr * 0.03)); // 30ms frames
          let silenceStart = -1;
          const threshold = 0.011;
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
      } else if (duration > 0.4) {
        decodedOk = true;
      }
    } catch (_) {
      if (duration > 0.4) decodedOk = true;
    }

    return { duration, silenceMidpoints, decodedOk };
  }

  async function getCachedChapterAudio(chapterKey) {
    if (!chapterKey) return null;
    const rec = await idbGetOne(STORE_CHAPTER_AUDIO, chapterKey);
    if (rec && rec.blob instanceof Blob && rec.blob.size >= 2400 && Number(rec.duration) > 0.4) {
      touchRecordAccess(STORE_CHAPTER_AUDIO, rec);
      return rec;
    }
    return null;
  }

  async function hasCachedChapterAudio(chapterKey) {
    if (!chapterKey) return false;
    const rec = await idbGetOne(STORE_CHAPTER_AUDIO, chapterKey);
    return Boolean(rec && rec.blob instanceof Blob && rec.blob.size >= 2400 && Number(rec.duration) > 0.4);
  }

  async function getCachedChapterAudioKeySet() {
    const all = await idbGetAll(STORE_CHAPTER_AUDIO);
    const set = new Set();
    for (const r of all) {
      if (r && r.key && r.blob instanceof Blob && r.blob.size >= 2400 && Number(r.duration) > 0.4) {
        set.add(r.key);
      }
    }
    return set;
  }

  /**
   * Generates ONE single full-chapter AI audio track (Title -> Sensory -> InnerThought -> Blocks -> Frames),
   * validates audio integrity & expected minimum duration before saving to IndexedDB (never persists broken/truncated audio),
   * and computes normalized [startTime, endTime] timestamps snapped to real silence gaps.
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
        onSpeakerVoiceMapUpdate = null,
        onKeyMutate = null
      } = params;

      if (String(audioSettings?.voiceMode || 'auto').toLowerCase() === 'device_only') {
        const err = new Error('Đang chọn chế độ chỉ dùng giọng thiết bị zh-CN (không gọi AI TTS).');
        err.code = 'DEVICE_ONLY';
        throw err;
      }

      const lines = extractChapterAudioLines(chapter, { density });
      if (!lines.length) {
        const err = new Error('Chương hiện tại chưa có nội dung tiếng Trung để tạo âm thanh.');
        err.code = 'NO_CHINESE_CONTENT';
        throw err;
      }

      const chapterKey = makeChapterAudioKey(lifeId, chapter, chapterIdx, { density, audioSettings });
      if (!forceRefresh) {
        const cached = await getCachedChapterAudio(chapterKey);
        if (cached) {
          return { cached: true, record: cached };
        }
      }

      if (global.navigator && global.navigator.onLine === false) {
        const netErr = new Error('Bạn đang ngoại tuyến — không thể gọi API tạo Audio chương.');
        netErr.code = 'OFFLINE';
        throw netErr;
      }

      const audioEngine = global.NshnAudioEngine;
      if (!audioEngine || typeof audioEngine.synthesizeAiSpeech !== 'function') {
        throw new Error('Chưa tải được bộ tổng hợp giọng nói (audio-engine.js).');
      }

      if (typeof onProgress === 'function') {
        onProgress(`Đang tạo trọn bộ Audio chương (${lines.length} đoạn, 1 lượt API duy nhất)...`);
      }

      // Build clean script with clear 0.4s pause delimiters between segments
      const cleanLines = lines.map((l) => {
        const clean = l.text.trim();
        return /[。！？!?…]$/.test(clean) ? clean : `${clean}。`;
      });
      let plainScript = cleanLines.join('\n\n');
      if (plainScript.length > MAX_CHAPTER_TTS_CHARS) {
        plainScript = plainScript.slice(0, MAX_CHAPTER_TTS_CHARS);
      }

      const totalHanzi = countHanziChars(plainScript);

      // Resolve voice persona per speaker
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
              line.kind === 'dialogue' ? 'dialogue' : 'narrative',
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
          .join('\n\n');
        ttsScript = dialogScript.length <= MAX_CHAPTER_TTS_CHARS ? dialogScript : dialogScript.slice(0, MAX_CHAPTER_TTS_CHARS);
      }

      const synth = await audioEngine.synthesizeAiSpeech({
        text: ttsScript,
        plainText: plainScript,
        voiceName: firstPersona.voiceName || 'Aoede',
        styleDesc: `${firstPersona.styleDesc || 'Natural Mainland Mandarin Chinese (zh-CN)'}. Read every paragraph completely in order with a crisp 0.4-second silent pause between paragraphs.`,
        multiSpeaker,
        apiConfig,
        legacyApi,
        signal,
        timeoutMs: 68000,
        maxKeys: 14,
        rotateNextKey: true,
        onKeyMutate
      });

      // Strict Integrity Verification BEFORE saving into IndexedDB
      if (!synth || !(synth.blob instanceof Blob) || synth.blob.size < 2400) {
        const err = new Error('Không thể tạo đủ âm thanh cho chương này do giới hạn API hoặc mạng yếu. Vui lòng thử lại!');
        err.code = 'INCOMPLETE_AUDIO';
        throw err;
      }

      const { duration, silenceMidpoints, decodedOk } = await detectAudioDurationAndSilences(synth.blob);
      const minExpectedSec = Math.max(1.0, totalHanzi * 0.082 + Math.max(0, lines.length - 1) * 0.1);
      if (!decodedOk || !Number.isFinite(duration) || duration < 0.5 || (totalHanzi >= 20 && duration < minExpectedSec)) {
        const err = new Error(
          `Không thể tạo đủ âm thanh cho chương này do giới hạn API hoặc mạng yếu (thời lượng thực tế ${duration ? duration.toFixed(1) : '0'}s quá ngắn so với ${totalHanzi} chữ Hán). Vui lòng thử lại!`
        );
        err.code = 'INCOMPLETE_AUDIO';
        throw err;
      }

      const timestamps = computeSentenceTimestamps(lines, duration, silenceMidpoints);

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
        duration,
        totalHanzi,
        validated: true,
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
    if (segmentAudioEl && !segmentAudioEl.paused && !segmentAudioEl.ended) return true;
    if (continuousAudioEl && !continuousAudioEl.paused && !continuousAudioEl.ended) return true;
    return false;
  }

  function isPlayingChapterAudio() {
    if (isPlayingChapterAudioElement()) return true;
    if (autoPlayerState.active && !autoPlayerState.paused) return true;
    return false;
  }

  function clearSegmentMonitor() {
    if (segmentRafId !== null) {
      try { cancelAnimationFrame(segmentRafId); } catch (_) {}
      segmentRafId = null;
    }
    if (segmentFadeTimer !== null) {
      clearTimeout(segmentFadeTimer);
      segmentFadeTimer = null;
    }
  }

  function revokeSegmentResources(keepForSameChapter = false) {
    clearSegmentMonitor();
    if (segmentAudioEl) {
      try {
        segmentAudioEl.onended = null;
        segmentAudioEl.onerror = null;
        segmentAudioEl.onloadedmetadata = null;
        segmentAudioEl.pause();
        segmentAudioEl.volume = 1;
        if (!keepForSameChapter) segmentAudioEl.src = '';
      } catch (_) {}
      if (!keepForSameChapter) segmentAudioEl = null;
    }
    if (!keepForSameChapter) {
      if (segmentObjectUrl) {
        try { URL.revokeObjectURL(segmentObjectUrl); } catch (_) {}
        segmentObjectUrl = null;
      }
      segmentChapterKey = '';
    }
  }

  function stopChapterSegmentPlayback() {
    segmentPlayToken++;
    revokeSegmentResources(false);
  }

  function disposePreloadedNextTrack() {
    if (!preloadedNextTrack) return;
    try {
      if (preloadedNextTrack.audio) {
        preloadedNextTrack.audio.pause();
        preloadedNextTrack.audio.src = '';
      }
      if (preloadedNextTrack.url) {
        URL.revokeObjectURL(preloadedNextTrack.url);
      }
    } catch (_) {}
    preloadedNextTrack = null;
  }

  function disposeContinuousAudio() {
    if (continuousSyncTimer !== null) {
      clearInterval(continuousSyncTimer);
      continuousSyncTimer = null;
    }
    if (continuousAudioEl) {
      try {
        continuousAudioEl.ontimeupdate = null;
        continuousAudioEl.onended = null;
        continuousAudioEl.onerror = null;
        continuousAudioEl.onloadedmetadata = null;
        continuousAudioEl.pause();
        continuousAudioEl.src = '';
      } catch (_) {}
      continuousAudioEl = null;
    }
    if (continuousObjectUrl) {
      try { URL.revokeObjectURL(continuousObjectUrl); } catch (_) {}
      continuousObjectUrl = null;
    }
    continuousChapterKey = '';
  }

  /**
   * Plays ONE exact sentence/block from the cached single chapter audio track by seeking [startTime, endTime].
   * - Reuses the loaded HTMLAudioElement for the same chapter (0 reload delay) with `preservesPitch = true`.
   * - Uses high-resolution rAF monitoring + 20ms smooth volume fade-out right before `endTime` so there is
   *   zero audio pop ("tách") and zero bleed into the next sentence.
   */
  async function playCachedChapterSentence(params = {}) {
    const {
      chapterKey,
      segId = '',
      blockIdx = -1,
      lineIdx = -1,
      textMatch = '',
      rate = 1.0,
      keepAliveForReuse = true
    } = params;

    const record = await getCachedChapterAudio(chapterKey);
    if (!record || !Array.isArray(record.timestamps) || !record.timestamps.length) {
      return { hit: false };
    }

    let seg = null;
    if (segId) {
      seg = record.timestamps.find((t) => t.segId === segId) || null;
    }
    if (!seg && lineIdx >= 0) {
      seg = record.timestamps[lineIdx] || null;
    }
    if (!seg && blockIdx >= 0) {
      seg = record.timestamps.find((t) => t.blockIdx === blockIdx) || null;
    }
    if (!seg && textMatch) {
      const target = extractChineseOnlyForTts(textMatch);
      seg = record.timestamps.find((t) => t.text === target || (target.length >= 4 && t.text.includes(target))) || null;
    }

    if (!seg) return { hit: false };

    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.stopAll === 'function') {
      global.NshnAudioEngine.stopAll();
    }

    const canReuse = Boolean(keepAliveForReuse && segmentAudioEl && segmentChapterKey === chapterKey && segmentObjectUrl);
    clearSegmentMonitor();
    if (!canReuse) {
      revokeSegmentResources(false);
    } else {
      try {
        segmentAudioEl.onended = null;
        segmentAudioEl.onerror = null;
        segmentAudioEl.pause();
        segmentAudioEl.volume = 1;
      } catch (_) {}
    }

    const token = ++segmentPlayToken;
    let audio = segmentAudioEl;
    let url = segmentObjectUrl;

    if (!canReuse) {
      url = URL.createObjectURL(record.blob);
      segmentObjectUrl = url;
      audio = new Audio(url);
      audio.preload = 'auto';
      segmentAudioEl = audio;
      segmentChapterKey = chapterKey;
    }

    const clampedRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    audio.playbackRate = clampedRate;
    audio.volume = 1;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;

    const startSec = Math.max(0, Number(seg.startTime) || 0);
    const trackDur = Number(audio.duration) || Number(record.duration) || (startSec + 2.5);
    const endSec = Math.min(trackDur, Math.max(startSec + 0.25, Number(seg.endTime) || trackDur));
    // Fade-out over the final 20ms of wall-clock playback (~0.02 * rate in track time)
    const fadeWindowTrackSec = Math.max(0.022, 0.025 * clampedRate);

    return new Promise((resolve) => {
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        clearSegmentMonitor();
        if (segmentAudioEl === audio) {
          try {
            audio.pause();
            audio.volume = 1;
          } catch (_) {}
        }
        if (!keepAliveForReuse || res?.error) {
          revokeSegmentResources(false);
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
        audio.volume = 1;
        audio.onended = () => finish({ hit: true, played: true, seg, voiceName: record.voiceName });
        audio.onerror = () => finish({ hit: false, error: true });

        const tick = () => {
          if (settled || token !== segmentPlayToken || segmentAudioEl !== audio) {
            return;
          }
          const rem = endSec - audio.currentTime;
          if (rem <= 0.006) {
            try { audio.volume = 0; audio.pause(); } catch (_) {}
            finish({ hit: true, played: true, seg, voiceName: record.voiceName });
            return;
          }
          if (rem <= fadeWindowTrackSec) {
            const ratio = Math.max(0, Math.min(1, rem / fadeWindowTrackSec));
            try { audio.volume = ratio; } catch (_) {}
            // Schedule crisp final cut so it never bleeds into the next sentence
            if (segmentFadeTimer === null) {
              const wallMs = Math.max(8, Math.round((rem / clampedRate) * 1000));
              segmentFadeTimer = setTimeout(() => {
                if (token === segmentPlayToken && segmentAudioEl === audio) {
                  try { audio.volume = 0; audio.pause(); } catch (_) {}
                  finish({ hit: true, played: true, seg, voiceName: record.voiceName });
                }
              }, wallMs);
            }
          }
          segmentRafId = requestAnimationFrame(tick);
        };

        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!settled && token === segmentPlayToken) {
              segmentRafId = requestAnimationFrame(tick);
            }
          }).catch(() => finish({ hit: false, error: true }));
        } else {
          segmentRafId = requestAnimationFrame(tick);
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

  /* ==================== SEAMLESS CONTINUOUS AUTO-PLAYER + PLAYLIST ("NGHE TOÀN BỘ") ==================== */

  let autoPlayWakeLock = null;

  const autoPlayerState = {
    active: false,
    paused: false,
    mode: 'chapter', // 'chapter' | 'playlist'
    continuousMode: false,
    usingDeviceVoice: false,
    lifeId: '',
    chapters: [], // playlist array when mode === 'playlist'
    chapterIdx: 0,
    chapterId: '',
    chapterKey: '',
    chapterTitle: '',
    density: 0,
    lines: [],
    currentIdx: 0,
    rate: 1.0,
    shadowPause: false,
    repeat2x: false,
    readVi: false,
    token: 0,
    pauseTimer: null,
    audioSettings: {},
    availableVoices: [],
    onStateChange: null,
    onChapterChange: null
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

  function getAutoPlaySnapshot() {
    return {
      active: autoPlayerState.active,
      paused: autoPlayerState.paused,
      mode: autoPlayerState.mode,
      continuousMode: autoPlayerState.continuousMode,
      usingDeviceVoice: autoPlayerState.usingDeviceVoice,
      chapterIdx: autoPlayerState.chapterIdx,
      chapterId: autoPlayerState.chapterId,
      totalChapters: autoPlayerState.chapters.length,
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

  function emitAutoPlayerState() {
    updateMediaSessionState();
    if (typeof autoPlayerState.onStateChange === 'function') {
      try {
        autoPlayerState.onStateChange(getAutoPlaySnapshot());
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
          album: autoPlayerState.mode === 'playlist' ? '人生汉语 · Nghe toàn bộ' : '人生汉语 · Nghe cả chương',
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

  async function preloadNextChapterAt80Percent(nextChapterIdx) {
    if (autoPlayerState.mode !== 'playlist') return;
    const nextCh = autoPlayerState.chapters[nextChapterIdx];
    if (!nextCh) return;
    const nextKey = makeChapterAudioKey(autoPlayerState.lifeId, nextCh, nextChapterIdx, {
      density: autoPlayerState.density,
      audioSettings: autoPlayerState.audioSettings
    });
    if (preloadedNextTrack && preloadedNextTrack.chapterKey === nextKey) return;
    const rec = await getCachedChapterAudio(nextKey);
    if (!rec) return;
    disposePreloadedNextTrack();
    try {
      const url = URL.createObjectURL(rec.blob);
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.load();
      preloadedNextTrack = { chapterKey: nextKey, url, audio, record: rec };
    } catch (_) {
      disposePreloadedNextTrack();
    }
  }

  function findSegmentIndexAtTime(timestamps, currentTime) {
    if (!Array.isArray(timestamps) || !timestamps.length) return 0;
    const t = Math.max(0, Number(currentTime) || 0);
    for (let i = 0; i < timestamps.length; i++) {
      if (t < timestamps[i].endTime - 0.03) return i;
    }
    return timestamps.length - 1;
  }

  /**
   * Plays an entire cached chapter audio file continuously via ONE single HTMLAudioElement
   * with zero gaps or reloads between sentences. Uses timeupdate + 80ms visual sync to
   * highlight and auto-scroll the active block, and preloads the next chapter at 80% duration.
   */
  function playContinuousCachedChapter(record, token) {
    return new Promise((resolve) => {
      if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) {
        resolve('stopped');
        return;
      }

      stopChapterSegmentPlayback();
      if (global.NshnAudioEngine && typeof global.NshnAudioEngine.stopAll === 'function') {
        global.NshnAudioEngine.stopAll();
      }

      let audio = null;
      let url = '';
      if (preloadedNextTrack && preloadedNextTrack.chapterKey === record.key) {
        disposeContinuousAudio();
        audio = preloadedNextTrack.audio;
        url = preloadedNextTrack.url;
        preloadedNextTrack = null;
        continuousAudioEl = audio;
        continuousObjectUrl = url;
        continuousChapterKey = record.key;
      } else if (continuousAudioEl && continuousChapterKey === record.key && continuousObjectUrl) {
        audio = continuousAudioEl;
        url = continuousObjectUrl;
      } else {
        disposeContinuousAudio();
        url = URL.createObjectURL(record.blob);
        audio = new Audio(url);
        audio.preload = 'auto';
        continuousAudioEl = audio;
        continuousObjectUrl = url;
        continuousChapterKey = record.key;
      }

      const clampedRate = Math.max(0.5, Math.min(1.5, Number(autoPlayerState.rate) || 1.0));
      audio.playbackRate = clampedRate;
      audio.volume = 1;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;

      const timestamps = Array.isArray(record.timestamps) && record.timestamps.length
        ? record.timestamps
        : computeSentenceTimestamps(autoPlayerState.lines, record.duration || 10);

      const startSeg = timestamps[autoPlayerState.currentIdx] || timestamps[0];
      const startSec = Math.max(0, Number(startSeg?.startTime) || 0);
      let preloadTriggered = false;
      let settled = false;

      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        if (continuousSyncTimer !== null) {
          clearInterval(continuousSyncTimer);
          continuousSyncTimer = null;
        }
        if (audio) {
          audio.ontimeupdate = null;
          audio.onended = null;
          audio.onerror = null;
        }
        resolve(outcome);
      };

      const syncProgress = () => {
        if (settled || token !== autoPlayerState.token || !autoPlayerState.active || autoPlayerState.paused) return;
        const ct = audio.currentTime || 0;
        const dur = audio.duration || record.duration || 0;
        const segIdx = findSegmentIndexAtTime(timestamps, ct);
        if (segIdx !== autoPlayerState.currentIdx && segIdx >= 0 && segIdx < autoPlayerState.lines.length) {
          autoPlayerState.currentIdx = segIdx;
          emitAutoPlayerState();
        }
        // Preload next chapter audio at 80% duration in playlist ("Nghe toàn bộ") mode
        if (!preloadTriggered && autoPlayerState.mode === 'playlist' && dur > 1 && ct / dur >= 0.8) {
          preloadTriggered = true;
          preloadNextChapterAt80Percent(autoPlayerState.chapterIdx + 1).catch(() => {});
        }
      };

      const begin = () => {
        if (settled || token !== autoPlayerState.token || !autoPlayerState.active || autoPlayerState.paused) {
          finish('stopped');
          return;
        }
        try {
          // Only seek if we are not resuming from a mid-track pause
          if (Math.abs((audio.currentTime || 0) - startSec) > 0.35 || audio.ended) {
            audio.currentTime = startSec;
          }
        } catch (_) {}

        autoPlayerState.continuousMode = true;
        autoPlayerState.usingDeviceVoice = false;
        emitAutoPlayerState();

        audio.ontimeupdate = syncProgress;
        audio.onended = () => {
          disposeContinuousAudio();
          finish('ended');
        };
        audio.onerror = () => {
          disposeContinuousAudio();
          finish('error');
        };

        if (continuousSyncTimer !== null) clearInterval(continuousSyncTimer);
        continuousSyncTimer = setInterval(syncProgress, 85);

        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            disposeContinuousAudio();
            finish('error');
          });
        }
      };

      if (audio.readyState >= 1) {
        begin();
      } else {
        audio.onloadedmetadata = begin;
        audio.onerror = () => {
          disposeContinuousAudio();
          finish('error');
        };
      }
    });
  }

  function loadChapterIntoAutoPlayer(chapterIdx, startLineIdx = 0) {
    const ch = autoPlayerState.chapters[chapterIdx];
    if (!ch) return false;
    const lines = extractChapterAudioLines(ch, { density: autoPlayerState.density });
    autoPlayerState.chapterIdx = chapterIdx;
    autoPlayerState.chapterId = ch.id || `ch_${chapterIdx}`;
    autoPlayerState.chapterKey = makeChapterAudioKey(autoPlayerState.lifeId, ch, chapterIdx, {
      density: autoPlayerState.density,
      audioSettings: autoPlayerState.audioSettings
    });
    autoPlayerState.chapterTitle = stripMarkup(ch.title || `Chương ${ch.number || (chapterIdx + 1)}`);
    autoPlayerState.lines = lines;
    autoPlayerState.currentIdx = Math.max(0, Math.min(Math.max(0, lines.length - 1), Number(startLineIdx) || 0));
    if (typeof autoPlayerState.onChapterChange === 'function') {
      try {
        autoPlayerState.onChapterChange({
          chapterIdx,
          chapterId: autoPlayerState.chapterId,
          chapter: ch,
          totalChapters: autoPlayerState.chapters.length
        });
      } catch (_) {}
    }
    return lines.length > 0;
  }

  async function runAutoPlayLoop(token) {
    const audioEngine = global.NshnAudioEngine;

    while (autoPlayerState.active && !autoPlayerState.paused && token === autoPlayerState.token) {
      if (!autoPlayerState.lines.length) {
        if (autoPlayerState.mode === 'playlist' && autoPlayerState.chapterIdx + 1 < autoPlayerState.chapters.length) {
          loadChapterIntoAutoPlayer(autoPlayerState.chapterIdx + 1, 0);
          continue;
        }
        break;
      }

      const cachedRecord = await getCachedChapterAudio(autoPlayerState.chapterKey);
      if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

      // PATH A: Seamless continuous full-chapter playback (single Audio element, zero stutter between segments)
      if (cachedRecord && !autoPlayerState.shadowPause && !autoPlayerState.repeat2x && !autoPlayerState.readVi) {
        const outcome = await playContinuousCachedChapter(cachedRecord, token);
        if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

        if (outcome === 'ended') {
          if (autoPlayerState.mode === 'playlist' && autoPlayerState.chapterIdx + 1 < autoPlayerState.chapters.length) {
            loadChapterIntoAutoPlayer(autoPlayerState.chapterIdx + 1, 0);
            continue;
          }
          break;
        }
        // If audio element errored, fall through seamlessly to segment/device loop
      }

      // PATH B: Stepped playback (used when chapter has no cached AI TTS OR user toggled Shadow Pause / Repeat 2x / Read VI)
      autoPlayerState.continuousMode = false;
      let nextPreloadedInStepped = false;

      while (
        autoPlayerState.active &&
        !autoPlayerState.paused &&
        token === autoPlayerState.token &&
        autoPlayerState.currentIdx < autoPlayerState.lines.length
      ) {
        const idx = autoPlayerState.currentIdx;
        const line = autoPlayerState.lines[idx];
        autoPlayerState.usingDeviceVoice = !cachedRecord;
        emitAutoPlayerState();

        // Preload next chapter audio at 80% progress in playlist mode
        if (
          !nextPreloadedInStepped &&
          autoPlayerState.mode === 'playlist' &&
          autoPlayerState.lines.length > 1 &&
          (idx + 1) / autoPlayerState.lines.length >= 0.8
        ) {
          nextPreloadedInStepped = true;
          preloadNextChapterAt80Percent(autoPlayerState.chapterIdx + 1).catch(() => {});
        }

        const repeats = autoPlayerState.repeat2x ? 2 : 1;
        for (let r = 0; r < repeats; r++) {
          if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

          let playedFromCache = false;
          if (cachedRecord) {
            const seekRes = await playCachedChapterSentence({
              chapterKey: autoPlayerState.chapterKey,
              segId: line.segId,
              lineIdx: idx,
              rate: autoPlayerState.rate,
              keepAliveForReuse: true
            });
            playedFromCache = Boolean(seekRes && seekRes.hit && !seekRes.error);
          }

          if (!autoPlayerState.active || autoPlayerState.paused || token !== autoPlayerState.token) return;

          // Seamless device zh-CN fallback (0 API calls)
          if (!playedFromCache) {
            autoPlayerState.usingDeviceVoice = true;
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

          if (autoPlayerState.shadowPause) {
            const ok = await sleepWithToken(1500, token);
            if (!ok || !autoPlayerState.active || autoPlayerState.paused) return;
          } else if (r + 1 < repeats) {
            const ok = await sleepWithToken(380, token);
            if (!ok || !autoPlayerState.active || autoPlayerState.paused) return;
          }
        }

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

      if (token !== autoPlayerState.token || !autoPlayerState.active || autoPlayerState.paused) return;

      // Advance to next chapter if in playlist mode ("Nghe toàn bộ")
      if (autoPlayerState.mode === 'playlist' && autoPlayerState.chapterIdx + 1 < autoPlayerState.chapters.length) {
        const pauseOk = await sleepWithToken(450, token);
        if (!pauseOk || !autoPlayerState.active || autoPlayerState.paused) return;
        loadChapterIntoAutoPlayer(autoPlayerState.chapterIdx + 1, 0);
        continue;
      }

      break;
    }

    if (token === autoPlayerState.token && autoPlayerState.active && !autoPlayerState.paused) {
      autoPlayerState.active = false;
      autoPlayerState.paused = false;
      autoPlayerState.continuousMode = false;
      autoPlayerState.currentIdx = 0;
      disposeContinuousAudio();
      disposePreloadedNextTrack();
      stopChapterSegmentPlayback();
      releaseAutoPlayWakeLock();
      emitAutoPlayerState();
    }
  }

  function startAutoPlay(opts = {}) {
    const {
      lifeId = '',
      chapter = null,
      chapters = null,
      chapterIdx = 0,
      mode = 'chapter',
      density = 0,
      startLineIdx = 0,
      rate = 1.0,
      shadowPause = false,
      repeat2x = false,
      readVi = false,
      audioSettings = {},
      availableVoices = [],
      onStateChange = null,
      onChapterChange = null
    } = opts;

    const playlist = Array.isArray(chapters) && chapters.length
      ? chapters
      : (chapter ? [chapter] : []);
    if (!playlist.length) {
      return { ok: false, error: 'Chưa có chương truyện để phát âm thanh.' };
    }

    const startChIdx = mode === 'playlist'
      ? Math.max(0, Math.min(playlist.length - 1, Number(chapterIdx) || 0))
      : 0;
    const firstChapter = playlist[startChIdx];
    const firstLines = extractChapterAudioLines(firstChapter, { density });

    if (mode !== 'playlist' && !firstLines.length) {
      return { ok: false, error: 'Chương này chưa có nội dung tiếng Trung để phát tự động.' };
    }

    stopAutoPlay();
    if (global.NshnAudioEngine && typeof global.NshnAudioEngine.stopAll === 'function') {
      global.NshnAudioEngine.stopAll();
    }

    autoPlayerState.active = true;
    autoPlayerState.paused = false;
    autoPlayerState.mode = mode === 'playlist' ? 'playlist' : 'chapter';
    autoPlayerState.continuousMode = false;
    autoPlayerState.usingDeviceVoice = false;
    autoPlayerState.lifeId = lifeId;
    autoPlayerState.chapters = playlist;
    autoPlayerState.density = density;
    autoPlayerState.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
    autoPlayerState.shadowPause = Boolean(shadowPause);
    autoPlayerState.repeat2x = Boolean(repeat2x);
    autoPlayerState.readVi = Boolean(readVi);
    autoPlayerState.audioSettings = audioSettings || {};
    autoPlayerState.availableVoices = availableVoices || [];
    if (typeof onStateChange === 'function') autoPlayerState.onStateChange = onStateChange;
    if (typeof onChapterChange === 'function') autoPlayerState.onChapterChange = onChapterChange;

    const realChIdx = mode === 'playlist' ? startChIdx : chapterIdx;
    autoPlayerState.chapterIdx = realChIdx;
    autoPlayerState.chapterId = firstChapter?.id || `ch_${realChIdx}`;
    autoPlayerState.chapterKey = makeChapterAudioKey(lifeId, firstChapter, realChIdx, { density, audioSettings });
    autoPlayerState.chapterTitle = stripMarkup(firstChapter?.title || `Chương ${firstChapter?.number || (realChIdx + 1)}`);
    autoPlayerState.lines = firstLines;
    autoPlayerState.currentIdx = Math.max(0, Math.min(Math.max(0, firstLines.length - 1), Number(startLineIdx) || 0));

    if (mode === 'playlist' && typeof autoPlayerState.onChapterChange === 'function') {
      try {
        autoPlayerState.onChapterChange({
          chapterIdx: realChIdx,
          chapterId: autoPlayerState.chapterId,
          chapter: firstChapter,
          totalChapters: playlist.length
        });
      } catch (_) {}
    }

    const token = ++autoPlayerState.token;
    acquireAutoPlayWakeLock();
    emitAutoPlayerState();
    runAutoPlayLoop(token);
    return { ok: true, total: firstLines.length, totalChapters: playlist.length };
  }

  function pauseAutoPlay() {
    if (!autoPlayerState.active || autoPlayerState.paused) return;
    autoPlayerState.paused = true;
    autoPlayerState.token++;
    clearTimeout(autoPlayerState.pauseTimer);
    autoPlayerState.pauseTimer = null;
    if (continuousAudioEl && !continuousAudioEl.paused) {
      try { continuousAudioEl.pause(); } catch (_) {}
      if (continuousSyncTimer !== null) {
        clearInterval(continuousSyncTimer);
        continuousSyncTimer = null;
      }
    } else {
      stopChapterSegmentPlayback();
    }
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
    autoPlayerState.continuousMode = false;
    autoPlayerState.token++;
    clearTimeout(autoPlayerState.pauseTimer);
    autoPlayerState.pauseTimer = null;
    disposeContinuousAudio();
    disposePreloadedNextTrack();
    stopChapterSegmentPlayback();
    releaseAutoPlayWakeLock();
    if ('speechSynthesis' in global) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
    emitAutoPlayerState();
  }

  function stepAutoPlay(delta) {
    if (!autoPlayerState.active || !autoPlayerState.lines.length) return;
    const next = autoPlayerState.currentIdx + delta;
    if (autoPlayerState.mode === 'playlist' && next >= autoPlayerState.lines.length && autoPlayerState.chapterIdx + 1 < autoPlayerState.chapters.length) {
      disposeContinuousAudio();
      loadChapterIntoAutoPlayer(autoPlayerState.chapterIdx + 1, 0);
    } else if (autoPlayerState.mode === 'playlist' && next < 0 && autoPlayerState.chapterIdx > 0) {
      disposeContinuousAudio();
      loadChapterIntoAutoPlayer(autoPlayerState.chapterIdx - 1, 0);
    } else {
      autoPlayerState.currentIdx = Math.max(0, Math.min(autoPlayerState.lines.length - 1, next));
      // If continuous audio is loaded, seek directly to the target segment's startTime
      if (continuousAudioEl && continuousChapterKey === autoPlayerState.chapterKey) {
        getCachedChapterAudio(autoPlayerState.chapterKey).then((rec) => {
          const seg = rec?.timestamps?.[autoPlayerState.currentIdx];
          if (seg && continuousAudioEl) {
            try { continuousAudioEl.currentTime = Math.max(0, Number(seg.startTime) || 0); } catch (_) {}
          }
        }).catch(() => {});
        emitAutoPlayerState();
        return;
      }
    }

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
    let modeOptionChanged = false;
    if (patch.rate != null) autoPlayerState.rate = Math.max(0.5, Math.min(1.5, Number(patch.rate) || 1.0));
    if (patch.shadowPause != null && Boolean(patch.shadowPause) !== autoPlayerState.shadowPause) {
      autoPlayerState.shadowPause = Boolean(patch.shadowPause);
      modeOptionChanged = true;
    }
    if (patch.repeat2x != null && Boolean(patch.repeat2x) !== autoPlayerState.repeat2x) {
      autoPlayerState.repeat2x = Boolean(patch.repeat2x);
      modeOptionChanged = true;
    }
    if (patch.readVi != null && Boolean(patch.readVi) !== autoPlayerState.readVi) {
      autoPlayerState.readVi = Boolean(patch.readVi);
      modeOptionChanged = true;
    }
    if (segmentAudioEl) {
      try { segmentAudioEl.playbackRate = autoPlayerState.rate; } catch (_) {}
    }
    if (continuousAudioEl) {
      try { continuousAudioEl.playbackRate = autoPlayerState.rate; } catch (_) {}
    }
    if (modeOptionChanged && autoPlayerState.active && !autoPlayerState.paused) {
      disposeContinuousAudio();
      stopChapterSegmentPlayback();
      if ('speechSynthesis' in global) {
        try { global.speechSynthesis.cancel(); } catch (_) {}
      }
      const token = ++autoPlayerState.token;
      runAutoPlayLoop(token);
    }
    emitAutoPlayerState();
  }

  global.NshnPwaCache = {
    CACHE_DB_NAME,
    STORE_CHAPTER_AUDIO,
    STORE_VOCAB_BATCH,
    VALID_AUDIO_LIMITS,
    VOCAB_BATCH_LRU_LIMIT,
    isPureOrDenseChineseNarrative,
    extractChineseOnlyForTts,
    requestPersistentStorage,
    setChapterAudioLimit,
    getChapterAudioLimit,
    selectLruKeysToEvict,
    getStorageStats,
    clearChapterAudioCache,
    clearVocabBatchCache,
    formatBytes,
    ANALYZED_WORDS_LS_KEY,
    CHAPTER_BATCHES_LS_KEY,
    MAX_BATCH_WORDS_PER_CALL,
    VOCAB_BATCH_TIMEOUT_MS,
    loadAnalyzedWordsCache,
    saveAnalyzedWordsCache,
    hydrateAnalyzedWordsFromIdb,
    getAnalyzedWordEntry,
    getAnalyzedWordsCount,
    clearAnalyzedWordsCache,
    makeChapterVocabTrackerKey,
    getChapterVocabProgress,
    setChapterActiveBatchIndex,
    resetChapterVocabProgress,
    clearAllChapterVocabTrackers,
    makeVocabBatchKey,
    segmentHanziRunAccurate,
    extractChapterUniqueWords,
    getCachedVocabBatchEntry,
    putVocabBatchEntries,
    analyzeChapterVocabBatch,
    makeChapterAudioKey,
    extractChapterAudioLines,
    extractChapterDialogueLines,
    computeSentenceTimestamps,
    getCachedChapterAudio,
    hasCachedChapterAudio,
    getCachedChapterAudioKeySet,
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
