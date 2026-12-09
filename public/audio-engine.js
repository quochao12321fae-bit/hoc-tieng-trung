/**
 * Nhan Sinh Han Ngu (人生汉语) — Smart Dual-Path Mandarin Audio Engine
 *
 * Architecture:
 * 1. Short words / phrases (<= 4 Hanzi) or Vocab / Word-Inspect / Sổ Tay:
 *    -> Instant native zh-CN pronunciation (zero API call, zero latency, crisp 4 tones).
 * 2. Long character dialogue / Hán 100% narratives / AI Assistant replies (> 4 Hanzi):
 *    -> Flexible Voice Persona (`auto` per-speaker memory, `manual` chosen AI voice, or `device_only`),
 *    -> Supports single-speaker (`gemini-3.8-flash-lite-tts` / `gemini-2.5-flash-preview-tts`)
 *       and 1-call dual-speaker (`gemini-3.8-flash-tts`) with clean fallback,
 *    -> Stored directly as a Blob in IndexedDB (`audio_cache`) keyed by `text + voice + role`,
 *    -> Replayed instantaneously offline with live `audio.playbackRate` (0.7x / 1.0x / 1.15x),
 *    -> Automatic seamless fallback to device `zh-CN` speechSynthesis when offline, missing key, or throttled.
 * 3. Subtle procedural Web Audio API UI sound effects (`tap`, `page`, `chime`),
 *    auto-silenced whenever the microphone is active or Chinese speech/audio is playing.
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
  const GEMINI_MULTI_SPEAKER_MODEL = 'gemini-3.8-flash-tts';

  const AVAILABLE_AI_VOICES = [
    { id: 'Kore', label: 'Kore (Nữ · Ấm áp, rõ chữ)', gender: 'female', style: 'warm' },
    { id: 'Zephyr', label: 'Zephyr (Nữ · Trẻ trung, sáng)', gender: 'female', style: 'bright' },
    { id: 'Aoede', label: 'Aoede (Nữ · Dịu dàng, truyền cảm)', gender: 'female', style: 'gentle' },
    { id: 'Leda', label: 'Leda (Nữ · Điềm tĩnh, trang nhã)', gender: 'female', style: 'composed' },
    { id: 'Charon', label: 'Charon (Nam · Trầm ổn, điềm đạm)', gender: 'male', style: 'calm' },
    { id: 'Puck', label: 'Puck (Nam · Trẻ trung, linh hoạt)', gender: 'male', style: 'young' },
    { id: 'Fenrir', label: 'Fenrir (Nam · Trưởng thành, uy nghiêm)', gender: 'male', style: 'elder' },
    { id: 'Orus', label: 'Orus (Nam · Chững chạc, rõ ràng)', gender: 'male', style: 'steady' }
  ];
  const VALID_VOICE_IDS = new Set(AVAILABLE_AI_VOICES.map((v) => v.id));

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

  // Shared Web Audio API context for subtle zero-asset UI sound effects
  let uiSfxCtx = null;
  let lastUiSfxAt = 0;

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

  /* ==================== TEXT CLEANING & FLEXIBLE VOICE PERSONA ==================== */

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

  function normalizeSpeakerKey(speakerName = '') {
    return stripRubyMarkup(speakerName)
      .toLowerCase()
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .slice(0, 40);
  }

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shouldUseApiTts(cleanText, options = {}, audioSettings = {}) {
    const voiceMode = String(audioSettings.voiceMode || 'auto').toLowerCase();
    if (voiceMode === 'device_only' || audioSettings.useApiForLongDialogue === false) {
      return { useApi: false, reason: 'device_only_mode' };
    }
    const ctx = String(options.context || 'auto').toLowerCase();
    if (
      ctx === 'vocab' ||
      ctx === 'inspect' ||
      ctx === 'drill' ||
      ctx === 'reflex' ||
      ctx === 'short' ||
      ctx === 'weakness' ||
      ctx === 'pronunciation'
    ) {
      return { useApi: false, reason: 'vocab_instant' };
    }
    const hanziCount = countHanzi(cleanText);
    // 1-2 Hanzi or short words (<= 4 Hanzi) ALWAYS use device zh-CN (0 API calls, instant, no cutoff)
    if (hanziCount <= 2) {
      return { useApi: false, reason: 'short_phrase' };
    }
    if (ctx === 'suggestion' && hanziCount >= 3) {
      return { useApi: true, reason: 'suggestion_dialogue', hanziCount };
    }
    if (hanziCount <= SHORT_HANZI_LIMIT) {
      return { useApi: false, reason: 'short_phrase' };
    }
    return { useApi: true, reason: 'long_dialogue', hanziCount };
  }

  function resolveVoicePersona(roleHint = '', toneHint = '', context = 'dialogue', cleanText = '', audioSettings = {}) {
    const voiceMode = String(audioSettings?.voiceMode || 'auto').toLowerCase();
    const manualVoice = VALID_VOICE_IDS.has(audioSettings?.manualVoice) ? audioSettings.manualVoice : '';
    const speakerName = String(audioSettings?.speakerName || '').trim();
    const speakerKey = normalizeSpeakerKey(speakerName || String(roleHint || '').split(/[·\-–|]/)[0]);
    const speakerMap = audioSettings?.speakerVoiceMap && typeof audioSettings.speakerVoiceMap === 'object'
      ? audioSettings.speakerVoiceMap
      : null;

    const h = `${speakerName} ${roleHint || ''} ${toneHint || ''}`.toLowerCase();

    const isNarrator = context === 'narrative' || /(dẫn chuyện|người kể|narrator|旁白)/i.test(h);
    const isFemale = /(^|[\s,·(\[-])(nữ|cô|chị|em gái|sư tỷ|sư muội|tiểu thư|bà|mẹ|phu nhân|công chúa|hoàng hậu|thư ký|nữ chính|trợ lý|tiên tử|miss|ms\.?|lady|female|女|姐|妹|阿姨|妈妈|夫人|小姐|师姐|师妹|姑娘|仙子)/i.test(h);
    const isMale = /(^|[\s,·(\[-])(nam|anh|sếp|tổng|giám đốc|chủ tịch|sư huynh|sư đệ|lão|ông|sư phụ|trưởng lão|đạo hữu|công tử|thiếu gia|chú|bác|cha|bố|thầy|tiền bối|nam chính|hàn lập|tán tu|chưởng quầy|đạo trưởng|mr\.?|sir|male|男|哥|弟|叔|爷|爸|总|师兄|师弟|公子|少爷|前辈|长老|韩立|掌柜)/i.test(h);
    const isElder = /(trưởng bối|lão|sư phụ|trưởng lão|ông|bà|tiền bối|đạo trưởng|前辈|长老|老|师父)/i.test(h);
    const isYoung = /(trẻ|em|tiểu|muội|đệ|thiếu|sinh viên|thực tập|cậu|nhóc|小|妹|弟)/i.test(h);
    const isAuthoritative = /(sếp|tổng|giám đốc|chủ tịch|lạnh|nghiêm|uy nghiêm|trầm|sư phụ|trưởng lão|tức giận|cảnh cáo|đối thủ|âm hiểm|sát khí)/i.test(h);
    const isWarm = /(ấm áp|dịu dàng|cười|thân thiện|nhẹ nhàng|vui|trợ lý|assistant)/i.test(h);

    let voiceName = '';
    let roleBucket = 'neutral_clear';
    let styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), clear standard 4 tones, natural expressive delivery';
    let newlyAssigned = false;

    // Mode 1: Manual user-selected AI voice
    if (voiceMode === 'manual' && manualVoice) {
      voiceName = manualVoice;
      roleBucket = `manual_${manualVoice.toLowerCase()}`;
      styleDesc = isNarrator
        ? 'Natural Mainland Mandarin Chinese (zh-CN), calm clear literary narration with measured pacing'
        : 'Natural Mainland Mandarin Chinese (zh-CN), clear standard 4 tones, natural conversational pacing';
    } else {
      // Mode 2: Auto — reuse remembered speaker voice if already mapped
      if (speakerKey && speakerMap && VALID_VOICE_IDS.has(speakerMap[speakerKey])) {
        voiceName = speakerMap[speakerKey];
        roleBucket = `speaker_${voiceName.toLowerCase()}`;
      }

      if (context === 'assistant') {
        if (!voiceName) voiceName = 'Aoede';
        roleBucket = 'assistant_partner';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), friendly warm language partner, clear crisp pronunciation';
      } else if (isNarrator) {
        if (!voiceName) voiceName = 'Orus';
        roleBucket = 'narrator_story';
        styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), calm clear storytelling narration, steady measured cadence';
      } else if (isMale && !isFemale) {
        if (isElder) {
          if (!voiceName) voiceName = 'Fenrir';
          roleBucket = 'male_elder';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), seasoned calm mature male voice, measured deliberate pacing';
        } else if (isAuthoritative) {
          if (!voiceName) voiceName = 'Charon';
          roleBucket = 'male_calm';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), composed authoritative male voice, steady natural cadence';
        } else if (isYoung) {
          if (!voiceName) voiceName = 'Puck';
          roleBucket = 'male_young';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), lively youthful male voice, natural expressive delivery';
        } else {
          if (!voiceName) {
            const malePool = ['Charon', 'Orus', 'Puck'];
            voiceName = malePool[hashString(speakerKey || h) % malePool.length];
          }
          roleBucket = 'male_standard';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), clear natural male voice, realistic dialogue cadence';
        }
      } else if (isFemale) {
        if (isYoung) {
          if (!voiceName) voiceName = 'Zephyr';
          roleBucket = 'female_young';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), bright youthful female voice, lively natural intonation';
        } else if (isAuthoritative || isElder) {
          if (!voiceName) voiceName = 'Leda';
          roleBucket = 'female_composed';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), poised refined female voice, calm articulate delivery';
        } else {
          if (!voiceName) {
            const femalePool = ['Kore', 'Aoede', 'Zephyr', 'Leda'];
            voiceName = femalePool[hashString(speakerKey || h) % femalePool.length];
          }
          roleBucket = 'female_warm';
          styleDesc = 'Natural Mainland Mandarin Chinese (zh-CN), warm clear female voice, expressive conversational tone';
        }
      } else {
        // Ambiguous gender: diversify deterministically by speaker name instead of hardcoding Kore
        if (!voiceName) {
          const neutralPool = ['Orus', 'Aoede', 'Charon', 'Kore', 'Leda', 'Puck'];
          voiceName = neutralPool[hashString(speakerKey || cleanText.slice(0, 24)) % neutralPool.length];
        }
        roleBucket = `auto_${voiceName.toLowerCase()}`;
      }

      if (speakerKey && speakerMap && !speakerMap[speakerKey] && voiceName && !isNarrator && context !== 'assistant') {
        speakerMap[speakerKey] = voiceName;
        newlyAssigned = true;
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

    return { voiceName: voiceName || 'Aoede', roleBucket, styleDesc, speakerKey, newlyAssigned };
  }

  function buildCacheKey(cleanText, voiceName, roleBucket) {
    return `v3|${cleanText}|${voiceName}|${roleBucket}`;
  }

  /* ==================== CRISP WEB AUDIO API UI SOUND EFFECTS ==================== */

  function isSfxBlockedByAudioElement() {
    if (currentAudioEl && !currentAudioEl.paused && !currentAudioEl.ended) return true;
    if (global.NshnPwaCache && typeof global.NshnPwaCache.isPlayingChapterAudioElement === 'function') {
      try {
        if (global.NshnPwaCache.isPlayingChapterAudioElement()) return true;
      } catch (_) {}
    }
    return false;
  }

  function isChineseAudioPlaying() {
    if (isSfxBlockedByAudioElement()) return true;
    if (global.NshnPwaCache && typeof global.NshnPwaCache.isPlayingChapterAudio === 'function') {
      try {
        if (global.NshnPwaCache.isPlayingChapterAudio()) return true;
      } catch (_) {}
    }
    return false;
  }

  let uiSfxUnlocked = false;

  function unlockUiSfxAudioContext() {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!uiSfxCtx || uiSfxCtx.state === 'closed') {
        uiSfxCtx = new AudioCtx();
      }
      if (uiSfxCtx.state === 'suspended' && typeof uiSfxCtx.resume === 'function') {
        const p = uiSfxCtx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      if (!uiSfxUnlocked || uiSfxCtx.state === 'suspended') {
        // Play an inaudible 1-sample buffer synchronously inside user gesture to unlock iOS/iPadOS Safari
        const buf = uiSfxCtx.createBuffer(1, 1, 22050);
        const src = uiSfxCtx.createBufferSource();
        src.buffer = buf;
        src.connect(uiSfxCtx.destination);
        if (typeof src.start === 'function') src.start(0);
        else if (typeof src.noteOn === 'function') src.noteOn(0);
        uiSfxUnlocked = true;
      }
      return uiSfxCtx;
    } catch (_) {
      return null;
    }
  }

  function installFirstTapAudioUnlock() {
    if (typeof document === 'undefined') return;
    // Prioritize pointerdown synchronously on first user interaction, with touchstart/click/keydown fallbacks
    const events = ['pointerdown', 'touchstart', 'click', 'keydown'];
    const handleFirstGesture = () => {
      const ctx = unlockUiSfxAudioContext();
      if (ctx && ctx.state === 'running') {
        events.forEach((ev) => {
          try { document.removeEventListener(ev, handleFirstGesture, true); } catch (_) {}
        });
      }
    };
    events.forEach((ev) => {
      try { document.addEventListener(ev, handleFirstGesture, { capture: true, passive: true }); } catch (_) {}
    });
  }

  installFirstTapAudioUnlock();

  function renderUiSoundNodes(ctx, type) {
    if (!ctx || ctx.state === 'closed') return false;
    const t0 = ctx.currentTime + 0.005;

    if (type === 'page') {
      // Smooth 'lướt giấy' paper-turn rustle (bandpass filtered noise sweep + soft air body, gain ~0.22)
      const dur = 0.145;
      const sampleCount = Math.max(512, Math.floor(ctx.sampleRate * dur));
      const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < sampleCount; i++) {
        const progress = i / sampleCount;
        const env = Math.sin(progress * Math.PI);
        const white = Math.random() * 2 - 1;
        // Softly shaped noise for silky paper feel
        lastOut = (lastOut + 0.14 * white) / 1.14;
        data[i] = (white * 0.55 + lastOut * 1.45) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2150, t0);
      filter.frequency.exponentialRampToValueAtTime(620, t0 + dur);
      filter.Q.setValueAtTime(1.25, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.22, t0 + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t0);
      noise.stop(t0 + dur + 0.015);
      return true;
    }

    if (type === 'chime') {
      // Cheerful two-note 'ting' chime (C6 -> E6, clear & bright, gain 0.19 - 0.24)
      const notes = [
        { freq: 1046.5, delay: 0, peak: 0.19, dur: 0.23 },
        { freq: 1318.51, delay: 0.088, peak: 0.24, dur: 0.29 }
      ];
      notes.forEach((n) => {
        const start = t0 + n.delay;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const overGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, start);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(n.freq * 2, start);

        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(n.peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + n.dur);

        overGain.gain.setValueAtTime(0.0005, start);
        overGain.gain.linearRampToValueAtTime(n.peak * 0.2, start + 0.01);
        overGain.gain.exponentialRampToValueAtTime(0.0004, start + n.dur * 0.55);

        osc.connect(gain);
        overtone.connect(overGain);
        gain.connect(ctx.destination);
        overGain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + n.dur + 0.02);
        overtone.stop(start + n.dur * 0.6);
      });
      return true;
    }

    // Default 'tap': crisp, tight 'tách' tactile click (gain ~0.21)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(840, t0);
    bodyOsc.frequency.exponentialRampToValueAtTime(240, t0 + 0.028);
    bodyGain.gain.setValueAtTime(0.001, t0);
    bodyGain.gain.linearRampToValueAtTime(0.21, t0 + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.036);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(t0);
    bodyOsc.stop(t0 + 0.042);

    const snapOsc = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snapOsc.type = 'sine';
    snapOsc.frequency.setValueAtTime(2200, t0);
    snapOsc.frequency.exponentialRampToValueAtTime(780, t0 + 0.012);
    snapGain.gain.setValueAtTime(0.001, t0);
    snapGain.gain.linearRampToValueAtTime(0.18, t0 + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.015);
    snapOsc.connect(snapGain);
    snapGain.connect(ctx.destination);
    snapOsc.start(t0);
    snapOsc.stop(t0 + 0.019);
    return true;
  }

  function playUiSound(type = 'tap', opts = {}) {
    try {
      const force = Boolean(opts.force);
      const enabled = opts.enabled !== undefined
        ? Boolean(opts.enabled)
        : (opts.audioSettings ? opts.audioSettings.uiSfxEnabled !== false : true);
      if (!force && !enabled) return false;

      // Only suppress UI SFX when mic is actively recording or an HTMLAudioElement is genuinely playing.
      // Never block on speechSynthesis.speaking so iOS/Desktop browsers can never permanently jam SFX.
      if (!force) {
        if (opts.micActive === true || global.__nshnMicActive === true) return false;
        if (isSfxBlockedByAudioElement()) return false;
      }

      const nowMs = Date.now();
      if (!force && type === 'tap' && nowMs - lastUiSfxAt < 45) return false;
      lastUiSfxAt = nowMs;

      const ctx = unlockUiSfxAudioContext();
      if (!ctx) return false;

      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.then === 'function') {
          resumePromise.then(() => {
            try { renderUiSoundNodes(ctx, type); } catch (_) {}
          }).catch(() => {});
          return true;
        }
      }

      return renderUiSoundNodes(ctx, type);
    } catch (_) {
      return false;
    }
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
          resolve({ count: list.length, totalBytes, bytes: totalBytes });
        };
        req.onerror = () => resolve({ count: 0, totalBytes: 0, bytes: 0 });
      });
    } catch (_) {
      return { count: 0, totalBytes: 0, bytes: 0 };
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

  function getStoredGeminiCredentials(apiConfig, legacyApi, opts = {}) {
    const keys = [];
    if (Array.isArray(legacyApi?.geminiKeys)) {
      legacyApi.geminiKeys.forEach((k) => {
        const val = String(k?.key || '').trim();
        if (val && k?.enabled !== false && !keys.includes(val)) keys.push(val);
      });
    }
    const primary = String(apiConfig?.providers?.gemini?.apiKey || '').trim();
    if (primary && !keys.includes(primary)) keys.unshift(primary);

    const allKeys = [...keys];
    let orderedKeys = keys;
    if (opts && opts.rotateNextKey && keys.length > 1) {
      let startIdx = 0;
      const lastKey = String(legacyApi?.lastUsedGeminiKey || '').trim();
      const lastKeyIdx = lastKey ? keys.indexOf(lastKey) : -1;
      if (lastKeyIdx >= 0) {
        startIdx = (lastKeyIdx + 1) % keys.length;
      } else if (Number.isFinite(Number(legacyApi?.ttsRrIndex))) {
        startIdx = Math.abs(Math.floor(Number(legacyApi.ttsRrIndex))) % keys.length;
      } else if (Number.isFinite(Number(legacyApi?.rrIndex))) {
        startIdx = (Math.abs(Math.floor(Number(legacyApi.rrIndex))) + 1) % keys.length;
      }
      orderedKeys = [...keys.slice(startIdx), ...keys.slice(0, startIdx)];
    }

    const endpoint = String(
      apiConfig?.providers?.gemini?.endpoint || 'https://generativelanguage.googleapis.com/v1beta/models'
    ).trim().replace(/\/+$/, '');
    return { apiKey: orderedKeys[0] || '', apiKeys: orderedKeys, allKeys, endpoint };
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

  async function synthesizeViaServerRoute({ text, plainText, voiceName, styleDesc, multiSpeaker, apiKey, signal, timeoutMs }) {
    const effTimeout = Math.max(20000, Number(timeoutMs) || (String(text || '').length > 260 ? 65000 : 28000));
    const res = await fetchWithTimeout(
      './api/gemini/tts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: multiSpeaker ? text : (plainText || text),
          plainText: plainText || text,
          voiceName,
          style: styleDesc,
          multiSpeaker: Array.isArray(multiSpeaker) && multiSpeaker.length === 2 ? multiSpeaker : undefined,
          apiKey: apiKey || ''
        })
      },
      effTimeout,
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
      multiSpeaker: Boolean(data.multiSpeaker),
      source: 'gemini_server'
    };
  }

  async function synthesizeViaDirectGemini({ text, plainText, voiceName, styleDesc, multiSpeaker, apiKey, endpoint, signal, timeoutMs }) {
    if (!apiKey) throw new Error('NO_GEMINI_KEY');
    const apiClient = global.NshnApiClient;
    const effTimeout = Math.max(20000, Number(timeoutMs) || (String(text || '').length > 260 ? 65000 : 28000));
    let lastErr = null;

    // 1. Optional 1-call dual-speaker attempt on gemini-3.8-flash-tts (exact 2 speakers)
    if (Array.isArray(multiSpeaker) && multiSpeaker.length === 2) {
      const validPairs = multiSpeaker.filter((s) => s && s.speaker && VALID_VOICE_IDS.has(s.voiceName));
      const cooledDown = apiClient && typeof apiClient.isKeyModelCoolingDown === 'function'
        && apiClient.isKeyModelCoolingDown(apiKey, GEMINI_MULTI_SPEAKER_MODEL);
      if (validPairs.length === 2 && !cooledDown) {
        try {
          const url = `${endpoint}/${encodeURIComponent(GEMINI_MULTI_SPEAKER_MODEL)}:generateContent`;
          const res = await fetchWithTimeout(
            url,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
              },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text }] }],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    multiSpeakerVoiceConfig: {
                      speakerVoiceConfigs: validPairs.map((s) => ({
                        speaker: s.speaker,
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: s.voiceName } }
                      }))
                    }
                  }
                }
              })
            },
            effTimeout,
            signal
          );
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            const inlineData = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
            if (inlineData?.data) {
              if (apiClient && typeof apiClient.clearKeyModelCooldown === 'function') {
                apiClient.clearKeyModelCooldown(apiKey, GEMINI_MULTI_SPEAKER_MODEL);
              }
              const bytes = base64ToUint8Array(inlineData.data);
              return {
                blob: wrapPcmAsWavBlob(bytes, inlineData.mimeType || 'audio/wav'),
                model: GEMINI_MULTI_SPEAKER_MODEL,
                multiSpeaker: true,
                source: 'gemini_direct'
              };
            }
          } else if (res.status === 429 && apiClient && typeof apiClient.markKeyModelCooldown === 'function') {
            apiClient.markKeyModelCooldown(apiKey, GEMINI_MULTI_SPEAKER_MODEL, 60000, 'TTS Multi-Speaker HTTP 429');
          }
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          // Cleanly fall through to single-speaker TTS below using clean plainText
        }
      }
    }

    // 2. Single-speaker synthesis (uses clean plainText so speaker prefixes are never read aloud)
    const cleanSpeechText = plainText || text;
    for (const model of GEMINI_TTS_MODELS) {
      if (apiClient && typeof apiClient.isKeyModelCoolingDown === 'function' && apiClient.isKeyModelCoolingDown(apiKey, model)) {
        continue;
      }
      const isGemini38 = model.startsWith('gemini-3.8');
      const parts = isGemini38
        ? [{ text: cleanSpeechText, ...(styleDesc ? { speechMetadata: { style: styleDesc } } : {}) }]
        : [{ text: styleDesc ? `[Speaking style: ${styleDesc}]\n${cleanSpeechText}` : cleanSpeechText }];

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
                  prebuiltVoiceConfig: { voiceName: voiceName || 'Aoede' }
                }
              }
            }
          })
        },
        effTimeout,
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
          multiSpeaker: false,
          source: 'gemini_direct'
        };
      }
      lastErr = new Error('Gemini TTS không trả về dữ liệu âm thanh.');
    }
    throw lastErr || new Error('Không thể tổng hợp giọng đọc AI.');
  }

  async function synthesizeAiSpeech({ text, plainText, voiceName, styleDesc, multiSpeaker, apiConfig, legacyApi, signal, timeoutMs, maxKeys, rotateNextKey = false, onKeyMutate = null }) {
    const apiClient = global.NshnApiClient;
    let info = readApiClientRuntime();
    if (apiClient && !info.serverChecked && typeof apiClient.probeServerBackend === 'function') {
      await apiClient.probeServerBackend(false);
      info = readApiClientRuntime();
    }
    const serverBackendAvailable = !!info.serverBackendAvailable;
    const serverReady = !!info.serverGeminiReady;

    const { apiKeys, allKeys, endpoint } = getStoredGeminiCredentials(apiConfig, legacyApi, { rotateNextKey });
    const defaultCap = rotateNextKey ? Math.max(14, apiKeys.length) : 2;
    const keyCap = Math.max(1, Math.min(Math.max(14, apiKeys.length), Number(maxKeys) || defaultCap));
    const cappedKeys = apiKeys.slice(0, keyCap);
    let lastErr = null;
    let saw429 = false;

    const markUsedKey = (usedKey) => {
      if (!legacyApi || !usedKey) return;
      legacyApi.lastUsedGeminiKey = usedKey;
      const idxInAll = Array.isArray(allKeys) ? allKeys.indexOf(usedKey) : -1;
      if (idxInAll >= 0 && allKeys.length > 0) {
        legacyApi.ttsRrIndex = (idxInAll + 1) % allKeys.length;
      }
      if (typeof onKeyMutate === 'function') {
        try { onKeyMutate(); } catch (_) {}
      }
    };

    if (serverBackendAvailable && (serverReady || cappedKeys.length > 0)) {
      const candidates = cappedKeys.length > 0 ? [...cappedKeys, ...(serverReady ? [''] : [])] : [''];
      let triedAny = false;
      for (const candidateKey of candidates) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (
          apiClient &&
          typeof apiClient.isKeyModelCoolingDown === 'function' &&
          GEMINI_TTS_MODELS.every((m) => apiClient.isKeyModelCoolingDown(candidateKey, m))
        ) {
          saw429 = true;
          continue;
        }
        triedAny = true;
        try {
          const out = await synthesizeViaServerRoute({
            text,
            plainText,
            voiceName,
            styleDesc,
            multiSpeaker,
            apiKey: candidateKey,
            signal,
            timeoutMs
          });
          markUsedKey(candidateKey);
          return out;
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          if (err?.status === 429) {
            saw429 = true;
            if (apiClient && typeof apiClient.markKeyModelCooldown === 'function') {
              apiClient.markKeyModelCooldown(candidateKey, GEMINI_TTS_MODELS[0], 60000, 'TTS HTTP 429');
            }
          }
          lastErr = err;
        }
      }
      if (!triedAny && saw429) {
        const err = new Error('Toàn bộ API Key Gemini đều đang chạm hạn mức TTS (429). Vui lòng thử lại sau 60 giây hoặc thêm Key mới.');
        err.status = 429;
        err.code = 'ALL_KEYS_429';
        throw err;
      }
      if (lastErr) throw lastErr;
    }

    if (cappedKeys.length > 0) {
      let triedAny = false;
      for (const candidateKey of cappedKeys) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (
          apiClient &&
          typeof apiClient.isKeyModelCoolingDown === 'function' &&
          GEMINI_TTS_MODELS.every((m) => apiClient.isKeyModelCoolingDown(candidateKey, m))
        ) {
          saw429 = true;
          continue;
        }
        triedAny = true;
        try {
          const out = await synthesizeViaDirectGemini({
            text,
            plainText,
            voiceName,
            styleDesc,
            multiSpeaker,
            apiKey: candidateKey,
            endpoint,
            signal,
            timeoutMs
          });
          markUsedKey(candidateKey);
          return out;
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          if (err?.status === 429) saw429 = true;
          lastErr = err;
        }
      }
      if (!triedAny && saw429) {
        const err = new Error('Toàn bộ API Key Gemini đều đang chạm hạn mức TTS (429). Vui lòng thử lại sau 60 giây hoặc thêm Key mới.');
        err.status = 429;
        err.code = 'ALL_KEYS_429';
        throw err;
      }
      if (lastErr) throw lastErr;
    }

    const noKeyErr = new Error('NO_API_KEY');
    noKeyErr.code = 'NO_API_KEY';
    throw noKeyErr;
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
      if (currentObjectUrl) {
        try { URL.revokeObjectURL(currentObjectUrl); } catch (_) {}
        currentObjectUrl = null;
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
    const context = String(params.context || 'auto');
    const isSlowDrill = context === 'weakness' || context === 'pronunciation';
    const rate = params.rate != null
      ? Number(params.rate)
      : (isSlowDrill ? 0.7 : Number(audioSettings.rate || 1.0));
    const roleHint = String(params.roleHint || '');
    const toneHint = String(params.toneHint || '');
    const availableVoices = params.availableVoices || [];
    const onNativeEnd = typeof params.onNativeEnd === 'function' ? params.onNativeEnd : null;

    const forceDeviceOnly = Boolean(params.forceDeviceOnly);
    const decision = forceDeviceOnly
      ? { useApi: false, reason: 'force_device_single_segment' }
      : shouldUseApiTts(cleanText, { context }, audioSettings);

    // PATH 1: Short word / phrase (<= 4 Hanzi) or Vocab/Inspect/Reflex/Weakness/device_only/forceDeviceOnly -> Instant zh-CN (0 API calls)
    if (!decision.useApi) {
      emitStatus({
        state: 'playing',
        route: forceDeviceOnly ? 'device_segment_instant' : 'short_instant',
        label: forceDeviceOnly
          ? `Đọc đoạn tiếng Trung bằng giọng thiết bị (${rate.toFixed(1)}× · 0 API)`
          : (isSlowDrill
            ? `Luyện sửa phát âm rõ nét (${rate.toFixed(1)}× · zh-CN)`
            : (context === 'reflex'
              ? 'Phát âm luyện phản xạ (zh-CN · 0 tốn quota AI)'
              : 'Phát âm từ vựng tức thì (zh-CN · không tốn API)'))
      });
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, cleanText.length > 140, onNativeEnd);
      return { route: forceDeviceOnly ? 'device_segment_instant' : 'short_instant', ok: res.ok, error: res.error, profile: res.profile };
    }

    // PATH 2: Long dialogue / Assistant (> 4 Hanzi) -> IndexedDB Cache -> AI TTS -> Fallback
    const persona = resolveVoicePersona(roleHint, toneHint, context, cleanText, {
      ...audioSettings,
      speakerName: params.speakerName || ''
    });
    if (persona.newlyAssigned && typeof params.onSpeakerVoiceMapUpdate === 'function' && audioSettings.speakerVoiceMap) {
      try { params.onSpeakerVoiceMapUpdate(audioSettings.speakerVoiceMap); } catch (_) {}
    }
    const cacheKey = buildCacheKey(cleanText, persona.voiceName, persona.roleBucket);

    // 2A. Instant offline replay from IndexedDB (`audio_cache`) with live playbackRate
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
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, true, onNativeEnd);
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
        plainText: cleanText,
        voiceName: persona.voiceName,
        styleDesc: persona.styleDesc,
        apiConfig: params.apiConfig,
        legacyApi: params.legacyApi,
        signal: ctrl.signal
      });
      if (currentFetchController === ctrl) currentFetchController = null;
      if (token !== currentPlaybackToken) return { route: 'cancelled' };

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

      // 2D. Seamless fallback to native zh-CN
      const isNoKey = err?.message === 'NO_API_KEY' || err?.message === 'NO_GEMINI_KEY';
      emitStatus({
        state: 'playing',
        route: 'device_fallback',
        reason: err?.message || 'fallback',
        label: isNoKey
          ? 'Chưa nhập Gemini Key — đọc bằng giọng zh-CN trên thiết bị'
          : 'API tạm bận — tự chuyển sang giọng zh-CN trên thiết bị'
      });
      const res = speakNativeDevice(cleanText, rate, roleHint, audioSettings, availableVoices, token, true, onNativeEnd);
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
    AVAILABLE_AI_VOICES,
    setCallbacks,
    stripRubyMarkup,
    countHanzi,
    normalizeSpeakerKey,
    shouldUseApiTts,
    resolveVoicePersona,
    resolveNativeRoleProfile,
    buildCacheKey,
    speak,
    stopAll,
    isChineseAudioPlaying,
    playUiSound,
    unlockAudioContext: unlockUiSfxAudioContext,
    synthesizeAiSpeech,
    getCacheStats,
    clearAudioCache,
    hasGeminiAudioCapability,
    transcribeAudioBlob,
    formatBytes
  };
})(typeof window !== 'undefined' ? window : globalThis);
