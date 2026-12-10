import brandLogoUrl from './assets/brand-logo.png';
import { pinyin } from 'pinyin-pro';
import HanziWriter from 'hanzi-writer';

export interface HanziPinyinSegment {
  zh: string;
  py: string;
}

export type DictLookupFn = (word: string) => boolean;

export interface NshnPinyinApi {
  ready: boolean;
  toPinyin: (text: string) => string;
  segmentHanziRun: (hanziRun: string, dictLookup?: DictLookupFn | null) => string[];
  segmentHanziWithPinyin: (hanziRun: string, dictLookup?: DictLookupFn | null) => HanziPinyinSegment[];
  splitChineseToken: (token: string, dictLookup?: DictLookupFn | null) => string[];
  registerDictLookup: (fn: DictLookupFn) => void;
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

let registeredDictLookup: DictLookupFn | null = null;

// Genuine fixed lexical words containing 了/着/过/的/地/得/没/不/都/很/太 that must NOT be split
const PROTECTED_COMPOUNDS = new Set<string>([
  // 不-compounds & fixed idioms
  '不是', '不错', '不要', '不能', '不会', '不用', '不对', '不好', '不知', '不如', '不仅', '不过',
  '不必', '不妨', '不满', '不安', '不同', '不幸', '不愧', '不屑', '不顾', '不禁', '不料', '不免',
  '不然', '不时', '不停', '不断', '不绝', '不凡', '不甘', '不忍', '不舍', '不曾', '不日', '不济',
  '不善', '不客气', '对不起', '不好意思', '不知道', '不得不', '不得了', '了不起', '来不及',
  '怪不得', '忍不住', '舍不得', '恨不得', '巴不得', '说不定', '拿不准', '不慌不忙', '不动声色',
  '从容不迫', '波澜不惊', '滴水不漏', '毫不在意', '不可思议', '不知所措', '不约而同',
  // Potential negative/positive complement units (kept intact after V: e.g. 进 + 不去 + 了)
  '不去', '不来', '不了', '不到', '不住', '不动', '不起', '不下', '不上', '不出', '不进',
  '不开', '不完', '不清', '不懂', '不见', '不着', '不掉', '不成', '不过去', '不出来', '不起来',
  // 没-compounds
  '没有', '没关系', '没问题', '没事', '没错', '没收', '没落', '淹没', '沉没', '埋没', '隐没',
  '出没', '吞没', '没辙', '没准', '并没有',
  // 了-compounds
  '了解', '为了', '除了', '了结', '了断', '了然', '明了', '终了', '罢了', '得了',
  // 着-compounds
  '着手', '着急', '着迷', '着凉', '着火', '着落', '着陆', '着想', '沉着', '执着', '附着',
  '接着', '随着', '沿着', '顺着', '朝着', '向着', '照着', '凭着', '趁着', '冒着', '顶着',
  // 过-compounds
  '过去', '经过', '通过', '超过', '过程', '难过', '错过', '过分', '过敏', '过期', '过来',
  '过年', '过奖', '过错', '过头', '过度', '过渡', '过关', '过目', '过敏', '过问', '过意不去',
  // 的/地/得-compounds
  '目的', '的确', '的士', '地方', '地图', '地铁', '地球', '地址', '地位', '地面', '地区',
  '地步', '地道', '地盘', '地窖', '地狱', '大地', '土地', '基地', '阵地', '天地', '实地',
  '原地', '本地', '外地', '境地', '余地', '场地', '田地', '工地', '洼地', '湿地', '盆地',
  '得到', '觉得', '值得', '记得', '懂得', '显得', '懒得', '舍得', '难得', '免得', '省得',
  '得体', '得意', '得罪', '得分', '得知', '得手', '得力', '得失', '得救', '心得', '所得',
  '取得', '获得', '赢得', '博得', '夺得', '求得', '显得', '得意忘形', '一举两得', '势在必得',
  // 都/很/太-compounds
  '都市', '首都', '古都', '帝都', '大都', '全都', '很多', '很少', '太阳', '太空', '太太',
  '太平', '太平洋', '太极', '太医', '太后', '太子', '太师', '太守', '太监', '太南谷'
]);

// High-frequency modern/office/story 2-char compounds that Intl.Segmenter occasionally splits into 1+1
const COMPOUND_MERGE_HINTS = new Set<string>([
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

const TRAILING_PARTICLES = new Set<string>(['了', '着', '过', '的', '地', '得']);
const LEADING_MODIFIERS = new Set<string>(['没', '不', '都', '很', '太']);
const MEDIAL_SPLIT_PARTICLES = new Set<string>(['了', '着', '过', '的', '地']);
const GRAMMAR_BOUNDARY_CHARS = new Set<string>([
  '了', '着', '过', '的', '地', '得', '没', '不', '都', '很', '太'
]);
const FUSED_PRONOUN_ADVERBS = new Set<string>(['我', '你', '您', '他', '她', '它', '还', '也', '就', '才', '又', '再', '全', '快', '刚']);

// V + 不/得 + Complement (e.g. 进不去 -> 进 + 不去, 看不懂 -> 看 + 不懂, 找不到 -> 找 + 不到)
const POTENTIAL_COMPLEMENT_RE =
  /^([\u4e00-\u9fff]{1,2})([不得](?:去|来|了|到|住|动|起|下|上|出|进|开|完|清|懂|见|着|掉|好|成|过|回|通|透|明|醒|死|破|断|及|出来|起来|下去|上去|进来|过去|过来))$/;

function isSafeDictWordForMerge(word: string, dictLookup?: DictLookupFn | null): boolean {
  if (!word || word.length < 2 || word.length > 4) return false;
  if (PROTECTED_COMPOUNDS.has(word) || COMPOUND_MERGE_HINTS.has(word)) return true;
  // Never merge tokens containing grammar particles/modifiers unless explicitly protected
  for (const ch of word) {
    if (GRAMMAR_BOUNDARY_CHARS.has(ch)) return false;
  }
  const fn = dictLookup || registeredDictLookup;
  return typeof fn === 'function' ? Boolean(fn(word)) : false;
}

/**
 * Splits a single Hanzi token according to Mandarin grammar boundaries:
 * - Separates trailing aspect/structural particles (了, 着, 过, 的, 地, 得)
 * - Separates potential complements (进不去了 -> 进 + 不去 + 了)
 * - Separates leading negation/degree adverbs (没, 不, 都, 很, 太)
 * - Separates fused pronoun+adverb chunks (我还没 -> 我 + 还 + 没)
 * while preserving genuine lexical compounds (没有, 不是, 了解, 目的, 地方, 觉得, etc.).
 */
function splitChineseToken(token: string, dictLookup?: DictLookupFn | null, depth = 0): string[] {
  const clean = String(token || '').replace(/[^\u4e00-\u9fff]/g, '');
  if (!clean) return [];
  if (clean.length === 1 || depth > 8) return [clean];
  if (PROTECTED_COMPOUNDS.has(clean)) return [clean];

  // 1. Trailing aspect/structural particle: 都白了 -> split(都白) + 了, 进不去了 -> split(进不去) + 了
  const lastChar = clean[clean.length - 1];
  if (TRAILING_PARTICLES.has(lastChar)) {
    const stem = clean.slice(0, -1);
    return [...splitChineseToken(stem, dictLookup, depth + 1), lastChar];
  }

  // 2. Potential complement: 进不去 -> 进 + 不去, 看不懂 -> 看 + 不懂, 找不到 -> 找 + 不到
  const potMatch = clean.match(POTENTIAL_COMPLEMENT_RE);
  if (potMatch) {
    const verb = potMatch[1];
    const comp = potMatch[2];
    const verbParts = verb.length > 1 ? splitChineseToken(verb, dictLookup, depth + 1) : [verb];
    return [...verbParts, comp];
  }

  // 3. Leading negation/degree adverb: 没按 -> 没 + 按, 都白 -> 都 + 白, 不太 -> 不 + 太, 很累 -> 很 + 累
  const firstChar = clean[0];
  if (LEADING_MODIFIERS.has(firstChar)) {
    const rest = clean.slice(1);
    return [firstChar, ...splitChineseToken(rest, dictLookup, depth + 1)];
  }

  // 4. Fused pronoun/adverb + negation/particle (e.g. 我还没 -> 我 + 还 + 没, 全没 -> 全 + 没)
  if (clean.length >= 2 && FUSED_PRONOUN_ADVERBS.has(firstChar)) {
    const rest = clean.slice(1);
    if (
      rest.length >= 1 &&
      (LEADING_MODIFIERS.has(rest[0]) ||
        (rest.length >= 2 && FUSED_PRONOUN_ADVERBS.has(rest[0]) && LEADING_MODIFIERS.has(rest[1])))
    ) {
      return [firstChar, ...splitChineseToken(rest, dictLookup, depth + 1)];
    }
  }

  // 5. Medial particle inside 3+ char chunk: 浅了些 -> 浅 + 了 + 些, 白了一片 -> 白 + 了 + 一片
  if (clean.length >= 3) {
    for (let i = 1; i < clean.length - 1; i++) {
      const ch = clean[i];
      if (MEDIAL_SPLIT_PARTICLES.has(ch)) {
        const left = clean.slice(0, i);
        const right = clean.slice(i + 1);
        return [
          ...splitChineseToken(left, dictLookup, depth + 1),
          ch,
          ...splitChineseToken(right, dictLookup, depth + 1)
        ];
      }
    }
  }

  // 6. Keep chunks compact (max 4 Hanzi) for clean mobile ruby wrapping
  if (clean.length > 4) {
    const out: string[] = [];
    let offset = 0;
    while (offset < clean.length) {
      let matched = '';
      for (let len = Math.min(4, clean.length - offset); len >= 2; len--) {
        const sub = clean.slice(offset, offset + len);
        if (isSafeDictWordForMerge(sub, dictLookup)) {
          matched = sub;
          break;
        }
      }
      if (matched) {
        out.push(matched);
        offset += matched.length;
      } else {
        const rem = clean.length - offset;
        const step = rem === 5 ? 3 : Math.min(2, rem);
        const sub = clean.slice(offset, offset + step);
        out.push(...splitChineseToken(sub, dictLookup, depth + 1));
        offset += step;
      }
    }
    return out;
  }

  return [clean];
}

function mergeKnownCompounds(tokens: string[], dictLookup?: DictLookupFn | null): string[] {
  if (tokens.length < 2) return tokens;
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    let merged = '';
    let advance = 1;
    // Try merging 2..3 adjacent short tokens into a known 2..4 char lexical compound (e.g. 蓝+屏 -> 蓝屏, 重+启 -> 重启)
    for (let span = Math.min(3, tokens.length - i); span >= 2; span--) {
      const slice = tokens.slice(i, i + span);
      // Do not merge across standalone grammar particles/adverbs
      if (slice.some((t) => t.length === 1 && GRAMMAR_BOUNDARY_CHARS.has(t))) continue;
      const cand = slice.join('');
      if (cand.length >= 2 && cand.length <= 4 && isSafeDictWordForMerge(cand, dictLookup)) {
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

function segmentHanziRun(hanziRun: string, dictLookup?: DictLookupFn | null): string[] {
  const raw = String(hanziRun || '').replace(/[^\u4e00-\u9fff]/g, '');
  if (!raw) return [];

  let baseTokens: string[] = [];

  if (zhSegmenter) {
    try {
      for (const part of zhSegmenter.segment(raw)) {
        if (part && part.segment) baseTokens.push(part.segment);
      }
    } catch {
      baseTokens = [];
    }
  }

  if (!baseTokens.length) {
    let pos = 0;
    while (pos < raw.length) {
      let matched = '';
      for (let len = Math.min(4, raw.length - pos); len >= 2; len--) {
        const cand = raw.slice(pos, pos + len);
        if (isSafeDictWordForMerge(cand, dictLookup)) {
          matched = cand;
          break;
        }
      }
      if (matched) {
        baseTokens.push(matched);
        pos += matched.length;
      } else {
        baseTokens.push(raw[pos]);
        pos += 1;
      }
    }
  }

  const refined: string[] = [];
  for (const tok of baseTokens) {
    refined.push(...splitChineseToken(tok, dictLookup, 0));
  }

  return mergeKnownCompounds(refined, dictLookup);
}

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

function segmentHanziWithPinyin(hanziRun: string, dictLookup?: DictLookupFn | null): HanziPinyinSegment[] {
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

  const tokenStrings = segmentHanziRun(raw, dictLookup);
  const segments: HanziPinyinSegment[] = [];
  let cursor = 0;
  for (const tok of tokenStrings) {
    const idx = raw.indexOf(tok, cursor);
    if (idx >= 0) {
      segments.push({
        zh: tok,
        py: getSlicePinyin(idx, idx + tok.length, tok)
      });
      cursor = idx + tok.length;
    } else {
      segments.push({ zh: tok, py: toPinyin(tok) });
    }
  }
  return segments;
}

function registerDictLookup(fn: DictLookupFn): void {
  if (typeof fn === 'function') {
    registeredDictLookup = fn;
  }
}

window.NshnPinyin = {
  ready: true,
  toPinyin,
  segmentHanziRun,
  segmentHanziWithPinyin,
  splitChineseToken,
  registerDictLookup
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
