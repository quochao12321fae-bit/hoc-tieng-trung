/* ============================================================================
 * 人生汉语 — HAN DENSITY (%) & HSK LEVEL ADAPTER (level-adapter.js)
 * - Canonical normalization for ALL Han densities (15, 30, 50, 70, 100)
 *   and ALL HSK levels (HSK 1 .. HSK 6).
 * - Per-chapter & opening variant caching by "HSK X|Y%".
 * - Instant local/offline fallback transformation + live AI chapter adaptation.
 * - Strict prompt specifications for both live adaptation and next-chapter gen.
 * ============================================================================ */
(function (global) {
  'use strict';

  const DENSITY_LEVELS = [15, 30, 50, 70, 100];
  const HSK_LEVELS = ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'];

  const HSK_SPECS = {
    'HSK 1': {
      level: 'HSK 1',
      vocabRange: '~150–300 từ nền tảng nhất',
      styleGuide: 'Câu rất ngắn gọn (4–9 chữ Hán), cấu trúc đơn giản SVO, từ vựng sinh hoạt quen thuộc (你好, 谢谢, 今天, 朋友, 去, 看, 吃, 喜欢, 可以, 想...). TUYỆT ĐỐI tránh thành ngữ, văn viết cổ hoặc câu phức nhiều mệnh đề.'
    },
    'HSK 2': {
      level: 'HSK 2',
      vocabRange: '~300–600 từ giao tiếp hàng ngày',
      styleGuide: 'Câu giao tiếp tự nhiên đời thường (6–13 chữ Hán), dùng mượt các mẫu cơ bản như 因为…所以…, 虽然…但是…, 了/着/过, 比, 准备, 希望, 觉得. Tránh từ học thuật hiếm.'
    },
    'HSK 3': {
      level: 'HSK 3',
      vocabRange: '~600–1200 từ giao tiếp trung cấp',
      styleGuide: 'Câu linh hoạt có tầng nghĩa cảm xúc và logic rõ ràng, dùng tự nhiên 把, 被, 除了…以外, 一边…一边…, 越来越, bổ ngữ kết quả/xu hướng và cách diễn đạt tự nhiên của người bản xứ.'
    },
    'HSK 4': {
      level: 'HSK 4',
      vocabRange: '~1200–2500 từ công sở, xã hội & tâm lý',
      styleGuide: 'Diễn đạt uyển chuyển, giàu sắc thái công việc và nội tâm; dùng tự nhiên 既然…就…, 无论…都…, 与其…不如…, 居然, 竟然, 冷静, 负责 và quán dụng ngữ thông dụng.'
    },
    'HSK 5': {
      level: 'HSK 5',
      vocabRange: '~2500–5000 từ nâng cao & bán văn viết',
      styleGuide: 'Văn phong sâu sắc, lời thoại có ẩn ý và nhịp điệu tiểu thuyết rõ rệt; sử dụng tự nhiên thành ngữ 4 chữ phổ biến (不动声色, 权衡利弊, 弦外之音...) và từ vựng chuyên sâu đúng bối cảnh.'
    },
    'HSK 6': {
      level: 'HSK 6',
      vocabRange: '5000+ từ cao cấp & văn phong tiểu thuyết bản xứ',
      styleGuide: 'Văn phong tinh tế, sắc bén như tiểu thuyết văn học bản xứ; vận dụng điêu luyện thành ngữ, ẩn dụ, cấu trúc văn viết súc tích và sắc thái ngữ khí đa tầng.'
    }
  };

  const DENSITY_SPECS = {
    15: {
      percent: 15,
      label: 'Hán 15%',
      isFullChinese: false,
      rule: 'Văn phong tiếng Việt chủ đạo (~85%), chỉ lồng khoảng 15% từ/cụm tiếng Trung cốt lõi (2–4 cụm ngắn mỗi đoạn kể) theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}}.'
    },
    30: {
      percent: 30,
      label: 'Hán 30%',
      isFullChinese: false,
      rule: 'Hòa trộn tự nhiên ~30% từ/cụm tiếng Trung xen kẽ trong câu tiếng Việt (~70% Việt, ~30% Hán); mỗi đoạn kể có khoảng 5–8 cụm từ/động từ tiếng Trung chủ đạo bọc {{Chữ Hán|pinyin|nghĩa}}.'
    },
    50: {
      percent: 50,
      label: 'Hán 50%',
      isFullChinese: false,
      rule: 'Cân bằng song ngữ ~50% tiếng Trung – ~50% tiếng Việt: mọi câu kể đều dùng cụm chủ-vị/động từ/trạng ngữ tiếng Trung xen kẽ mạch lạc với khung câu tiếng Việt.'
    },
    70: {
      percent: 70,
      label: 'Hán 70%',
      isFullChinese: false,
      rule: 'Tiếng Trung chiếm chủ đạo (~70% nội dung và cấu trúc mệnh đề bằng chữ Hán tự nhiên), chỉ giữ ~30% từ nối hoặc chuyển ý ngắn bằng tiếng Việt để hỗ trợ đọc hiểu.'
    },
    100: {
      percent: 100,
      label: 'Hán 100%',
      isFullChinese: true,
      rule: 'BẮT BUỘC 100% TIẾNG TRUNG GIẢN THỂ cho TOÀN BỘ lời kể ("narrative.text"), lời thoại ("dialogue.zh", "dialogue.zhRaw"), câu không khí ("sensory"), tiêu đề ("title") và câu gợi ý ("suggestions[].zh"). TUYỆT ĐỐI KHÔNG viết tiếng Việt trong trường "narrative.text" (chỉ đặt bản dịch tiếng Việt tham khảo vào trường "vi" riêng của block narrative và dialogue).'
    }
  };

  function normalizeDensity(val) {
    if (val === null || val === undefined || val === '') return 30;
    const rawStr = String(val).trim();
    const numMatch = rawStr.match(/\d+/);
    const n = numMatch ? parseInt(numMatch[0], 10) : NaN;
    if (!Number.isFinite(n)) return 30;
    if (DENSITY_LEVELS.includes(n)) return n;
    if (n <= 22) return 15;
    if (n <= 40) return 30;
    if (n <= 60) return 50;
    if (n <= 85) return 70;
    return 100;
  }

  function normalizeHskLevel(val) {
    const raw = String(val || '').trim().toUpperCase();
    const m = raw.match(/([1-6])/);
    if (m) return `HSK ${m[1]}`;
    return 'HSK 2';
  }

  function makeVariantKey(hsk, density) {
    return `${normalizeHskLevel(hsk)}|${normalizeDensity(density)}`;
  }

  function getHskSpec(hsk) {
    return HSK_SPECS[normalizeHskLevel(hsk)] || HSK_SPECS['HSK 2'];
  }

  function getDensitySpec(density) {
    return DENSITY_SPECS[normalizeDensity(density)] || DENSITY_SPECS[30];
  }

  function cloneJsonSafe(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch {
      return obj;
    }
  }

  function snapshotChapterVariant(ch, fallbackHsk, fallbackDensity) {
    if (!ch || typeof ch !== 'object') return null;
    const hsk = normalizeHskLevel(ch.configMeta?.hsk || fallbackHsk);
    const density = normalizeDensity(ch.configMeta?.density ?? fallbackDensity);
    const key = makeVariantKey(hsk, density);
    ch.configMeta = { hsk, density };
    ch.variants = ch.variants && typeof ch.variants === 'object' ? ch.variants : {};
    if (!ch.variants[key]) {
      ch.variants[key] = {
        hsk,
        density,
        title: ch.title || '',
        sensory: ch.sensory || '',
        causalSummary: ch.causalSummary || '',
        blocks: cloneJsonSafe(Array.isArray(ch.blocks) ? ch.blocks : []),
        suggestions: cloneJsonSafe(Array.isArray(ch.suggestions) ? ch.suggestions : []),
        adaptedAt: ch.createdAt || Date.now()
      };
    }
    return key;
  }

  function applyVariantToChapter(ch, variant) {
    if (!ch || !variant) return false;
    const hsk = normalizeHskLevel(variant.hsk);
    const density = normalizeDensity(variant.density);
    if (variant.title) ch.title = variant.title;
    if (typeof variant.sensory === 'string') ch.sensory = variant.sensory;
    if (typeof variant.causalSummary === 'string' && variant.causalSummary) {
      ch.causalSummary = variant.causalSummary;
    }
    if (Array.isArray(variant.blocks) && variant.blocks.length) {
      ch.blocks = cloneJsonSafe(variant.blocks);
    }
    if (Array.isArray(variant.suggestions) && variant.suggestions.length) {
      ch.suggestions = cloneJsonSafe(variant.suggestions);
    }
    ch.configMeta = { hsk, density };
    ch.variants = ch.variants && typeof ch.variants === 'object' ? ch.variants : {};
    ch.variants[makeVariantKey(hsk, density)] = {
      hsk,
      density,
      title: ch.title || '',
      sensory: ch.sensory || '',
      causalSummary: ch.causalSummary || '',
      blocks: cloneJsonSafe(ch.blocks || []),
      suggestions: cloneJsonSafe(ch.suggestions || []),
      adaptedAt: variant.adaptedAt || Date.now()
    };
    return true;
  }

  function countHanziRatio(text) {
    const clean = String(text || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/[\s\d\p{P}\p{S}]/gu, '');
    if (!clean.length) return 0;
    const hanziCount = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
    return hanziCount / clean.length;
  }

  function chapterMatchesConfig(ch, targetHsk, targetDensity) {
    if (!ch || typeof ch !== 'object') return false;
    const hsk = normalizeHskLevel(targetHsk);
    const density = normalizeDensity(targetDensity);
    if (ch.configMeta) {
      return normalizeHskLevel(ch.configMeta.hsk) === hsk &&
        normalizeDensity(ch.configMeta.density) === density;
    }
    return false;
  }

  function buildLocalGlossary(life, wordCache, builtinCache) {
    const map = new Map();
    const addEntry = (vi, zh, py) => {
      const cleanVi = String(vi || '').trim();
      const cleanZh = String(zh || '').trim();
      if (!cleanVi || !cleanZh || cleanVi.length < 2) return;
      if (!/[\u4e00-\u9fff]/.test(cleanZh)) return;
      if (!map.has(cleanVi.toLowerCase())) {
        map.set(cleanVi.toLowerCase(), { vi: cleanVi, zh: cleanZh, py: String(py || '').trim() });
      }
    };

    if (life?.protagonist?.nameVi && life?.protagonist?.nameZh) {
      addEntry(life.protagonist.nameVi, life.protagonist.nameZh, life.protagonist.namePy);
    }
    if (Array.isArray(life?.npcs)) {
      life.npcs.forEach((n) => addEntry(n.nameVi, n.nameZh, n.namePy));
    }
    if (Array.isArray(life?.vocab)) {
      life.vocab.forEach((v) => {
        const primaryVi = String(v.vi || '').split(/[,;/]/)[0].trim();
        addEntry(primaryVi, v.zh, v.py);
      });
    }
    [wordCache, builtinCache].forEach((dict) => {
      if (!dict || typeof dict !== 'object') return;
      Object.keys(dict).forEach((zh) => {
        const entry = dict[zh];
        if (!entry || !entry.vi) return;
        const primaryVi = String(entry.vi).split(/[,;/]/)[0].trim();
        if (primaryVi.length >= 3) addEntry(primaryVi, zh, entry.py);
      });
    });

    return Array.from(map.values()).sort((a, b) => b.vi.length - a.vi.length);
  }

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Instant offline fallback transform when user has NO API key configured
  function transformTextLocally(text, targetDensity, glossary) {
    const src = String(text || '');
    if (!src) return '';
    const density = normalizeDensity(targetDensity);

    // If reducing density to 15% on a text with many {{zh|py|vi}} tokens, replace excess tags with Vietnamese gloss
    if (density <= 15) {
      let seen = 0;
      return src.replace(/\{\{([^|{}]+)\|([^|{}]*)\|([^{}]+)\}\}/g, (match, zh, py, vi) => {
        seen++;
        // Keep ~1 in 3 tokens as Hanzi for 15% light immersion
        if (seen % 3 === 1) return match;
        return String(vi || zh).split('|')[0].trim();
      });
    }

    // If increasing density locally (50/70/100%) without AI, enrich known character names & glossary terms into {{zh|py|vi}}
    if (density >= 50 && Array.isArray(glossary) && glossary.length) {
      let out = src;
      const limit = density === 100 ? 24 : (density === 70 ? 14 : 8);
      let applied = 0;
      for (const item of glossary) {
        if (applied >= limit) break;
        if (!item.vi || out.includes(`{{${item.zh}|`)) continue;
        // Skip matches already inside {{...}}
        const parts = out.split(/(\{\{[^{}]*\}\})/g);
        let changed = false;
        const re = new RegExp(`(?<![\\p{L}])${escapeRegExp(item.vi)}(?![\\p{L}])`, 'iu');
        for (let i = 0; i < parts.length; i += 2) {
          if (re.test(parts[i])) {
            parts[i] = parts[i].replace(re, `{{${item.zh}|${item.py}|${item.vi}}}`);
            changed = true;
            applied++;
            break;
          }
        }
        if (changed) out = parts.join('');
      }
      return out;
    }

    return src;
  }

  function buildChapterAdaptPrompt(life, ch, targetHsk, targetDensity) {
    const hskSpec = getHskSpec(targetHsk);
    const densSpec = getDensitySpec(targetDensity);

    const compactBlocks = (Array.isArray(ch.blocks) ? ch.blocks : []).map((b, idx) => {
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

    const compactSugs = (Array.isArray(ch.suggestions) ? ch.suggestions : []).map((s, idx) => ({
      index: idx,
      label: s.label || `Hướng ${idx + 1}`,
      action: s.action || '',
      zh: s.zhRaw || s.zh || '',
      vi: s.vi || ''
    }));

    const narrativeExample = densSpec.isFullChinese
      ? `{ "type": "narrative", "text": "{{窗外|chuāngwài|ngoài cửa sổ}}{{的|de|của}}{{雨|yǔ|mưa}}{{刚|gāng|vừa}}{{停|tíng|tạnh}}，{{他|tā|anh ấy}}{{走进|zǒujìn|bước vào}}{{房间|fángjiān|căn phòng}}。", "vi": "Bản dịch tiếng Việt mượt của đoạn kể này" }`
      : `{ "type": "narrative", "text": "Đoạn kể giữ nguyên cốt truyện, lồng khoảng ${densSpec.percent}% cụm {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}} ở mức ${hskSpec.level}...", "vi": "" }`;

    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
NHIỆM VỤ: Chuyển đổi lại NGÔN NGỮ của chương truyện hiện có sang đúng:
- CẤP ĐỘ: ${hskSpec.level} (${hskSpec.vocabRange}) — ${hskSpec.styleGuide}
- MẬT ĐỘ CHỮ HÁN: ${densSpec.percent}% (${densSpec.label}) — ${densSpec.rule}

QUY TẮC BẮT BUỘC:
1. GIỮ NGUYÊN 100% cốt truyện, diễn biến, thứ tự và số lượng block (${compactBlocks.length} blocks), tên nhân vật (speaker, speakerRole, tone) và ý nghĩa từng câu.
2. MỌI từ/cụm tiếng Trung trong "title" (nếu dùng chữ Hán), "sensory", "narrative.text", "dialogue.zh" và "suggestions[].zh" PHẢI tách từng từ/cụm ngắn 1–4 chữ Hán theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}}. TUYỆT ĐỐI KHÔNG bọc cả câu dài vào 1 cặp {{...}}.
3. Với mỗi block "dialogue": điều chỉnh độ khó từ vựng/ngữ pháp của "zh" và "zhRaw" đúng chuẩn ${hskSpec.level}, giữ nguyên nghĩa mượt trong "vi".
4. Với mỗi block "narrative":
   ${densSpec.isFullChinese
     ? '- VÌ MẬT ĐỘ LÀ 100% TIẾNG TRUNG: viết TOÀN BỘ "text" bằng tiếng Trung giản thể tự nhiên chuẩn ' + hskSpec.level + ' (KHÔNG để sót câu tiếng Việt trong "text"), và đặt bản dịch tiếng Việt tương ứng vào trường "vi".'
     : '- Viết lại "text" đạt đúng tỷ lệ khoảng ' + densSpec.percent + '% tiếng Trung chuẩn ' + hskSpec.level + ' hòa trộn tự nhiên trong tiếng Việt.'}
5. Với "suggestions": giữ đủ ${compactSugs.length} gợi ý, điều chỉnh câu tiếng Trung "zh" & "zhRaw" theo đúng ${hskSpec.level}.
6. Trả về DUY NHẤT 1 đối tượng JSON hợp lệ (không thêm giải thích ngoài JSON):
{
  "title": "${densSpec.isFullChinese ? 'Tiêu đề chương bằng tiếng Trung (bọc cụm {{zh|py|vi}})' : 'Tiêu đề chương giữ nguyên ý'}",
  "sensory": "${densSpec.isFullChinese ? 'Câu gợi không khí bằng 100% tiếng Trung chuẩn ' + hskSpec.level : 'Câu gợi không khí theo mật độ ' + densSpec.percent + '%'}",
  "blocks": [
    ${narrativeExample},
    { "type": "dialogue", "speaker": "Giữ nguyên", "speakerRole": "Giữ nguyên", "tone": "Giữ nguyên", "zh": "{{你好|nǐ hǎo|xin chào}}...", "zhRaw": "你好...", "vi": "Bản dịch tiếng Việt mượt" }
  ],
  "suggestions": [
    { "label": "Giữ nguyên nhãn hướng", "action": "Giữ nguyên hành động + câu thoại phù hợp", "zh": "{{好的|hǎo de|vâng}}...", "zhRaw": "好的...", "vi": "Nghĩa tiếng Việt" }
  ]
}`;

    const usrPrompt = `THÔNG TIN NHÂN VẬT CHÍNH: ${life?.protagonist?.nameVi || ''} (${life?.protagonist?.nameZh || ''})
CHƯƠNG CẦN CHUYỂN ĐỔI SANG [${hskSpec.level} · HÁN ${densSpec.percent}%]:
${JSON.stringify({
  title: ch.title || '',
  sensory: ch.sensory || '',
  blocks: compactBlocks,
  suggestions: compactSugs
}, null, 2)}`;

    return { sysPrompt, usrPrompt };
  }

  function buildOpeningAdaptPrompt(life, targetHsk, targetDensity) {
    const hskSpec = getHskSpec(targetHsk);
    const densSpec = getDensitySpec(targetDensity);
    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
Hãy viết lại đoạn mở màn (opening) sau đây sang đúng:
- Cấp độ: ${hskSpec.level} (${hskSpec.styleGuide})
- Mật độ tiếng Trung: ${densSpec.percent}% — ${densSpec.rule}
Mọi từ/cụm tiếng Trung tách từng cụm 1–4 chữ Hán theo dạng {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}}.
Trả về DUY NHẤT JSON hợp lệ:
{
  "text": "Đoạn mở màn đã chuyển đổi đúng ${hskSpec.level} và Hán ${densSpec.percent}%",
  "vi": "${densSpec.isFullChinese ? 'Bản dịch tiếng Việt nguyên gốc của đoạn mở màn' : ''}"
}`;
    const usrPrompt = `Nhân vật chính: ${life?.protagonist?.nameVi || ''} (${life?.protagonist?.nameZh || ''})
Đoạn mở màn gốc:
${life?.openingOriginal || life?.opening || ''}`;
    return { sysPrompt, usrPrompt };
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
    countHanziRatio,
    chapterMatchesConfig,
    buildLocalGlossary,
    transformTextLocally,
    buildChapterAdaptPrompt,
    buildOpeningAdaptPrompt
  };
})(typeof window !== 'undefined' ? window : globalThis);
