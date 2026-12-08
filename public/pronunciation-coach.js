/**
 * Nhan Sinh Han Ngu (人生汉语) — Pronunciation Coach & iOS-Safe Audio Capture Module
 *
 * Capabilities:
 * 1. 0-API Instant Local Speech Alignment:
 *    - Pinyin-aware DP alignment between target Chinese sentence and browser SpeechRecognition (`zh-CN`).
 *    - Highlights exact matched (`Khớp`), mismatched/tone-off (`Lệch`), and omitted (`Thiếu`) characters
 *      along with Pinyin & tone diagnostics — zero AI quota spent.
 * 2. Safe Cross-Platform MediaRecorder Capture (iPhone Safari / Android Chrome / Desktop):
 *    - Captures user voice clips safely alongside SpeechRecognition or in standalone recording mode.
 *    - Always releases MediaStream tracks, clears timers, and resets UI on stop, error, timeout, or cancel.
 *    - Built-in playback of the user's own recorded clip.
 * 3. Deep Multimodal AI Pronunciation Analysis ("Soi lỗi phát âm"):
 *    - Sends actual recorded audio + target Hanzi + standard Pinyin + Vietnamese meaning through
 *      `window.NshnApiClient.generate(..., { taskType: 'pronunciation', audioPart })`
 *      inheriting full model downgrade/upgrade and per-(Key + Model) cooldown isolation.
 *    - Returns structured score, overall feedback, per-syllable error diagnostics (initial/final/tone/sandhi),
 *      actionable mouth/tongue tips, and 1-2 short shadow-practice drills with instant 0.7x/1.0x playback.
 */
