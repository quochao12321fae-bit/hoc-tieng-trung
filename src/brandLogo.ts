import brandLogoUrl from './assets/brand-logo.png';
import { pinyin } from 'pinyin-pro';
import HanziWriter from 'hanzi-writer';

export interface HanziPinyinSegment {
  zh: string;
  py: string;
}

export interface NshnPinyinApi {
  ready: boolean;
  toPinyin: (text: string) => string;
  segmentHanziWithPinyin: (hanziRun: string) => HanziPinyinSegment[];
}

declare global {
  interface Window {
    NshnPinyin?: NshnPinyinApi;
    HanziWriter?: typeof HanziWriter;
  }
}

window.HanziWriter = HanziWriter;
window.dispatchEvent(new Event('nshn-hanzi-writer-ready'));

const zhSegmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
    : null;

function toPinyin(text: string): string {
  const clean = String(text || '').trim();
  if (!clean) return '';
  try {
    return pinyin(clean, { toneType: 'symbol', nonZh: 'consecutive' })
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return '';
  }
}

function segmentHanziWithPinyin(hanziRun: string): HanziPinyinSegment[] {
  const raw = String(hanziRun || '');
  if (!raw) return [];

  let charPinyins: string[] = [];
  try {
    const arr = pinyin(raw, { type: 'array', toneType: 'symbol' });
    if (Array.isArray(arr) && arr.length === raw.length) {
      charPinyins = arr;
    }
  } catch {
    charPinyins = [];
  }

  const getSlicePinyin = (start: number, end: number, sliceText: string): string => {
    if (charPinyins.length === raw.length) {
      return charPinyins.slice(start, end).join(' ').replace(/\s+/g, ' ').trim();
    }
    return toPinyin(sliceText);
  };

  const segments: HanziPinyinSegment[] = [];
  const pushBounded = (start: number, text: string) => {
    // Keep clickable word tokens compact (max 4 Hanzi) so mobile ruby lines wrap cleanly
    if (text.length <= 4) {
      segments.push({ zh: text, py: getSlicePinyin(start, start + text.length, text) });
      return;
    }
    let offset = 0;
    while (offset < text.length) {
      const rem = text.length - offset;
      const step = rem === 5 ? 3 : Math.min(2, rem);
      const sub = text.slice(offset, offset + step);
      segments.push({
        zh: sub,
        py: getSlicePinyin(start + offset, start + offset + step, sub)
      });
      offset += step;
    }
  };

  if (zhSegmenter) {
    try {
      for (const part of zhSegmenter.segment(raw)) {
        if (!part.segment) continue;
        pushBounded(part.index, part.segment);
      }
      if (segments.length) return segments;
    } catch {
      // Fallback below
    }
  }

  let i = 0;
  while (i < raw.length) {
    const rem = raw.length - i;
    const step = rem === 3 ? 3 : Math.min(2, rem);
    const sub = raw.slice(i, i + step);
    segments.push({ zh: sub, py: getSlicePinyin(i, i + step, sub) });
    i += step;
  }
  return segments;
}

window.NshnPinyin = {
  ready: true,
  toPinyin,
  segmentHanziWithPinyin
};
window.dispatchEvent(new Event('nshn-pinyin-ready'));

function applyBrandLogo(): void {
  const imgs = document.querySelectorAll<HTMLImageElement>('img[data-brand-logo="true"]');
  imgs.forEach((img) => {
    img.src = brandLogoUrl;
    img.style.display = 'block';
    const next = img.nextElementSibling as HTMLElement | null;
    if (next && (next.classList.contains('app-logo-fallback') || next.classList.contains('app-logo-hero-fallback'))) {
      next.style.display = 'none';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyBrandLogo, { once: true });
} else {
  applyBrandLogo();
}
