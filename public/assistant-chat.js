/* ============================================================================
 * 人生汉语 — MULTI-SESSION AI ASSISTANT STORE & PROMPT BUILDER (assistant-chat.js)
 * Manages durable multi-turn sessions (IndexedDB + localStorage via appState),
 * legacy migration, active story/chapter context attachment, and deletion flows.
 * ============================================================================ */
(function (global) {
  'use strict';

  const MAX_SESSIONS = 40;
  const MAX_MESSAGES_PER_SESSION = 120;
  const MAX_HISTORY_TURNS = 14;
  const DEFAULT_SESSION_TITLE = 'Cuộc trò chuyện mới';

  function stripMarkupLight(str) {
    let text = String(str == null ? '' : str);
    let prev = '';
    let guard = 0;
    while (text !== prev && guard < 6) {
      prev = text;
      text = text.replace(/\{\{([^{}]*)\}\}/g, function (_, inner) {
        return String(inner || '').split('|')[0].trim();
      });
      guard++;
    }
    text = text.replace(/\{\{|\}\}/g, '');
    text = text.replace(
      /([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+(?=[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g,
      '$1'
    );
    return text.replace(/\s+/g, ' ').trim();
  }

  function genId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function buildTitleFromText(text) {
    const clean = stripMarkupLight(text);
    if (!clean) return DEFAULT_SESSION_TITLE;
    return clean.length > 44 ? clean.slice(0, 44).trim() + '…' : clean;
  }

  function normalizeMessage(m) {
    if (!m || typeof m !== 'object') return null;
    const role = m.role === 'user' ? 'user' : 'assistant';
    const text = String(m.text || '').trim();
    if (!text) return null;
    return {
      id: m.id || genId('msg'),
      role,
      text,
      zhSpeech: m.zhSpeech ? String(m.zhSpeech) : '',
      correctionTip: m.correctionTip && typeof m.correctionTip === 'object' ? m.correctionTip : null,
      appliedNote: m.appliedNote ? String(m.appliedNote) : '',
      isError: Boolean(m.isError),
      retryText: m.retryText ? String(m.retryText) : '',
      createdAt: Number(m.createdAt) || Date.now()
    };
  }

  function normalizeSession(s) {
    if (!s || typeof s !== 'object') return null;
    const messages = Array.isArray(s.messages)
      ? s.messages.map(normalizeMessage).filter(Boolean).slice(-MAX_MESSAGES_PER_SESSION)
      : [];
    const firstUserMsg = messages.find((m) => m.role === 'user');
    const rawTitle = String(s.title || '').trim();
    const title = rawTitle && rawTitle !== DEFAULT_SESSION_TITLE
      ? rawTitle
      : (firstUserMsg ? buildTitleFromText(firstUserMsg.text) : DEFAULT_SESSION_TITLE);
    const createdAt = Number(s.createdAt) || (messages[0]?.createdAt) || Date.now();
    const updatedAt = Number(s.updatedAt) || (messages[messages.length - 1]?.createdAt) || createdAt;
    return {
      id: String(s.id || genId('asst')),
      title,
      createdAt,
      updatedAt,
      lifeId: s.lifeId ? String(s.lifeId) : null,
      lifeTitle: s.lifeTitle ? String(s.lifeTitle) : '',
      messages
    };
  }

  function sortSessionsDesc(sessions) {
    sessions.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  }

  function makeEmptySession(opts) {
    const now = Date.now();
    return {
      id: genId('asst'),
      title: DEFAULT_SESSION_TITLE,
      createdAt: now,
      updatedAt: now,
      lifeId: opts && opts.lifeId ? String(opts.lifeId) : null,
      lifeTitle: opts && opts.lifeTitle ? String(opts.lifeTitle) : '',
      messages: []
    };
  }

  function ensureAssistantStore(state) {
    if (!state || typeof state !== 'object') {
      return { activeSessionId: null, sessions: [] };
    }
    if (!state.assistant || typeof state.assistant !== 'object') {
      state.assistant = { activeSessionId: null, sessions: [] };
    }

    let sessions = Array.isArray(state.assistant.sessions)
      ? state.assistant.sessions.map(normalizeSession).filter(Boolean)
      : [];

    // Seamless one-time migration from legacy per-life assistantChat arrays
    if (!sessions.length && Array.isArray(state.lives)) {
      state.lives.forEach((life) => {
        if (Array.isArray(life.assistantChat) && life.assistantChat.length) {
          const migratedMsgs = life.assistantChat.map(normalizeMessage).filter(Boolean);
          if (migratedMsgs.length) {
            const firstUser = migratedMsgs.find((m) => m.role === 'user');
            sessions.push({
              id: `asst_legacy_${life.id || genId('life')}`,
              title: firstUser ? buildTitleFromText(firstUser.text) : (life.title || 'Trò chuyện trước đây'),
              createdAt: Number(life.updatedAt) || Date.now(),
              updatedAt: Number(life.updatedAt) || Date.now(),
              lifeId: life.id || null,
              lifeTitle: life.title || '',
              messages: migratedMsgs.slice(-MAX_MESSAGES_PER_SESSION)
            });
          }
        }
      });
    }

    sortSessionsDesc(sessions);
    sessions = sessions.slice(0, MAX_SESSIONS);

    if (!sessions.length) {
      sessions.push(makeEmptySession());
    }

    let activeId = state.assistant.activeSessionId;
    if (!activeId || !sessions.some((s) => s.id === activeId)) {
      activeId = sessions[0].id;
    }

    state.assistant = {
      activeSessionId: activeId,
      sessions
    };
    return state.assistant;
  }

  function getActiveSession(state) {
    const store = ensureAssistantStore(state);
    let active = store.sessions.find((s) => s.id === store.activeSessionId);
    if (!active) {
      active = store.sessions[0] || makeEmptySession();
      if (!store.sessions.length) store.sessions.push(active);
      store.activeSessionId = active.id;
    }
    return active;
  }

  function createSession(state, opts) {
    const store = ensureAssistantStore(state);
    const options = opts && typeof opts === 'object' ? opts : {};
    const current = store.sessions.find((s) => s.id === store.activeSessionId) || store.sessions[0] || null;

    // If current session is already brand-new & empty, reuse it cleanly
    if (options.reuseIfEmpty !== false && current && current.messages.length === 0) {
      current.updatedAt = Date.now();
      if (options.lifeId !== undefined) current.lifeId = options.lifeId || null;
      if (options.lifeTitle !== undefined) current.lifeTitle = options.lifeTitle || '';
      sortSessionsDesc(store.sessions);
      store.activeSessionId = current.id;
      return { session: current, reused: true };
    }

    const created = makeEmptySession(options);
    store.sessions.unshift(created);
    if (store.sessions.length > MAX_SESSIONS) {
      store.sessions = store.sessions.slice(0, MAX_SESSIONS);
    }
    store.activeSessionId = created.id;
    return { session: created, reused: false };
  }

  function selectSession(state, sessionId) {
    const store = ensureAssistantStore(state);
    const found = store.sessions.find((s) => s.id === sessionId);
    if (!found) return null;
    store.activeSessionId = found.id;
    return found;
  }

  function deleteSession(state, sessionId) {
    const store = ensureAssistantStore(state);
    const idx = store.sessions.findIndex((s) => s.id === sessionId);
    if (idx < 0) {
      const current = store.sessions.find((s) => s.id === store.activeSessionId) || store.sessions[0];
      return { deleted: false, activeSession: current };
    }

    const wasActive = store.activeSessionId === sessionId;
    store.sessions.splice(idx, 1);

    let createdFresh = false;
    if (!store.sessions.length) {
      const fresh = makeEmptySession();
      store.sessions.push(fresh);
      store.activeSessionId = fresh.id;
      createdFresh = true;
    } else if (wasActive) {
      sortSessionsDesc(store.sessions);
      store.activeSessionId = store.sessions[0].id;
    }

    const active = store.sessions.find((s) => s.id === store.activeSessionId) || store.sessions[0];
    return {
      deleted: true,
      createdFresh,
      activeSession: active
    };
  }

  function clearAllSessions(state, opts) {
    const store = ensureAssistantStore(state);
    const fresh = makeEmptySession(opts);
    store.sessions = [fresh];
    store.activeSessionId = fresh.id;
    return fresh;
  }

  function appendMessage(state, sessionId, msgInput) {
    const store = ensureAssistantStore(state);
    let session = store.sessions.find((s) => s.id === sessionId)
      || store.sessions.find((s) => s.id === store.activeSessionId)
      || store.sessions[0];
    if (!session) {
      session = makeEmptySession();
      store.sessions.unshift(session);
    }
    const msg = normalizeMessage(msgInput);
    if (!msg) return null;

    session.messages.push(msg);
    if (session.messages.length > MAX_MESSAGES_PER_SESSION) {
      session.messages = session.messages.slice(-MAX_MESSAGES_PER_SESSION);
    }
    session.updatedAt = msg.createdAt;
    if (msg.role === 'user' && (!session.title || session.title === DEFAULT_SESSION_TITLE)) {
      session.title = buildTitleFromText(msg.text);
    }
    sortSessionsDesc(store.sessions);
    store.activeSessionId = session.id;
    return msg;
  }

  function buildReadingContext(life, currentView, settings, normalizeDensity) {
    if (currentView !== 'story' || !life) return null;
    const chapters = Array.isArray(life.chapters) ? life.chapters : [];
    const lastCh = chapters.length ? chapters[chapters.length - 1] : null;
    const hsk = life.config?.hsk || settings?.hskLevel || 'HSK 2';
    const density = typeof normalizeDensity === 'function'
      ? normalizeDensity(life.config?.density ?? settings?.hanDensity ?? 30)
      : Number(life.config?.density ?? settings?.hanDensity ?? 30);

    let excerpt = '';
    if (lastCh && Array.isArray(lastCh.blocks) && lastCh.blocks.length) {
      excerpt = lastCh.blocks
        .slice(-4)
        .map((b) => {
          if (b.type === 'dialogue') {
            return `${b.speaker || 'Nhân vật'}: "${stripMarkupLight(b.zhRaw || b.zh || '')}" (${stripMarkupLight(b.vi || '')})`;
          }
          return stripMarkupLight(b.text || '');
        })
        .filter(Boolean)
        .join('\n')
        .slice(0, 520);
    } else if (life.opening) {
      excerpt = stripMarkupLight(life.opening).slice(0, 360);
    }

    const npcSummary = (Array.isArray(life.npcs) ? life.npcs : [])
      .slice(0, 6)
      .map((n) => `${n.nameVi} (${n.nameZh}): ${n.role}, thiện cảm ${n.affection}/100, tâm lý: ${n.psychology}`)
      .join('\n');

    return {
      lifeId: life.id,
      lifeTitle: life.title || 'Cuộc đời hiện tại',
      protagonistNameVi: life.protagonist?.nameVi || '',
      protagonistNameZh: life.protagonist?.nameZh || '',
      protagonistRole: life.protagonist?.role || '',
      hsk,
      density,
      chapterNumber: lastCh ? (lastCh.number || chapters.length) : 0,
      chapterTitle: lastCh ? stripMarkupLight(lastCh.title || '') : '',
      currentStage: stripMarkupLight(life.storyState?.currentStage || life.opening || '').slice(0, 260),
      excerpt,
      npcSummary
    };
  }

  function buildPromptPayload(params) {
    const session = params.session;
    const ctx = params.readingContext;
    const settings = params.settings || {};
    const normalizeDensity = params.normalizeDensity;

    const hsk = ctx?.hsk || settings.hskLevel || 'HSK 2';
    const dens = ctx?.density ?? (typeof normalizeDensity === 'function'
      ? normalizeDensity(settings.hanDensity ?? 30)
      : Number(settings.hanDensity ?? 30));

    const recentMessages = (session?.messages || [])
      .filter((m) => !m.isError)
      .slice(-MAX_HISTORY_TURNS)
      .map((m) => `${m.role === 'user' ? 'Người dùng' : 'AI助手'}: ${stripMarkupLight(m.text)}`)
      .join('\n');

    if (ctx) {
      const sys = `Bạn là AI助手 — trợ lý tiếng Trung thông minh, thân thiện kiêm cộng sự đạo diễn của truyện "${ctx.lifeTitle}".
NGUYÊN TẮC TRẢ LỜI:
1. Duy trì mạch hội thoại nhiều lượt tự nhiên, sát ngữ cảnh chương đang đọc, giải thích rõ ràng khi người dùng hỏi từ vựng/ngữ pháp/cách diễn đạt, hoặc đối đáp tiếng Trung thực tế theo trình độ ${hsk} (mật độ tiếng Trung khoảng ${dens}%).
2. Mọi từ/cụm tiếng Trung trong "reply" và "correctionTip.naturalZh" bọc theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}} (từng cụm từ ngắn 1-4 chữ Hán, tuyệt đối không bọc cả câu dài vào 1 ngoặc kép).
3. Nếu người dùng viết tiếng Trung chưa tự nhiên, trả lời mượt mà trong "reply" và đặt gợi ý chỉnh ngắn gọn vào "correctionTip" (để trống nếu không cần).
4. Chỉ điền "setDirective", "addCausalSeed", hoặc "npcEdits" khi người dùng thực sự yêu cầu chỉnh cốt truyện chương tới hoặc sửa NPC; nếu chỉ trò chuyện/hỏi bài thì để rỗng.
Trả về DUY NHẤT JSON hợp lệ:
{
  "reply": "Câu trả lời tự nhiên, rõ ràng, sát ngữ cảnh chương đang đọc",
  "zhSpeech": "Phần câu tiếng Trung liền mạch trong reply (nếu có) để phát âm zh-CN",
  "correctionTip": { "naturalZh": "", "note": "" },
  "setDirective": "",
  "addCausalSeed": "",
  "npcEdits": []
}`;
      const usr = `[NGỮ CẢNH ĐANG ĐỌC]
- Cuộc đời: ${ctx.lifeTitle}
- Nhân vật chính: ${ctx.protagonistNameVi} (${ctx.protagonistNameZh}) · ${ctx.protagonistRole}
- Chương hiện tại: ${ctx.chapterNumber > 0 ? `Chương ${ctx.chapterNumber}${ctx.chapterTitle ? ` — ${ctx.chapterTitle}` : ''}` : 'Chưa khởi tạo chương 1'}
- Giai đoạn: ${ctx.currentStage || '(Mới bắt đầu)'}
- Trích đoạn gần nhất:
${ctx.excerpt || '(Chưa có)'}
- NPC nổi bật:
${ctx.npcSummary || '(Chưa có)'}

[LỊCH SỬ HỘI THOẠI PHIÊN HIỆN TẠI]
${recentMessages}`;
      return { sys, usr };
    }

    const sys = `Bạn là AI助手 của ứng dụng học tiếng Trung 「人生汉语」 — trợ lý trò chuyện, giải thích từ vựng/ngữ pháp, luyện phản xạ giao tiếp tiếng Trung thân thiện và chính xác.
NGUYÊN TẮC TRẢ LỜI:
1. Trò chuyện nhiều lượt tự nhiên, ghi nhớ mạch câu chuyện trước đó trong phiên. Hỗ trợ giải thích câu/từ, đặt ví dụ thực tế, dịch thuật, sửa câu hoặc luyện hội thoại theo trình độ ${hsk} (mật độ tiếng Trung khoảng ${dens}% khi đối đáp song ngữ, hoặc toàn tiếng Trung nếu người dùng yêu cầu).
2. Mọi từ/cụm tiếng Trung trong "reply" và "correctionTip.naturalZh" bọc theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}} (mỗi cụm 1-4 chữ Hán, không bọc cả câu dài vào một cặp ngoặc).
3. Nếu người dùng viết câu tiếng Trung có thể diễn đạt tự nhiên hơn, đặt gợi ý vào "correctionTip" (để trống nếu không cần).
Trả về DUY NHẤT JSON hợp lệ:
{
  "reply": "Câu trả lời tự nhiên, rõ ràng và hữu ích",
  "zhSpeech": "Phần câu tiếng Trung liền mạch trong reply (nếu có) để phát âm zh-CN",
  "correctionTip": { "naturalZh": "", "note": "" }
}`;
    const usr = `[LỊCH SỬ HỘI THOẠI PHIÊN HIỆN TẠI]
${recentMessages}`;
    return { sys, usr };
  }

  function formatSessionTime(ts) {
    const t = Number(ts) || 0;
    if (!t) return '';
    const diffMs = Date.now() - t;
    if (diffMs < 60 * 1000) return 'Vừa xong';
    if (diffMs < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diffMs / 60000))} phút trước`;
    const d = new Date(t);
    const now = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    if (d.toDateString() === now.toDateString()) {
      return `Hôm nay ${hh}:${mm}`;
    }
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mo} ${hh}:${mm}`;
  }

  global.NshnAssistantStore = {
    DEFAULT_SESSION_TITLE,
    ensureAssistantStore,
    getActiveSession,
    createSession,
    selectSession,
    deleteSession,
    clearAllSessions,
    appendMessage,
    buildReadingContext,
    buildPromptPayload,
    formatSessionTime,
    stripMarkupLight
  };
})(typeof window !== 'undefined' ? window : globalThis);
