/* ============================================================================
 * 人生汉语 — FULL 100% CHINESE & HSK (1–6) ENGINE + WORD CONTEXT DB
 * - Always generates 100% pure Simplified Chinese calibrated to HSK 1..6.
 * - Zero Vietnamese/Chinese code-switching; zero Pinyin requested from AI JSON
 *   (Pinyin is attached automatically offline via built-in HSK 1–6 dict & pinyin-pro).
 * - Per-chapter & opening variant caching by HSK level ("HSK X").
 * - IndexedDB Word Context Cache keyed by `${zh}|${hsk}` for zero-429 repeat lookups.
 * ============================================================================ */
(function (global) {
  'use strict';

  const FULL_CHINESE_DENSITY = 100;
  const DENSITY_LEVELS = [100];
  const HSK_LEVELS = ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'];

  const HSK_SPECS = {
    'HSK 1': {
      level: 'HSK 1',
      tierNum: 1,
      vocabRange: '~150–300 từ nền tảng nhất',
      styleGuide: 'Câu rất ngắn gọn (4–9 chữ Hán), cấu trúc đơn giản SVO, chỉ dùng từ sinh hoạt sơ cấp nhất (你好, 谢谢, 今天, 朋友, 去, 看, 吃, 喝, 喜欢, 可以, 想, 在, 有, 很...). TUYỆT ĐỐI tránh thành ngữ, từ học thuật hoặc câu phức nhiều mệnh đề.'
    },
    'HSK 2': {
      level: 'HSK 2',
      tierNum: 2,
      vocabRange: '~300–600 từ giao tiếp hàng ngày',
      styleGuide: 'Câu giao tiếp tự nhiên đời thường (6–13 chữ Hán), dùng mượt mẫu cơ bản (因为…所以…, 虽然…但是…, 了/着/过, 比, 准备, 希望, 觉得, 已经, 正在, 一起). Tránh từ chuyên ngành và thành ngữ hiếm.'
    },
    'HSK 3': {
      level: 'HSK 3',
      tierNum: 3,
      vocabRange: '~600–1200 từ giao tiếp trung cấp',
      styleGuide: 'Câu linh hoạt có sắc thái cảm xúc và lập luận rõ; dùng tự nhiên 把, 被, 除了…以外, 一边…一边…, 越来越, 终于, 决定, 担心, 解决, bổ ngữ kết quả/xu hướng tự nhiên.'
    },
    'HSK 4': {
      level: 'HSK 4',
      tierNum: 4,
      vocabRange: '~1200–2500 từ công sở, xã hội & tâm lý',
      styleGuide: 'Diễn đạt uyển chuyển giàu chiều sâu tâm lý và công việc; dùng tự nhiên 既然…就…, 无论…都…, 与其…不如…, 居然, 竟然, 冷静, 负责, 沟通, 效率, 压力 và quán dụng ngữ thông dụng.'
    },
    'HSK 5': {
      level: 'HSK 5',
      tierNum: 5,
      vocabRange: '~2500–5000 từ nâng cao & bán văn viết',
      styleGuide: 'Văn phong sâu sắc, lời thoại có ẩn ý và nhịp tiểu thuyết rõ rệt; dùng tự nhiên thành ngữ 4 chữ phổ biến (不动声色, 权衡利弊, 弦外之音, 实事求是...) và từ vựng bán văn viết chuẩn sắc thái.'
    },
    'HSK 6': {
      level: 'HSK 6',
      tierNum: 6,
      vocabRange: '5000+ từ cao cấp & văn phong tiểu thuyết bản xứ',
      styleGuide: 'Văn phong tinh tế, sắc bén như văn học bản xứ; vận dụng điêu luyện thành ngữ, ẩn dụ, cấu trúc văn viết súc tích (已然, 洞察, 症结, 波澜不惊, 顺势而为...) và ngữ khí đa tầng.'
    }
  };

  const DENSITY_SPECS = {
    100: {
      percent: 100,
      label: '100% tiếng Trung',
      isFullChinese: true,
      shortDesc: '100% tiếng Trung giản thể chuẩn (kèm bản dịch tiếng Việt đầy đủ)',
      rule: 'BẮT BUỘC 100% TIẾNG TRUNG GIẢN THỂ CHUẨN cho TOÀN BỘ tiêu đề ("title"), bối cảnh ("sensory"), lời kể ("narrative.text"), lời thoại ("dialogue.zh"), khung câu ("frames[].pattern", "frames[].example") và câu gợi ý ("suggestions[].zh"). TUYỆT ĐỐI KHÔNG trộn từ tiếng Việt vào câu tiếng Trung, và KHÔNG xuất Pinyin hay cú pháp {{...}} trong JSON.'
    }
  };

  function normalizeDensity() {
    return FULL_CHINESE_DENSITY;
  }

  function normalizeHskLevel(val) {
    const raw = String(val || '').trim().toUpperCase();
    const m = raw.match(/([1-6])/);
    if (m) return `HSK ${m[1]}`;
    return 'HSK 2';
  }

  function makeVariantKey(hsk) {
    return `${normalizeHskLevel(hsk)}|100`;
  }

  function getHskSpec(hsk) {
    return HSK_SPECS[normalizeHskLevel(hsk)] || HSK_SPECS['HSK 2'];
  }

  function getDensitySpec() {
    return DENSITY_SPECS[100];
  }

  function cloneJsonSafe(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch {
      return obj;
    }
  }

  function isInnerMonologueBlock(b) {
    if (!b || typeof b !== 'object') return false;
    return /thought|monologue|inner|nội\s*tâm|độc\s*thoại/i.test(String(b.type || ''));
  }

  function snapshotChapterVariant(ch, fallbackHsk) {
    if (!ch || typeof ch !== 'object') return null;
    const hsk = normalizeHskLevel(ch.configMeta?.hsk || fallbackHsk);
    const key = makeVariantKey(hsk);
    const cleanBlocks = Array.isArray(ch.blocks) ? ch.blocks.filter((b) => b && !isInnerMonologueBlock(b)) : [];
    ch.configMeta = { hsk, density: FULL_CHINESE_DENSITY };
    ch.variants = ch.variants && typeof ch.variants === 'object' ? ch.variants : {};
    if (!ch.variants[key]) {
      ch.variants[key] = {
        hsk,
        density: FULL_CHINESE_DENSITY,
        title: ch.title || '',
        sensory: ch.sensory || '',
        sensoryVi: ch.sensoryVi || '',
        causalSummary: ch.causalSummary || '',
        blocks: cloneJsonSafe(cleanBlocks),
        suggestions: cloneJsonSafe(Array.isArray(ch.suggestions) ? ch.suggestions : []),
        adaptedAt: ch.createdAt || Date.now()
      };
    }
    return key;
  }

  function applyVariantToChapter(ch, variant, overrideHsk) {
    if (!ch || !variant) return false;
    const hsk = normalizeHskLevel(overrideHsk || variant.hsk);
    if (variant.title) ch.title = variant.title;
    if (typeof variant.sensory === 'string') ch.sensory = variant.sensory;
    if (typeof variant.sensoryVi === 'string') ch.sensoryVi = variant.sensoryVi;
    ch.innerThought = '';
    if (typeof variant.causalSummary === 'string' && variant.causalSummary) {
      ch.causalSummary = variant.causalSummary;
    }
    if (Array.isArray(variant.blocks) && variant.blocks.length) {
      ch.blocks = cloneJsonSafe(variant.blocks.filter((b) => b && !isInnerMonologueBlock(b)));
    }
    if (Array.isArray(variant.suggestions) && variant.suggestions.length) {
      ch.suggestions = cloneJsonSafe(variant.suggestions);
    }
    ch.configMeta = { hsk, density: FULL_CHINESE_DENSITY };
    ch.variants = ch.variants && typeof ch.variants === 'object' ? ch.variants : {};
    ch.variants[makeVariantKey(hsk)] = {
      hsk,
      density: FULL_CHINESE_DENSITY,
      title: ch.title || '',
      sensory: ch.sensory || '',
      sensoryVi: ch.sensoryVi || '',
      causalSummary: ch.causalSummary || '',
      blocks: cloneJsonSafe(ch.blocks || []),
      suggestions: cloneJsonSafe(ch.suggestions || []),
      adaptedAt: variant.adaptedAt || Date.now()
    };
    return true;
  }

  function findBestOfflineVariant(ch, targetHsk) {
    if (!ch || !ch.variants || typeof ch.variants !== 'object') return null;
    const normHsk = normalizeHskLevel(targetHsk);
    const exactKey = makeVariantKey(normHsk);
    if (ch.variants[exactKey]) return ch.variants[exactKey];
    if (ch.variants[normHsk]) return ch.variants[normHsk];
    return null;
  }

  function chapterMatchesConfig(ch, targetHsk) {
    if (!ch || typeof ch !== 'object') return false;
    const hsk = normalizeHskLevel(targetHsk);
    if (ch.configMeta) {
      return normalizeHskLevel(ch.configMeta.hsk) === hsk;
    }
    return false;
  }

  function pickCleanestSourceVariant(ch) {
    const variants = ch && ch.variants && typeof ch.variants === 'object' ? Object.values(ch.variants) : [];
    if (!variants.length) return ch;
    const fullZh = variants.find((v) => v && Number(v.density) === 100 && Array.isArray(v.blocks) && v.blocks.length);
    return fullZh || variants[0] || ch;
  }

  function buildChapterAdaptPrompt(life, ch, targetHsk) {
    const hskSpec = getHskSpec(targetHsk);
    const anchor = pickCleanestSourceVariant(ch);

    const compactBlocks = (Array.isArray(anchor.blocks) ? anchor.blocks : (ch.blocks || []))
      .filter((b) => b && !isInnerMonologueBlock(b))
      .map((b, idx) => {
        if (b.type === 'dialogue') {
          return {
            index: idx,
            type: 'dialogue',
            speaker: b.speaker || '',
            speakerRole: b.speakerRole || '',
            tone: b.tone || '',
            zh: b.zhRaw || b.zh || '',
            vi: b.vi || ''
          };
        }
        return {
          index: idx,
          type: 'narrative',
          text: b.text || '',
          vi: b.vi || ''
        };
      });

    const compactSugs = (Array.isArray(anchor.suggestions) ? anchor.suggestions : (ch.suggestions || [])).map((s, idx) => ({
      index: idx,
      label: s.label || `Hướng ${idx + 1}`,
      action: s.action || '',
      zh: s.zhRaw || s.zh || '',
      vi: s.vi || ''
    }));

    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
NHIỆM VỤ: Chuyển đổi toàn bộ chương truyện hiện có sang ĐÚNG CẤP ĐỘ ${hskSpec.level} (${hskSpec.vocabRange}) — ${hskSpec.styleGuide}

QUY TẮC BẮT BUỘC:
1. GIỮ NGUYÊN 100% cốt truyện, diễn biến, thứ tự và số lượng block (${compactBlocks.length} blocks), tên nhân vật (speaker, speakerRole, tone) và ý nghĩa từng câu.
2. 100% TIẾNG TRUNG GIẢN THỂ CHUẨN (KHÔNG TRỘN TIẾNG VIỆT):
   - Toàn bộ "title", "sensory", "narrative.text", "dialogue.zh" và "suggestions[].zh" PHẢI viết bằng 100% tiếng Trung giản thể tự nhiên chuẩn ${hskSpec.level}. TUYỆT ĐỐI KHÔNG chêm từ tiếng Việt vào câu tiếng Trung.
3. KHÔNG XUẤT PINYIN & KHÔNG DÙNG CÚ PHÁP {{...}} TRONG JSON (0 tốn token):
   - Viết chữ Hán thuần liền mạch (ví dụ: "窗外的雨刚停，他推开门走进会议室。"). Hệ thống sẽ tự động gắn Pinyin offline từ từ điển HSK 1–6 nội bộ.
4. BẢN DỊCH TIẾNG VIỆT ĐẦY ĐỦ:
   - Điền bản dịch tiếng Việt tự nhiên, sát ngữ cảnh vào "sensoryVi", "narrative.vi", "dialogue.vi" và "suggestions[].vi".
5. Trả về DUY NHẤT 1 đối tượng JSON hợp lệ (không giải thích ngoài JSON):
{
  "title": "Tiêu đề chương 100% tiếng Trung chuẩn ${hskSpec.level}",
  "sensory": "1 câu gợi không khí bằng 100% tiếng Trung chuẩn ${hskSpec.level}",
  "sensoryVi": "Bản dịch tiếng Việt mượt của câu bối cảnh",
  "blocks": [
    { "type": "narrative", "text": "Đoạn dẫn chuyện 100% tiếng Trung giản thể chuẩn ${hskSpec.level}...", "vi": "Bản dịch tiếng Việt mượt của đoạn kể này" },
    { "type": "dialogue", "speaker": "Giữ nguyên", "speakerRole": "Giữ nguyên", "tone": "Giữ nguyên", "zh": "Câu thoại 100% tiếng Trung chuẩn ${hskSpec.level}...", "vi": "Bản dịch tiếng Việt mượt" }
  ],
  "suggestions": [
    { "label": "Giữ nguyên nhãn hướng", "action": "Giữ nguyên hành động", "zh": "Câu gợi ý 100% tiếng Trung chuẩn ${hskSpec.level}...", "vi": "Nghĩa tiếng Việt" }
  ]
}`;

    const usrPrompt = `THÔNG TIN NHÂN VẬT CHÍNH: ${life?.protagonist?.nameVi || ''} (${life?.protagonist?.nameZh || ''})
CHƯƠNG GỐC CẦN CHUYỂN ĐỔI SANG [${hskSpec.level} · 100% TIẾNG TRUNG]:
${JSON.stringify({
  title: anchor.title || ch.title || '',
  sensory: anchor.sensory || ch.sensory || '',
  sensoryVi: anchor.sensoryVi || ch.sensoryVi || '',
  blocks: compactBlocks,
  suggestions: compactSugs
}, null, 2)}`;

    return { sysPrompt, usrPrompt };
  }

  function buildOpeningAdaptPrompt(life, targetHsk) {
    const hskSpec = getHskSpec(targetHsk);
    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
Hãy chuyển đoạn mở màn (opening) sau sang 100% tiếng Trung giản thể chuẩn ${hskSpec.level} (${hskSpec.styleGuide}).
- TUYỆT ĐỐI KHÔNG trộn từ tiếng Việt vào câu tiếng Trung trong "text".
- KHÔNG xuất Pinyin và KHÔNG dùng cú pháp {{...}} trong JSON (app tự gắn Pinyin offline).
- Đặt bản dịch tiếng Việt tự nhiên đầy đủ vào trường "vi".
Trả về DUY NHẤT JSON hợp lệ:
{
  "text": "Đoạn mở màn 100% tiếng Trung giản thể chuẩn ${hskSpec.level}",
  "vi": "Bản dịch tiếng Việt tự nhiên của đoạn mở màn"
}`;
    const usrPrompt = `Nhân vật chính: ${life?.protagonist?.nameVi || ''} (${life?.protagonist?.nameZh || ''})
Đoạn mở màn gốc:
${life?.openingOriginal || life?.opening || ''}`;
    return { sysPrompt, usrPrompt };
  }

  /* ==================== INDEXEDDB WORD CONTEXT CACHE (KEYED BY ZH + HSK) ==================== */
  const WORD_DB_NAME = 'NhanSinhHanNgu_WordContextDB';
  const WORD_STORE_NAME = 'word_contexts';
  let wordDbPromise = null;

  function openWordContextDb() {
    if (wordDbPromise) return wordDbPromise;
    wordDbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(WORD_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WORD_STORE_NAME)) {
          const store = db.createObjectStore(WORD_STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        wordDbPromise = null;
        reject(req.error || new Error('Failed to open WordContextDB'));
      };
    });
    return wordDbPromise;
  }

  function makeWordContextKey(zh, hsk) {
    return `${String(zh || '').trim()}|${normalizeHskLevel(hsk)}`;
  }

  async function getCachedWordContext(zh, hsk) {
    const key = makeWordContextKey(zh, hsk);
    try {
      const db = await openWordContextDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(WORD_STORE_NAME, 'readonly');
        const req = tx.objectStore(WORD_STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function putCachedWordContext(zh, hsk, entry) {
    const cleanZh = String(zh || '').trim();
    const normHsk = normalizeHskLevel(hsk);
    const key = makeWordContextKey(cleanZh, normHsk);
    try {
      const db = await openWordContextDb();
      await new Promise((resolve) => {
        const tx = db.transaction(WORD_STORE_NAME, 'readwrite');
        tx.objectStore(WORD_STORE_NAME).put({
          key,
          zh: cleanZh,
          hsk: normHsk,
          py: entry?.py || '',
          vi: entry?.vi || '',
          radical: entry?.radical || '',
          structure: entry?.structure || '',
          contexts: Array.isArray(entry?.contexts) ? entry.contexts : [],
          updatedAt: Date.now()
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  global.NshnLevelAdapter = {
    DENSITY_LEVELS,
    HSK_LEVELS,
    HSK_SPECS,
    DENSITY_SPECS,
    normalizeDensity,
    normalizeHskLevel,
    makeVariantKey,
    getHskSpec,
    getDensitySpec,
    snapshotChapterVariant,
    applyVariantToChapter,
    findBestOfflineVariant,
    chapterMatchesConfig,
    pickCleanestSourceVariant,
    buildChapterAdaptPrompt,
    buildOpeningAdaptPrompt,
    makeWordContextKey,
    getCachedWordContext,
    putCachedWordContext
  };
})(typeof window !== 'undefined' ? window : globalThis);
