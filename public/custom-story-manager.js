/**
 * Nhan Sinh Han Ngu (人生汉语) — Split JSON Backup Validator & "Nhân Sinh Tự Chọn" Custom Story Manager
 *
 * Strictly separates TWO independent JSON flows:
 * 1. Full App Backup Restore (phone transfer): validates complete app backups,
 *    rejects single-story / single-chapter files with clear guidance.
 * 2. "Nhân Sinh Tự Chọn" (Custom Story Importer & AI Exporter): sanitizes noisy JSON/text
 *    from ChatGPT / external AIs, normalizes field aliases, creates or appends to an isolated
 *    `custom_life_*` story WITHOUT touching built-in lives, Sổ Tay, Điểm yếu, Tiến độ viết, or API Keys.
 */
(function initNshnCustomStoryManager(global) {
  'use strict';

  function stripBomAndFences(rawText) {
    let s = String(rawText == null ? '' : rawText).replace(/^\uFEFF/, '').trim();
    if (!s) return '';
    const fenced = s.match(/```(?:json|JSON|javascript|js|txt)?\s*([\s\S]*?)```/);
    if (fenced && fenced[1]) {
      s = fenced[1].trim();
    }
    return s;
  }

  function extractBalancedJsonSubstring(text) {
    const s = String(text || '');
    const firstObj = s.indexOf('{');
    const firstArr = s.indexOf('[');
    let start = -1;
    let openCh = '{';
    let closeCh = '}';
    if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
      start = firstObj;
      openCh = '{';
      closeCh = '}';
    } else if (firstArr >= 0) {
      start = firstArr;
      openCh = '[';
      closeCh = ']';
    }
    if (start < 0) return '';

    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === openCh) {
        depth++;
      } else if (ch === closeCh) {
        depth--;
        if (depth === 0) {
          return s.slice(start, i + 1);
        }
      }
    }
    return s.slice(start);
  }

  function removeTrailingCommasOutsideStrings(jsonStr) {
    let out = '';
    let inString = false;
    let escaped = false;
    const len = jsonStr.length;
    for (let i = 0; i < len; i++) {
      const ch = jsonStr[i];
      if (inString) {
        out += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
        out += ch;
        continue;
      }
      if (ch === ',') {
        let j = i + 1;
        while (j < len && /\s/.test(jsonStr[j])) j++;
        if (j < len && (jsonStr[j] === '}' || jsonStr[j] === ']')) {
          continue; // skip trailing comma
        }
      }
      out += ch;
    }
    return out;
  }

  /**
   * Robust JSON sanitizer: removes markdown fences, extracts balanced JSON from surrounding prose,
   * strips trailing commas, and parses cleanly.
   */
  function sanitizeAndNormalizeJson(rawText) {
    const cleaned = stripBomAndFences(rawText);
    if (!cleaned) {
      throw new Error('Nội dung JSON đang trống. Vui lòng dán JSON hoặc chọn tệp .json hợp lệ.');
    }

    const candidates = [];
    candidates.push(cleaned);
    const extracted = extractBalancedJsonSubstring(cleaned);
    if (extracted && extracted !== cleaned) {
      candidates.push(extracted);
    }

    let lastErr = null;
    for (const cand of candidates) {
      try {
        return JSON.parse(cand);
      } catch (e1) {
        lastErr = e1;
        try {
          const noTrailing = removeTrailingCommasOutsideStrings(cand);
          return JSON.parse(noTrailing);
        } catch (e2) {
          lastErr = e2;
        }
      }
    }

    throw new Error(`JSON không hợp lệ (${lastErr?.message || 'lỗi cú pháp'}). Dữ liệu hiện tại được giữ nguyên an toàn.`);
  }

  function stripMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pickFirstStr(obj, keys, fallback = '') {
    if (!obj || typeof obj !== 'object') return fallback;
    for (const k of keys) {
      if (obj[k] != null && String(obj[k]).trim() !== '') {
        return String(obj[k]).trim();
      }
    }
    return fallback;
  }

  /* ==================== FLOW 1: FULL APP BACKUP VALIDATOR ==================== */

  function validateFullBackupPayload(rawText) {
    const data = sanitizeAndNormalizeJson(rawText);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Tệp này không phải bản sao lưu toàn app (cần đối tượng JSON chứa dữ liệu ứng dụng).');
    }

    const looksLikeSingleStory = (
      !Array.isArray(data.lives) &&
      (
        Array.isArray(data.blocks) ||
        Array.isArray(data.dialogues) ||
        Array.isArray(data.lines) ||
        Array.isArray(data.chapters) ||
        data.customStorySchema ||
        data.storyType === 'custom_story'
      )
    );
    if (looksLikeSingleStory) {
      throw new Error(
        'Đây là tệp truyện / chương lẻ, không phải bản sao lưu toàn app. Hãy mở mục "Nhân Sinh Tự Chọn" ở màn hình chính để nạp truyện này mà không ghi đè dữ liệu khác.'
      );
    }

    const hasAppKeys = (
      Array.isArray(data.lives) ||
      Array.isArray(data.vocab) ||
      Array.isArray(data.sharedVocab) ||
      (data.hskCourse && typeof data.hskCourse === 'object') ||
      (data.settings && typeof data.settings === 'object') ||
      (data.writingProgress && typeof data.writingProgress === 'object') ||
      (data.assistant && typeof data.assistant === 'object')
    );

    if (!hasAppKeys) {
      throw new Error(
        'JSON không khớp cấu trúc bản sao lưu toàn ứng dụng 人生汉语 (thiếu lives / vocab / hskCourse / settings). Dữ liệu hiện tại được giữ nguyên.'
      );
    }

    const lives = Array.isArray(data.lives) ? data.lives : [];
    const vocab = Array.isArray(data.vocab) ? data.vocab : [];
    const sharedVocabCount = Array.isArray(data.sharedVocab) ? data.sharedVocab.length : 0;
    const lifeVocabCount = lives.reduce((s, l) => s + (Array.isArray(l?.vocab) ? l.vocab.length : 0), 0);
    const hskCompletedCount = data.hskCourse?.progressMap && typeof data.hskCourse.progressMap === 'object'
      ? Object.values(data.hskCourse.progressMap).filter((p) => p && p.completed).length
      : 0;
    const hskGeneratedCount = data.hskCourse?.generatedLessons && typeof data.hskCourse.generatedLessons === 'object'
      ? Object.keys(data.hskCourse.generatedLessons).length
      : 0;
    const writingCount = data.writingProgress && typeof data.writingProgress === 'object'
      ? Object.keys(data.writingProgress).length
      : 0;
    const weaknessCount = Array.isArray(data.pronunciationWeaknesses) ? data.pronunciationWeaknesses.length : 0;
    const sessionsCount = Array.isArray(data.assistant?.sessions) ? data.assistant.sessions.length : 0;
    const geminiKeyCount = Array.isArray(data.api?.geminiKeys) ? data.api.geminiKeys.length : 0;
    const customKeyCount = Array.isArray(data.apiConfig?.providers?.custom?.keys)
      ? data.apiConfig.providers.custom.keys.length
      : 0;

    return {
      ok: true,
      data,
      summary: {
        livesCount: lives.length,
        chaptersCount: lives.reduce((s, l) => s + (Array.isArray(l?.chapters) ? l.chapters.length : 0), 0),
        vocabCount: vocab.length + lifeVocabCount + sharedVocabCount,
        hskCompletedCount,
        hskGeneratedCount,
        writingCount,
        weaknessCount,
        sessionsCount,
        apiKeysCount: geminiKeyCount + customKeyCount
      }
    };
  }

  /* ==================== FLOW 2: CUSTOM STORY NORMALIZER & ISOLATED IMPORTER ==================== */

  function normalizeBlockItem(raw) {
    if (typeof raw === 'string') {
      const t = raw.trim();
      if (!t) return null;
      return { type: 'narrative', text: t };
    }
    if (!raw || typeof raw !== 'object') return null;

    const rawType = String(raw.type || raw.kind || '').toLowerCase();
    const speaker = pickFirstStr(raw, ['speaker', 'role', 'character', 'name', 'actor'], '');
    const zh = pickFirstStr(raw, ['zh', 'hanzi', 'chinese', 'sentence', 'zhRaw', 'line'], '');
    const pinyin = pickFirstStr(raw, ['pinyin', 'py', 'pin_yin'], '');
    const vi = pickFirstStr(raw, ['vi', 'meaning', 'vn', 'vietnamese', 'translation'], '');
    const textVal = pickFirstStr(raw, ['text', 'content', 'paragraph', 'narration', 'body'], '');

    const isDialogue = (
      rawType === 'dialogue' ||
      rawType === 'speech' ||
      rawType === 'line' ||
      (!rawType && Boolean(speaker || (zh && (pinyin || vi))))
    );

    if (isDialogue) {
      const zhFinal = zh || textVal;
      if (!zhFinal && !vi) return null;
      return {
        type: 'dialogue',
        speaker: speaker || 'Nhân vật',
        speakerRole: pickFirstStr(raw, ['speakerRole', 'characterRole', 'persona', 'gender'], ''),
        tone: pickFirstStr(raw, ['tone', 'emotion', 'mood'], ''),
        zh: zhFinal,
        zhRaw: stripMarkup(zhFinal),
        pinyin: pinyin || '',
        vi: vi || ''
      };
    }

    const narText = textVal || zh || vi;
    if (!narText) return null;
    return {
      type: 'narrative',
      text: narText
    };
  }

  function normalizeSuggestionItem(raw, idx = 0) {
    if (typeof raw === 'string') {
      const s = raw.trim();
      if (!s) return null;
      const hasHanzi = /[\u4e00-\u9fff]/.test(s);
      return {
        label: `Phương án ${idx + 1}`,
        zh: hasHanzi ? s : '',
        pinyin: '',
        vi: hasHanzi ? s : s,
        action: s
      };
    }
    if (!raw || typeof raw !== 'object') return null;
    const zh = pickFirstStr(raw, ['zh', 'hanzi', 'chinese', 'text', 'reply'], '');
    const pinyin = pickFirstStr(raw, ['pinyin', 'py', 'pin_yin'], '');
    const vi = pickFirstStr(raw, ['vi', 'meaning', 'vn', 'vietnamese', 'translation', 'action', 'label'], '');
    const label = pickFirstStr(raw, ['label', 'tag', 'title', 'style'], `Lựa chọn ${idx + 1}`);
    if (!zh && !vi) return null;
    return {
      label,
      zh,
      pinyin,
      vi: vi || stripMarkup(zh),
      action: pickFirstStr(raw, ['action', 'intent'], vi || stripMarkup(zh))
    };
  }

  function normalizeChapterItem(rawCh, chapterNumber = 1) {
    if (!rawCh || typeof rawCh !== 'object') return null;

    const rawBlocks = (
      (Array.isArray(rawCh.blocks) && rawCh.blocks) ||
      (Array.isArray(rawCh.dialogues) && rawCh.dialogues) ||
      (Array.isArray(rawCh.lines) && rawCh.lines) ||
      (Array.isArray(rawCh.content) && rawCh.content) ||
      (Array.isArray(rawCh.paragraphs) && rawCh.paragraphs) ||
      []
    );

    const blocks = rawBlocks.map(normalizeBlockItem).filter(Boolean);

    // If top-level has narrative/opening text plus dialogues separately, prepend narrative cleanly
    const extraIntro = pickFirstStr(rawCh, ['narrative', 'intro', 'scene'], '');
    if (extraIntro && !blocks.some((b) => b.type === 'narrative' && b.text === extraIntro)) {
      blocks.unshift({ type: 'narrative', text: extraIntro });
    }

    if (!blocks.length) return null;

    const rawSuggestions = (
      (Array.isArray(rawCh.suggestions) && rawCh.suggestions) ||
      (Array.isArray(rawCh.choices) && rawCh.choices) ||
      (Array.isArray(rawCh.branches) && rawCh.branches) ||
      (Array.isArray(rawCh.options) && rawCh.options) ||
      (Array.isArray(rawCh.nextActions) && rawCh.nextActions) ||
      []
    );

    const suggestions = rawSuggestions
      .map((s, i) => normalizeSuggestionItem(s, i))
      .filter(Boolean)
      .slice(0, 4);

    const defaultSuggestions = suggestions.length ? suggestions : [
      {
        label: 'Hỏi thăm thêm',
        zh: '{{请问|qǐngwèn|xin hỏi}}，{{接下来|jiēxiàlái|tiếp theo}}我们怎么{{安排|ānpái|sắp xếp}}？',
        pinyin: 'Qǐngwèn, jiēxiàlái wǒmen zěnme ānpái?',
        vi: 'Xin hỏi, bước tiếp theo chúng ta sắp xếp thế nào?',
        action: 'Chủ động hỏi kế hoạch tiếp theo'
      },
      {
        label: 'Quan sát thận trọng',
        zh: '{{先|xiān|trước hết}}{{看看|kànkan|xem thử}}{{情况|qíngkuàng|tình hình}}再说。',
        pinyin: 'Xiān kànkan qíngkuàng zàishuō.',
        vi: 'Trước hết cứ quan sát tình hình rồi tính sau.',
        action: 'Giữ khoảng cách và quan sát'
      }
    ];

    const firstDialogue = blocks.find((b) => b.type === 'dialogue');
    const summaryText = pickFirstStr(rawCh, ['summary', 'recap'], '') ||
      stripMarkup(firstDialogue?.vi || blocks[0]?.text || `Chương ${chapterNumber}`).slice(0, 140);

    return {
      id: rawCh.id ? String(rawCh.id) : `ch_custom_${Date.now()}_${chapterNumber}_${Math.random().toString(36).slice(2, 6)}`,
      number: Number(rawCh.number) || chapterNumber,
      title: pickFirstStr(rawCh, ['title', 'chapterTitle', 'name'], `Chương ${chapterNumber}`),
      timeLocation: pickFirstStr(rawCh, ['timeLocation', 'location', 'setting', 'time'], 'Bối cảnh tự chọn'),
      sensory: pickFirstStr(rawCh, ['sensory', 'atmosphere', 'mood'], ''),
      innerThought: pickFirstStr(rawCh, ['innerThought', 'thought', 'monologue'], ''),
      blocks,
      suggestions: defaultSuggestions,
      summary: summaryText,
      createdAt: Number(rawCh.createdAt) || Date.now()
    };
  }

  function parsePlainTextToChapter(rawText, chapterNumber = 1) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) {
      throw new Error('Nội dung trống. Hãy dán JSON hoặc các đoạn thoại tiếng Trung.');
    }

    let title = `Chương ${chapterNumber} (Tự nhập)`;
    const blocks = [];

    lines.forEach((line, idx) => {
      if (idx === 0 && /^#\s*/.test(line)) {
        title = line.replace(/^#+\s*/, '').trim() || title;
        return;
      }
      // Support "Speaker: 中文 | pinyin | nghĩa Việt" or "Speaker: 中文"
      const m = line.match(/^([^:：]{1,28})[:：]\s*(.+)$/);
      if (m && /[\u4e00-\u9fff]/.test(m[2])) {
        const speaker = m[1].trim();
        const parts = m[2].split('|').map((p) => p.trim());
        blocks.push({
          type: 'dialogue',
          speaker,
          speakerRole: '',
          tone: '',
          zh: parts[0] || '',
          zhRaw: stripMarkup(parts[0] || ''),
          pinyin: parts[1] || '',
          vi: parts[2] || ''
        });
      } else {
        blocks.push({ type: 'narrative', text: line });
      }
    });

    if (!blocks.length) {
      throw new Error('Không trích xuất được đoạn truyện hay câu thoại nào từ văn bản đã nhập.');
    }
    return normalizeChapterItem({ title, blocks }, chapterNumber);
  }

  function normalizeNpcItem(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const nameVi = pickFirstStr(raw, ['nameVi', 'name', 'speaker'], `Nhân vật ${idx + 1}`);
    const nameZh = pickFirstStr(raw, ['nameZh', 'zh', 'hanzi'], '');
    return {
      id: raw.id ? String(raw.id) : `npc_c_${Date.now()}_${idx}`,
      nameVi,
      nameZh,
      role: pickFirstStr(raw, ['role', 'title', 'occupation'], 'Nhân vật đối thoại'),
      affection: Math.max(-100, Math.min(100, Number(raw.affection ?? 30) || 30)),
      psychology: pickFirstStr(raw, ['psychology', 'personality', 'note', 'status'], 'Cởi mở, sẵn sàng trò chuyện')
    };
  }

  /**
   * Imports JSON or plain text into a strictly isolated custom story (`isCustomStory: true`).
   * If `existingLife` is provided, appends normalized chapter(s) to that custom life only.
   */
  function normalizeCustomStoryImport(rawText, existingLife = null, defaultConfig = {}) {
    const trimmed = stripBomAndFences(rawText);
    if (!trimmed) {
      throw new Error('Vui lòng dán nội dung JSON (hoặc văn bản thoại) hoặc chọn tệp .json.');
    }

    const looksLikeJson = /^[\[{]/.test(trimmed) || /```(?:json)?/i.test(String(rawText || '')) || /"blocks"|"chapters"|"dialogues"|"lines"/.test(trimmed);
    let parsed = null;
    if (looksLikeJson) {
      parsed = sanitizeAndNormalizeJson(rawText);
      // Reject Full App Backup inside Custom Story Importer so user uses Flow 1 cleanly
      if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.lives) && !Array.isArray(parsed.chapters) && !Array.isArray(parsed.blocks)) {
        throw new Error(
          'Đây là tệp sao lưu TOÀN ỨNG DỤNG. Hãy dùng nút "Khôi phục / Nạp JSON toàn app" ở màn hình chính hoặc trong Cài đặt.'
        );
      }
    }

    const baseChapterNum = existingLife && Array.isArray(existingLife.chapters)
      ? existingLife.chapters.length + 1
      : 1;

    let incomingChapters = [];
    let storyMeta = {};

    if (!looksLikeJson) {
      const ch = parsePlainTextToChapter(trimmed, baseChapterNum);
      if (ch) incomingChapters.push(ch);
      storyMeta = { title: ch?.title || 'Nhân Sinh Tự Chọn' };
    } else if (Array.isArray(parsed)) {
      // Array of chapters OR array of blocks
      const first = parsed[0];
      if (first && (Array.isArray(first.blocks) || Array.isArray(first.dialogues) || Array.isArray(first.lines))) {
        incomingChapters = parsed
          .map((c, idx) => normalizeChapterItem(c, baseChapterNum + idx))
          .filter(Boolean);
      } else {
        const ch = normalizeChapterItem({ title: `Chương ${baseChapterNum}`, blocks: parsed }, baseChapterNum);
        if (ch) incomingChapters.push(ch);
      }
    } else if (parsed && typeof parsed === 'object') {
      storyMeta = parsed;
      if (Array.isArray(parsed.chapters) && parsed.chapters.length) {
        incomingChapters = parsed.chapters
          .map((c, idx) => normalizeChapterItem(c, baseChapterNum + idx))
          .filter(Boolean);
      } else {
        const singleCh = normalizeChapterItem(parsed, baseChapterNum);
        if (singleCh) incomingChapters.push(singleCh);
      }
    }

    if (!incomingChapters.length) {
      throw new Error('Không tìm thấy chương hoặc đoạn thoại hợp lệ trong JSON (cần có `chapters` hoặc `blocks` / `dialogues`).');
    }

    // Collect NPCs from payload + speakers in dialogue blocks
    const rawNpcs = Array.isArray(storyMeta.npcs) ? storyMeta.npcs.map(normalizeNpcItem).filter(Boolean) : [];
    const npcNames = new Set(rawNpcs.map((n) => n.nameVi.toLowerCase()));
    incomingChapters.forEach((ch) => {
      (ch.blocks || []).forEach((b) => {
        if (b.type === 'dialogue' && b.speaker && !npcNames.has(b.speaker.toLowerCase())) {
          npcNames.add(b.speaker.toLowerCase());
          rawNpcs.push({
            id: `npc_c_${Date.now()}_${rawNpcs.length}`,
            nameVi: b.speaker,
            nameZh: /[\u4e00-\u9fff]/.test(b.speaker) ? b.speaker : '',
            role: b.speakerRole || 'Nhân vật trong truyện',
            affection: 35,
            psychology: b.tone || 'Tự nhiên'
          });
        }
      });
    });

    const now = Date.now();
    const lastCh = incomingChapters[incomingChapters.length - 1];

    if (existingLife) {
      const mergedNpcs = Array.isArray(existingLife.npcs) ? [...existingLife.npcs] : [];
      const existingNames = new Set(mergedNpcs.map((n) => String(n.nameVi || '').toLowerCase()));
      rawNpcs.forEach((n) => {
        if (!existingNames.has(n.nameVi.toLowerCase())) {
          existingNames.add(n.nameVi.toLowerCase());
          mergedNpcs.push(n);
        }
      });

      const mergedChapters = [...(existingLife.chapters || []), ...incomingChapters].map((c, i) => ({
        ...c,
        number: i + 1
      }));

      const updatedLife = {
        ...existingLife,
        isCustomStory: true,
        sourceType: 'custom_import',
        updatedAt: now,
        npcs: mergedNpcs.slice(0, 20),
        chapters: mergedChapters,
        storyState: {
          ...(existingLife.storyState || {}),
          currentStage: lastCh.timeLocation || existingLife.storyState?.currentStage || '',
          lastEndingPoint: lastCh.summary || '',
          chapterSummaries: [
            ...(Array.isArray(existingLife.storyState?.chapterSummaries) ? existingLife.storyState.chapterSummaries : []),
            ...incomingChapters.map((c) => c.summary).filter(Boolean)
          ].slice(-12)
        }
      };
      return { mode: 'append', life: updatedLife, addedChapters: incomingChapters.length };
    }

    const protRaw = storyMeta.protagonist && typeof storyMeta.protagonist === 'object' ? storyMeta.protagonist : {};
    const title = pickFirstStr(storyMeta, ['title', 'storyTitle', 'name'], incomingChapters[0]?.title || 'Nhân Sinh Tự Chọn');
    const hsk = pickFirstStr(storyMeta.config || storyMeta, ['hsk', 'hskLevel'], defaultConfig.hsk || 'HSK 2');
    const density = Number(storyMeta.config?.density ?? storyMeta.density ?? defaultConfig.density ?? 50) || 50;

    const newLife = {
      id: `custom_life_${now}_${Math.random().toString(36).slice(2, 6)}`,
      isCustomStory: true,
      sourceType: 'custom_import',
      title,
      genre: pickFirstStr(storyMeta, ['genre', 'category'], 'Nhân Sinh Tự Chọn'),
      storyMode: 'ORIGINAL',
      canonWork: '',
      era: pickFirstStr(storyMeta, ['era', 'setting', 'world'], 'Bối cảnh tự chọn'),
      protagonist: {
        nameVi: pickFirstStr(protRaw, ['nameVi', 'name'], 'Nhân vật chính'),
        nameZh: pickFirstStr(protRaw, ['nameZh', 'zh'], '主角'),
        role: pickFirstStr(protRaw, ['role', 'identity'], 'Người học nhập vai'),
        personality: pickFirstStr(protRaw, ['personality', 'traits'], 'Bình tĩnh, chủ động giao tiếp'),
        speakingStyle: pickFirstStr(protRaw, ['speakingStyle', 'style'], 'Tự nhiên, rõ ràng, sát thực tế'),
        goal: pickFirstStr(protRaw, ['goal', 'mission'], 'Khám phá câu chuyện và luyện phản xạ tiếng Trung')
      },
      opening: pickFirstStr(storyMeta, ['opening', 'synopsis', 'description'], lastCh.summary || ''),
      config: {
        hsk,
        density,
        chapterLength: 'medium',
        pacing: 'natural',
        allowIntimate: false
      },
      npcs: rawNpcs.slice(0, 20),
      inventory: Array.isArray(storyMeta.inventory) ? storyMeta.inventory.slice(0, 12) : [],
      causalSeeds: Array.isArray(storyMeta.causalSeeds) ? storyMeta.causalSeeds.slice(0, 8) : [],
      storyState: {
        currentStage: pickFirstStr(storyMeta.storyState || storyMeta, ['currentStage', 'location'], lastCh.timeLocation || ''),
        lastEndingPoint: lastCh.summary || '',
        nextGoalOrConflict: pickFirstStr(storyMeta.storyState || storyMeta, ['nextGoalOrConflict', 'nextGoal'], ''),
        chapterSummaries: incomingChapters.map((c) => c.summary).filter(Boolean).slice(-12)
      },
      chapters: incomingChapters.map((c, i) => ({ ...c, number: i + 1 })),
      directorDirective: '',
      createdAt: now,
      updatedAt: now
    };

    return { mode: 'create', life: newLife, addedChapters: incomingChapters.length };
  }

  /* ==================== SAMPLE JSON, EXPORTER & EXTERNAL AI PROMPT ==================== */

  function buildSampleCustomStoryJson() {
    return {
      customStorySchema: 'nshn-custom-story-v1',
      title: 'Quán Trà Đêm Ở Thượng Hải',
      genre: 'Đô thị · Đời thường',
      era: 'Thượng Hải hiện đại',
      config: {
        hsk: 'HSK 2',
        density: 50
      },
      protagonist: {
        nameVi: 'Lâm An',
        nameZh: '林安',
        role: 'Kỹ sư mới chuyển đến Thượng Hải công tác',
        personality: 'Điềm tĩnh, tò mò, thích kết bạn qua tiếng Trung đời thực',
        speakingStyle: 'Lịch sự, ngắn gọn, tự nhiên',
        goal: 'Làm quen cuộc sống bản địa và nâng phản xạ giao tiếp tiếng Trung'
      },
      opening: 'Một tối mưa nhẹ tại con ngõ nhỏ gần đường Vũ Khang, Lâm An bước vào quán trà yên tĩnh để trú mưa và gặp chủ quán nhiệt tình.',
      npcs: [
        {
          nameVi: 'Chị Tô',
          nameZh: '苏姐',
          role: 'Chủ quán trà lâu năm',
          affection: 45,
          psychology: 'Ấm áp, hay kể chuyện đời thường bằng tiếng Trung dễ hiểu'
        }
      ],
      chapters: [
        {
          number: 1,
          title: 'Chương 1: Chén trà nóng ngày mưa',
          timeLocation: '20:15 · Quán trà Thanh Phong, Thượng Hải',
          sensory: 'Tiếng mưa gõ nhẹ lên mái hiên, hương trà ô long ấm áp lan khắp gian phòng gỗ.',
          innerThought: 'Đây là cơ hội tốt để mình tập gọi món và bắt chuyện tự nhiên bằng tiếng Trung.',
          summary: 'Lâm An vào quán trà trú mưa, làm quen với chị Tô và gọi ấm trà ô long nóng.',
          blocks: [
            {
              type: 'narrative',
              text: 'Đẩy cửa gỗ bước vào, {{暖气|nuǎnqì|hơi ấm}} và mùi {{乌龙茶|wūlóngchá|trà ô long}} dịu nhẹ lập tức xua tan cái lạnh ngoài trời mưa.'
            },
            {
              type: 'dialogue',
              speaker: 'Chị Tô (苏姐)',
              speakerRole: 'Nữ chủ quán trà, ấm áp',
              tone: 'thân thiện, niềm nở',
              zh: '{{欢迎光临|huānyíng guānglín|hoan nghênh quý khách}}！外面{{下雨|xiàyǔ|trời mưa}}了，先{{进来|jìnlái|vào trong}}坐吧，想喝点什么{{热茶|rèchá|trà nóng}}？',
              pinyin: 'Huānyíng guānglín! Wàimiàn xiàyǔ le, xiān jìnlái zuò ba, xiǎng hē diǎn shénme rèchá?',
              vi: 'Hoan nghênh quý khách! Ngoài trời mưa rồi, mau vào trong ngồi đi, bạn muốn uống chút trà nóng gì nào?'
            },
            {
              type: 'dialogue',
              speaker: 'Lâm An (林安)',
              speakerRole: 'Nam chính, lịch sự',
              tone: 'nhẹ nhàng, lễ phép',
              zh: '{{谢谢|xièxie|cảm ơn}}老板娘，请给我一壶{{乌龙茶|wūlóngchá|trà ô long}}，不要太{{浓|nóng|đậm}}。',
              pinyin: 'Xièxie lǎobǎnniáng, qǐng gěi wǒ yì hú wūlóngchá, búyào tài nóng.',
              vi: 'Cảm ơn chị chủ quán, cho tôi một ấm trà ô long nhé, đừng pha quá đậm.'
            }
          ],
          suggestions: [
            {
              label: 'Hỏi thêm về quán',
              zh: '这家{{茶馆|cháguǎn|quán trà}}开了多少年了？',
              pinyin: 'Zhè jiā cháguǎn kāi le duōshǎo nián le?',
              vi: 'Quán trà này đã mở được bao nhiêu năm rồi ạ?',
              action: 'Bắt chuyện về lịch sử quán trà'
            },
            {
              label: 'Hỏi món bánh ăn kèm',
              zh: '这里有什么适合{{配茶|pèichá|dùng kèm trà}}的{{点心|diǎnxīn|điểm tâm}}吗？',
              pinyin: 'Zhèlǐ yǒu shénme shìhé pèichá de diǎnxīn ma?',
              vi: 'Ở đây có món điểm tâm nào hợp ăn kèm trà không ạ?',
              action: 'Hỏi gọi thêm điểm tâm'
            }
          ]
        }
      ]
    };
  }

  function exportStoryForAiContinuation(life) {
    if (!life || typeof life !== 'object') {
      return buildSampleCustomStoryJson();
    }
    const chapters = Array.isArray(life.chapters) ? life.chapters : [];
    return {
      customStorySchema: 'nshn-custom-story-v1',
      title: life.title || 'Nhân Sinh Tự Chọn',
      genre: life.genre || 'Tự chọn',
      era: life.era || '',
      config: {
        hsk: life.config?.hsk || 'HSK 2',
        density: Number(life.config?.density ?? 50)
      },
      protagonist: life.protagonist || {},
      opening: life.opening || '',
      storyState: {
        currentStage: life.storyState?.currentStage || '',
        lastEndingPoint: life.storyState?.lastEndingPoint || '',
        nextGoalOrConflict: life.storyState?.nextGoalOrConflict || '',
        chapterSummaries: Array.isArray(life.storyState?.chapterSummaries)
          ? life.storyState.chapterSummaries.slice(-8)
          : []
      },
      npcs: (Array.isArray(life.npcs) ? life.npcs : []).slice(0, 12).map((n) => ({
        nameVi: n.nameVi,
        nameZh: n.nameZh,
        role: n.role,
        affection: n.affection,
        psychology: n.psychology
      })),
      chapters: chapters.map((ch, idx) => ({
        number: ch.number || idx + 1,
        title: ch.title || `Chương ${idx + 1}`,
        timeLocation: ch.timeLocation || '',
        sensory: ch.sensory || '',
        innerThought: ch.innerThought || '',
        summary: ch.summary || '',
        blocks: (Array.isArray(ch.blocks) ? ch.blocks : []).map((b) => (
          b.type === 'dialogue'
            ? {
                type: 'dialogue',
                speaker: b.speaker || 'Nhân vật',
                speakerRole: b.speakerRole || '',
                tone: b.tone || '',
                zh: b.zh || b.zhRaw || '',
                pinyin: b.pinyin || '',
                vi: b.vi || ''
              }
            : {
                type: 'narrative',
                text: b.text || ''
              }
        )),
        suggestions: (Array.isArray(ch.suggestions) ? ch.suggestions : []).slice(0, 4).map((s) => ({
          label: s.label || '',
          zh: s.zh || '',
          pinyin: s.pinyin || '',
          vi: s.vi || '',
          action: s.action || ''
        }))
      }))
    };
  }

  function buildExternalAiPrompt(life = null) {
    const hasLife = Boolean(life && life.title);
    const nextNum = hasLife ? ((life.chapters?.length || 0) + 1) : 1;
    const hsk = life?.config?.hsk || 'HSK 2';
    const density = Number(life?.config?.density ?? 50);

    const header = hasLife
      ? `Hãy đóng vai tác giả tiểu thuyết tương tác học tiếng Trung cho ứng dụng 「人生汉语」. Dựa trên bản JSON câu chuyện "${life.title}" tôi gửi kèm, hãy viết tiếp CHƯƠNG ${nextNum} liền mạch với cốt truyện, giữ đúng tính cách nhân vật (ngôi thứ 3 toàn tri).`
      : `Hãy đóng vai tác giả tiểu thuyết tương tác học tiếng Trung cho ứng dụng 「人生汉语」. Hãy sáng tác 1 câu chuyện nhập vai học tiếng Trung (kèm Chương 1 hấp dẫn, ngôi thứ 3 toàn tri) theo chủ đề tôi nêu bên dưới.`;

    return `${header}

YÊU CẦU ĐỊNH DẠNG BẮT BUỘC:
- Trình độ mục tiêu: ${hsk} | Mức độ chữ Hán: ${density}%.
- CHỈ TRẢ VỀ 1 KHỐI JSON HỢP LỆ DUY NHẤT (không giải thích ngoài JSON).
- Mọi từ/cụm tiếng Trung trong lời kể và lời thoại nên bọc theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}} (mỗi cụm 1-4 chữ Hán) để bấm tra từ và tập viết trực tiếp trong app.
- Mỗi khối thoại ("type": "dialogue") bắt buộc có đủ: "speaker", "speakerRole" (ghi rõ giới tính/vai trò để app chọn giọng đọc), "tone", "zh", "pinyin", "vi".
- Cuối chương có 2-3 gợi ý rẽ nhánh trong "suggestions".

CẤU TRÚC JSON CHUẨN:
{
  "title": "${hasLife ? life.title : 'Tên câu chuyện'}",
  "config": { "hsk": "${hsk}", "density": ${density} },
  "chapters": [
    {
      "number": ${nextNum},
      "title": "Chương ${nextNum}: Tên chương",
      "timeLocation": "Thời gian · Địa điểm",
      "sensory": "1 câu gợi không khí cảnh vật",
      "innerThought": "1 câu nội tâm nhân vật chính",
      "summary": "Tóm tắt ngắn 1-2 câu của chương này",
      "blocks": [
        { "type": "narrative", "text": "Đoạn dẫn chuyện có xen {{từ vựng|pinyin|nghĩa}}..." },
        {
          "type": "dialogue",
          "speaker": "Tên nhân vật",
          "speakerRole": "Nam/Nữ · vai trò",
          "tone": "sắc thái giọng nói",
          "zh": "{{Câu thoại|câu thoại|nghĩa}}...",
          "pinyin": "Pinyin chuẩn có dấu thanh cho cả câu",
          "vi": "Bản dịch tiếng Việt tự nhiên"
        }
      ],
      "suggestions": [
        { "label": "Nhãn ngắn", "zh": "{{Gợi ý tiếng Trung|pinyin|nghĩa}}", "pinyin": "Pinyin", "vi": "Nghĩa Việt", "action": "Hành động" }
      ]
    }
  ]
}`;
  }

  global.NshnCustomStory = {
    sanitizeAndNormalizeJson,
    validateFullBackupPayload,
    normalizeCustomStoryImport,
    buildSampleCustomStoryJson,
    exportStoryForAiContinuation,
    buildExternalAiPrompt
  };
})(typeof window !== 'undefined' ? window : globalThis);