(function initNshnPronunciationCoach(global) {
  'use strict';

  const MAX_STORED_CLIPS = 12;
  const DEFAULT_MAX_RECORD_MS = 12000;

  // slotId -> { blob, mimeType, targetZh, targetPinyin, targetVi, heardText, contextHint, createdAt, analysis, meta }
  const clipStore = new Map();
  let activePlaybackAudio = null;
  let activePlaybackUrl = null;
  let activeStandaloneSession = null;

  /* ==================== TEXT & PINYIN HELPERS ==================== */

  function stripMarkup(raw) {
    return String(raw || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, '$1')
      .replace(/\{\{|\}\}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractHanziArray(text) {
    const clean = stripMarkup(text);
    const matches = clean.match(/[\u4e00-\u9fff]/g);
    return matches ? matches : [];
  }

  function extractToneNumber(syllable) {
    const s = String(syllable || '').toLowerCase();
    if (/[āēīōūǖ]/.test(s)) return 1;
    if (/[áéíóúǘ]/.test(s)) return 2;
    if (/[ǎěǐǒǔǚ]/.test(s)) return 3;
    if (/[àèìòùǜ]/.test(s)) return 4;
    return 0;
  }

  function stripToneMarks(syllable) {
    return String(syllable || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ü/g, 'v')
      .trim();
  }

  function toPinyinText(text) {
    const clean = stripMarkup(text);
    if (!clean) return '';
    if (global.NshnPinyin && typeof global.NshnPinyin.toPinyin === 'function') {
      try {
        return String(global.NshnPinyin.toPinyin(clean) || '').trim();
      } catch (_) {}
    }
    return '';
  }

  function getPerCharPinyin(hanziChars) {
    if (!Array.isArray(hanziChars) || !hanziChars.length) return [];
    const joined = hanziChars.join('');
    const fullPy = toPinyinText(joined);
    if (fullPy) {
      const tokens = fullPy.split(/\s+/).filter(Boolean);
      if (tokens.length === hanziChars.length) {
        return tokens;
      }
    }
    return hanziChars.map((ch) => toPinyinText(ch) || '');
  }

  function defaultEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function jsStrEsc(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r?\n/g, ' ');
  }

  /* ==================== 0-API LOCAL ALIGNMENT ENGINE ==================== */

  /**
   * Align target Hanzi sequence with browser-recognized Hanzi sequence using
   * Pinyin-aware dynamic programming (0 AI quota).
   * Returns per-character status: 'match' | 'tone_off' | 'mismatch' | 'missing'
   */
  function alignChineseSpeech(targetZh, heardText) {
    const cleanTargetRaw = stripMarkup(targetZh);
    const cleanHeardRaw = stripMarkup(heardText);
    const tChars = extractHanziArray(cleanTargetRaw);
    const hChars = extractHanziArray(cleanHeardRaw);
    const tPinyins = getPerCharPinyin(tChars);
    const hPinyins = getPerCharPinyin(hChars);

    if (!tChars.length) {
      return {
        cleanTargetRaw,
        cleanHeardRaw,
        targetPinyin: toPinyinText(cleanTargetRaw),
        items: [],
        extraChars: [],
        matchedCount: 0,
        toneOffCount: 0,
        mismatchCount: 0,
        missingCount: 0,
        totalTarget: 0,
        keywordPct: 0,
        tonePct: 0,
        overallPct: 0,
        hasHanziHeard: hChars.length > 0
      };
    }

    if (!hChars.length) {
      const items = tChars.map((ch, idx) => ({
        char: ch,
        targetPy: tPinyins[idx] || '',
        heardChar: '',
        heardPy: '',
        status: 'missing'
      }));
      return {
        cleanTargetRaw,
        cleanHeardRaw,
        targetPinyin: tPinyins.join(' ').trim() || toPinyinText(cleanTargetRaw),
        items,
        extraChars: [],
        matchedCount: 0,
        toneOffCount: 0,
        mismatchCount: 0,
        missingCount: tChars.length,
        totalTarget: tChars.length,
        keywordPct: 0,
        tonePct: 0,
        overallPct: 0,
        hasHanziHeard: false
      };
    }

    const m = tChars.length;
    const n = hChars.length;
    // DP table: minimize edit cost
    const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
    const bt = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1)); // 1=diag, 2=up(del target), 3=left(ins heard)

    for (let i = 1; i <= m; i++) {
      dp[i][0] = i * 1.15;
      bt[i][0] = 2;
    }
    for (let j = 1; j <= n; j++) {
      dp[0][j] = j * 1.15;
      bt[0][j] = 3;
    }

    const subCost = (i, j) => {
      if (tChars[i] === hChars[j]) return 0;
      const tp = tPinyins[i] || '';
      const hp = hPinyins[j] || '';
      if (tp && hp) {
        if (tp.toLowerCase() === hp.toLowerCase()) return 0.25; // exact homophone
        if (stripToneMarks(tp) === stripToneMarks(hp)) return 0.65; // same syllable, different tone
      }
      return 1.35;
    };

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const diag = dp[i - 1][j - 1] + subCost(i - 1, j - 1);
        const del = dp[i - 1][j] + 1.15;
        const ins = dp[i][j - 1] + 1.15;
        if (diag <= del && diag <= ins) {
          dp[i][j] = diag;
          bt[i][j] = 1;
        } else if (del <= ins) {
          dp[i][j] = del;
          bt[i][j] = 2;
        } else {
          dp[i][j] = ins;
          bt[i][j] = 3;
        }
      }
    }

    const aligned = [];
    const extraChars = [];
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      const move = bt[i][j];
      if (i > 0 && j > 0 && move === 1) {
        const tc = tChars[i - 1];
        const hc = hChars[j - 1];
        const tp = tPinyins[i - 1] || '';
        const hp = hPinyins[j - 1] || '';
        let status = 'mismatch';
        if (tc === hc) {
          status = 'match';
        } else if (tp && hp && tp.toLowerCase() === hp.toLowerCase()) {
          // Homophone (same sound & tone, browser picked alternate character)
          status = 'match';
        } else if (tp && hp && stripToneMarks(tp) === stripToneMarks(hp)) {
          status = 'tone_off';
        }
        aligned.push({
          char: tc,
          targetPy: tp,
          heardChar: hc,
          heardPy: hp,
          status
        });
        i--;
        j--;
      } else if (i > 0 && (j === 0 || move === 2)) {
        aligned.push({
          char: tChars[i - 1],
          targetPy: tPinyins[i - 1] || '',
          heardChar: '',
          heardPy: '',
          status: 'missing'
        });
        i--;
      } else {
        extraChars.push(hChars[j - 1]);
        j--;
      }
    }

    aligned.reverse();
    extraChars.reverse();

    let matchedCount = 0;
    let toneOffCount = 0;
    let mismatchCount = 0;
    let missingCount = 0;
    let toneCredit = 0;

    aligned.forEach((it) => {
      if (it.status === 'match') {
        matchedCount++;
        toneCredit += 1;
      } else if (it.status === 'tone_off') {
        toneOffCount++;
        toneCredit += 0.45;
      } else if (it.status === 'mismatch') {
        mismatchCount++;
        if (it.targetPy && it.heardPy && extractToneNumber(it.targetPy) === extractToneNumber(it.heardPy)) {
          toneCredit += 0.25;
        }
      } else {
        missingCount++;
      }
    });

    const totalTarget = aligned.length;
    const exactRatio = totalTarget ? matchedCount / totalTarget : 0;
    const softRatio = totalTarget ? (matchedCount + toneOffCount * 0.55) / totalTarget : 0;

    // Bigram smoothness bonus
    const tStr = tChars.join('');
    const hStr = hChars.join('');
    let bigramScore = exactRatio;
    if (tStr.length >= 2) {
      let biHit = 0;
      const totalBi = tStr.length - 1;
      for (let k = 0; k < totalBi; k++) {
        if (hStr.includes(tStr.slice(k, k + 2))) biHit++;
      }
      bigramScore = softRatio * 0.72 + (biHit / totalBi) * 0.28;
    }

    const keywordPct = Math.min(100, Math.round(bigramScore * 100));
    const tonePct = totalTarget ? Math.min(100, Math.round((toneCredit / totalTarget) * 100)) : 0;
    const overallPct = Math.min(100, Math.round(keywordPct * 0.6 + tonePct * 0.4));

    return {
      cleanTargetRaw,
      cleanHeardRaw,
      targetPinyin: tPinyins.join(' ').trim() || toPinyinText(cleanTargetRaw),
      items: aligned,
      extraChars,
      matchedCount,
      toneOffCount,
      mismatchCount,
      missingCount,
      totalTarget,
      keywordPct,
      tonePct,
      overallPct,
      hasHanziHeard: true
    };
  }

  /* ==================== CLIP STORE & SELF-PLAYBACK ==================== */

  function trimClipStore() {
    while (clipStore.size > MAX_STORED_CLIPS) {
      const oldestKey = clipStore.keys().next().value;
      if (oldestKey === undefined) break;
      clipStore.delete(oldestKey);
    }
  }

  function savePracticeSlot(slotId, data = {}) {
    if (!slotId) return null;
    const prev = clipStore.get(slotId) || {};
    const next = {
      slotId,
      blob: data.blob !== undefined ? data.blob : (prev.blob || null),
      mimeType: data.mimeType || (data.blob?.type) || prev.mimeType || '',
      targetZh: data.targetZh !== undefined ? stripMarkup(data.targetZh) : (prev.targetZh || ''),
      targetPinyin: data.targetPinyin !== undefined ? String(data.targetPinyin || '') : (prev.targetPinyin || ''),
      targetVi: data.targetVi !== undefined ? stripMarkup(data.targetVi) : (prev.targetVi || ''),
      heardText: data.heardText !== undefined ? stripMarkup(data.heardText) : (prev.heardText || ''),
      contextHint: data.contextHint !== undefined ? stripMarkup(data.contextHint) : (prev.contextHint || ''),
      analysis: data.analysis !== undefined ? data.analysis : (prev.analysis || null),
      meta: data.meta !== undefined ? data.meta : (prev.meta || null),
      createdAt: Date.now()
    };
    if (!next.targetPinyin && next.targetZh) {
      next.targetPinyin = toPinyinText(next.targetZh);
    }
    clipStore.delete(slotId);
    clipStore.set(slotId, next);
    trimClipStore();
    return next;
  }

  function getPracticeSlot(slotId) {
    return clipStore.get(slotId) || null;
  }

  function stopClipPlayback() {
    if (activePlaybackAudio) {
      try {
        activePlaybackAudio.pause();
        activePlaybackAudio.src = '';
      } catch (_) {}
      activePlaybackAudio = null;
    }
    if (activePlaybackUrl) {
      try { URL.revokeObjectURL(activePlaybackUrl); } catch (_) {}
      activePlaybackUrl = null;
    }
  }

  function playRecordedClip(slotId) {
    const slot = getPracticeSlot(slotId);
    if (!slot || !slot.blob || slot.blob.size < 200) {
      return { ok: false, error: 'Chưa có bản ghi âm cho câu này.' };
    }
    stopClipPlayback();
    try { global.NshnAudioEngine?.stopAll?.(); } catch (_) {}
    try {
      if ('speechSynthesis' in global) global.speechSynthesis.cancel();
    } catch (_) {}

    try {
      const url = URL.createObjectURL(slot.blob);
      activePlaybackUrl = url;
      const audio = new Audio(url);
      activePlaybackAudio = audio;
      const cleanup = () => {
        if (activePlaybackAudio === audio) activePlaybackAudio = null;
        if (activePlaybackUrl === url) {
          try { URL.revokeObjectURL(url); } catch (_) {}
          activePlaybackUrl = null;
        }
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(cleanup);
      return { ok: true };
    } catch (e) {
      stopClipPlayback();
      return { ok: false, error: e?.message || 'Không phát được bản ghi âm.' };
    }
  }

  /* ==================== SAFE MEDIARECORDER ENGINE ==================== */

  function pickSafeAudioMimeType() {
    if (typeof global.MediaRecorder === 'undefined' || typeof global.MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const ua = String(global.navigator?.userAgent || '');
    const isAppleWebkit = /iPhone|iPad|iPod|Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    const candidates = isAppleWebkit
      ? [
          'audio/mp4',
          'audio/mp4;codecs=mp4a.40.2',
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/ogg;codecs=opus'
        ]
      : [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus'
        ];
    for (const m of candidates) {
      try {
        if (global.MediaRecorder.isTypeSupported(m)) return m;
      } catch (_) {}
    }
    return '';
  }

  function isMediaRecorderSupported() {
    return Boolean(
      global.navigator &&
      global.navigator.mediaDevices &&
      typeof global.navigator.mediaDevices.getUserMedia === 'function' &&
      typeof global.MediaRecorder !== 'undefined'
    );
  }

  function releaseStreamTracks(stream) {
    if (!stream) return;
    try {
      stream.getTracks().forEach((t) => {
        try { t.stop(); } catch (_) {}
      });
    } catch (_) {}
  }

  /**
   * Starts a lightweight non-blocking MediaRecorder capture to run alongside SpeechRecognition.
   * Safe on iOS Safari: if getUserMedia conflicts or fails, resolves cleanly with null blob without throwing.
   */
  function createShadowRecorder(maxDurationMs = DEFAULT_MAX_RECORD_MS) {
    let stream = null;
    let recorder = null;
    let timer = null;
    let chunks = [];
    let closed = false;
    let started = false;
    let stopResolver = null;
    let readyResolve = null;
    const readyPromise = new Promise((r) => { readyResolve = r; });

    const finalizeCleanup = () => {
      clearTimeout(timer);
      timer = null;
      releaseStreamTracks(stream);
      stream = null;
      recorder = null;
    };

    const resolveStop = (blob) => {
      const fn = stopResolver;
      stopResolver = null;
      if (typeof fn === 'function') fn(blob);
    };

    const start = () => {
      if (!isMediaRecorderSupported()) {
        closed = true;
        readyResolve(false);
        return readyPromise;
      }
      global.navigator.mediaDevices
        .getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        })
        .then((s) => {
          if (closed) {
            releaseStreamTracks(s);
            readyResolve(false);
            return;
          }
          stream = s;
          const mimeType = pickSafeAudioMimeType();
          try {
            recorder = mimeType ? new global.MediaRecorder(s, { mimeType }) : new global.MediaRecorder(s);
          } catch (_) {
            try {
              recorder = new global.MediaRecorder(s);
            } catch (err) {
              finalizeCleanup();
              closed = true;
              readyResolve(false);
              return;
            }
          }

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          recorder.onerror = () => {
            closed = true;
            finalizeCleanup();
            resolveStop(null);
          };

          recorder.onstop = () => {
            const outMime = (recorder && recorder.mimeType) || mimeType || 'audio/mp4';
            const blob = chunks.length ? new Blob(chunks, { type: outMime }) : null;
            finalizeCleanup();
            resolveStop(blob && blob.size >= 300 ? blob : null);
          };

          try {
            // Timeslice 300ms ensures Safari/Chrome flushes chunks reliably even on abrupt stop
            recorder.start(300);
            started = true;
            readyResolve(true);
            timer = setTimeout(() => {
              stop();
            }, Math.max(3000, Math.min(20000, maxDurationMs)));
          } catch (_) {
            closed = true;
            finalizeCleanup();
            readyResolve(false);
          }
        })
        .catch(() => {
          closed = true;
          finalizeCleanup();
          readyResolve(false);
        });

      return readyPromise;
    };

    const stop = () => {
      if (closed && !recorder) return Promise.resolve(null);
      closed = true;
      clearTimeout(timer);
      timer = null;

      if (!recorder || recorder.state === 'inactive') {
        const blob = chunks.length ? new Blob(chunks, { type: 'audio/mp4' }) : null;
        finalizeCleanup();
        return Promise.resolve(blob && blob.size >= 300 ? blob : null);
      }

      return new Promise((resolve) => {
        stopResolver = resolve;
        const safety = setTimeout(() => {
          finalizeCleanup();
          resolveStop(chunks.length ? new Blob(chunks, { type: 'audio/mp4' }) : null);
        }, 1200);
        const origResolve = stopResolver;
        stopResolver = (blob) => {
          clearTimeout(safety);
          origResolve(blob);
        };
        try {
          recorder.stop();
        } catch (_) {
          clearTimeout(safety);
          finalizeCleanup();
          resolve(null);
        }
      });
    };

    const abort = () => {
      closed = true;
      clearTimeout(timer);
      timer = null;
      chunks = [];
      if (recorder) {
        try { recorder.ondataavailable = null; recorder.onstop = null; recorder.onerror = null; } catch (_) {}
        try { if (recorder.state !== 'inactive') recorder.stop(); } catch (_) {}
      }
      finalizeCleanup();
      resolveStop(null);
    };

    return {
      start,
      stop,
      abort,
      isStarted: () => started,
      ready: readyPromise
    };
  }

  function stopStandaloneRecorder({ abort = true } = {}) {
    const sess = activeStandaloneSession;
    if (!sess) return;
    if (abort) {
      activeStandaloneSession = null;
      sess.abort();
    } else {
      sess.finish();
    }
  }

  /**
   * Standalone pure MediaRecorder capture (no SpeechRecognition conflict on iOS Safari).
   * Ideal for direct "Ghi âm & Soi lỗi phát âm" or browsers without Web Speech API.
   */
  function startStandaloneRecorder(opts = {}) {
    const {
      maxDurationMs = DEFAULT_MAX_RECORD_MS,
      onStart = null,
      onTick = null,
      onComplete = null,
      onError = null
    } = opts;

    stopStandaloneRecorder({ abort: true });
    stopClipPlayback();

    if (!isMediaRecorderSupported()) {
      if (typeof onError === 'function') {
        onError(new Error('Trình duyệt trên thiết bị này chưa hỗ trợ ghi âm MediaRecorder.'));
      }
      return null;
    }

    let stream = null;
    let recorder = null;
    let chunks = [];
    let tickId = null;
    let maxTimer = null;
    let aborted = false;
    let finished = false;
    let remainingSec = Math.ceil(maxDurationMs / 1000);

    const cleanup = () => {
      clearInterval(tickId);
      clearTimeout(maxTimer);
      tickId = null;
      maxTimer = null;
      releaseStreamTracks(stream);
      stream = null;
      recorder = null;
      if (activeStandaloneSession === controller) {
        activeStandaloneSession = null;
      }
    };

    const controller = {
      finish: () => {
        if (finished || aborted) return;
        finished = true;
        clearInterval(tickId);
        clearTimeout(maxTimer);
        if (recorder && recorder.state === 'recording') {
          try { recorder.stop(); } catch (_) { cleanup(); }
        } else {
          cleanup();
        }
      },
      abort: () => {
        aborted = true;
        finished = true;
        if (recorder) {
          try { recorder.ondataavailable = null; recorder.onstop = null; recorder.onerror = null; } catch (_) {}
          try { if (recorder.state !== 'inactive') recorder.stop(); } catch (_) {}
        }
        cleanup();
      }
    };

    activeStandaloneSession = controller;

    global.navigator.mediaDevices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      })
      .then((s) => {
        if (aborted) {
          releaseStreamTracks(s);
          return;
        }
        stream = s;
        const mimeType = pickSafeAudioMimeType();
        try {
          recorder = mimeType ? new global.MediaRecorder(s, { mimeType }) : new global.MediaRecorder(s);
        } catch (_) {
          recorder = new global.MediaRecorder(s);
        }

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        recorder.onerror = () => {
          cleanup();
          if (!aborted && typeof onError === 'function') {
            onError(new Error('Không thể ghi âm trên thiết bị này.'));
          }
        };

        recorder.onstop = () => {
          const outMime = (recorder && recorder.mimeType) || mimeType || 'audio/mp4';
          const blob = new Blob(chunks, { type: outMime });
          cleanup();
          if (aborted) return;
          if (!blob || blob.size < 350) {
            if (typeof onError === 'function') {
              onError(new Error('Đoạn ghi âm quá ngắn hoặc không có tiếng. Hãy nói gần micro hơn và thử lại.'));
            }
            return;
          }
          if (typeof onComplete === 'function') onComplete(blob, outMime);
        };

        recorder.start(300);
        if (typeof onStart === 'function') onStart(remainingSec);

        tickId = setInterval(() => {
          if (aborted || finished) {
            clearInterval(tickId);
            return;
          }
          remainingSec = Math.max(0, remainingSec - 1);
          if (typeof onTick === 'function') onTick(remainingSec);
        }, 1000);

        maxTimer = setTimeout(() => {
          controller.finish();
        }, maxDurationMs);
      })
      .catch((err) => {
        cleanup();
        if (aborted) return;
        const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
        const msg = denied
          ? 'Chưa cấp quyền Micro. Hãy bật quyền Micro cho trình duyệt trong Cài đặt.'
          : `Không mở được Micro (${err?.message || err?.name || 'lỗi thiết bị'}).`;
        if (typeof onError === 'function') onError(new Error(msg));
      });

    return controller;
  }

  /* ==================== AUDIO ENCODING (BASE64 + WAV FALLBACK) ==================== */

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

  function uint8ToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return global.btoa(binary);
  }

  /**
   * Optional compact 16kHz mono PCM WAV conversion for OpenAI-compatible `input_audio` fallback
   * (Gemini natively accepts original webm/mp4 directly). Fails safely to null if AudioContext cannot decode.
   */
  async function tryConvertBlobToCompactWavBase64(blob) {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx || !blob || blob.size > 4_000_000) return null;
      const arrBuf = await blob.arrayBuffer();
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        const targetRate = 16000;
        const srcData = decoded.getChannelData(0);
        const srcRate = decoded.sampleRate || 44100;
        const ratio = srcRate / targetRate;
        const outLen = Math.max(1, Math.floor(srcData.length / ratio));
        const pcm = new Int16Array(outLen);
        for (let i = 0; i < outLen; i++) {
          const s = Math.max(-1, Math.min(1, srcData[Math.floor(i * ratio)] || 0));
          pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const wavBuf = new ArrayBuffer(44 + pcm.byteLength);
        const view = new DataView(wavBuf);
        const writeStr = (off, str) => {
          for (let k = 0; k < str.length; k++) view.setUint8(off + k, str.charCodeAt(k));
        };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + pcm.byteLength, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, targetRate, true);
        view.setUint32(28, targetRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, pcm.byteLength, true);
        new Uint8Array(wavBuf, 44).set(new Uint8Array(pcm.buffer));
        return uint8ToBase64(new Uint8Array(wavBuf));
      } finally {
        try { await ctx.close(); } catch (_) {}
      }
    } catch (_) {
      return null;
    }
  }

  /* ==================== DEEP AI PRONUNCIATION ANALYSIS ==================== */

  function buildPronunciationPrompts({ targetZh, targetPinyin, targetVi, heardText, contextHint }) {
    const cleanZh = stripMarkup(targetZh);
    const cleanPy = String(targetPinyin || toPinyinText(cleanZh) || '').trim();
    const cleanVi = stripMarkup(targetVi);
    const cleanHeard = stripMarkup(heardText);
    const cleanCtx = stripMarkup(contextHint);

    const systemPrompt = [
      'Bạn là chuyên gia ngữ âm tiếng Trung phổ thông (Putonghua / zh-CN) dành cho người Việt.',
      'Hãy NGHE KỸ file âm thanh đính kèm của người học và đối chiếu trực tiếp với câu mục tiêu để chỉ ra chính xác lỗi phát âm thực tế trong giọng đọc.',
      'Chú ý đặc biệt các lỗi người Việt hay mắc khi nói tiếng Trung: thanh điệu (thanh 1 chưa đều cao, thanh 2 chưa lên rõ, thanh 3 bị đọc thành dấu hỏi hoặc không xuống đáy, thanh 4 chưa dứt khoát), biến điệu thanh 3 / 一 / 不, âm bật hơi (p/t/k/q/ch/c) vs không bật hơi (b/d/g/j/zh/z), âm uốn lưỡi (zh/ch/sh/r) vs mặt lưỡi (j/q/x) vs đầu lưỡi phẳng (z/c/s), vần ü/yu, âm mũi -n vs -ng.',
      'Tuyệt đối KHÔNG dùng ngoặc {{...}} trong JSON. Giải thích bằng tiếng Việt ngắn gọn, trực diện, dễ làm theo ngay.',
      'CHỈ trả về DUY NHẤT một JSON object hợp lệ đúng schema sau (không kèm markdown thừa):',
      '{',
      '  "score": 0-100,',
      '  "grade": "Xuất sắc | Khá tốt | Trung bình | Cần luyện lại",',
      '  "summary": "1-2 câu nhận xét tổng quan về độ rõ, thanh điệu và ngữ điệu.",',
      '  "heardPinyin": "Phiên âm gần đúng theo những gì thực sự nghe được trong file ghi âm",',
      '  "issues": [',
      '    {',
      '      "hanzi": "Chữ/cụm bị lệch",',
      '      "expectedPinyin": "Pinyin chuẩn có dấu thanh",',
      '      "heardAs": "Thực tế nghe giống âm/thanh nào",',
      '      "errorType": "Thanh điệu | Âm đầu | Vần / Âm cuối | Biến điệu | Thiếu chữ | Ngắt nhịp",',
      '      "detail": "1 câu ngắn chỉ rõ lệch ở đâu",',
      '      "fix": "Hướng dẫn khẩu hình / vị trí lưỡi / hơi thở cụ thể để sửa ngay"',
      '    }',
      '  ],',
      '  "toneNotes": "Nhắc nhanh quy tắc biến điệu liên quan trong câu (hoặc chuỗi rỗng nếu không có)",',
      '  "mouthTips": "1-2 mẹo khẩu hình/lưỡi quan trọng nhất cần tập trung sửa trước",',
      '  "drills": [',
      '    { "zh": "Cụm ngắn 2-4 chữ", "py": "pinyin có dấu", "vi": "nghĩa ngắn", "focus": "Điểm luyện tập" }',
      '  ]',
      '}'
    ].join('\n');

    const lines = [
      `Câu mục tiêu (Chữ Hán): ${cleanZh}`,
      cleanPy ? `Pinyin chuẩn: ${cleanPy}` : '',
      cleanVi ? `Nghĩa tiếng Việt: ${cleanVi}` : '',
      cleanCtx ? `Ngữ cảnh giao tiếp: ${cleanCtx}` : '',
      cleanHeard ? `Gợi ý tham khảo từ máy nhận diện trình duyệt (chỉ tham khảo, ưu tiên nghe trực tiếp file ghi âm): ${cleanHeard}` : '',
      'Yêu cầu: Nếu người học đọc rõ và đúng hầu hết câu, chấm điểm công tâm (85-100) và chỉ liệt kê tối đa 4 lỗi quan trọng nhất (nếu không có lỗi rõ, trả mảng issues rỗng). Nếu file ghi âm quá nhỏ/không có giọng tiếng Trung, ghi rõ trong summary và cho score <= 20. Tạo 1-2 cụm drills ngắn bám sát đúng các chữ người học bị lệch.'
    ].filter(Boolean);

    return { systemPrompt, userPrompt: lines.join('\n') };
  }

  function normalizeAnalysisResult(rawObj) {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const rawScore = Number(obj.score);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 60;
    const defaultGrade = score >= 88 ? 'Xuất sắc' : (score >= 72 ? 'Khá tốt' : (score >= 52 ? 'Trung bình' : 'Cần luyện lại'));
    const grade = stripMarkup(obj.grade || '') || defaultGrade;
    const summary = stripMarkup(obj.summary || '') || 'Đã phân tích đoạn ghi âm của bạn.';
    const heardPinyin = stripMarkup(obj.heardPinyin || '');
    const toneNotes = stripMarkup(obj.toneNotes || '');
    const mouthTips = stripMarkup(obj.mouthTips || '');

    const issues = (Array.isArray(obj.issues) ? obj.issues : [])
      .slice(0, 6)
      .map((it) => {
        if (!it || typeof it !== 'object') return null;
        const hanzi = stripMarkup(it.hanzi || it.char || it.word || '');
        const expectedPinyin = stripMarkup(it.expectedPinyin || it.pinyin || toPinyinText(hanzi) || '');
        const heardAs = stripMarkup(it.heardAs || it.actual || '');
        const errorType = stripMarkup(it.errorType || it.type || 'Phát âm');
        const detail = stripMarkup(it.detail || it.reason || '');
        const fix = stripMarkup(it.fix || it.tip || '');
        if (!hanzi && !detail && !fix) return null;
        return { hanzi, expectedPinyin, heardAs, errorType, detail, fix };
      })
      .filter(Boolean);

    const drills = (Array.isArray(obj.drills) ? obj.drills : [])
      .slice(0, 3)
      .map((d) => {
        if (!d || typeof d !== 'object') return null;
        const zh = stripMarkup(d.zh || d.phrase || '');
        if (!zh) return null;
        return {
          zh,
          py: stripMarkup(d.py || d.pinyin || toPinyinText(zh) || ''),
          vi: stripMarkup(d.vi || d.meaning || ''),
          focus: stripMarkup(d.focus || d.note || '')
        };
      })
      .filter(Boolean);

    return { score, grade, summary, heardPinyin, issues, toneNotes, mouthTips, drills };
  }

  async function analyzePronunciation(params = {}) {
    const {
      blob,
      targetZh,
      targetPinyin = '',
      targetVi = '',
      heardText = '',
      contextHint = '',
      apiConfig,
      legacyApi,
      onProgress = null,
      onKeyMutate = null,
      signal = null
    } = params;

    if (!blob || !(blob instanceof Blob) || blob.size < 300) {
      throw new Error('Chưa có đoạn ghi âm hợp lệ để soi lỗi phát âm.');
    }

    const apiClient = global.NshnApiClient;
    if (!apiClient || typeof apiClient.generate !== 'function') {
      throw new Error('Chưa tải được bộ điều phối API (api-client.js).');
    }

    if (typeof onProgress === 'function') {
      onProgress('Đang chuẩn bị đoạn ghi âm để phân tích thanh điệu & âm tiết...');
    }

    const mimeType = String(blob.type || 'audio/mp4').split(';')[0].trim() || 'audio/mp4';
    const dataBase64 = await blobToBase64(blob);

    // Prepare optional compact WAV only if user also has Custom OpenAI-compatible keys configured
    const hasCustom = typeof apiClient.hasAnyCustomKeyConfigured === 'function'
      ? apiClient.hasAnyCustomKeyConfigured(apiConfig, legacyApi)
      : false;
    const wavBase64 = hasCustom ? await tryConvertBlobToCompactWavBase64(blob) : null;

    const { systemPrompt, userPrompt } = buildPronunciationPrompts({
      targetZh,
      targetPinyin,
      targetVi,
      heardText,
      contextHint
    });

    const res = await apiClient.generate(apiConfig, legacyApi, systemPrompt, userPrompt, {
      expectJson: true,
      maxTokens: 1600,
      timeoutMs: 40000,
      signal,
      onProgress,
      onKeyMutate,
      taskType: 'pronunciation',
      audioPart: {
        mimeType,
        data: dataBase64,
        ...(wavBase64 ? { wavBase64, format: 'wav' } : {})
      }
    });

    const parsed = apiClient.extractCleanJSON(res.text);
    const analysis = normalizeAnalysisResult(parsed);
    return {
      analysis,
      meta: {
        model: res.model || '',
        provider: res.provider || '',
        providerId: res.providerId || ''
      }
    };
  }

  /* ==================== UI RENDERERS (LIGHT/DARK + ANTI-OVERFLOW) ==================== */

  function renderQuickMatchHtml(opts = {}) {
    const {
      slotId,
      alignment,
      hasAudioClip = false,
      modeLabel = 'So khớp nhanh (0 tốn API)',
      extraActionsHtml = '',
      retryOnclick = '',
      esc = defaultEsc,
      ico = () => ''
    } = opts;

    const al = alignment || alignChineseSpeech('', '');
    const pct = al.overallPct;
    const badgeCls = pct >= 80 ? 'text-emerald-600' : (pct >= 52 ? 'text-amber-600' : 'text-rose-600');
    const verdict = pct >= 80
      ? 'Đọc khá chuẩn'
      : (pct >= 52 ? 'Khá ổn — chú ý chữ đánh dấu màu' : 'Cần đọc chậm & rõ âm/thanh hơn');

    const mismatchTotal = al.toneOffCount + al.mismatchCount;

    const tokensHtml = al.items.map((it) => {
      const safeChar = jsStrEsc(it.char);
      if (it.status === 'match') {
        return `
          <button type="button" onclick="speakZh('${safeChar}', appState.settings.audio.slowRate || 0.7, '', { context: 'vocab' })" class="inline-flex flex-col items-center px-1.5 py-0.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-500 transition" title="Khớp: ${esc(it.char)} (${esc(it.targetPy)}) — chạm để nghe chậm 0.7×">
            <span class="text-[10px] leading-tight text-emerald-700 dark:text-emerald-300 font-medium">${esc(it.targetPy)}</span>
            <span class="zh-font text-base font-bold text-emerald-600 leading-tight">${esc(it.char)}</span>
          </button>`;
      }
      if (it.status === 'tone_off' || it.status === 'mismatch') {
        const subHint = it.status === 'tone_off'
          ? `Lệch thanh (${it.heardPy || it.heardChar})`
          : `Nghe: ${it.heardChar}${it.heardPy ? ` (${it.heardPy})` : ''}`;
        return `
          <button type="button" onclick="speakZh('${safeChar}', appState.settings.audio.slowRate || 0.7, '', { context: 'vocab' })" class="inline-flex flex-col items-center px-1.5 py-0.5 rounded-lg border border-amber-500/45 bg-amber-500/10 hover:border-amber-500 transition" title="${esc(subHint)} — chạm để nghe mẫu 0.7×">
            <span class="text-[10px] leading-tight text-amber-700 dark:text-amber-300 font-medium">${esc(it.targetPy)}</span>
            <span class="zh-font text-base font-bold text-amber-600 leading-tight">${esc(it.char)}</span>
            <span class="text-[9px] leading-none opacity-80">${esc(it.status === 'tone_off' ? 'lệch thanh' : `→${it.heardChar}`)}</span>
          </button>`;
      }
      return `
        <button type="button" onclick="speakZh('${safeChar}', appState.settings.audio.slowRate || 0.7, '', { context: 'vocab' })" class="inline-flex flex-col items-center px-1.5 py-0.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:border-rose-500 transition" title="Thiếu chữ: ${esc(it.char)} (${esc(it.targetPy)}) — chạm để nghe mẫu 0.7×">
          <span class="text-[10px] leading-tight text-rose-700 dark:text-rose-300 font-medium">${esc(it.targetPy)}</span>
          <span class="zh-font text-base font-bold text-rose-600 leading-tight line-through decoration-rose-500/60">${esc(it.char)}</span>
          <span class="text-[9px] leading-none text-rose-600/90">thiếu</span>
        </button>`;
    }).join('');

    const safeSlot = jsStrEsc(slotId);
    const analyzeBtnLabel = hasAudioClip ? 'Soi lỗi phát âm' : 'Ghi âm & Soi lỗi phát âm';

    return `
      <div class="space-y-2 max-w-full min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
          <span class="font-bold ${badgeCls} inline-flex items-center gap-1 break-words">
            ${ico(pct >= 80 ? 'check' : 'refresh', 13)}
            <span>${esc(verdict)}: ${pct}%</span>
          </span>
          <span class="text-[10px] opacity-70 break-words">${esc(modeLabel)}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
          <span class="text-emerald-600 font-semibold">Khớp: ${al.matchedCount}/${al.totalTarget}</span>
          ${mismatchTotal > 0 ? `<span class="text-amber-600 font-semibold">Lệch: ${mismatchTotal}</span>` : ''}
          ${al.missingCount > 0 ? `<span class="text-rose-600 font-semibold">Thiếu: ${al.missingCount}</span>` : ''}
          <span class="opacity-70">· Thanh điệu: <b>${al.tonePct}%</b></span>
        </div>

        ${tokensHtml ? `<div class="flex flex-wrap items-end gap-1.5 pt-0.5 max-w-full">${tokensHtml}</div>` : ''}

        <div class="text-[11px] opacity-80 break-words">
          Trình duyệt nghe được: <b class="zh-font">${esc(al.cleanHeardRaw || '—')}</b>
          ${al.extraChars.length ? `<span class="opacity-75"> (thừa: <span class="zh-font">${esc(al.extraChars.join(''))}</span>)</span>` : ''}
        </div>

        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button type="button" onclick="analyzePronunciationSlot('${safeSlot}')" class="btn-primary px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1" title="Gửi bản ghi âm thực tế để AI chỉ rõ sai âm/thanh nào và hướng dẫn khẩu hình sửa ngay">
            ${ico('sparkles', 12)}<span>${esc(analyzeBtnLabel)}</span>
          </button>
          ${hasAudioClip ? `
            <button type="button" onclick="playUserRecordedClip('${safeSlot}')" class="btn-outline px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1" title="Nghe lại đoạn ghi âm vừa đọc">
              ${ico('volume', 12)}<span>Nghe lại mình đọc</span>
            </button>` : ''}
          ${retryOnclick ? `
            <button type="button" onclick="${retryOnclick}" class="btn-outline px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1">
              ${ico('mic', 12)}<span>Đọc lại</span>
            </button>` : ''}
          ${extraActionsHtml}
        </div>

        <div id="${esc(slotId)}-ai-report" class="space-y-2 max-w-full min-w-0"></div>
      </div>
    `;
  }

  function renderDeepAnalysisHtml(opts = {}) {
    const {
      slotId,
      analysis,
      meta = {},
      targetZh = '',
      esc = defaultEsc,
      ico = () => ''
    } = opts;

    const a = normalizeAnalysisResult(analysis);
    const scoreCls = a.score >= 82
      ? 'text-emerald-600 border-emerald-500/35 bg-emerald-500/10'
      : (a.score >= 60 ? 'text-amber-600 border-amber-500/40 bg-amber-500/10' : 'text-rose-600 border-rose-500/40 bg-rose-500/10');
    const safeTarget = jsStrEsc(stripMarkup(targetZh));
    const safeSlot = jsStrEsc(slotId);

    const issuesHtml = a.issues.length
      ? a.issues.map((it) => {
          const safeWord = jsStrEsc(it.hanzi || stripMarkup(targetZh));
          return `
            <div class="subtle p-2 sm:p-2.5 space-y-1 max-w-full min-w-0 border-l-2" style="border-left-color:var(--accent);">
              <div class="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                <div class="flex flex-wrap items-baseline gap-1.5 min-w-0">
                  ${it.hanzi ? `<span class="zh-font text-base font-bold" style="color:var(--zh-color);">${esc(it.hanzi)}</span>` : ''}
                  ${it.expectedPinyin ? `<span class="text-[11px] font-semibold" style="color:var(--accent);">${esc(it.expectedPinyin)}</span>` : ''}
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">${esc(it.errorType)}</span>
                </div>
                ${it.hanzi ? `
                  <div class="flex items-center gap-0.5 shrink-0">
                    <button type="button" onclick="speakZh('${safeWord}', appState.settings.audio.slowRate || 0.7, '', { context: 'vocab' })" class="icon-btn-pill" title="Nghe mẫu chậm 0.7×">${ico('volumeSlow', 12)}<span>0.7×</span></button>
                    <button type="button" onclick="speakZh('${safeWord}', appState.settings.audio.rate || 1.0, '', { context: 'vocab' })" class="icon-btn-sm" title="Nghe mẫu 1.0×">${ico('volume', 13)}</button>
                  </div>` : ''}
              </div>
              ${it.heardAs ? `<div class="text-[11px] opacity-80 break-words">Nghe giống: <b class="text-rose-600">${esc(it.heardAs)}</b></div>` : ''}
              ${it.detail ? `<div class="text-[11px] leading-relaxed break-words"><b>Lỗi:</b> ${esc(it.detail)}</div>` : ''}
              ${it.fix ? `<div class="text-[11px] leading-relaxed break-words text-emerald-700 dark:text-emerald-300"><b>Cách sửa:</b> ${esc(it.fix)}</div>` : ''}
            </div>
          `;
        }).join('')
      : `<div class="subtle p-2.5 text-[11px] text-emerald-600 font-semibold inline-flex items-center gap-1.5 max-w-full break-words">${ico('check', 13)}<span>Không phát hiện lỗi âm đầu, vần hay thanh điệu đáng kể!</span></div>`;

    const drillsHtml = a.drills.length
      ? `
        <div class="space-y-1.5 pt-0.5 max-w-full min-w-0">
          <div class="text-[11px] font-bold opacity-85">Cụm luyện lại ngay:</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${a.drills.map((d) => {
              const safeDrill = jsStrEsc(d.zh);
              return `
                <div class="subtle p-2 flex items-start justify-between gap-2 min-w-0">
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <div class="flex flex-wrap items-baseline gap-1.5">
                      <span class="zh-font text-sm font-bold" style="color:var(--zh-color);">${esc(d.zh)}</span>
                      ${d.py ? `<span class="text-[11px] font-medium" style="color:var(--accent);">${esc(d.py)}</span>` : ''}
                    </div>
                    ${d.vi ? `<div class="text-[11px] opacity-80 break-words">${esc(d.vi)}</div>` : ''}
                    ${d.focus ? `<div class="text-[10px] opacity-70 italic break-words">${esc(d.focus)}</div>` : ''}
                  </div>
                  <div class="flex items-center gap-0.5 shrink-0">
                    <button type="button" onclick="speakZh('${safeDrill}', appState.settings.audio.slowRate || 0.7, '', { context: 'vocab' })" class="icon-btn-pill" title="Nghe chậm 0.7×">${ico('volumeSlow', 11)}<span>0.7×</span></button>
                    <button type="button" onclick="speakZh('${safeDrill}', appState.settings.audio.rate || 1.0, '', { context: 'vocab' })" class="icon-btn-sm" title="Nghe mẫu 1.0×">${ico('volume', 12)}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>`
      : '';

    return `
      <div class="border-t pt-2.5 mt-1.5 space-y-2 max-w-full min-w-0" style="border-color:var(--border);">
        <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-lg border text-xs font-extrabold tabular-nums ${scoreCls}">${a.score}/100 · ${esc(a.grade)}</span>
            <span class="text-[10px] opacity-65">Phân tích ghi âm thực tế${meta.model ? ` · ${esc(meta.model)}` : ''}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${safeTarget ? `<button type="button" onclick="speakZh('${safeTarget}', appState.settings.audio.slowRate || 0.7, '', { context: 'dialogue' })" class="icon-btn-pill" title="Nghe mẫu cả câu 0.7×">${ico('volumeSlow', 12)}<span>Mẫu 0.7×</span></button>` : ''}
            <button type="button" onclick="recordAndAnalyzePronunciationSlot('${safeSlot}')" class="btn-outline px-2 py-0.5 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1" title="Ghi âm lại đoạn mới để chấm lại">
              ${ico('mic', 11)}<span>Ghi lại & Soi</span>
            </button>
          </div>
        </div>

        <div class="text-xs leading-relaxed break-words">${esc(a.summary)}</div>
        ${a.heardPinyin ? `<div class="text-[11px] opacity-80 break-words">Âm nghe được trong ghi âm: <span class="font-semibold">${esc(a.heardPinyin)}</span></div>` : ''}

        <div class="space-y-1.5 max-w-full min-w-0">
          <div class="text-[11px] font-bold opacity-85">Chi tiết lỗi từng chữ / âm tiết:</div>
          ${issuesHtml}
        </div>

        ${(a.mouthTips || a.toneNotes) ? `
          <div class="subtle p-2.5 space-y-1 text-[11px] leading-relaxed break-words">
            ${a.mouthTips ? `<div><b style="color:var(--accent);">Khẩu hình & vị trí lưỡi:</b> ${esc(a.mouthTips)}</div>` : ''}
            ${a.toneNotes ? `<div><b style="color:var(--accent);">Biến điệu cần nhớ:</b> ${esc(a.toneNotes)}</div>` : ''}
          </div>` : ''}

        ${drillsHtml}
      </div>
    `;
  }

  /* ==================== PRONUNCIATION WEAKNESS NOTEBOOK & 30s DRILL ==================== */

  function extractWeaknessesFromAlignment(alignment, meta = {}) {
    if (!alignment || !Array.isArray(alignment.items)) return [];
    const sampleSentence = stripMarkup(meta.targetZh || '');
    const out = [];
    for (const it of alignment.items) {
      if (!it || !it.char || it.status === 'match') continue;
      const errorType = it.status === 'tone_off'
        ? 'Lệch thanh điệu'
        : (it.status === 'missing' ? 'Bị nuốt / thiếu âm' : 'Lệch âm đầu / vần');
      const tip = it.status === 'tone_off'
        ? `Cần giữ đúng dấu thanh "${it.targetPy || it.char}" (máy nghe giống ${it.heardPy || it.heardChar || 'thanh khác'}).`
        : (it.status === 'missing'
          ? `Đọc chậm 0.7× và phát âm rõ từng âm tiết "${it.char}" (${it.targetPy || ''}).`
          : `Phân biệt rõ âm "${it.targetPy || it.char}" tránh nhầm sang "${it.heardChar || ''}" (${it.heardPy || ''}).`);
      out.push({
        zh: it.char,
        py: it.targetPy || '',
        errorType,
        tip,
        sampleSentence
      });
    }
    return out;
  }

  function extractWeaknessesFromAnalysis(analysis, meta = {}) {
    const a = normalizeAnalysisResult(analysis);
    const sampleSentence = stripMarkup(meta.targetZh || '');
    const out = [];
    for (const it of (a.issues || [])) {
      const zh = stripMarkup(it.hanzi || '').replace(/[^\u4e00-\u9fff]/g, '');
      if (!zh) continue;
      out.push({
        zh,
        py: String(it.expectedPinyin || toPinyinText(zh) || '').trim(),
        errorType: String(it.errorType || 'Lỗi phát âm').trim(),
        tip: String(it.fix || it.detail || a.mouthTips || '').trim(),
        sampleSentence
      });
    }
    return out;
  }

  function mergeWeaknessLog(existingList, newItems, maxItems = 120) {
    const map = new Map();
    const list = Array.isArray(existingList) ? existingList : [];
    for (const rec of list) {
      if (!rec || !rec.zh) continue;
      map.set(rec.zh, { ...rec });
    }

    const now = Date.now();
    for (const item of (Array.isArray(newItems) ? newItems : [])) {
      const zh = stripMarkup(item?.zh || '').replace(/[^\u4e00-\u9fff]/g, '');
      if (!zh) continue;
      const prev = map.get(zh);
      if (prev) {
        prev.missCount = (Number(prev.missCount) || 1) + 1;
        prev.lastMissedAt = now;
        if (item.py) prev.py = item.py;
        if (item.errorType) prev.lastErrorType = item.errorType;
        if (item.tip) prev.fixTip = item.tip;
        if (item.sampleSentence) prev.sampleSentence = item.sampleSentence;
      } else {
        map.set(zh, {
          zh,
          py: item.py || toPinyinText(zh) || '',
          missCount: 1,
          masteredHits: 0,
          lastErrorType: item.errorType || 'Lệch phát âm',
          fixTip: item.tip || 'Nghe chậm 0.7× và lặp lại 3 lần chú ý khẩu hình & thanh điệu.',
          sampleSentence: item.sampleSentence || '',
          createdAt: now,
          lastMissedAt: now
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => (b.missCount - a.missCount) || ((b.lastMissedAt || 0) - (a.lastMissedAt || 0)))
      .slice(0, maxItems);
  }

  function selectWeaknessDrillDeck(weaknessList, maxCount = 8) {
    const list = Array.isArray(weaknessList) ? weaknessList.filter((w) => w && w.zh) : [];
    if (!list.length) return [];
    const cap = Math.max(5, Math.min(8, Number(maxCount) || 8));
    return [...list]
      .sort((a, b) => (b.missCount - a.missCount) || ((b.lastMissedAt || 0) - (a.lastMissedAt || 0)))
      .slice(0, cap);
  }

  global.NshnPronunciationCoach = {
    stripMarkup,
    extractHanziArray,
    extractToneNumber,
    stripToneMarks,
    toPinyinText,
    alignChineseSpeech,
    savePracticeSlot,
    getPracticeSlot,
    playRecordedClip,
    stopClipPlayback,
    pickSafeAudioMimeType,
    isMediaRecorderSupported,
    createShadowRecorder,
    startStandaloneRecorder,
    stopStandaloneRecorder,
    blobToBase64,
    tryConvertBlobToCompactWavBase64,
    buildPronunciationPrompts,
    normalizeAnalysisResult,
    analyzePronunciation,
    renderQuickMatchHtml,
    renderDeepAnalysisHtml,
    extractWeaknessesFromAlignment,
    extractWeaknessesFromAnalysis,
    mergeWeaknessLog,
    selectWeaknessDrillDeck
  };
})(typeof window !== 'undefined' ? window : globalThis);
