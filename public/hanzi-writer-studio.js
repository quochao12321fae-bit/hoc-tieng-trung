/* ============================================================================
 * 人生汉语 — HANZI WRITING PRACTICE STUDIO (hanzi-writer-studio.js)
 *
 * Features:
 * - Seamless integration with Sổ Tay & Word Inspector (never interrupts reading).
 * - Tian Zi Ge (田字格) SVG writing stage powered by bundled `hanzi-writer`.
 * - Two interactive practice modes:
 *     1) `trace`  — Tô theo nét mờ (outline visible, ideal for learning stroke order)
 *     2) `memory` — Ẩn chữ tự viết theo Pinyin & nghĩa (active recall test)
 * - Full stroke-order animation + step-by-step single-stroke preview + hint + reset.
 * - Radical, stroke count & character structure guide.
 * - Original story context sentence automatically extracted from the chapter where
 *   the learner encountered the word/character.
 * - `touch-action: none` strictly scoped to the writing pad; surrounding text keeps
 *   `user-select: text`.
 * - Persistent mastery progress & offline stroke-data JSON cache in IndexedDB + localStorage.
 * ============================================================================ */
(function initNshnHanziPractice(global) {
  'use strict';

  const WRITING_DB_NAME = 'NhanSinhHanNgu_WritingDB';
  const PROGRESS_STORE = 'writing_progress';
  const STROKE_CACHE_STORE = 'stroke_data_cache';
  const PROGRESS_LS_KEY = 'nshn_hanzi_writing_progress_v1';

  const CDN_SOURCES = [
    (ch) => `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(ch)}.json`,
    (ch) => `https://unpkg.com/hanzi-writer-data@2.0/${encodeURIComponent(ch)}.json`
  ];

  // Curated Vietnamese radical & structure reference for common HSK 1–6 characters
  const CHAR_META_DB = {
    '你': { radical: '亻 (Nhân đứng)', structure: 'Trái – Phải (左右)' },
    '好': { radical: '女 (Nữ)', structure: 'Trái – Phải (左右)' },
    '我': { radical: '戈 (Qua)', structure: 'Độc thể / Hợp thể' },
    '他': { radical: '亻 (Nhân đứng)', structure: 'Trái – Phải (左右)' },
    '她': { radical: '女 (Nữ)', structure: 'Trái – Phải (左右)' },
    '们': { radical: '亻 (Nhân đứng)', structure: 'Trái – Phải (左右)' },
    '的': { radical: '白 (Bạch)', structure: 'Trái – Phải (左右)' },
    '是': { radical: '日 (Nhật)', structure: 'Trên – Dưới (上下)' },
    '不': { radical: '一 (Nhất)', structure: 'Độc thể (独体)' },
    '了': { radical: '乛 (Ất)', structure: 'Độc thể (独体)' },
    '在': { radical: '土 (Thổ)', structure: 'Bán bao quanh (半包围)' },
    '有': { radical: '月 (Nguyệt)', structure: 'Bán bao quanh (半包围)' },
    '人': { radical: '人 (Nhân)', structure: 'Độc thể (独体)' },
    '生': { radical: '生 (Sinh)', structure: 'Độc thể (独体)' },
    '汉': { radical: '氵 (Ba chấm thủy)', structure: 'Trái – Phải (左右)' },
    '语': { radical: '讠 (Ngôn)', structure: 'Trái – Phải (左右)' },
    '学': { radical: '子 (Tử)', structure: 'Trên – Dưới (上下)' },
    '习': { radical: '乙 (Ất)', structure: 'Độc thể (独体)' },
    '中': { radical: '丨 (Cổn)', structure: 'Độc thể (独体)' },
    '国': { radical: '囗 (Vi)', structure: 'Bao quanh toàn phần (全包围)' },
    '今': { radical: '人 (Nhân)', structure: 'Trên – Dưới (上下)' },
    '天': { radical: '大 (Đại)', structure: 'Độc thể (独体)' },
    '明': { radical: '日 (Nhật)', structure: 'Trái – Phải (左右)' },
    '朋': { radical: '月 (Nguyệt)', structure: 'Trái – Phải (左右)' },
    '友': { radical: '又 (Hựu)', structure: 'Bán bao quanh (半包围)' },
    '谢': { radical: '讠 (Ngôn)', structure: 'Trái – Giữa – Phải (左中右)' },
    '请': { radical: '讠 (Ngôn)', structure: 'Trái – Phải (左右)' },
    '说': { radical: '讠 (Ngôn)', structure: 'Trái – Phải (左右)' },
    '话': { radical: '讠 (Ngôn)', structure: 'Trái – Phải (左右)' },
    '看': { radical: '目 (Mục)', structure: 'Bán bao quanh (半包围)' },
    '听': { radical: '口 (Khẩu)', structure: 'Trái – Phải (左右)' },
    '喝': { radical: '口 (Khẩu)', structure: 'Trái – Phải (左右)' },
    '茶': { radical: '艹 (Thảo đầu)', structure: 'Trên – Dưới (上下)' },
    '吃': { radical: '口 (Khẩu)', structure: 'Trái – Phải (左右)' },
    '想': { radical: '心 (Tâm)', structure: 'Trên – Dưới (上下)' },
    '爱': { radical: '爫 (Trảo)', structure: 'Trên – Giữa – Dưới' },
    '心': { radical: '心 (Tâm)', structure: 'Độc thể (独体)' },
    '眼': { radical: '目 (Mục)', structure: 'Trái – Phải (左右)' },
    '睛': { radical: '目 (Mục)', structure: 'Trái – Phải (左右)' },
    '冷': { radical: '冫 (Hai chấm băng)', structure: 'Trái – Phải (左右)' },
    '静': { radical: '青 (Thanh)', structure: 'Trái – Phải (左右)' },
    '方': { radical: '方 (Phương)', structure: 'Độc thể (独体)' },
    '案': { radical: '木 (Mộc)', structure: 'Trên – Dưới (上下)' },
    '会': { radical: '人 (Nhân)', structure: 'Trên – Dưới (上下)' },
    '议': { radical: '讠 (Ngôn)', structure: 'Trái – Phải (左右)' },
    '室': { radical: '宀 (Miên)', structure: 'Trên – Dưới (上下)' },
    '工': { radical: '工 (Công)', structure: 'Độc thể (独体)' },
    '作': { radical: '亻 (Nhân đứng)', structure: 'Trái – Phải (左右)' },
    '公': { radical: '八 (Bát)', structure: 'Trên – Dưới (上下)' },
    '司': { radical: '口 (Khẩu)', structure: 'Bán bao quanh (半包围)' },
    '时': { radical: '日 (Nhật)', structure: 'Trái – Phải (左右)' },
    '间': { radical: '门 (Môn)', structure: 'Bán bao quanh (半包围)' },
    '问': { radical: '门 (Môn)', structure: 'Bán bao quanh (半包围)' },
    '题': { radical: '页 (Hiệt)', structure: 'Bán bao quanh (半包围)' },
    '解': { radical: '角 (Giác)', structure: 'Trái – Phải (左右)' },
    '决': { radical: '冫 (Băng)', structure: 'Trái – Phải (左右)' },
    '准': { radical: '冫 (Băng)', structure: 'Trái – Phải (左右)' },
    '备': { radical: '夂 (Truy)', structure: 'Trên – Dưới (上下)' },
    '开': { radical: '廾 (Củng)', structure: 'Độc thể (独体)' },
    '始': { radical: '女 (Nữ)', structure: 'Trái – Phải (左右)' },
    '合': { radical: '人 (Nhân)', structure: 'Trên – Dưới (上下)' },
    '进': { radical: '辶 (Xước)', structure: 'Bán bao quanh (半包围)' },
    '度': { radical: '广 (Nghiễm)', structure: 'Bán bao quanh (半包围)' },
    '担': { radical: '扌 (Tài gẩy)', structure: 'Trái – Phải (左右)' },
    '努': { radical: '力 (Lực)', structure: 'Trên – Dưới (上下)' },
    '力': { radical: '力 (Lực)', structure: 'Độc thể (独体)' },
    '走': { radical: '走 (Tẩu)', structure: 'Trên – Dưới (上下)' },
    '道': { radical: '辶 (Xước)', structure: 'Bán bao quanh (半包围)' },
    '路': { radical: '足 (Túc)', structure: 'Trái – Phải (左右)' },
    '风': { radical: '风 (Phong)', structure: 'Bán bao quanh (半包围)' },
    '雨': { radical: '雨 (Vũ)', structure: 'Độc thể (独体)' },
    '水': { radical: '水 (Thủy)', structure: 'Độc thể (独体)' },
    '火': { radical: '火 (Hỏa)', structure: 'Độc thể (独体)' },
    '山': { radical: '山 (Sơn)', structure: 'Độc thể (独体)' },
    '林': { radical: '木 (Mộc)', structure: 'Trái – Phải (左右)' },
    '木': { radical: '木 (Mộc)', structure: 'Độc thể (独体)' },
    '门': { radical: '门 (Môn)', structure: 'Độc thể (独体)' },
    '手': { radical: '手 (Thủ)', structure: 'Độc thể (独体)' },
    '家': { radical: '宀 (Miên)', structure: 'Trên – Dưới (上下)' },
    '去': { radical: '土 (Thổ)', structure: 'Trên – Dưới (上下)' },
    '来': { radical: '木 (Mộc)', structure: 'Độc thể (独体)' },
    '回': { radical: '囗 (Vi)', structure: 'Bao quanh toàn phần (全包围)' },
    '笑': { radical: '竹 (Trúc)', structure: 'Trên – Dưới (上下)' },
    '气': { radical: '气 (Khí)', structure: 'Độc thể (独体)' },
    '情': { radical: '忄 (Tâm đứng)', structure: 'Trái – Phải (左右)' },
    '意': { radical: '心 (Tâm)', structure: 'Trên – Dưới (上下)' },
    '思': { radical: '心 (Tâm)', structure: 'Trên – Dưới (上下)' },
    '觉': { radical: '见 (Kiến)', structure: 'Trên – Dưới (上下)' },
    '得': { radical: '彳 (Xích)', structure: 'Trái – Phải (左右)' },
    '经': { radical: '纟 (Mịch)', structure: 'Trái – Phải (左右)' },
    '理': { radical: '王 (Vương)', structure: 'Trái – Phải (左右)' },
    '重': { radical: '里 (Lý)', structure: 'Độc thể (独体)' },
    '要': { radical: '女 (Nữ)', structure: 'Trên – Dưới (上下)' },
    '成': { radical: '戈 (Qua)', structure: 'Bán bao quanh (半包围)' },
    '功': { radical: '力 (Lực)', structure: 'Trái – Phải (左右)' }
  };

  let dbPromise = null;
  let memoryProgress = loadLocalProgress();

  // Active UI session state
  let state = {
    word: '',
    py: '',
    vi: '',
    chars: [],
    activeIndex: 0,
    mode: 'trace', // 'trace' | 'memory'
    contextSentence: null, // { zh, vi, chapterLabel }
    writer: null,
    charData: null,
    strokeIndex: 0,
    totalStrokes: 0,
    mistakes: 0,
    isAnimating: false,
    isQuizActive: false,
    onProgressChange: null,
    onSpeak: null
  };

  /* ==================== PERSISTENCE (INDEXEDDB + LOCALSTORAGE) ==================== */

  function loadLocalProgress() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(PROGRESS_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return {};
  }

  function saveLocalProgress() {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(PROGRESS_LS_KEY, JSON.stringify(memoryProgress));
      }
    } catch (_) {}
  }

  function openWritingDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(WRITING_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
          db.createObjectStore(PROGRESS_STORE, { keyPath: 'char' });
        }
        if (!db.objectStoreNames.contains(STROKE_CACHE_STORE)) {
          db.createObjectStore(STROKE_CACHE_STORE, { keyPath: 'char' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open WritingDB'));
      };
    });
    return dbPromise;
  }

  async function hydrateProgressFromDb() {
    try {
      const db = await openWritingDb();
      const rows = await new Promise((resolve) => {
        const tx = db.transaction(PROGRESS_STORE, 'readonly');
        const req = tx.objectStore(PROGRESS_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
      rows.forEach((r) => {
        if (r && r.char) {
          const prev = memoryProgress[r.char];
          if (!prev || (r.lastPracticedAt || 0) >= (prev.lastPracticedAt || 0)) {
            memoryProgress[r.char] = r;
          }
        }
      });
      saveLocalProgress();
    } catch (_) {
      // localStorage fallback already loaded
    }
  }

  async function persistCharProgress(rec) {
    if (!rec || !rec.char) return;
    memoryProgress[rec.char] = rec;
    saveLocalProgress();
    try {
      const db = await openWritingDb();
      await new Promise((resolve) => {
        const tx = db.transaction(PROGRESS_STORE, 'readwrite');
        tx.objectStore(PROGRESS_STORE).put(rec);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      // localStorage already updated
    }
    if (typeof state.onProgressChange === 'function') {
      try { state.onProgressChange(rec); } catch (_) {}
    }
  }

  async function getCachedStrokeData(ch) {
    try {
      const db = await openWritingDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(STROKE_CACHE_STORE, 'readonly');
        const req = tx.objectStore(STROKE_CACHE_STORE).get(ch);
        req.onsuccess = () => resolve(req.result?.data || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function putCachedStrokeData(ch, data) {
    try {
      const db = await openWritingDb();
      await new Promise((resolve) => {
        const tx = db.transaction(STROKE_CACHE_STORE, 'readwrite');
        tx.objectStore(STROKE_CACHE_STORE).put({ char: ch, data, cachedAt: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {}
  }

  async function loadCharDataWithOfflineCache(ch, onLoad, onError) {
    const cached = await getCachedStrokeData(ch);
    if (cached && Array.isArray(cached.strokes)) {
      onLoad(cached);
      return;
    }
    for (const buildUrl of CDN_SOURCES) {
      try {
        const res = await fetch(buildUrl(ch));
        if (!res.ok) continue;
        const json = await res.json();
        if (json && Array.isArray(json.strokes)) {
          putCachedStrokeData(ch, json).catch(() => {});
          onLoad(json);
          return;
        }
      } catch (_) {
        // try next CDN mirror
      }
    }
    if (typeof onError === 'function') onError(new Error('Không tải được dữ liệu nét chữ cho ký tự này.'));
  }

  /* ==================== HELPERS ==================== */

  function extractUniqueHanzi(text) {
    const matches = String(text || '').match(/[\u4e00-\u9fff]/g) || [];
    const seen = new Set();
    const out = [];
    matches.forEach((ch) => {
      if (!seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
      }
    });
    return out;
  }

  function stripMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .trim();
  }

  function getCharProgress(ch) {
    return memoryProgress[ch] || null;
  }

  function getWordMasteryStats(word) {
    const chars = extractUniqueHanzi(word);
    if (!chars.length) return { total: 0, mastered: 0, practiced: 0 };
    let mastered = 0;
    let practiced = 0;
    chars.forEach((c) => {
      const p = memoryProgress[c];
      if (p) {
        if ((p.attempts || 0) > 0) practiced++;
        if (p.mastered) mastered++;
      }
    });
    return { total: chars.length, mastered, practiced };
  }

  function getCharPinyin(ch) {
    if (global.NshnPinyin && typeof global.NshnPinyin.toPinyin === 'function') {
      return global.NshnPinyin.toPinyin(ch);
    }
    return '';
  }

  function inferStructureAndRadical(ch, charData) {
    const meta = CHAR_META_DB[ch] || null;
    const strokeCount = Array.isArray(charData?.strokes) ? charData.strokes.length : 0;
    const radStrokes = Array.isArray(charData?.radStrokes) ? charData.radStrokes.length : 0;
    let radical = meta ? meta.radical : (radStrokes > 0 ? `Bộ thủ ${radStrokes} nét (tô nổi trên khung nét)` : 'Chữ độc thể / hợp thể');
    let structure = meta ? meta.structure : (strokeCount <= 5 ? 'Độc thể (独体)' : 'Hợp thể chuẩn Hán tự');
    return { radical, structure, strokeCount, radStrokes };
  }

  /**
   * Automatically find the original story sentence where this word/character appeared.
   */
  function findContextSentenceFromLife(life, word, fallbackContext) {
    if (fallbackContext && fallbackContext.zh) return fallbackContext;
    if (!life || !word) return null;
    const cleanWord = stripMarkup(word);
    const firstChar = extractUniqueHanzi(cleanWord)[0] || '';
    if (!cleanWord && !firstChar) return null;

    const chapters = Array.isArray(life.chapters) ? life.chapters : [];
    // Search newest chapters first so learner recalls recent story moments
    for (let cIdx = chapters.length - 1; cIdx >= 0; cIdx--) {
      const ch = chapters[cIdx];
      const chLabel = `Chương ${ch.number || (cIdx + 1)}${ch.title ? ` · ${stripMarkup(ch.title)}` : ''}`;
      const blocks = Array.isArray(ch.blocks) ? ch.blocks : [];

      // Pass 1: Dialogue blocks (cleanest complete Chinese sentence + Vietnamese translation!)
      for (const b of blocks) {
        if (b.type === 'dialogue') {
          const rawZh = stripMarkup(b.zhRaw || b.zh || '');
          if (rawZh && (rawZh.includes(cleanWord) || (firstChar && rawZh.includes(firstChar)))) {
            return {
              zh: rawZh,
              vi: b.vi || '',
              speaker: b.speaker || '',
              chapterLabel: chLabel
            };
          }
        }
      }

      // Pass 2: Narrative blocks containing the exact word
      for (const b of blocks) {
        if (b.type !== 'dialogue' && b.text) {
          const rawText = stripMarkup(b.text);
          if (rawText.includes(cleanWord)) {
            const sentences = rawText.split(/(?<=[。！？.!?])\s*/).filter(Boolean);
            const match = sentences.find((s) => s.includes(cleanWord)) || rawText.slice(0, 140);
            return {
              zh: match,
              vi: b.vi || '',
              speaker: '',
              chapterLabel: chLabel
            };
          }
        }
      }
    }

    // Pass 3: Saved frames or opening
    if (Array.isArray(life.frames)) {
      for (const f of life.frames) {
        const ex = stripMarkup(f.example || f.pattern || '');
        if (ex && (ex.includes(cleanWord) || (firstChar && ex.includes(firstChar)))) {
          return { zh: ex, vi: f.vi || '', speaker: '', chapterLabel: 'Khung câu thực chiến' };
        }
      }
    }
    return null;
  }

  /* ==================== THEME-AWARE STAGE COLORS ==================== */

  function getStageColors() {
    const cs = global.getComputedStyle ? global.getComputedStyle(document.documentElement) : null;
    const isDark = document.documentElement.classList.contains('dark') ||
      ['mac-ngoc', 'da-den'].includes(document.documentElement.getAttribute('data-theme') || '');
    const accent = (cs && cs.getPropertyValue('--accent').trim()) || '#b33f2e';
    const zhColor = (cs && cs.getPropertyValue('--zh-color').trim()) || (isDark ? '#f1ede6' : '#1f1a17');
    return {
      strokeColor: zhColor,
      radicalColor: accent,
      outlineColor: isDark ? 'rgba(255,255,255,0.20)' : 'rgba(42,36,32,0.18)',
      drawingColor: accent,
      highlightColor: '#d97706',
      gridStroke: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(179,63,46,0.22)'
    };
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ==================== WRITER LIFECYCLE & QUIZ ==================== */

  function getActiveChar() {
    return state.chars[state.activeIndex] || '';
  }

  function updateFeedbackUi(msg, tone = 'neutral') {
    const el = document.getElementById('hw-feedback');
    if (!el) return;
    const colorClass = tone === 'ok'
      ? 'text-emerald-600 font-semibold'
      : (tone === 'warn' ? 'text-amber-600 font-medium' : 'opacity-80');
    el.className = `text-xs leading-snug ${colorClass}`;
    el.textContent = msg;

    const strokeCounter = document.getElementById('hw-stroke-counter');
    if (strokeCounter) {
      strokeCounter.textContent = state.totalStrokes > 0
        ? `Nét ${Math.min(state.strokeIndex, state.totalStrokes)}/${state.totalStrokes} · Sai: ${state.mistakes}`
        : 'Đang nạp nét...';
    }
  }

  function renderCharTabs() {
    const host = document.getElementById('hw-char-tabs');
    if (!host) return;
    host.innerHTML = state.chars.map((ch, idx) => {
      const active = idx === state.activeIndex;
      const prog = getCharProgress(ch);
      const doneMark = prog?.mastered
        ? `<svg class="icon-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`
        : '';
      return `<button type="button" onclick="window.NshnHanziPractice.selectChar(${idx})" class="${active ? 'btn-primary' : 'btn-outline'} px-3 py-1.5 rounded-xl text-base zh-font font-bold inline-flex items-center gap-1 shrink-0 transition" aria-pressed="${active}">
        <span>${escHtml(ch)}</span>${doneMark}
      </button>`;
    }).join('');
  }

  function renderModeButtons() {
    const btnTrace = document.getElementById('hw-mode-trace');
    const btnMem = document.getElementById('hw-mode-memory');
    if (btnTrace) {
      btnTrace.className = state.mode === 'trace'
        ? 'btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold flex-1 whitespace-nowrap'
        : 'btn-outline px-3 py-1.5 rounded-lg text-xs font-medium flex-1 whitespace-nowrap';
    }
    if (btnMem) {
      btnMem.className = state.mode === 'memory'
        ? 'btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold flex-1 whitespace-nowrap'
        : 'btn-outline px-3 py-1.5 rounded-lg text-xs font-medium flex-1 whitespace-nowrap';
    }
  }

  function renderCharInfoPanel() {
    const ch = getActiveChar();
    const info = inferStructureAndRadical(ch, state.charData);
    const prog = getCharProgress(ch);
    const chPy = getCharPinyin(ch) || state.py || '';

    const titleEl = document.getElementById('hw-active-char-meta');
    if (titleEl) {
      const charDisplay = state.mode === 'memory' && state.isQuizActive ? '?' : ch;
      titleEl.innerHTML = `
        <span class="zh-font text-2xl font-bold" style="color:var(--zh-color);">${escHtml(charDisplay)}</span>
        <span class="text-sm font-semibold" style="color:var(--accent);">${escHtml(chPy)}</span>
        <span class="text-xs opacity-70">· ${escHtml(state.vi || 'Từ đã lưu')}</span>`;
    }

    const radEl = document.getElementById('hw-radical-info');
    if (radEl) {
      const masteryText = prog
        ? (prog.mastered
            ? `Đã thuộc nét (${prog.attempts} lượt · chính xác ${prog.bestAccuracy || 100}%)`
            : `Đã luyện ${prog.attempts} lượt`)
        : 'Chưa luyện nét';
      radEl.innerHTML = `
        <span><b>Bộ thủ:</b> ${escHtml(info.radical)}</span>
        <span aria-hidden="true">·</span>
        <span><b>Cấu trúc:</b> ${escHtml(info.structure)}</span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums"><b>Số nét:</b> ${info.strokeCount || '…'}</span>
        <span aria-hidden="true">·</span>
        <span>${escHtml(masteryText)}</span>`;
    }

    const ctxBox = document.getElementById('hw-context-box');
    if (ctxBox) {
      if (state.contextSentence && state.contextSentence.zh) {
        const c = state.contextSentence;
        const safeZh = c.zh.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        ctxBox.classList.remove('hidden');
        ctxBox.innerHTML = `
          <div class="flex items-center justify-between gap-2 text-[11px] opacity-75">
            <span class="font-semibold truncate">${escHtml(c.chapterLabel || 'Ngữ cảnh từ truyện')}</span>
            <button type="button" onclick="window.NshnHanziPractice.speakText('${escHtml(safeZh)}')" class="btn-outline px-2 py-0.5 rounded-lg text-[11px] font-semibold shrink-0">Nghe câu gốc</button>
          </div>
          <div class="zh-font text-sm leading-relaxed break-words selectable-text" style="color:var(--zh-color);">${escHtml(c.zh)}</div>
          ${c.vi ? `<div class="text-xs opacity-75 break-words selectable-text">${escHtml(c.vi)}</div>` : ''}`;
      } else {
        ctxBox.classList.add('hidden');
        ctxBox.innerHTML = '';
      }
    }
  }

  function buildTianZiGeSvg(container, size, gridStroke) {
    container.innerHTML = `
      <svg id="hw-tianzige-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="block w-full h-full">
        <rect x="1" y="1" width="${size - 2}" height="${size - 2}" rx="12" fill="none" stroke="${gridStroke}" stroke-width="1.5" />
        <line x1="0" y1="0" x2="${size}" y2="${size}" stroke="${gridStroke}" stroke-dasharray="4 4" stroke-width="1" />
        <line x1="${size}" y1="0" x2="0" y2="${size}" stroke="${gridStroke}" stroke-dasharray="4 4" stroke-width="1" />
        <line x1="${size / 2}" y1="0" x2="${size / 2}" y2="${size}" stroke="${gridStroke}" stroke-dasharray="5 3" stroke-width="1.2" />
        <line x1="0" y1="${size / 2}" x2="${size}" y2="${size / 2}" stroke="${gridStroke}" stroke-dasharray="5 3" stroke-width="1.2" />
      </svg>`;
    return container.querySelector('#hw-tianzige-svg');
  }

  function startQuizOnWriter() {
    if (!state.writer) return;
    state.strokeIndex = 0;
    state.mistakes = 0;
    state.isAnimating = false;
    state.isQuizActive = true;

    const isMemory = state.mode === 'memory';
    if (isMemory) {
      state.writer.hideOutline();
      state.writer.hideCharacter();
    } else {
      state.writer.showOutline();
      state.writer.hideCharacter();
    }
    renderCharInfoPanel();
    updateFeedbackUi(
      isMemory
        ? 'Chế độ Ẩn chữ: hãy nhớ mặt chữ theo Pinyin & nghĩa rồi viết vào ô 田字格.'
        : 'Chế độ Tô nét mờ: viết theo thứ tự từng nét trong ô 田字格.',
      'neutral'
    );

    state.writer.quiz({
      showHintAfterMisses: isMemory ? 3 : 2,
      highlightOnComplete: true,
      leniency: 1.18,
      onMistake: (strokeData) => {
        state.mistakes = strokeData.totalMistakes || (state.mistakes + 1);
        updateFeedbackUi(`Nét ${(strokeData.strokeNum || 0) + 1} chưa đúng hướng/thứ tự — thử lại nhé!`, 'warn');
      },
      onCorrectStroke: (strokeData) => {
        state.strokeIndex = (strokeData.strokeNum || 0) + 1;
        state.mistakes = strokeData.totalMistakes || state.mistakes;
        const left = strokeData.strokesRemaining || 0;
        updateFeedbackUi(
          left > 0
            ? `Chuẩn nét ${state.strokeIndex}/${state.totalStrokes}! Còn ${left} nét nữa.`
            : `Xuất sắc! Hoàn tất nét cuối cùng!`,
          'ok'
        );
      },
      onComplete: (summaryData) => {
        state.isQuizActive = false;
        state.strokeIndex = state.totalStrokes;
        const totalMistakes = summaryData?.totalMistakes ?? state.mistakes;
        const accuracy = state.totalStrokes > 0
          ? Math.max(0, Math.round(((state.totalStrokes - Math.min(totalMistakes, state.totalStrokes)) / state.totalStrokes) * 100))
          : 100;

        const ch = getActiveChar();
        const prev = getCharProgress(ch) || {
          char: ch,
          attempts: 0,
          perfectCount: 0,
          totalMistakes: 0,
          bestAccuracy: 0,
          modesCompleted: { trace: false, memory: false },
          mastered: false
        };
        const nextModes = {
          trace: !!(prev.modesCompleted?.trace || state.mode === 'trace'),
          memory: !!(prev.modesCompleted?.memory || state.mode === 'memory')
        };
        const nextRec = {
          char: ch,
          attempts: (prev.attempts || 0) + 1,
          perfectCount: (prev.perfectCount || 0) + (totalMistakes === 0 ? 1 : 0),
          totalMistakes: (prev.totalMistakes || 0) + totalMistakes,
          bestAccuracy: Math.max(prev.bestAccuracy || 0, accuracy),
          modesCompleted: nextModes,
          mastered: Boolean(prev.mastered || (accuracy >= 80 && (nextModes.memory || (prev.attempts || 0) + 1 >= 2))),
          lastPracticedAt: Date.now()
        };
        persistCharProgress(nextRec);
        renderCharTabs();
        renderCharInfoPanel();

        const hasNext = state.activeIndex + 1 < state.chars.length;
        try { global.NshnAudioEngine?.playUiSound?.('chime'); } catch (_) {}
        updateFeedbackUi(
          `Hoàn thành chữ "${ch}" (chính xác ${accuracy}%, sai ${totalMistakes} lần)!${hasNext ? ' Chạm chữ kế tiếp ở trên hoặc viết lại.' : ' Đã lưu tiến độ thuộc nét.'}`,
          'ok'
        );
      }
    });
  }

  function mountWriterForActiveChar() {
    const ch = getActiveChar();
    const stage = document.getElementById('hw-stage-pad');
    if (!stage || !ch) return;

    if (state.writer) {
      try { state.writer.cancelQuiz(); } catch (_) {}
      state.writer = null;
    }
    state.charData = null;
    state.totalStrokes = 0;
    state.strokeIndex = 0;
    state.mistakes = 0;
    state.isQuizActive = false;

    const HW = global.HanziWriter;
    if (!HW || typeof HW.create !== 'function') {
      stage.innerHTML = `<div class="p-6 text-center text-xs opacity-75">Đang khởi tạo bộ nét HanziWriter...</div>`;
      return;
    }

    const size = Math.min(268, Math.max(210, Math.floor((global.innerWidth || 390) - 92)));
    stage.style.width = `${size}px`;
    stage.style.height = `${size}px`;
    const colors = getStageColors();
    const svgTarget = buildTianZiGeSvg(stage, size, colors.gridStroke);

    updateFeedbackUi(`Đang tải dữ liệu bút thuận cho chữ "${ch}"...`, 'neutral');
    renderCharTabs();
    renderModeButtons();
    renderCharInfoPanel();

    state.writer = HW.create(svgTarget, ch, {
      width: size,
      height: size,
      padding: 14,
      showOutline: state.mode === 'trace',
      showCharacter: false,
      strokeColor: colors.strokeColor,
      radicalColor: colors.radicalColor,
      outlineColor: colors.outlineColor,
      drawingColor: colors.drawingColor,
      highlightColor: colors.highlightColor,
      drawingWidth: 18,
      strokeAnimationSpeed: 1.05,
      delayBetweenStrokes: 260,
      charDataLoader: (character, onLoad, onError) => {
        loadCharDataWithOfflineCache(
          character,
          (data) => {
            state.charData = data;
            state.totalStrokes = Array.isArray(data?.strokes) ? data.strokes.length : 0;
            onLoad(data);
            renderCharInfoPanel();
            startQuizOnWriter();
          },
          (err) => {
            updateFeedbackUi(`Chưa tải được dữ liệu bút thuận cho "${character}" (kiểm tra kết nối mạng lần đầu).`, 'warn');
            if (typeof onError === 'function') onError(err);
          }
        );
      }
    });
  }

  /* ==================== PUBLIC CONTROLS ==================== */

  function open(opts = {}) {
    const cleanWord = stripMarkup(opts.word || '');
    const chars = extractUniqueHanzi(cleanWord);
    if (!chars.length) return false;

    state.word = cleanWord;
    state.py = opts.py || getCharPinyin(cleanWord) || '';
    state.vi = stripMarkup(opts.vi || '');
    state.chars = chars;
    state.activeIndex = 0;
    state.mode = opts.mode === 'memory' ? 'memory' : 'trace';
    state.contextSentence = findContextSentenceFromLife(opts.life, cleanWord, opts.contextSentence || null);
    if (typeof opts.onProgressChange === 'function') state.onProgressChange = opts.onProgressChange;
    if (typeof opts.onSpeak === 'function') state.onSpeak = opts.onSpeak;

    const modal = document.getElementById('modal-hanzi-write');
    if (modal) {
      modal.classList.remove('hidden');
    }
    const wordHeader = document.getElementById('hw-word-header');
    if (wordHeader) {
      wordHeader.textContent = `${cleanWord}${state.py ? ` · ${state.py}` : ''}`;
    }

    mountWriterForActiveChar();
    return true;
  }

  function close() {
    if (state.writer) {
      try { state.writer.cancelQuiz(); } catch (_) {}
      state.writer = null;
    }
    state.isQuizActive = false;
    state.isAnimating = false;
    const modal = document.getElementById('modal-hanzi-write');
    if (modal) modal.classList.add('hidden');
  }

  function selectChar(idx) {
    if (idx < 0 || idx >= state.chars.length) return;
    state.activeIndex = idx;
    mountWriterForActiveChar();
  }

  function setMode(mode) {
    state.mode = mode === 'memory' ? 'memory' : 'trace';
    renderModeButtons();
    if (state.writer) {
      try { state.writer.cancelQuiz(); } catch (_) {}
      startQuizOnWriter();
    } else {
      mountWriterForActiveChar();
    }
  }

  function animateFull() {
    if (!state.writer) return;
    try { state.writer.cancelQuiz(); } catch (_) {}
    state.isQuizActive = false;
    state.isAnimating = true;
    state.writer.showOutline();
    updateFeedbackUi(`Đang phát mẫu thứ tự ${state.totalStrokes} nét cho chữ "${getActiveChar()}"...`, 'neutral');
    state.writer.animateCharacter({
      onComplete: () => {
        state.isAnimating = false;
        setTimeout(() => {
          if (!state.isAnimating && state.writer) startQuizOnWriter();
        }, 450);
      }
    });
  }

  function animateNextStroke() {
    if (!state.writer || !state.totalStrokes) return;
    const targetStroke = Math.min(state.strokeIndex, state.totalStrokes - 1);
    updateFeedbackUi(`Minh họa nét ${targetStroke + 1}/${state.totalStrokes}...`, 'neutral');
    if (typeof state.writer.highlightStroke === 'function') {
      state.writer.highlightStroke(targetStroke);
    } else if (typeof state.writer.animateStroke === 'function') {
      state.writer.animateStroke(targetStroke);
    }
  }

  function resetCurrent() {
    if (!state.writer) {
      mountWriterForActiveChar();
      return;
    }
    try { state.writer.cancelQuiz(); } catch (_) {}
    startQuizOnWriter();
  }

  function speakActiveChar() {
    const ch = getActiveChar() || state.word;
    if (ch && typeof state.onSpeak === 'function') {
      state.onSpeak(ch);
    }
  }

  function speakText(text) {
    if (text && typeof state.onSpeak === 'function') {
      state.onSpeak(text);
    }
  }

  function exportProgress() {
    try {
      return JSON.parse(JSON.stringify(memoryProgress || {}));
    } catch (_) {
      return {};
    }
  }

  function importProgress(progressObj) {
    if (!progressObj || typeof progressObj !== 'object') return false;
    let changed = false;
    Object.entries(progressObj).forEach(([ch, rec]) => {
      if (!ch || !rec || typeof rec !== 'object') return;
      const cur = memoryProgress[ch];
      if (!cur || (rec.lastPracticedAt || 0) >= (cur.lastPracticedAt || 0)) {
        const cleanRec = {
          char: ch,
          attempts: Number(rec.attempts) || 0,
          completions: Number(rec.completions) || 0,
          memoryCompletions: Number(rec.memoryCompletions) || 0,
          mistakes: Number(rec.mistakes) || 0,
          mastered: Boolean(rec.mastered),
          lastPracticedAt: Number(rec.lastPracticedAt) || Date.now()
        };
        memoryProgress[ch] = cleanRec;
        persistCharProgress(cleanRec).catch(() => {});
        changed = true;
      }
    });
    if (changed) saveLocalProgress();
    return changed;
  }

  // Hydrate persisted IndexedDB progress silently on boot
  hydrateProgressFromDb();

  global.NshnHanziPractice = {
    WRITING_DB_NAME,
    PROGRESS_STORE,
    STROKE_CACHE_STORE,
    open,
    close,
    selectChar,
    setMode,
    animateFull,
    animateNextStroke,
    resetCurrent,
    speakActiveChar,
    speakText,
    extractUniqueHanzi,
    getCharProgress,
    getWordMasteryStats,
    findContextSentenceFromLife,
    hydrateProgressFromDb,
    exportProgress,
    importProgress
  };
})(typeof window !== 'undefined' ? window : globalThis);
