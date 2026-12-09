/**
 * 人生汉语 — Giáo Trình Tốc Độ (HSK 1–6) UI Controller & 1-Call AI Lesson Generator
 *
 * Separation & Shared Engines:
 * - Isolated curriculum roadmap & 4-step rapid lesson flow (10–15 min/lesson).
 * - HSK 1–4: 100% prebuilt offline (0 API calls).
 * - HSK 5–6: Structured offline blueprint + 1-call AI expansion cached permanently in IndexedDB + JSON backup.
 * - Reuses shared app engines: `speakZh`, `openHanziPractice` (田字格), shared Sổ Tay SRS,
 *   and `NshnPronunciationCoach.alignChineseSpeech` + browser `zh-CN` SpeechRecognition (7s reflex, 0 API).
 */
(function initNshnHskCourseUi(global) {
  'use strict';

  const uiState = {
    mode: 'roadmap',       // 'roadmap' | 'blueprint' | 'lesson'
    activeLevel: 1,
    activeLessonId: null,
    activeStep: 1,         // 1 | 2 | 3 | 4
    blindMode: false,
    revealedTurns: {},     // turnIndex -> true
    playingSeq: false,
    seqToken: 0,
    seqActiveTurn: -1,
    seqRate: 1.0,
    reflexResults: {},     // `${lessonId}:${promptId}` -> { mode, passed, scorePct, keywordPct, tonePct, matchedKeywords, totalKeywords, heardText, selectedIdx, chosenCorrect }
    micSession: {
      activePromptId: null,
      rec: null,
      timerId: null,
      tickId: null,
      deadline: 0,
      cancelled: false
    },
    aiGen: {
      loading: false,
      lessonId: null,
      error: '',
      abortCtrl: null
    }
  };

  let depsRef = null;

  /* ==================== HELPERS ==================== */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getDataApi() {
    return global.NshnHskData || null;
  }

  function ensureCourseStore(appState) {
    if (!appState || typeof appState !== 'object') {
      return { activeLevel: 1, progressMap: {}, hardWordsByLesson: {}, generatedLessons: {} };
    }
    if (!appState.hskCourse || typeof appState.hskCourse !== 'object') {
      appState.hskCourse = {};
    }
    const hc = appState.hskCourse;
    const lv = Number(hc.activeLevel);
    hc.activeLevel = (lv >= 1 && lv <= 6) ? lv : 1;
    if (!hc.progressMap || typeof hc.progressMap !== 'object' || Array.isArray(hc.progressMap)) {
      hc.progressMap = {};
    }
    if (!hc.hardWordsByLesson || typeof hc.hardWordsByLesson !== 'object' || Array.isArray(hc.hardWordsByLesson)) {
      hc.hardWordsByLesson = {};
    }
    if (!hc.generatedLessons || typeof hc.generatedLessons !== 'object' || Array.isArray(hc.generatedLessons)) {
      hc.generatedLessons = {};
    }
    return hc;
  }

  function getResolvedLesson(lessonId, appState) {
    const dataApi = getDataApi();
    if (!dataApi) return null;
    const base = dataApi.getLessonById(lessonId);
    if (!base) return null;
    const hc = ensureCourseStore(appState);
    const cachedAi = hc.generatedLessons[lessonId];
    if (base.hasBuiltInDetail) {
      return { ...base, contentSource: 'offline' };
    }
    if (cachedAi && Array.isArray(cachedAi.vocab) && cachedAi.vocab.length && Array.isArray(cachedAi.dialogue) && cachedAi.dialogue.length) {
      return {
        ...base,
        vocab: cachedAi.vocab,
        grammar: Array.isArray(cachedAi.grammar) ? cachedAi.grammar : [],
        dialogue: cachedAi.dialogue,
        reflexPrompts: Array.isArray(cachedAi.reflexPrompts) ? cachedAi.reflexPrompts : [],
        generatedAt: cachedAi.generatedAt || Date.now(),
        modelUsed: cachedAi.modelUsed || '',
        contentSource: 'ai_cached'
      };
    }
    return { ...base, contentSource: 'blueprint_only' };
  }

  function hasDetailedContent(resolved) {
    return Boolean(
      resolved &&
      Array.isArray(resolved.vocab) && resolved.vocab.length > 0 &&
      Array.isArray(resolved.dialogue) && resolved.dialogue.length > 0 &&
      Array.isArray(resolved.reflexPrompts) && resolved.reflexPrompts.length > 0
    );
  }

  function isLessonCompleted(lessonId, appState) {
    const hc = ensureCourseStore(appState);
    return Boolean(hc.progressMap[lessonId]?.completed);
  }

  function getHardWordsList(lessonId, appState) {
    const hc = ensureCourseStore(appState);
    const list = hc.hardWordsByLesson[lessonId];
    return Array.isArray(list) ? list : [];
  }

  function isWordMarkedHard(lessonId, zh, appState) {
    const clean = stripMarkup(zh);
    return getHardWordsList(lessonId, appState).includes(clean);
  }

  function getCurriculumStats(appState) {
    const dataApi = getDataApi();
    const lessons = dataApi ? dataApi.getAllLessons() : [];
    const hc = ensureCourseStore(appState);
    let completedCount = 0;
    let offlineBuiltInCount = 0;
    let aiCachedCount = 0;
    const byLevel = {};

    for (let lv = 1; lv <= 6; lv++) {
      byLevel[lv] = { total: 0, completed: 0, ready: 0 };
    }

    lessons.forEach((l) => {
      const st = byLevel[l.level] || (byLevel[l.level] = { total: 0, completed: 0, ready: 0 });
      st.total++;
      if (l.hasBuiltInDetail) {
        offlineBuiltInCount++;
        st.ready++;
      } else if (hc.generatedLessons[l.id] && Array.isArray(hc.generatedLessons[l.id].vocab)) {
        aiCachedCount++;
        st.ready++;
      }
      if (hc.progressMap[l.id]?.completed) {
        completedCount++;
        st.completed++;
      }
    });

    // Determine next recommended lesson
    const nextLesson = lessons.find((l) => !hc.progressMap[l.id]?.completed) || lessons[0] || null;
    return {
      totalCount: lessons.length,
      completedCount,
      offlineBuiltInCount,
      aiCachedCount,
      byLevel,
      nextLesson
    };
  }

  /* ==================== AUDIO, MIC & CLEANUP ==================== */

  function stopSequentialDialogue() {
    uiState.seqToken++;
    uiState.playingSeq = false;
    uiState.seqActiveTurn = -1;
    try { global.NshnAudioEngine?.stopAll?.(); } catch (_) {}
    try { if ('speechSynthesis' in global) global.speechSynthesis.cancel(); } catch (_) {}
  }

  function stopReflexMic(silent = true) {
    const ms = uiState.micSession;
    ms.cancelled = true;
    clearTimeout(ms.timerId);
    clearInterval(ms.tickId);
    ms.timerId = null;
    ms.tickId = null;
    const rec = ms.rec;
    ms.rec = null;
    ms.activePromptId = null;
    if (rec) {
      try { rec.onresult = null; rec.onerror = null; rec.onend = null; } catch (_) {}
      try { rec.abort(); } catch (_) { try { rec.stop(); } catch (_) {} }
    }
    if (!silent) {
      renderActiveContainer();
    }
  }

  function abortAiGeneration() {
    if (uiState.aiGen.abortCtrl) {
      try { uiState.aiGen.abortCtrl.abort(); } catch (_) {}
      uiState.aiGen.abortCtrl = null;
    }
    uiState.aiGen.loading = false;
    uiState.aiGen.lessonId = null;
  }

  function cleanup() {
    stopSequentialDialogue();
    stopReflexMic(true);
    abortAiGeneration();
  }

  /* ==================== 0-API 7s REFLEX SCORING ENGINE ==================== */

  function stripToneMarks(syllable) {
    return String(syllable || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ü/g, 'v')
      .trim();
  }

  function evaluateReflexSpeechLocal(promptObj, heardRaw) {
    const targetZh = stripMarkup(promptObj?.targetZh || '');
    const heardClean = stripMarkup(heardRaw || '');
    const coach = global.NshnPronunciationCoach;
    const align = coach?.alignChineseSpeech
      ? coach.alignChineseSpeech(targetZh, heardClean)
      : { overallPct: 0, keywordPct: 0, tonePct: 0, items: [], cleanHeardRaw: heardClean };

    const keywords = Array.isArray(promptObj?.keywords) && promptObj.keywords.length
      ? promptObj.keywords
      : (targetZh.match(/[\u4e00-\u9fff]+/g) || []).slice(0, 3);

    const heardNoSpace = heardClean.replace(/\s+/g, '');
    const heardPy = global.NshnPinyin?.toPinyin ? stripToneMarks(global.NshnPinyin.toPinyin(heardNoSpace)) : '';

    let matchedKeywords = 0;
    const keywordStatus = keywords.map((kw) => {
      const cleanKw = stripMarkup(kw).replace(/\s+/g, '');
      if (!cleanKw) return { kw, hit: false };
      let hit = heardNoSpace.includes(cleanKw);
      if (!hit && heardPy && global.NshnPinyin?.toPinyin) {
        const kwPy = stripToneMarks(global.NshnPinyin.toPinyin(cleanKw)).replace(/\s+/g, ' ').trim();
        if (kwPy && heardPy.includes(kwPy)) hit = true;
      }
      if (hit) matchedKeywords++;
      return { kw: cleanKw, hit };
    });

    const kwRatio = keywords.length ? matchedKeywords / keywords.length : 0;
    const kwPct = Math.round(kwRatio * 100);
    const tonePct = Number(align.tonePct || 0);
    const overallPct = Math.round(kwPct * 0.6 + tonePct * 0.4);
    const passed = Boolean(
      heardNoSpace.length > 0 &&
      ((matchedKeywords >= Math.max(1, Math.ceil(keywords.length * 0.5)) && tonePct >= 40) || Number(align.overallPct || 0) >= 62)
    );

    return {
      mode: 'mic',
      passed,
      scorePct: Math.max(overallPct, Number(align.overallPct || 0)),
      keywordPct: kwPct,
      tonePct,
      matchedKeywords,
      totalKeywords: keywords.length,
      keywordStatus,
      heardText: heardClean,
      alignItems: Array.isArray(align.items) ? align.items : []
    };
  }

  /* ==================== 1-CALL AI GENERATOR (HSK 5-6) ==================== */

  function buildHskAiPrompt(lesson) {
    const out = lesson.outline || {};
    const kwHint = Array.isArray(out.suggestedKeywords) ? out.suggestedKeywords.join('、') : '';
    const grammarHint = Array.isArray(out.targetGrammar) ? out.targetGrammar.join('; ') : '';

    const sys = [
      `Bạn là chuyên gia biên soạn giáo trình HSK cấp tốc cho người Việt (ứng dụng 人生汉语).`,
      `Nhiệm vụ: Tạo trọn bộ 1 bài học HSK ${lesson.level} đầy đủ trong 1 JSON duy nhất, không markdown, không giải thích ngoài JSON.`,
      `Chữ Hán giản thể chuẩn xác, Pinyin có dấu thanh đúng quy tắc ngữ âm (kể cả biến điệu tự nhiên), nghĩa tiếng Việt súc tích thực tế.`
    ].join('\n');

    const usr = `Hãy tạo bài học chi tiết cho:
- Mã bài: ${lesson.id} (HSK ${lesson.level} · Bài ${lesson.order})
- Tiêu đề: ${lesson.title} (${lesson.titleZh} · ${lesson.titlePy})
- Chủ đề: ${lesson.topic}
- Mục tiêu: ${out.objectiveVi || lesson.title}
- Bối cảnh gợi ý: ${out.sampleScenarioVi || lesson.topic}
- Từ khóa trọng tâm gợi ý: ${kwHint}
- Ngữ pháp mục tiêu: ${grammarHint}

YÊU CẦU CẤU TRÚC JSON BẮT BUỘC:
{
  "vocab": [
    // 6-8 từ vựng HSK ${lesson.level} trọng tâm
    {
      "zh": "từ chữ Hán",
      "py": "pinyin có dấu thanh",
      "vi": "nghĩa tiếng Việt ngắn gọn",
      "pos": "Từ loại (Động từ/Danh từ/Liên từ/Thành ngữ...)",
      "exampleZh": "1 câu ví dụ hoàn chỉnh chứa từ đó ở trình độ HSK ${lesson.level}",
      "examplePy": "pinyin câu ví dụ",
      "exampleVi": "dịch tiếng Việt câu ví dụ"
    }
  ],
  "grammar": [
    // 1-2 cấu trúc ngữ pháp cốt lõi
    {
      "pattern": "Mẫu câu (ví dụ: 固然……，然而……)",
      "py": "pinyin mẫu câu",
      "meaning": "nghĩa tóm tắt tiếng Việt",
      "explanation": "giải thích cách dùng ngắn gọn 1-2 câu bằng tiếng Việt",
      "examples": [
        { "zh": "câu ví dụ áp dụng", "py": "pinyin", "vi": "dịch Việt" }
      ]
    }
  ],
  "dialogue": [
    // 4-6 lượt hội thoại tự nhiên áp dụng đúng từ vựng & ngữ pháp bài học
    {
      "speaker": "Tên nhân vật",
      "role": "Vai trò (ví dụ: Giám đốc / Chuyên viên)",
      "zh": "Lời thoại chữ Hán giản thể",
      "py": "Pinyin đầy đủ",
      "vi": "Nghĩa tiếng Việt tự nhiên"
    }
  ],
  "reflexPrompts": [
    // Đúng 3 tình huống phản xạ 7 giây
    {
      "id": "${lesson.id}-r1",
      "promptVi": "Mô tả tình huống cần phản xạ bằng tiếng Việt",
      "promptZh": "Câu hỏi/lời dẫn đối phương bằng tiếng Trung",
      "promptPy": "Pinyin lời dẫn",
      "targetZh": "Câu trả lời mẫu ngắn gọn tự nhiên (8-20 chữ Hán)",
      "targetPy": "Pinyin câu trả lời mẫu",
      "keywords": ["2-3 từ khóa cốt lõi chữ Hán có trong targetZh"],
      "options": [
        { "zh": "Phương án A", "py": "Pinyin A", "vi": "Nghĩa A" },
        { "zh": "Phương án B", "py": "Pinyin B", "vi": "Nghĩa B" },
        { "zh": "Phương án C", "py": "Pinyin C", "vi": "Nghĩa C" }
      ],
      "correctIndex": 0,
      "hintVi": "Gợi ý ngắn về ngữ pháp/từ khóa cần dùng"
    }
  ]
}`;

    return { sys, usr };
  }

  function normalizeGeneratedLessonPayload(raw, lesson) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Dữ liệu AI trả về không phải JSON hợp lệ.');
    }

    const rawVocab = Array.isArray(raw.vocab) ? raw.vocab : [];
    const vocab = rawVocab
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const zh = stripMarkup(item.zh || item.word || '');
        if (!zh) return null;
        return {
          zh,
          py: String(item.py || item.pinyin || '').trim(),
          vi: String(item.vi || item.meaning || '').trim(),
          pos: String(item.pos || 'Từ vựng').trim(),
          exampleZh: stripMarkup(item.exampleZh || item.example || ''),
          examplePy: String(item.examplePy || '').trim(),
          exampleVi: String(item.exampleVi || '').trim()
        };
      })
      .filter(Boolean)
      .slice(0, 8);

    const rawGrammar = Array.isArray(raw.grammar) ? raw.grammar : [];
    const grammar = rawGrammar
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const pattern = stripMarkup(item.pattern || item.title || '');
        if (!pattern) return null;
        const exs = Array.isArray(item.examples)
          ? item.examples
              .map((ex) => ({
                zh: stripMarkup(ex?.zh || ''),
                py: String(ex?.py || '').trim(),
                vi: String(ex?.vi || '').trim()
              }))
              .filter((ex) => ex.zh)
          : [];
        return {
          pattern,
          py: String(item.py || '').trim(),
          meaning: String(item.meaning || '').trim(),
          explanation: String(item.explanation || '').trim(),
          examples: exs
        };
      })
      .filter(Boolean)
      .slice(0, 2);

    const rawDialogue = Array.isArray(raw.dialogue) ? raw.dialogue : [];
    const dialogue = rawDialogue
      .map((d, idx) => {
        if (!d || typeof d !== 'object') return null;
        const zh = stripMarkup(d.zh || '');
        if (!zh) return null;
        return {
          speaker: String(d.speaker || `Nhân vật ${idx + 1}`).trim(),
          role: String(d.role || 'Hội thoại').trim(),
          zh,
          py: String(d.py || d.pinyin || '').trim(),
          vi: String(d.vi || '').trim()
        };
      })
      .filter(Boolean)
      .slice(0, 6);

    const rawReflex = Array.isArray(raw.reflexPrompts) ? raw.reflexPrompts : [];
    const reflexPrompts = rawReflex
      .map((r, idx) => {
        if (!r || typeof r !== 'object') return null;
        const targetZh = stripMarkup(r.targetZh || '');
        const options = Array.isArray(r.options)
          ? r.options
              .map((o) => ({
                zh: stripMarkup(o?.zh || ''),
                py: String(o?.py || '').trim(),
                vi: String(o?.vi || '').trim()
              }))
              .filter((o) => o.zh)
              .slice(0, 3)
          : [];
        const cIdx = Number.isInteger(r.correctIndex) && r.correctIndex >= 0 && r.correctIndex < options.length
          ? r.correctIndex
          : 0;
        const fallbackTarget = targetZh || options[cIdx]?.zh || '';
        if (!fallbackTarget) return null;
        return {
          id: String(r.id || `${lesson.id}-r${idx + 1}`),
          promptVi: String(r.promptVi || 'Trả lời nhanh tình huống bằng tiếng Trung:').trim(),
          promptZh: stripMarkup(r.promptZh || ''),
          promptPy: String(r.promptPy || '').trim(),
          targetZh: fallbackTarget,
          targetPy: String(r.targetPy || options[cIdx]?.py || '').trim(),
          keywords: Array.isArray(r.keywords) && r.keywords.length
            ? r.keywords.map((k) => stripMarkup(k)).filter(Boolean).slice(0, 4)
            : (fallbackTarget.match(/[\u4e00-\u9fff]{1,3}/g) || []).slice(0, 3),
          options: options.length >= 2 ? options : [
            { zh: fallbackTarget, py: String(r.targetPy || '').trim(), vi: 'Đáp án chuẩn' },
            { zh: '我暂时不太清楚这个问题。', py: 'Wǒ zànshí bú tài qīngchu zhège wèntí.', vi: 'Tạm thời tôi chưa rõ vấn đề này.' }
          ],
          correctIndex: cIdx,
          hintVi: String(r.hintVi || '').trim()
        };
      })
      .filter(Boolean)
      .slice(0, 3);

    if (vocab.length < 3 || dialogue.length < 2 || reflexPrompts.length < 1) {
      throw new Error('Nội dung AI tạo chưa đủ phần (cần từ vựng, hội thoại và câu hỏi phản xạ). Hãy thử lại.');
    }

    return {
      vocab,
      grammar,
      dialogue,
      reflexPrompts,
      generatedAt: Date.now()
    };
  }

  async function generateLessonWithAi(lessonId) {
    if (!depsRef) return;
    if (uiState.aiGen.loading) return;
    const dataApi = getDataApi();
    const lesson = dataApi?.getLessonById(lessonId);
    if (!lesson) return;

    if (typeof depsRef.hasAnyConfiguredApi === 'function' && !depsRef.hasAnyConfiguredApi()) {
      depsRef.showToast('Cần nạp API Key (hoặc cấu hình máy chủ) để tạo bài chi tiết HSK 5–6.');
      if (typeof depsRef.openStudioModal === 'function') {
        depsRef.openStudioModal('api');
      }
      return;
    }

    uiState.aiGen.loading = true;
    uiState.aiGen.lessonId = lessonId;
    uiState.aiGen.error = '';
    const ctrl = new AbortController();
    uiState.aiGen.abortCtrl = ctrl;
    renderActiveContainer();

    try {
      const { sys, usr } = buildHskAiPrompt(lesson);
      const res = await depsRef.callAI(sys, usr, {
        taskType: 'hsk_lesson',
        expectJson: true,
        maxTokens: 4200,
        timeoutMs: 45000,
        signal: ctrl.signal
      });
      const parsed = depsRef.extractCleanJSON(res.text);
      const normalized = normalizeGeneratedLessonPayload(parsed, lesson);
      normalized.modelUsed = res.model || '';

      const hc = ensureCourseStore(depsRef.getAppState());
      hc.generatedLessons[lessonId] = normalized;
      depsRef.saveState(true);

      uiState.aiGen.loading = false;
      uiState.aiGen.lessonId = null;
      uiState.aiGen.abortCtrl = null;

      openLessonStep(lessonId, 1);
      depsRef.playUiSfx?.('chime');
      depsRef.showToast(`Đã tạo xong & lưu vĩnh viễn bài "${lesson.title}"!`);
    } catch (err) {
      if (err?.code === 'USER_CANCELLED' || ctrl.signal.aborted) {
        uiState.aiGen.loading = false;
        uiState.aiGen.lessonId = null;
        uiState.aiGen.abortCtrl = null;
        renderActiveContainer();
        return;
      }
      uiState.aiGen.loading = false;
      uiState.aiGen.lessonId = null;
      uiState.aiGen.abortCtrl = null;
      uiState.aiGen.error = err?.message || 'Không thể tạo bài học từ AI. Vui lòng thử lại.';
      renderActiveContainer();
      if (typeof depsRef.showGlobalError === 'function') {
        depsRef.showGlobalError('Lỗi tạo bài học HSK 5–6', err);
      } else {
        depsRef.showToast(uiState.aiGen.error);
      }
    }
  }

  /* ==================== NAVIGATION & ACTIONS ==================== */

  function selectLevel(level) {
    const lv = Math.max(1, Math.min(6, Number(level) || 1));
    uiState.activeLevel = lv;
    uiState.mode = 'roadmap';
    uiState.aiGen.error = '';
    if (depsRef) {
      const hc = ensureCourseStore(depsRef.getAppState());
      hc.activeLevel = lv;
      depsRef.saveState();
    }
    depsRef?.playUiSfx?.('tap');
    renderActiveContainer();
  }

  function openLesson(lessonId) {
    if (!depsRef) return;
    stopSequentialDialogue();
    stopReflexMic(true);
    uiState.aiGen.error = '';

    const appState = depsRef.getAppState();
    const resolved = getResolvedLesson(lessonId, appState);
    if (!resolved) return;

    uiState.activeLessonId = lessonId;
    uiState.activeLevel = resolved.level;
    ensureCourseStore(appState).activeLevel = resolved.level;
    depsRef.saveState();

    if (hasDetailedContent(resolved)) {
      openLessonStep(lessonId, 1);
    } else {
      uiState.mode = 'blueprint';
      renderActiveContainer();
      depsRef.scrollMainToTop?.();
    }
    depsRef.syncHeaderTitle?.(resolved);
  }

  function openLessonStep(lessonId, stepNum) {
    stopSequentialDialogue();
    stopReflexMic(true);
    uiState.activeLessonId = lessonId;
    uiState.activeStep = Math.max(1, Math.min(4, Number(stepNum) || 1));
    uiState.mode = 'lesson';
    uiState.revealedTurns = {};
    renderActiveContainer();
    depsRef?.scrollMainToTop?.();
  }

  function backToRoadmap() {
    stopSequentialDialogue();
    stopReflexMic(true);
    abortAiGeneration();
    uiState.mode = 'roadmap';
    renderActiveContainer();
    depsRef?.syncHeaderTitle?.(null);
    depsRef?.scrollMainToTop?.();
  }

  function toggleBlindMode() {
    uiState.blindMode = !uiState.blindMode;
    uiState.revealedTurns = {};
    depsRef?.playUiSfx?.('tap');
    renderActiveContainer();
  }

  function toggleTurnReveal(turnIdx) {
    if (!uiState.blindMode) return;
    uiState.revealedTurns[turnIdx] = !uiState.revealedTurns[turnIdx];
    renderActiveContainer();
  }

  async function togglePlayAllDialogue(lessonId) {
    if (!depsRef) return;
    if (uiState.playingSeq) {
      stopSequentialDialogue();
      renderActiveContainer();
      return;
    }
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    if (!resolved || !Array.isArray(resolved.dialogue) || !resolved.dialogue.length) return;

    const token = ++uiState.seqToken;
    uiState.playingSeq = true;
    const turns = resolved.dialogue;

    for (let i = 0; i < turns.length; i++) {
      if (!uiState.playingSeq || uiState.seqToken !== token) break;
      uiState.seqActiveTurn = i;
      renderActiveContainer();

      const t = turns[i];
      await new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const safety = setTimeout(done, 14000);
        Promise.resolve(
          depsRef.speakZh(t.zh, uiState.seqRate || 1.0, t.role || t.speaker || '', {
            context: 'dialogue',
            speakerName: t.speaker || '',
            onNativeEnd: () => {
              clearTimeout(safety);
              done();
            }
          })
        ).then((res) => {
          // If NshnAudioEngine resolved synchronously without invoking onNativeEnd
          if (res && res.ok === false) {
            clearTimeout(safety);
            done();
          }
        }).catch(() => {
          clearTimeout(safety);
          done();
        });
      });

      if (!uiState.playingSeq || uiState.seqToken !== token) break;
      await new Promise((r) => setTimeout(r, 380));
    }

    if (uiState.seqToken === token) {
      uiState.playingSeq = false;
      uiState.seqActiveTurn = -1;
      renderActiveContainer();
    }
  }

  function setDialogueSeqRate(rate) {
    uiState.seqRate = Number(rate) === 0.7 ? 0.7 : 1.0;
    renderActiveContainer();
  }

  function toggleHardWord(lessonId, zh) {
    if (!depsRef) return;
    const appState = depsRef.getAppState();
    const hc = ensureCourseStore(appState);
    const clean = stripMarkup(zh);
    if (!clean) return;
    const list = Array.isArray(hc.hardWordsByLesson[lessonId]) ? hc.hardWordsByLesson[lessonId] : [];
    const idx = list.indexOf(clean);
    if (idx >= 0) {
      list.splice(idx, 1);
      depsRef.showToast(`Đã bỏ đánh dấu khó "${clean}".`);
    } else {
      list.push(clean);
      depsRef.playUiSfx?.('tap');
      depsRef.showToast(`Đã đánh dấu khó "${clean}" — sẽ tự đưa vào Sổ Tay SRS khi xong bài.`);
    }
    hc.hardWordsByLesson[lessonId] = list;
    depsRef.saveState();
    renderActiveContainer();
  }

  function quickSaveVocab(lessonId, vocabIdx) {
    if (!depsRef) return;
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const v = resolved?.vocab?.[vocabIdx];
    if (!v) return;
    const isHard = isWordMarkedHard(lessonId, v.zh, depsRef.getAppState());
    depsRef.saveVocabToNotebook({
      zh: v.zh,
      py: v.py || '',
      vi: v.vi || '',
      srsLevel: isHard ? 'hard' : 'new',
      contextSentence: v.exampleZh
        ? { zh: v.exampleZh, vi: v.exampleVi || '', chapterLabel: `HSK ${resolved.level} · Bài ${resolved.order}` }
        : null
    });
    renderActiveContainer();
  }

  function saveGrammarFrame(lessonId, grammarIdx) {
    if (!depsRef) return;
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const g = resolved?.grammar?.[grammarIdx];
    if (!g) return;
    const ex = g.examples?.[0] || {};
    depsRef.saveFrameToNotebook({
      pattern: g.pattern,
      py: g.py || '',
      vi: g.meaning || g.explanation || '',
      example: ex.zh ? `${ex.zh}${ex.vi ? ` (${ex.vi})` : ''}` : '',
      source: `HSK ${resolved.level} · Bài ${resolved.order}`
    });
  }

  function saveDialogueTurnFrame(lessonId, turnIdx) {
    if (!depsRef) return;
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const d = resolved?.dialogue?.[turnIdx];
    if (!d) return;
    depsRef.saveFrameToNotebook({
      pattern: d.zh,
      py: d.py || '',
      vi: d.vi || '',
      example: '',
      source: `HSK ${resolved.level} · Bài ${resolved.order} · ${d.speaker || 'Hội thoại'}`
    });
  }

  function openVocabWriting(lessonId, vocabIdx) {
    if (!depsRef) return;
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const v = resolved?.vocab?.[vocabIdx];
    if (!v) return;
    const ctx = v.exampleZh
      ? { zh: v.exampleZh, vi: v.exampleVi || v.vi || '', chapterLabel: `HSK ${resolved.level} · Bài ${resolved.order}` }
      : null;
    depsRef.openHanziPractice(v.zh, v.py || '', v.vi || '', ctx);
  }

  function selectReflexOption(lessonId, promptId, optIdx) {
    if (!depsRef) return;
    stopReflexMic(true);
    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const prompt = resolved?.reflexPrompts?.find((p) => p.id === promptId);
    if (!prompt) return;

    const chosen = prompt.options?.[optIdx];
    if (!chosen) return;
    const isCorrect = optIdx === Number(prompt.correctIndex || 0);
    const key = `${lessonId}:${promptId}`;

    uiState.reflexResults[key] = {
      mode: 'choice',
      passed: isCorrect,
      selectedIdx: optIdx,
      chosenCorrect: isCorrect,
      scorePct: isCorrect ? 100 : 0
    };

    depsRef.playUiSfx?.(isCorrect ? 'chime' : 'tap');
    if (isCorrect) {
      depsRef.speakZh(chosen.zh, 1.0, '', { context: 'dialogue' });
    }
    renderActiveContainer();
  }

  function startReflexMic7s(lessonId, promptId) {
    if (!depsRef) return;
    const ms = uiState.micSession;

    // If same prompt is already recording, finish early & evaluate what we captured
    if (ms.activePromptId === promptId && ms.rec) {
      clearTimeout(ms.timerId);
      clearInterval(ms.tickId);
      try { ms.rec.stop(); } catch (_) { stopReflexMic(false); }
      return;
    }

    stopSequentialDialogue();
    stopReflexMic(true);

    const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition || null;
    if (!SpeechRec) {
      depsRef.showToast('Trình duyệt không hỗ trợ Mic Web Speech zh-CN (0 API). Bạn hãy chọn đáp án A/B/C bên dưới.');
      return;
    }

    const resolved = getResolvedLesson(lessonId, depsRef.getAppState());
    const prompt = resolved?.reflexPrompts?.find((p) => p.id === promptId);
    if (!prompt) return;

    try { global.NshnAudioEngine?.stopAll?.(); } catch (_) {}
    try { if ('speechSynthesis' in global) global.speechSynthesis.cancel(); } catch (_) {}

    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    rec.interimResults = true;
    rec.maxAlternatives = 2;
    rec.continuous = true;

    let finalTranscript = '';
    let latestTranscript = '';
    let evaluated = false;

    const finalize = () => {
      if (evaluated || ms.cancelled) return;
      evaluated = true;
      clearTimeout(ms.timerId);
      clearInterval(ms.tickId);
      ms.timerId = null;
      ms.tickId = null;
      ms.rec = null;
      ms.activePromptId = null;

      const heard = (finalTranscript || latestTranscript || '').trim();
      const key = `${lessonId}:${promptId}`;
      if (!heard) {
        uiState.reflexResults[key] = {
          mode: 'mic',
          passed: false,
          scorePct: 0,
          keywordPct: 0,
          tonePct: 0,
          matchedKeywords: 0,
          totalKeywords: (prompt.keywords || []).length,
          keywordStatus: (prompt.keywords || []).map((kw) => ({ kw, hit: false })),
          heardText: ''
        };
        depsRef.showToast('Chưa nghe rõ giọng nói tiếng Trung — thử nói sát mic hoặc chọn đáp án.');
      } else {
        const res = evaluateReflexSpeechLocal(prompt, heard);
        uiState.reflexResults[key] = res;
        depsRef.playUiSfx?.(res.passed ? 'chime' : 'tap');
      }
      renderActiveContainer();
    };

    rec.onresult = (event) => {
      let interim = '';
      finalTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        const seg = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalTranscript += seg;
        else interim += seg;
      }
      latestTranscript = (finalTranscript + interim).trim();
      const liveEl = document.getElementById(`hsk-mic-live-${promptId}`);
      if (liveEl && latestTranscript) {
        liveEl.textContent = `Đang nghe: "${latestTranscript}"`;
      }
    };

    rec.onerror = (ev) => {
      if (ms.cancelled) return;
      if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
        depsRef.showToast('Hãy cấp quyền Micro để luyện phản xạ nói 7 giây.');
      }
      finalize();
    };

    rec.onend = () => {
      finalize();
    };

    ms.cancelled = false;
    ms.activePromptId = promptId;
    ms.rec = rec;
    ms.deadline = Date.now() + 7000;

    try {
      rec.start();
    } catch (e) {
      ms.rec = null;
      ms.activePromptId = null;
      depsRef.showToast('Không thể khởi động Micro: ' + (e?.message || 'lỗi thiết bị'));
      return;
    }

    ms.tickId = setInterval(() => {
      const remMs = Math.max(0, ms.deadline - Date.now());
      const badge = document.getElementById(`hsk-mic-timer-${promptId}`);
      if (badge) badge.textContent = `${(remMs / 1000).toFixed(1)}s`;
      if (remMs <= 0) {
        clearInterval(ms.tickId);
      }
    }, 100);

    ms.timerId = setTimeout(() => {
      try { rec.stop(); } catch (_) { finalize(); }
    }, 7000);

    renderActiveContainer();
  }

  function getLessonReflexScore(lesson, appState) {
    const prompts = Array.isArray(lesson?.reflexPrompts) ? lesson.reflexPrompts : [];
    let passedCount = 0;
    let answeredCount = 0;
    prompts.forEach((p) => {
      const res = uiState.reflexResults[`${lesson.id}:${p.id}`];
      if (res) {
        answeredCount++;
        if (res.passed) passedCount++;
      }
    });
    return { passedCount, answeredCount, total: prompts.length };
  }

  function completeCurrentLesson(goNextAfter = false) {
    if (!depsRef || !uiState.activeLessonId) return;
    const appState = depsRef.getAppState();
    const resolved = getResolvedLesson(uiState.activeLessonId, appState);
    if (!resolved) return;

    const hc = ensureCourseStore(appState);
    const hardWords = getHardWordsList(resolved.id, appState);
    const reflexStats = getLessonReflexScore(resolved, appState);

    // Auto-push all marked hard words into shared Sổ Tay SRS as 'hard'
    let syncedHardCount = 0;
    if (hardWords.length && Array.isArray(resolved.vocab)) {
      hardWords.forEach((hw) => {
        const match = resolved.vocab.find((v) => stripMarkup(v.zh) === hw);
        if (match) {
          depsRef.saveVocabToNotebook({
            zh: match.zh,
            py: match.py || '',
            vi: match.vi || '',
            srsLevel: 'hard',
            contextSentence: match.exampleZh
              ? { zh: match.exampleZh, vi: match.exampleVi || '', chapterLabel: `HSK ${resolved.level} · Bài ${resolved.order}` }
              : null,
            silentToast: true
          });
          syncedHardCount++;
        }
      });
    }

    hc.progressMap[resolved.id] = {
      completed: true,
      completedAt: Date.now(),
      reflexScore: reflexStats.passedCount,
      reflexTotal: reflexStats.total,
      hardCount: hardWords.length
    };
    depsRef.saveState(true);
    depsRef.playUiSfx?.('chime');

    const hardMsg = syncedHardCount > 0
      ? ` Đã đưa ${syncedHardCount} từ đánh dấu khó vào Sổ Tay SRS.`
      : '';
    depsRef.showToast(`Hoàn thành "${resolved.title}"!${hardMsg}`);

    if (goNextAfter) {
      const next = getDataApi()?.getNextLesson(resolved.id);
      if (next) {
        openLesson(next.id);
        return;
      }
      backToRoadmap();
      return;
    }

    renderActiveContainer();
  }

  function goToNextLessonFromCurrent() {
    if (!uiState.activeLessonId) return;
    const next = getDataApi()?.getNextLesson(uiState.activeLessonId);
    if (!next) {
      depsRef?.showToast('Bạn đã đi hết lộ trình HSK 1–6! Tuyệt vời!');
      backToRoadmap();
      return;
    }
    openLesson(next.id);
  }

  /* ==================== RENDERERS ==================== */

  function renderHomeSummary(containerEl, appState) {
    if (!containerEl) return;
    const stats = getCurriculumStats(appState);
    const pct = stats.totalCount > 0 ? Math.round((stats.completedCount / stats.totalCount) * 100) : 0;
    const next = stats.nextLesson;

    const levelBarsHtml = [1, 2, 3, 4, 5, 6].map((lv) => {
      const st = stats.byLevel[lv] || { total: 6, completed: 0, ready: 0 };
      const lvPct = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
      return `
        <button type="button" onclick="openHskCourseView(${lv})" class="subtle p-2 text-left hover:border-[var(--accent)] transition min-w-0">
          <div class="flex items-center justify-between gap-1 text-[11px] font-bold">
            <span style="color:var(--accent);">HSK ${lv}</span>
            <span class="tabular-nums opacity-75">${st.completed}/${st.total}</span>
          </div>
          <div class="mt-1.5 h-1.5 w-full rounded-full overflow-hidden" style="background-color: var(--border);">
            <div class="h-full rounded-full transition-all" style="width:${lvPct}%; background-color: var(--accent);"></div>
          </div>
          <div class="text-[10px] opacity-65 mt-1 truncate">${lv <= 4 ? '0 API · Offline' : (st.ready > 0 ? `${st.ready} bài AI` : 'Khung + AI')}</div>
        </button>`;
    }).join('');

    containerEl.innerHTML = `
      <div class="card p-5 sm:p-6 space-y-4 shadow-xs">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium" style="color: var(--text-muted);">
              <span class="font-bold" style="color: var(--accent);">Giáo Trình Tốc Độ</span>
              <span aria-hidden="true">·</span>
              <span>10–15 phút/bài · 4 bước thực hành</span>
              <span aria-hidden="true">·</span>
              <span>Dùng chung Sổ Tay SRS &amp; 田字格</span>
            </div>
            <h2 class="text-lg sm:text-xl font-bold leading-snug tracking-tight" style="text-wrap: balance;">
              Lộ Trình Chuẩn HSK 1–6 (HSK 1–4 Ngoại Tuyến 0 API)
            </h2>
            <p class="text-xs sm:text-sm opacity-80 leading-relaxed">
              Học nhanh từ vựng cốt lõi, mẫu câu, hội thoại ẩn/hiện đáp án và phản xạ nói 7 giây không tốn API. HSK 5–6 dùng khung có sẵn hoặc tạo chi tiết bằng AI trong 1 lượt rồi lưu vĩnh viễn.
            </p>
          </div>
          <div class="subtle px-3.5 py-2.5 text-right shrink-0">
            <div class="text-[11px] opacity-70">Tiến độ toàn khóa</div>
            <div class="text-lg font-bold tabular-nums" style="color: var(--accent);">${stats.completedCount}/${stats.totalCount} bài <span class="text-xs font-semibold opacity-75">(${pct}%)</span></div>
          </div>
        </div>

        <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
          ${levelBarsHtml}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="playUiSfx('tap'); openHskCourseView(${uiState.activeLevel || 1})" class="btn-primary px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-xs">
              <svg class="icon-svg" width="16" height="16" viewBox="0 0 24 24"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
              <span>Mở Giáo Trình HSK 1–6</span>
            </button>
            ${next ? `
              <button type="button" onclick="playUiSfx('tap'); openHskCourseLesson('${esc(next.id)}')" class="btn-outline px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5">
                <span>Học tiếp: HSK ${next.level} · Bài ${next.order}</span>
                <span aria-hidden="true">→</span>
              </button>` : ''}
          </div>
          <span class="text-[11px] opacity-65">Lưu tự động IndexedDB · Đồng bộ Sao lưu JSON</span>
        </div>
      </div>
    `;
  }

  function renderRoadmapHtml(appState) {
    const dataApi = getDataApi();
    if (!dataApi) return '<div class="p-6 text-sm">Đang tải dữ liệu giáo trình HSK...</div>';

    const levels = dataApi.getLevels();
    const activeLv = uiState.activeLevel || 1;
    const levelMeta = levels.find((m) => m.level === activeLv) || levels[0];
    const lessons = dataApi.getLessonsByLevel(activeLv);
    const stats = getCurriculumStats(appState);
    const lvStats = stats.byLevel[activeLv] || { total: 6, completed: 0, ready: 0 };
    const lvPct = lvStats.total > 0 ? Math.round((lvStats.completed / lvStats.total) * 100) : 0;

    const tabsHtml = levels.map((m) => {
      const st = stats.byLevel[m.level] || { total: 6, completed: 0 };
      const isActive = m.level === activeLv;
      return `
        <button type="button" onclick="NshnHskCourse.selectLevel(${m.level})"
          class="${isActive ? 'btn-primary' : 'btn-outline'} px-3 py-2 min-h-[44px] rounded-xl text-xs font-semibold flex flex-col items-start justify-center transition min-w-0">
          <div class="flex items-center justify-between w-full gap-2">
            <span>${esc(m.name)}</span>
            <span class="text-[10.5px] opacity-80 tabular-nums">${st.completed}/${st.total}</span>
          </div>
          <span class="text-[10px] font-normal opacity-75 truncate w-full text-left">${m.builtInOffline ? '0 API' : 'Khung + AI'}</span>
        </button>`;
    }).join('');

    const cardsHtml = lessons.map((l) => {
      const resolved = getResolvedLesson(l.id, appState);
      const completed = isLessonCompleted(l.id, appState);
      const prog = ensureCourseStore(appState).progressMap[l.id];
      const hardCount = getHardWordsList(l.id, appState).length;
      const isReady = hasDetailedContent(resolved);
      const sourceLabel = l.hasBuiltInDetail
        ? 'Offline 0 API'
        : (isReady ? 'AI đã cache vĩnh viễn' : 'Khung mẫu · Cần AI 1 lượt');

      return `
        <div class="card p-4 flex flex-col justify-between gap-3 hover:border-[var(--accent)] transition min-w-0">
          <div class="space-y-2 min-w-0">
            <div class="flex items-center justify-between gap-2 text-[11px] font-semibold" style="color: var(--text-muted);">
              <span>Bài 0${l.order} · ${l.durationMinutes || 12} phút · ${esc(l.topic)}</span>
              <span class="tabular-nums ${completed ? 'text-emerald-600 font-bold' : ''}">${completed ? 'Đã hoàn thành' : (isReady ? 'Sẵn sàng' : 'Khung')}</span>
            </div>
            <div>
              <div class="zh-font text-lg font-bold leading-snug" style="color: var(--zh-color);">${esc(l.titleZh)}</div>
              <div class="text-[11px] opacity-70">${esc(l.titlePy)}</div>
              <h3 class="font-bold text-sm sm:text-base leading-snug mt-0.5">${esc(l.title)}</h3>
            </div>
            <p class="text-xs opacity-75 leading-relaxed line-clamp-2">${esc(l.outline?.objectiveVi || '')}</p>
          </div>
          <div class="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]" style="border-color: var(--border);">
            <div class="opacity-75">
              <span>${esc(sourceLabel)}</span>
              ${prog?.completed && typeof prog.reflexScore === 'number' ? ` · <b>${prog.reflexScore}/3</b> phản xạ` : ''}
              ${hardCount > 0 ? ` · <b>${hardCount}</b> từ khó` : ''}
            </div>
            <button type="button" onclick="NshnHskCourse.openLesson('${esc(l.id)}')"
              class="${isReady ? 'btn-primary' : 'btn-outline'} px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold shrink-0">
              ${isReady ? (completed ? 'Ôn lại bài →' : 'Vào học tốc độ →') : 'Xem khung & Tạo AI →'}
            </button>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5 pb-20">
        <!-- Curriculum Header -->
        <div class="card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1 min-w-0">
              <div class="text-xs font-semibold" style="color: var(--accent);">Giáo Trình Tốc Độ · HSK 1–6</div>
              <h1 class="text-xl sm:text-2xl font-bold tracking-tight" style="text-wrap: balance;">
                ${esc(levelMeta.name)}: ${esc(levelMeta.subtitle)}
              </h1>
              <div class="text-xs opacity-75">
                Mục tiêu: ${esc(levelMeta.vocabTarget)} · ${levelMeta.builtInOffline ? 'Toàn bộ 6 bài đều có sẵn ngoại tuyến (0 API)' : 'Khung lộ trình có sẵn ngoại tuyến + Nút Tạo bài chi tiết bằng AI (1 lượt API, lưu cache vĩnh viễn)'}
              </div>
            </div>
            <div class="subtle px-3 py-2 text-right shrink-0">
              <div class="text-[11px] opacity-70">Tiến độ ${esc(levelMeta.name)}</div>
              <div class="text-base font-bold tabular-nums" style="color: var(--accent);">${lvStats.completed}/${lvStats.total} bài (${lvPct}%)</div>
            </div>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
            ${tabsHtml}
          </div>
        </div>

        <!-- Lesson Cards -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${cardsHtml}
        </div>
      </div>
    `;
  }

  function renderBlueprintHtml(lesson, appState) {
    const out = lesson.outline || {};
    const isGenerating = uiState.aiGen.loading && uiState.aiGen.lessonId === lesson.id;

    return `
      <div class="max-w-3xl mx-auto px-3 sm:px-6 py-5 space-y-4 pb-20">
        <button type="button" onclick="NshnHskCourse.backToRoadmap()" class="btn-outline px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5">
          <span>← Quay lại Lộ trình HSK ${lesson.level}</span>
        </button>

        <div class="card p-5 sm:p-6 space-y-4">
          <div class="space-y-1">
            <div class="text-xs font-semibold" style="color: var(--accent);">
              HSK ${lesson.level} · Bài ${lesson.order} · ${esc(lesson.topic)} · Khung ngoại tuyến
            </div>
            <div class="zh-font text-2xl font-bold" style="color: var(--zh-color);">${esc(lesson.titleZh)}</div>
            <div class="text-xs opacity-70">${esc(lesson.titlePy)}</div>
            <h1 class="text-xl font-bold leading-snug">${esc(lesson.title)}</h1>
          </div>

          <div class="subtle p-3.5 space-y-2 text-xs sm:text-sm">
            <div class="font-bold">Mục tiêu bài học</div>
            <p class="opacity-85 leading-relaxed">${esc(out.objectiveVi || '')}</p>
            ${out.sampleScenarioVi ? `<p class="text-xs opacity-75"><b>Bối cảnh hội thoại:</b> ${esc(out.sampleScenarioVi)}</p>` : ''}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="subtle p-3.5 space-y-2">
              <div class="text-xs font-bold" style="color: var(--accent);">Từ khóa trọng tâm dự kiến</div>
              <div class="flex flex-wrap gap-2">
                ${(out.suggestedKeywords || []).map((kw) => `
                  <button type="button" onclick="speakZh('${esc(kw)}', 1.0, '', { context: 'vocab' })" class="card px-2.5 py-1.5 rounded-lg text-sm zh-font font-semibold hover:border-[var(--accent)] transition" style="color: var(--zh-color);">
                    ${esc(kw)}
                  </button>`).join('')}
              </div>
            </div>
            <div class="subtle p-3.5 space-y-2">
              <div class="text-xs font-bold" style="color: var(--accent);">Mẫu ngữ pháp mục tiêu</div>
              <ul class="space-y-1 text-xs opacity-85 list-disc pl-4">
                ${(out.targetGrammar || []).map((g) => `<li>${esc(g)}</li>`).join('')}
              </ul>
            </div>
          </div>

          ${uiState.aiGen.error ? `
            <div class="subtle p-3 text-xs text-rose-600 font-semibold leading-relaxed">
              ${esc(uiState.aiGen.error)}
            </div>` : ''}

          <div class="pt-2 border-t flex flex-wrap items-center justify-between gap-3" style="border-color: var(--border);">
            <div class="text-xs opacity-75">Chỉ gọi AI <b>1 lần duy nhất</b> cho cả 4 bước bài học và lưu vĩnh viễn offline trên máy.</div>
            ${isGenerating ? `
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold animate-pulse" style="color: var(--accent);">Đang biên soạn trọn bài HSK ${lesson.level}...</span>
                <button type="button" onclick="NshnHskCourse.abortAndRefresh()" class="btn-outline px-3 py-2 rounded-xl text-xs font-semibold text-rose-600">Hủy</button>
              </div>` : `
              <button type="button" onclick="NshnHskCourse.generateLessonWithAi('${esc(lesson.id)}')" class="btn-primary px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2">
                <span>Tạo bài chi tiết bằng AI (1 lượt · Lưu vĩnh viễn)</span>
              </button>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderStep1Html(lesson, appState) {
    const hardList = getHardWordsList(lesson.id, appState);
    const savedSet = new Set(depsRef?.getSavedVocabSet?.() || []);

    const vocabCards = (lesson.vocab || []).map((v, idx) => {
      const cleanZh = stripMarkup(v.zh);
      const isHard = hardList.includes(cleanZh);
      const isSaved = savedSet.has(cleanZh);
      const safeZh = cleanZh.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const safeEx = stripMarkup(v.exampleZh || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

      return `
        <div class="card p-3.5 sm:p-4 space-y-2.5 min-w-0 ${isHard ? 'ring-1 ring-amber-500/60' : ''}">
          <div class="flex items-start justify-between gap-2 min-w-0">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-2">
                <span class="zh-font text-2xl font-bold leading-none" style="color: var(--zh-color);">${esc(cleanZh)}</span>
                <span class="text-xs font-semibold" style="color: var(--accent);">${esc(v.py)}</span>
                ${v.pos ? `<span class="text-[11px] opacity-60">· ${esc(v.pos)}</span>` : ''}
              </div>
              <div class="text-sm font-medium mt-1">${esc(v.vi)}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="speakZh('${esc(safeZh)}', 0.7, '', { context: 'vocab' })" class="btn-outline px-2 h-9 rounded-lg text-[11px] font-semibold" title="Nghe chậm 0.7×">0.7×</button>
              <button type="button" onclick="speakZh('${esc(safeZh)}', 1.0, '', { context: 'vocab' })" class="btn-outline px-2 h-9 rounded-lg text-[11px] font-semibold" title="Nghe chuẩn 1.0×">1.0×</button>
              <button type="button" onclick="NshnHskCourse.openVocabWriting('${esc(lesson.id)}', ${idx})" class="btn-outline px-2.5 h-9 rounded-lg text-[11px] font-semibold zh-font" title="Tập viết 田字格">田字格</button>
            </div>
          </div>

          ${v.exampleZh ? `
            <div class="subtle p-2.5 space-y-1 text-xs">
              <div class="flex items-start justify-between gap-2">
                <div class="zh-font text-sm font-medium leading-snug min-w-0 flex-1" style="color: var(--zh-color);">${esc(v.exampleZh)}</div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="speakZh('${esc(safeEx)}', 0.7, '', { context: 'dialogue' })" class="btn-outline px-1.5 py-0.5 rounded text-[10px] font-semibold">0.7×</button>
                  <button type="button" onclick="speakZh('${esc(safeEx)}', 1.0, '', { context: 'dialogue' })" class="btn-outline px-1.5 py-0.5 rounded text-[10px] font-semibold">1.0×</button>
                </div>
              </div>
              ${v.examplePy ? `<div class="opacity-70 text-[11px]">${esc(v.examplePy)}</div>` : ''}
              ${v.exampleVi ? `<div class="opacity-85">${esc(v.exampleVi)}</div>` : ''}
            </div>` : ''}

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <button type="button" onclick="NshnHskCourse.quickSaveVocab('${esc(lesson.id)}', ${idx})"
              class="${isSaved ? 'accent-soft font-bold' : 'btn-outline'} px-3 py-1.5 min-h-[36px] rounded-lg font-semibold inline-flex items-center gap-1.5"
              style="${isSaved ? 'color: var(--accent);' : ''}">
              <span>${isSaved ? 'Đã có trong Sổ Tay' : '+ Lưu Sổ Tay'}</span>
            </button>
            <button type="button" onclick="NshnHskCourse.toggleHardWord('${esc(lesson.id)}', '${esc(safeZh)}')"
              class="${isHard ? 'bg-amber-500/20 text-amber-700 font-bold' : 'btn-outline opacity-80'} px-3 py-1.5 min-h-[36px] rounded-lg font-semibold inline-flex items-center gap-1.5">
              <svg class="icon-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" ${isHard ? 'fill="currentColor"' : ''}/></svg>
              <span>${isHard ? 'Đã đánh dấu khó' : 'Đánh dấu khó'}</span>
            </button>
          </div>
        </div>`;
    }).join('');

    const grammarCards = (lesson.grammar || []).map((g, gIdx) => `
      <div class="card p-4 space-y-2.5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="zh-font text-lg font-bold" style="color: var(--zh-color);">${esc(g.pattern)}</div>
            <div class="text-xs font-semibold" style="color: var(--accent);">${esc(g.py)}${g.meaning ? ` · ${esc(g.meaning)}` : ''}</div>
          </div>
          <button type="button" onclick="NshnHskCourse.saveGrammarFrame('${esc(lesson.id)}', ${gIdx})" class="btn-outline px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0">
            + Lưu mẫu câu
          </button>
        </div>
        ${g.explanation ? `<p class="text-xs sm:text-sm opacity-85 leading-relaxed">${esc(g.explanation)}</p>` : ''}
        ${(g.examples || []).map((ex) => {
          const safeEx = stripMarkup(ex.zh).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          return `
            <div class="subtle p-2.5 text-xs space-y-0.5">
              <div class="flex items-start justify-between gap-2">
                <div class="zh-font text-sm font-medium" style="color: var(--zh-color);">${esc(ex.zh)}</div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="speakZh('${esc(safeEx)}', 0.7, '', { context: 'dialogue' })" class="btn-outline px-1.5 py-0.5 rounded text-[10px] font-semibold">0.7×</button>
                  <button type="button" onclick="speakZh('${esc(safeEx)}', 1.0, '', { context: 'dialogue' })" class="btn-outline px-1.5 py-0.5 rounded text-[10px] font-semibold">1.0×</button>
                </div>
              </div>
              <div class="opacity-70 text-[11px]">${esc(ex.py)}</div>
              <div class="opacity-85">${esc(ex.vi)}</div>
            </div>`;
        }).join('')}
      </div>`).join('');

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-bold">Bước 1 · Từ khóa &amp; Mẫu câu cốt lõi</h2>
            <p class="text-xs opacity-75">Nghe chậm/chuẩn, mở ô 田字格 tập viết, hoặc đánh dấu từ khó để tự đồng bộ Sổ Tay SRS.</p>
          </div>
          <span class="text-xs font-semibold tabular-nums opacity-75">${(lesson.vocab || []).length} từ · ${(lesson.grammar || []).length} ngữ pháp</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${vocabCards}
        </div>

        ${grammarCards ? `
          <div class="space-y-2.5 pt-2">
            <h3 class="text-sm font-bold uppercase tracking-wider opacity-75">Cấu trúc ngữ pháp cốt lõi</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${grammarCards}</div>
          </div>` : ''}

        <div class="flex justify-end pt-2">
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 2)" class="btn-primary px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold">
            Bước 2: Hội thoại chuẩn mực →
          </button>
        </div>
      </div>
    `;
  }

  function renderStep2Html(lesson) {
    const turns = Array.isArray(lesson.dialogue) ? lesson.dialogue : [];

    const turnsHtml = turns.map((t, idx) => {
      const isPlayingThis = uiState.playingSeq && uiState.seqActiveTurn === idx;
      const isRevealed = !uiState.blindMode || Boolean(uiState.revealedTurns[idx]);
      const safeZh = stripMarkup(t.zh).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

      return `
        <div class="card p-4 space-y-2 transition ${isPlayingThis ? 'ring-2 ring-[var(--accent)]' : ''}"
             ${uiState.blindMode && !isRevealed ? `onclick="NshnHskCourse.toggleTurnReveal(${idx})"` : ''}>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-bold" style="color: var(--accent);">
              ${esc(t.speaker || `Lượt ${idx + 1}`)}${t.role ? ` <span class="font-normal opacity-75">· ${esc(t.role)}</span>` : ''}
            </div>
            <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
              <button type="button" onclick="speakZh('${esc(safeZh)}', 0.7, '${esc(t.role || t.speaker || '')}', { context: 'dialogue', speakerName: '${esc(t.speaker || '')}' })" class="btn-outline px-2 h-8 rounded-lg text-[11px] font-semibold">0.7×</button>
              <button type="button" onclick="speakZh('${esc(safeZh)}', 1.0, '${esc(t.role || t.speaker || '')}', { context: 'dialogue', speakerName: '${esc(t.speaker || '')}' })" class="btn-outline px-2 h-8 rounded-lg text-[11px] font-semibold">1.0×</button>
              <button type="button" onclick="NshnHskCourse.saveDialogueTurnFrame('${esc(lesson.id)}', ${idx})" class="btn-outline px-2 h-8 rounded-lg text-[11px] font-semibold" title="Lưu câu thoại vào Sổ Tay -> Khung">+ Khung</button>
            </div>
          </div>

          <div class="zh-font text-lg sm:text-xl font-medium leading-relaxed" style="color: var(--zh-color);">${esc(t.zh)}</div>

          ${isRevealed ? `
            <div class="space-y-0.5 pt-1 border-t" style="border-color: var(--border);">
              ${t.py ? `<div class="text-xs opacity-75">${esc(t.py)}</div>` : ''}
              <div class="text-xs sm:text-sm opacity-90">${esc(t.vi)}</div>
            </div>` : `
            <div class="subtle px-3 py-2 text-xs opacity-75 cursor-pointer select-none">
              Đang ẩn Pinyin &amp; nghĩa Việt — Bấm vào lượt thoại này để kiểm tra đáp án
            </div>`}
        </div>`;
    }).join('');

    return `
      <div class="space-y-4">
        <div class="card p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-bold">Bước 2 · Hội thoại chuẩn mực (${turns.length} lượt)</h2>
            <p class="text-xs opacity-75">Áp dụng trực tiếp từ vựng &amp; cấu trúc vừa học trong ngữ cảnh tự nhiên.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="NshnHskCourse.toggleBlindMode()"
              class="${uiState.blindMode ? 'btn-primary' : 'btn-outline'} px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold">
              ${uiState.blindMode ? 'Đang ẩn đáp án (Bấm để hiện)' : 'Ẩn hỗ trợ đáp án'}
            </button>
            <div class="inline-flex rounded-xl border p-0.5" style="border-color: var(--border);">
              <button type="button" onclick="NshnHskCourse.setDialogueSeqRate(0.7)" class="px-2 py-1 rounded-lg text-xs font-semibold ${uiState.seqRate === 0.7 ? 'btn-primary' : ''}">0.7×</button>
              <button type="button" onclick="NshnHskCourse.setDialogueSeqRate(1.0)" class="px-2 py-1 rounded-lg text-xs font-semibold ${uiState.seqRate !== 0.7 ? 'btn-primary' : ''}">1.0×</button>
            </div>
            <button type="button" onclick="NshnHskCourse.togglePlayAllDialogue('${esc(lesson.id)}')"
              class="${uiState.playingSeq ? 'bg-rose-600 text-white' : 'btn-primary'} px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold">
              ${uiState.playingSeq ? 'Dừng phát đoạn' : 'Nghe cả đoạn'}
            </button>
          </div>
        </div>

        <div class="space-y-3">
          ${turnsHtml}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 1)" class="btn-outline px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold">
            ← Bước 1
          </button>
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 3)" class="btn-primary px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold">
            Bước 3: Luyện phản xạ 7 giây →
          </button>
        </div>
      </div>
    `;
  }

  function renderStep3Html(lesson, appState) {
    const prompts = Array.isArray(lesson.reflexPrompts) ? lesson.reflexPrompts : [];
    const reflexStats = getLessonReflexScore(lesson, appState);
    const activeMicId = uiState.micSession.activePromptId;

    const promptsHtml = prompts.map((p, idx) => {
      const key = `${lesson.id}:${p.id}`;
      const res = uiState.reflexResults[key] || null;
      const isRecording = activeMicId === p.id;
      const remSec = isRecording
        ? Math.max(0, (uiState.micSession.deadline - Date.now()) / 1000).toFixed(1)
        : '7.0';

      const safePromptZh = stripMarkup(p.promptZh || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const safeTargetZh = stripMarkup(p.targetZh || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

      const optionsHtml = (p.options || []).map((opt, oIdx) => {
        const chosen = res?.mode === 'choice' && res.selectedIdx === oIdx;
        const isCorrectOpt = oIdx === Number(p.correctIndex || 0);
        let btnStyle = 'btn-outline';
        if (res?.mode === 'choice') {
          if (isCorrectOpt) btnStyle = 'border-emerald-500 bg-emerald-500/15 text-emerald-700';
          else if (chosen && !isCorrectOpt) btnStyle = 'border-rose-500 bg-rose-500/15 text-rose-700';
        }
        return `
          <button type="button" onclick="NshnHskCourse.selectReflexOption('${esc(lesson.id)}', '${esc(p.id)}', ${oIdx})"
            class="w-full text-left p-3 min-h-[44px] rounded-xl border transition space-y-0.5 ${btnStyle}">
            <div class="flex items-start justify-between gap-2">
              <span class="zh-font text-base font-semibold" style="${res?.mode === 'choice' ? '' : 'color: var(--zh-color);'}">${String.fromCharCode(65 + oIdx)}. ${esc(opt.zh)}</span>
            </div>
            <div class="text-[11px] opacity-75">${esc(opt.py)}</div>
            ${res ? `<div class="text-xs opacity-90 pt-0.5">${esc(opt.vi)}</div>` : ''}
          </button>`;
      }).join('');

      let feedbackHtml = '';
      if (isRecording) {
        feedbackHtml = `
          <div class="accent-soft p-3 text-xs space-y-1">
            <div class="flex items-center justify-between font-bold" style="color: var(--accent);">
              <span>Đang thu âm tiếng Trung (0 API)...</span>
              <span id="hsk-mic-timer-${esc(p.id)}" class="tabular-nums text-sm">${remSec}s</span>
            </div>
            <div id="hsk-mic-live-${esc(p.id)}" class="opacity-80">Hãy nói câu trả lời tiếng Trung ngay bây giờ.</div>
          </div>`;
      } else if (res && res.mode === 'mic') {
        const kwBadges = (res.keywordStatus || []).map((k) => `
          <span class="px-2 py-0.5 rounded text-xs zh-font font-semibold inline-flex items-center gap-1 ${k.hit ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-600'}">
            <span>${esc(k.kw)}</span>
            ${k.hit
              ? '<svg class="icon-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
              : '<svg class="icon-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'}
          </span>`).join('');
        feedbackHtml = `
          <div class="subtle p-3 space-y-2 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold ${res.passed ? 'text-emerald-600' : 'text-amber-600'}">
                ${res.passed ? 'Đạt phản xạ 7s!' : 'Chưa khớp đủ từ khóa / thanh điệu'}
              </span>
              <span class="tabular-nums font-semibold">Từ khóa: ${res.matchedKeywords}/${res.totalKeywords} (${res.keywordPct}%) · Thanh điệu: ${res.tonePct}%</span>
            </div>
            ${res.heardText ? `<div class="opacity-85">Nghe được: <b class="zh-font text-sm">${esc(res.heardText)}</b></div>` : '<div class="opacity-75">Không nhận diện được âm thanh tiếng Trung.</div>'}
            ${kwBadges ? `<div class="flex flex-wrap items-center gap-1.5"><span>Từ khóa:</span>${kwBadges}</div>` : ''}
            <div class="pt-1.5 border-t flex flex-wrap items-center justify-between gap-2" style="border-color: var(--border);">
              <div>Gợi ý đáp án: <b class="zh-font text-sm" style="color: var(--zh-color);">${esc(p.targetZh)}</b> <span class="opacity-70">(${esc(p.targetPy)})</span></div>
              <button type="button" onclick="speakZh('${esc(safeTargetZh)}', 1.0, '', { context: 'dialogue' })" class="btn-outline px-2.5 py-1 rounded-lg text-[11px] font-semibold">Nghe mẫu</button>
            </div>
          </div>`;
      } else if (res && res.mode === 'choice') {
        feedbackHtml = `
          <div class="subtle p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold ${res.chosenCorrect ? 'text-emerald-600' : 'text-rose-600'}">
                ${res.chosenCorrect ? 'Chính xác!' : 'Chưa đúng — hãy xem gợi ý bên dưới:'}
              </span>
              ${p.hintVi ? `<span class="opacity-80 ml-1">${esc(p.hintVi)}</span>` : ''}
            </div>
            <button type="button" onclick="speakZh('${esc(safeTargetZh)}', 1.0, '', { context: 'dialogue' })" class="btn-outline px-2.5 py-1 rounded-lg text-[11px] font-semibold">Nghe câu đúng</button>
          </div>`;
      }

      return `
        <div class="card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2 text-xs font-semibold" style="color: var(--text-muted);">
            <span style="color: var(--accent);">Tình huống ${idx + 1}/${prompts.length}</span>
            <span class="tabular-nums">${res ? (res.passed ? 'Đã đạt' : 'Cần luyện thêm') : 'Chưa trả lời'}</span>
          </div>

          <div class="space-y-1.5">
            <div class="text-sm font-bold leading-snug">${esc(p.promptVi)}</div>
            ${p.promptZh ? `
              <div class="subtle p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="zh-font text-base font-medium" style="color: var(--zh-color);">${esc(p.promptZh)}</div>
                  ${p.promptPy ? `<div class="text-[11px] opacity-70">${esc(p.promptPy)}</div>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="speakZh('${esc(safePromptZh)}', 0.7, '', { context: 'dialogue' })" class="btn-outline px-2 py-1 rounded-lg text-[11px] font-semibold">0.7×</button>
                  <button type="button" onclick="speakZh('${esc(safePromptZh)}', 1.0, '', { context: 'dialogue' })" class="btn-outline px-2 py-1 rounded-lg text-[11px] font-semibold">1.0×</button>
                </div>
              </div>` : ''}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="NshnHskCourse.startReflexMic7s('${esc(lesson.id)}', '${esc(p.id)}')"
              class="${isRecording ? 'bg-rose-600 text-white' : 'btn-primary'} px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2">
              <svg class="icon-svg" width="15" height="15" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
              <span>${isRecording ? `Dừng &amp; Chấm (${remSec}s)` : 'Bấm Mic nói 7s (0 API)'}</span>
            </button>
            <span class="text-xs opacity-65">hoặc chọn đáp án đúng bên dưới:</span>
          </div>

          ${feedbackHtml}

          <div class="space-y-2">
            ${optionsHtml}
          </div>
        </div>`;
    }).join('');

    return `
      <div class="space-y-4">
        <div class="card p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-bold">Bước 3 · Luyện phản xạ 7 giây (0 API)</h2>
            <p class="text-xs opacity-75">Nói trực tiếp qua Mic (chấm từ khóa &amp; thanh điệu cục bộ) hoặc chọn nhanh phương án chuẩn.</p>
          </div>
          <div class="subtle px-3 py-1.5 text-xs font-bold tabular-nums" style="color: var(--accent);">
            Đạt ${reflexStats.passedCount}/${reflexStats.total} tình huống
          </div>
        </div>

        <div class="space-y-4">
          ${promptsHtml}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 2)" class="btn-outline px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold">
            ← Bước 2
          </button>
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 4)" class="btn-primary px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold">
            Bước 4: Hoàn thành bài →
          </button>
        </div>
      </div>
    `;
  }

  function renderStep4Html(lesson, appState) {
    const hardWords = getHardWordsList(lesson.id, appState);
    const reflexStats = getLessonReflexScore(lesson, appState);
    const completed = isLessonCompleted(lesson.id, appState);
    const nextLesson = getDataApi()?.getNextLesson(lesson.id);

    const hardWordChips = hardWords.length
      ? hardWords.map((hw) => {
          const v = (lesson.vocab || []).find((item) => stripMarkup(item.zh) === hw);
          return `
            <div class="subtle px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div>
                <span class="zh-font text-base font-bold" style="color: var(--zh-color);">${esc(hw)}</span>
                ${v?.py ? `<span class="opacity-70 ml-1">${esc(v.py)}</span>` : ''}
                ${v?.vi ? `<span class="opacity-85 ml-1">— ${esc(v.vi)}</span>` : ''}
              </div>
              <span class="text-[11px] font-bold text-amber-600">SRS: Hay quên</span>
            </div>`;
        }).join('')
      : `<div class="subtle p-3 text-xs opacity-75">Chưa có từ nào được đánh dấu khó ở Bước 1. Bạn vẫn có thể đánh dấu thêm ở Bước 1 bất cứ lúc nào.</div>`;

    return `
      <div class="space-y-4">
        <div class="card p-5 sm:p-6 space-y-4">
          <div class="space-y-1">
            <div class="text-xs font-bold" style="color: var(--accent);">Bước 4 · Tổng kết bài học</div>
            <h2 class="text-xl font-bold leading-snug">${esc(lesson.title)}</h2>
            <div class="zh-font text-lg font-semibold" style="color: var(--zh-color);">${esc(lesson.titleZh)}</div>
          </div>

          <div class="grid grid-cols-3 gap-2.5 text-center">
            <div class="subtle p-3">
              <div class="text-lg font-bold tabular-nums" style="color: var(--accent);">${(lesson.vocab || []).length}</div>
              <div class="text-[11px] opacity-75">Từ vựng cốt lõi</div>
            </div>
            <div class="subtle p-3">
              <div class="text-lg font-bold tabular-nums" style="color: var(--accent);">${reflexStats.passedCount}/${reflexStats.total}</div>
              <div class="text-[11px] opacity-75">Phản xạ 7 giây</div>
            </div>
            <div class="subtle p-3">
              <div class="text-lg font-bold tabular-nums" style="color: var(--accent);">${hardWords.length}</div>
              <div class="text-[11px] opacity-75">Từ đánh dấu khó</div>
            </div>
          </div>

          <div class="space-y-2">
            <div class="text-xs font-bold opacity-80">Từ khó sẽ tự động đưa vào Sổ Tay SRS (nhóm Hay quên):</div>
            <div class="space-y-1.5">${hardWordChips}</div>
          </div>

          <div class="pt-3 border-t flex flex-wrap items-center gap-2.5" style="border-color: var(--border);">
            <button type="button" onclick="NshnHskCourse.completeCurrentLesson(false)" class="btn-primary px-5 py-3 min-h-[44px] rounded-xl text-sm font-semibold">
              ${completed ? 'Cập nhật hoàn thành &amp; Đồng bộ SRS' : 'Hoàn thành bài &amp; Đưa từ khó vào Sổ Tay'}
            </button>
            ${nextLesson ? `
              <button type="button" onclick="NshnHskCourse.completeCurrentLesson(true)" class="btn-outline px-4 py-3 min-h-[44px] rounded-xl text-sm font-semibold" style="border-color: var(--accent); color: var(--accent);">
                Hoàn thành &amp; Sang bài tiếp theo (HSK ${nextLesson.level} · Bài ${nextLesson.order}) →
              </button>` : `
              <button type="button" onclick="NshnHskCourse.backToRoadmap()" class="btn-outline px-4 py-3 min-h-[44px] rounded-xl text-sm font-semibold">
                Về bảng Lộ trình HSK
              </button>`}
          </div>
        </div>

        <div class="flex justify-start">
          <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', 3)" class="btn-outline px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold">
            ← Quay lại Bước 3
          </button>
        </div>
      </div>
    `;
  }

  function renderLessonHtml(lesson, appState) {
    const stepLabels = [
      { n: 1, title: '1. Từ & Mẫu câu' },
      { n: 2, title: '2. Hội thoại' },
      { n: 3, title: '3. Phản xạ 7s' },
      { n: 4, title: '4. Hoàn thành' }
    ];

    const stepperHtml = stepLabels.map((s) => {
      const active = uiState.activeStep === s.n;
      return `
        <button type="button" onclick="NshnHskCourse.openLessonStep('${esc(lesson.id)}', ${s.n})"
          class="${active ? 'btn-primary' : 'btn-outline'} px-2.5 py-2 min-h-[42px] rounded-xl text-[11px] sm:text-xs font-semibold text-center truncate">
          ${s.title}
        </button>`;
    }).join('');

    let stepBody = '';
    if (uiState.activeStep === 1) stepBody = renderStep1Html(lesson, appState);
    else if (uiState.activeStep === 2) stepBody = renderStep2Html(lesson);
    else if (uiState.activeStep === 3) stepBody = renderStep3Html(lesson, appState);
    else stepBody = renderStep4Html(lesson, appState);

    return `
      <div class="max-w-4xl mx-auto px-3 sm:px-6 py-4 space-y-4 pb-20">
        <!-- Compact Lesson Header & Stepper -->
        <div class="card p-3.5 sm:p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <button type="button" onclick="NshnHskCourse.backToRoadmap()" class="btn-outline px-2.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold shrink-0">
                ← HSK ${lesson.level}
              </button>
              <div class="min-w-0">
                <div class="text-[11px] opacity-70 truncate">Bài 0${lesson.order} · ${esc(lesson.topic)} · ${lesson.contentSource === 'offline' ? 'Offline 0 API' : 'AI đã lưu cache'}</div>
                <div class="font-bold text-sm sm:text-base truncate"><span class="zh-font" style="color: var(--zh-color);">${esc(lesson.titleZh)}</span> · ${esc(lesson.title)}</div>
              </div>
            </div>
            ${!lesson.hasBuiltInDetail ? `
              <button type="button" onclick="NshnHskCourse.generateLessonWithAi('${esc(lesson.id)}')" class="btn-outline px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0" title="Tạo lại nội dung bài này bằng AI (1 lượt)">
                Tạo lại AI
              </button>` : ''}
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            ${stepperHtml}
          </div>
        </div>

        ${stepBody}
      </div>
    `;
  }

  function renderView(containerEl, appState, deps) {
    if (deps) depsRef = deps;
    if (!containerEl) return;

    if (uiState.mode === 'lesson' && uiState.activeLessonId) {
      const resolved = getResolvedLesson(uiState.activeLessonId, appState);
      if (resolved && hasDetailedContent(resolved)) {
        containerEl.innerHTML = renderLessonHtml(resolved, appState);
        return;
      }
      uiState.mode = 'blueprint';
    }

    if (uiState.mode === 'blueprint' && uiState.activeLessonId) {
      const resolved = getResolvedLesson(uiState.activeLessonId, appState);
      if (resolved) {
        if (hasDetailedContent(resolved)) {
          uiState.mode = 'lesson';
          containerEl.innerHTML = renderLessonHtml(resolved, appState);
          return;
        }
        containerEl.innerHTML = renderBlueprintHtml(resolved, appState);
        return;
      }
    }

    uiState.mode = 'roadmap';
    containerEl.innerHTML = renderRoadmapHtml(appState);
  }

  function renderActiveContainer() {
    if (!depsRef) return;
    const containerEl = depsRef.getContainerEl();
    const appState = depsRef.getAppState();
    if (containerEl) {
      renderView(containerEl, appState, depsRef);
    }
  }

  function abortAndRefresh() {
    abortAiGeneration();
    renderActiveContainer();
  }

  function setInitialMode(level, lessonId = null) {
    if (level >= 1 && level <= 6) uiState.activeLevel = Number(level);
    if (lessonId) {
      uiState.activeLessonId = lessonId;
      uiState.activeStep = 1;
      uiState.mode = 'lesson';
    } else {
      uiState.mode = 'roadmap';
    }
  }

  global.NshnHskCourse = {
    ensureCourseStore,
    getCurriculumStats,
    getResolvedLesson,
    renderHomeSummary,
    renderView,
    selectLevel,
    openLesson,
    openLessonStep,
    backToRoadmap,
    toggleBlindMode,
    toggleTurnReveal,
    togglePlayAllDialogue,
    setDialogueSeqRate,
    toggleHardWord,
    quickSaveVocab,
    saveGrammarFrame,
    saveDialogueTurnFrame,
    openVocabWriting,
    selectReflexOption,
    startReflexMic7s,
    completeCurrentLesson,
    goToNextLessonFromCurrent,
    generateLessonWithAi,
    abortAndRefresh,
    setInitialMode,
    cleanup
  };
})(typeof window !== 'undefined' ? window : globalThis);
