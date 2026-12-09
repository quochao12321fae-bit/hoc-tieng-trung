/* ============================================================================
 * 人生汉语 — HAN DENSITY (10/30/50/70/100%) & HSK (1–6) ENGINE + WORD CONTEXT DB
 * - Exact quantitative specs for ALL 5 Han densities: 10%, 30%, 50%, 70%, 100%
 *   (legacy saved 15% automatically migrates cleanly to 10%).
 * - Distinct HSK 1..6 vocabulary, grammar, and register specifications.
 * - Contrastive 5-tier calibration prompts so intermediate tiers (30/50/70%)
 *   produce unmistakably distinct Hanzi density on every paragraph & turn.
 * - Per-chapter & opening variant caching by "HSK X|Y%" + clean source anchoring.
 * - IndexedDB Word Context Cache keyed by `${zh}|${hsk}` for zero-429 repeat lookups.
 * ============================================================================ */
(function (global) {
  'use strict';

  const DENSITY_LEVELS = [10, 30, 50, 70, 100];
  const HSK_LEVELS = ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6'];

  const HSK_SPECS = {
    'HSK 1': {
      level: 'HSK 1',
      tierNum: 1,
      vocabRange: '~150–300 từ nền tảng nhất',
      styleGuide: 'Câu rất ngắn gọn (4–9 chữ Hán), cấu trúc đơn giản SVO, chỉ dùng từ sinh hoạt sơ cấp nhất (你好, 谢谢, 今天, 朋友, 去, 看, 吃, 喝, 喜欢, 可以, 想, 在, 有, 很...). TUYỆT ĐỐI tránh thành ngữ, từ Hán-Việt học thuật hoặc câu phức nhiều mệnh đề.'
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
    10: {
      percent: 10,
      label: 'Hán 10%',
      minRatio: 0.06,
      maxRatio: 0.16,
      isFullChinese: false,
      shortDesc: 'Tên riêng & 1–2 từ khóa cốt lõi mỗi đoạn (~10% Hán)',
      rule: 'CHỈ giữ chữ Hán ở tên nhân vật/địa danh và đúng 1–2 từ khóa cốt lõi mỗi đoạn kể (~10% tổng số từ, tối đa 1 cụm ngắn mỗi 1–2 câu); 90% câu văn giữ nguyên tiếng Việt mượt mà, tự nhiên.',
      calibrationSample: 'Sáng sớm ở {{深圳|Shēnzhèn|Thâm Quyến}}, Lâm Vĩ bước vào phòng họp, đặt bản {{方案|fāng\'àn|phương án}} xuống bàn rồi khẽ gật đầu.'
    },
    30: {
      percent: 30,
      label: 'Hán 30%',
      minRatio: 0.24,
      maxRatio: 0.38,
      isFullChinese: false,
      shortDesc: 'Thêm danh từ & động từ đơn chuẩn HSK (~30% Hán)',
      rule: 'Chuyển khoảng ~30% tổng số từ mỗi đoạn sang chữ Hán (khoảng 3–5 cụm danh từ & động từ đơn phổ biến phù hợp cấp HSK trên mỗi câu dài); khung ngữ pháp câu vẫn là tiếng Việt (~70% Việt, ~30% Hán).',
      calibrationSample: '{{早上|zǎoshang|buổi sáng}} ở {{深圳|Shēnzhèn|Thâm Quyến}}, Lâm Vĩ bước vào {{会议室|huìyìshì|phòng họp}}, đặt bản {{方案|fāng\'àn|phương án}} lên bàn rồi {{点头|diǎntóu|gật đầu}} chào mọi người.'
    },
    50: {
      percent: 50,
      label: 'Hán 50%',
      minRatio: 0.44,
      maxRatio: 0.58,
      isFullChinese: false,
      shortDesc: 'Đan xen ~50% cụm từ & mệnh đề Việt–Trung cân bằng',
      rule: 'Chuyển khoảng MỘT NỬA (~50%) số cụm từ/mệnh đề trong TỪNG CÂU sang chữ Hán (cụm thời gian, chủ-vị, động-tân ngữ), đan xen nhịp nhàng ~50% Hán – ~50% Việt sao cho câu đọc liền mạch, tuyệt đối không viết quá ít như 30% hay quá đặc như 70%.',
      calibrationSample: '{{早上|zǎoshang|buổi sáng}} tại {{深圳|Shēnzhèn|Thâm Quyến}}, Lâm Vĩ {{走进|zǒujìn|bước vào}} {{会议室|huìyìshì|phòng họp}}, {{把|bǎ|đem}} bản {{方案|fāng\'àn|phương án}} đặt lên {{桌子|zhuōzi|bàn}} rồi {{冷静|lěngjìng|bình tĩnh}} nhìn {{大家|dàjiā|mọi người}}.'
    },
    70: {
      percent: 70,
      label: 'Hán 70%',
      minRatio: 0.64,
      maxRatio: 0.80,
      isFullChinese: false,
      shortDesc: 'Phần lớn câu bằng chữ Hán (~70%), chỉ giữ từ nối Việt',
      rule: 'Chuyển PHẦN LỚN nội dung từng câu sang chữ Hán (~70%–75% cấu trúc mệnh đề, động từ, danh từ, tính từ bằng tiếng Trung chuẩn HSK), CHỈ giữ lại ~25%–30% từ nối, liên từ hoặc chi tiết vượt cấp HSK bằng tiếng Việt để trợ đọc.',
      calibrationSample: '{{清早|qīngzǎo|sáng sớm}}{{在|zài|ở}}{{深圳|Shēnzhèn|Thâm Quyến}}，{{林伟|Lín Wěi|Lâm Vĩ}}{{走进|zǒujìn|bước vào}}{{会议室|huìyìshì|phòng họp}}，sau khi {{把|bǎ|đem}}{{方案|fāng\'àn|phương án}}{{放在|fàngzài|đặt lên}}{{桌上|zhuōshàng|mặt bàn}}，liền {{冷静|lěngjìng|bình tĩnh}}地{{环视|huánshì|nhìn quanh}}{{所有人|suǒyǒurén|mọi người}}。'
    },
    100: {
      percent: 100,
      label: 'Hán 100%',
      minRatio: 0.88,
      maxRatio: 1.0,
      isFullChinese: true,
      shortDesc: '100% tiếng Trung giản thể hoàn chỉnh (kèm bản dịch mở rộng)',
      rule: 'BẮT BUỘC 100% TIẾNG TRUNG GIẢN THỂ cho TOÀN BỘ lời kể ("narrative.text"), lời thoại ("dialogue.zh", "dialogue.zhRaw"), câu không khí ("sensory"), tiêu đề ("title") và câu gợi ý ("suggestions[].zh"). TUYỆT ĐỐI KHÔNG để sót từ tiếng Việt trong "narrative.text" (chỉ đặt bản dịch tiếng Việt mượt vào trường "vi" riêng của block narrative và dialogue).',
      calibrationSample: '{{清晨|qīngchén|sáng sớm}}{{在|zài|ở}}{{深圳|Shēnzhèn|Thâm Quyến}}，{{林伟|Lín Wěi|Lâm Vĩ}}{{推门|tuīmén|đẩy cửa}}{{走进|zǒujìn|bước vào}}{{会议室|huìyìshì|phòng họp}}，{{把|bǎ|đem}}{{方案|fāng\'àn|phương án}}{{放在|fàngzài|đặt lên}}{{桌上|zhuōshàng|mặt bàn}}，{{冷静|lěngjìng|bình tĩnh}}地{{看|kàn|nhìn}}了{{一眼|yīyǎn|một lượt}}{{大家|dàjiā|mọi người}}。'
    }
  };

  // Built-in core bilingual bridge glossary for crisp offline/local density transformation across all 5 tiers
  const BUILTIN_VI_ZH_BRIDGE = [
    { vi: 'phòng họp', zh: '会议室', py: 'huìyìshì', minHsk: 2 },
    { vi: 'văn phòng', zh: '办公室', py: 'bàngōngshì', minHsk: 2 },
    { vi: 'buổi sáng', zh: '早上', py: 'zǎoshang', minHsk: 1 },
    { vi: 'buổi chiều', zh: '下午', py: 'xiàwǔ', minHsk: 1 },
    { vi: 'buổi tối', zh: '晚上', py: 'wǎnshang', minHsk: 1 },
    { vi: 'hôm nay', zh: '今天', py: 'jīntiān', minHsk: 1 },
    { vi: 'ngày mai', zh: '明天', py: 'míngtiān', minHsk: 1 },
    { vi: 'hôm qua', zh: '昨天', py: 'zuótiān', minHsk: 1 },
    { vi: 'bây giờ', zh: '现在', py: 'xiànzài', minHsk: 1 },
    { vi: 'thời gian', zh: '时间', py: 'shíjiān', minHsk: 2 },
    { vi: 'công việc', zh: '工作', py: 'gōngzuò', minHsk: 1 },
    { vi: 'công ty', zh: '公司', py: 'gōngsī', minHsk: 2 },
    { vi: 'phương án', zh: '方案', py: 'fāng\'àn', minHsk: 4 },
    { vi: 'kế hoạch', zh: '计划', py: 'jìhuà', minHsk: 3 },
    { vi: 'vấn đề', zh: '问题', py: 'wèntí', minHsk: 2 },
    { vi: 'quyết định', zh: '决定', py: 'juédìng', minHsk: 3 },
    { vi: 'bình tĩnh', zh: '冷静', py: 'lěngjìng', minHsk: 4 },
    { vi: 'lo lắng', zh: '担心', py: 'dānxīn', minHsk: 3 },
    { vi: 'chuẩn bị', zh: '准备', py: 'zhǔnbèi', minHsk: 2 },
    { vi: 'bắt đầu', zh: '开始', py: 'kāishǐ', minHsk: 2 },
    { vi: 'kết thúc', zh: '结束', py: 'jiéshù', minHsk: 3 },
    { vi: 'mọi người', zh: '大家', py: 'dàjiā', minHsk: 2 },
    { vi: 'bạn bè', zh: '朋友', py: 'péngyou', minHsk: 1 },
    { vi: 'đồng nghiệp', zh: '同事', py: 'tóngshì', minHsk: 3 },
    { vi: 'khách hàng', zh: '客户', py: 'kèhù', minHsk: 4 },
    { vi: 'giám đốc', zh: '经理', py: 'jīnglǐ', minHsk: 3 },
    { vi: 'cơ hội', zh: '机会', py: 'jīhuì', minHsk: 3 },
    { vi: 'hợp tác', zh: '合作', py: 'hézuò', minHsk: 4 },
    { vi: 'điện thoại', zh: '手机', py: 'shǒujī', minHsk: 2 },
    { vi: 'cà phê', zh: '咖啡', py: 'kāfēi', minHsk: 2 },
    { vi: 'ánh mắt', zh: '目光', py: 'mùguāng', minHsk: 5 },
    { vi: 'bước vào', zh: '走进', py: 'zǒujìn', minHsk: 3 },
    { vi: 'mỉm cười', zh: '微笑', py: 'wēixiào', minHsk: 4 },
    { vi: 'im lặng', zh: '沉默', py: 'chénmò', minHsk: 5 },
    { vi: 'suy nghĩ', zh: '思考', py: 'sīkǎo', minHsk: 4 },
    { vi: 'trả lời', zh: '回答', py: 'huídá', minHsk: 2 },
    { vi: 'lắng nghe', zh: '倾听', py: 'qīngtīng', minHsk: 5 },
    { vi: 'cẩn thận', zh: '小心', py: 'xiǎoxīn', minHsk: 3 },
    { vi: 'nghiêm túc', zh: '认真', py: 'rènzhēn', minHsk: 3 },
    { vi: 'thành công', zh: '成功', py: 'chénggōng', minHsk: 4 },
    { vi: 'thất bại', zh: '失败', py: 'shībài', minHsk: 4 },
    { vi: 'quan trọng', zh: '重要', py: 'zhòngyào', minHsk: 3 },
    { vi: 'rõ ràng', zh: '清楚', py: 'qīngchu', minHsk: 3 },
    { vi: 'cảm thấy', zh: '觉得', py: 'juéde', minHsk: 2 },
    { vi: 'hy vọng', zh: '希望', py: 'xīwàng', minHsk: 2 },
    { vi: 'hiểu rõ', zh: '明白', py: 'míngbai', minHsk: 3 },
    { vi: 'giải quyết', zh: '解决', py: 'jiějué', minHsk: 3 },
    { vi: 'báo cáo', zh: '报告', py: 'bàogào', minHsk: 4 },
    { vi: 'tài liệu', zh: '资料', py: 'zīliào', minHsk: 4 },
    { vi: 'cửa sổ', zh: '窗户', py: 'chuānghu', minHsk: 4 },
    { vi: 'căn phòng', zh: '房间', py: 'fángjiān', minHsk: 2 },
    { vi: 'thành phố', zh: '城市', py: 'chéngshì', minHsk: 3 },
    { vi: 'buổi họp', zh: '会议', py: 'huìyì', minHsk: 3 },
    { vi: 'tình huống', zh: '情况', py: 'qíngkuàng', minHsk: 4 },
    { vi: 'kết quả', zh: '结果', py: 'jiéguǒ', minHsk: 3 },
    { vi: 'áp lực', zh: '压力', py: 'yālì', minHsk: 4 },
    { vi: 'cố gắng', zh: '努力', py: 'nǔlì', minHsk: 3 },
    { vi: 'thay đổi', zh: '改变', py: 'gǎibiàn', minHsk: 4 },
    { vi: 'lựa chọn', zh: '选择', py: 'xuǎnzé', minHsk: 3 },
    { vi: 'giúp đỡ', zh: '帮助', py: 'bāngzhù', minHsk: 2 },
    { vi: 'cảm ơn', zh: '谢谢', py: 'xièxie', minHsk: 1 },
    { vi: 'xin lỗi', zh: '对不起', py: 'duìbuqǐ', minHsk: 1 },
    { vi: 'uống trà', zh: '喝茶', py: 'hē chá', minHsk: 1 },
    { vi: 'gật đầu', zh: '点头', py: 'diǎntóu', minHsk: 4 },
    { vi: 'lắc đầu', zh: '摇头', py: 'yáotóu', minHsk: 4 },
    { vi: 'bàn làm việc', zh: '办公桌', py: 'bàngōngzhuō', minHsk: 3 },
    { vi: 'nụ cười', zh: '笑容', py: 'xiàoróng', minHsk: 4 },
    { vi: 'giọng nói', zh: '声音', py: 'shēngyīn', minHsk: 3 },
    { vi: 'tâm trạng', zh: '心情', py: 'xīnqíng', minHsk: 4 },
    { vi: 'mục tiêu', zh: '目标', py: 'mùbiāo', minHsk: 4 },
    { vi: 'dự án', zh: '项目', py: 'xiàngmù', minHsk: 4 },
    { vi: 'tiến độ', zh: '进度', py: 'jìndù', minHsk: 5 },
    { vi: 'linh thạch', zh: '灵石', py: 'língshí', minHsk: 2 },
    { vi: 'dược thảo', zh: '药草', py: 'yàocǎo', minHsk: 2 },
    { vi: 'đan dược', zh: '丹药', py: 'dānyào', minHsk: 3 },
    { vi: 'pháp khí', zh: '法器', py: 'fǎqì', minHsk: 3 },
    { vi: 'phường thị', zh: '坊市', py: 'fāngshì', minHsk: 2 },
    { vi: 'tiền bối', zh: '前辈', py: 'qiánbèi', minHsk: 2 },
    { vi: 'đạo hữu', zh: '道友', py: 'dàoyǒu', minHsk: 2 },
    { vi: 'chưởng quầy', zh: '掌柜', py: 'zhǎngguì', minHsk: 2 },
    { vi: 'bình tĩnh', zh: '冷静', py: 'lěngjìng', minHsk: 2 },
    { vi: 'đường lui', zh: '退路', py: 'tuìlù', minHsk: 3 },
    { vi: 'an toàn', zh: '安全', py: 'ānquán', minHsk: 2 },
    { vi: 'nguy hiểm', zh: '危险', py: 'wēixiǎn', minHsk: 2 },
    { vi: 'giao dịch', zh: '交易', py: 'jiāoyì', minHsk: 2 },
    { vi: 'nhắc nhở', zh: '提醒', py: 'tíxǐng', minHsk: 2 },
    { vi: 'hiểu lầm', zh: '误会', py: 'wùhuì', minHsk: 2 },
    { vi: 'thương lượng', zh: '商量', py: 'shāngliang', minHsk: 2 },
    { vi: 'đồng ý', zh: '答应', py: 'dāying', minHsk: 2 },
    { vi: 'từ chối', zh: '拒绝', py: 'jùjué', minHsk: 3 },
    { vi: 'tu vi', zh: '修为', py: 'xiūwéi', minHsk: 3 },
    { vi: 'phù lục', zh: '符箓', py: 'fúlù', minHsk: 3 },
    { vi: 'khách điếm', zh: '客栈', py: 'kèzhàn', minHsk: 2 }
  ];

  function normalizeDensity(val) {
    if (val === null || val === undefined || val === '') return 30;
    const rawStr = String(val).trim();
    const numMatch = rawStr.match(/\d+/);
    const n = numMatch ? parseInt(numMatch[0], 10) : NaN;
    if (!Number.isFinite(n)) return 30;
    if (DENSITY_LEVELS.includes(n)) return n;
    // Legacy 15% and any <= 20% cleanly map to 10%
    if (n <= 20) return 10;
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

  function buildDensityCalibrationBlock(targetHsk, targetDensity) {
    const hskSpec = getHskSpec(targetHsk);
    const densSpec = getDensitySpec(targetDensity);
    return `THANG ĐO ĐỐI CHIẾU 5 MỨC MẬT ĐỘ CHỮ HÁN (ĐỂ PHÂN BIỆT RÕ 30% / 50% / 70%, TUYỆT ĐỐI KHÔNG VIẾT NA NÁ NHAU):
- Mức 10%: ${DENSITY_SPECS[10].calibrationSample}
- Mức 30%: ${DENSITY_SPECS[30].calibrationSample}
- Mức 50%: ${DENSITY_SPECS[50].calibrationSample}
- Mức 70%: ${DENSITY_SPECS[70].calibrationSample}
- Mức 100%: ${DENSITY_SPECS[100].calibrationSample}
=> MỤC TIÊU BẮT BUỘC HIỆN TẠI: [${hskSpec.level} · HÁN ${densSpec.percent}%] — ${densSpec.rule}`;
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

  function snapshotChapterVariant(ch, fallbackHsk, fallbackDensity) {
    if (!ch || typeof ch !== 'object') return null;
    const hsk = normalizeHskLevel(ch.configMeta?.hsk || fallbackHsk);
    const density = normalizeDensity(ch.configMeta?.density ?? fallbackDensity);
    const key = makeVariantKey(hsk, density);
    const cleanBlocks = Array.isArray(ch.blocks) ? ch.blocks.filter((b) => b && !isInnerMonologueBlock(b)) : [];
    ch.configMeta = { hsk, density };
    ch.variants = ch.variants && typeof ch.variants === 'object' ? ch.variants : {};
    if (!ch.variants[key]) {
      ch.variants[key] = {
        hsk,
        density,
        title: ch.title || '',
        sensory: ch.sensory || '',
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
    const density = normalizeDensity(variant.density);
    if (variant.title) ch.title = variant.title;
    if (typeof variant.sensory === 'string') ch.sensory = variant.sensory;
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

  function findBestOfflineVariant(ch, targetHsk, targetDensity) {
    if (!ch || !ch.variants || typeof ch.variants !== 'object') return null;
    const normHsk = normalizeHskLevel(targetHsk);
    const normDens = normalizeDensity(targetDensity);
    const exactKey = makeVariantKey(normHsk, normDens);
    if (ch.variants[exactKey]) return ch.variants[exactKey];
    // Match exact density from any pre-calibrated HSK variant (e.g. offline demo chapters)
    const vals = Object.values(ch.variants);
    const sameDensity = vals.find((v) => v && normalizeDensity(v.density) === normDens && Array.isArray(v.blocks) && v.blocks.length);
    return sameDensity || null;
  }

  /**
   * Computes actual Hanzi word-weight ratio (0..1) on a mixed Vietnamese+Chinese text.
   * Each Hanzi bigram/word roughly weighs 1.6x a Latin word syllable so ratios align intuitively with 10/30/50/70/100%.
   */
  function countHanziRatio(text) {
    const clean = String(text || '')
      .replace(/\{\{([^|{}]+)(?:\|[^{}]*)?\}\}/g, ' $1 ')
      .replace(/\{\{|\}\}/g, ' ')
      .trim();
    if (!clean) return 0;
    const hanziChars = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
    const viWords = (clean.replace(/[\u4e00-\u9fff]/g, ' ').match(/[\p{L}]+/gu) || []).length;
    const zhUnits = hanziChars * 0.72;
    const total = zhUnits + viWords;
    if (total <= 0) return 0;
    return Math.min(1, zhUnits / total);
  }

  function measureNarrativeDensity(blocks) {
    const narratives = (Array.isArray(blocks) ? blocks : []).filter((b) => b && b.type !== 'dialogue' && b.text);
    if (!narratives.length) return 0;
    const combined = narratives.map((b) => b.text).join(' ');
    return countHanziRatio(combined);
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

  function buildLocalGlossary(life, wordCache, builtinCache, targetHsk = 'HSK 6') {
    const maxTier = getHskSpec(targetHsk).tierNum || 6;
    const map = new Map();
    const addEntry = (vi, zh, py, priority = 1) => {
      const cleanVi = String(vi || '').trim();
      const cleanZh = String(zh || '').trim();
      if (!cleanVi || !cleanZh || cleanVi.length < 2) return;
      if (!/[\u4e00-\u9fff]/.test(cleanZh)) return;
      const key = cleanVi.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { vi: cleanVi, zh: cleanZh, py: String(py || '').trim(), priority });
      }
    };

    if (life?.protagonist?.nameVi && life?.protagonist?.nameZh) {
      addEntry(life.protagonist.nameVi, life.protagonist.nameZh, life.protagonist.namePy, 10);
    }
    if (Array.isArray(life?.npcs)) {
      life.npcs.forEach((n) => addEntry(n.nameVi, n.nameZh, n.namePy, 10));
    }
    if (Array.isArray(life?.vocab)) {
      life.vocab.forEach((v) => {
        const primaryVi = String(v.vi || '').split(/[,;/]/)[0].trim();
        addEntry(primaryVi, v.zh, v.py, 5);
      });
    }
    BUILTIN_VI_ZH_BRIDGE.forEach((item) => {
      if (item.minHsk <= Math.max(2, maxTier + 1)) {
        addEntry(item.vi, item.zh, item.py, item.minHsk <= maxTier ? 4 : 2);
      }
    });
    [wordCache, builtinCache].forEach((dict) => {
      if (!dict || typeof dict !== 'object') return;
      Object.keys(dict).forEach((zh) => {
        const entry = dict[zh];
        if (!entry || !entry.vi) return;
        const primaryVi = String(entry.vi).split(/[,;/]/)[0].trim();
        if (primaryVi.length >= 3) addEntry(primaryVi, zh, entry.py, 3);
      });
    });

    return Array.from(map.values()).sort((a, b) => (b.priority - a.priority) || (b.vi.length - a.vi.length));
  }

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Quantitative offline/local density transformer covering ALL 5 tiers (10, 30, 50, 70, 100%).
   * Always produces visibly distinct output between 10%, 30%, 50%, 70%, 100%.
   */
  function transformTextLocally(text, targetDensity, glossary, viReference = '') {
    const density = normalizeDensity(targetDensity);
    const src = String(text || '').trim();
    const baseVi = String(viReference || '').trim();
    if (!src && !baseVi) return '';

    // If source is 100% Chinese (has viReference) and user lowers density below 100%, start from viReference
    const workingSrc = (density < 100 && baseVi && countHanziRatio(src) > 0.85) ? baseVi : src;

    // Count existing {{zh|py|vi}} tokens
    const existingTokens = workingSrc.match(/\{\{[^|{}]+\|[^|{}]*\|[^{}]+\}\}/g) || [];
    const currentRatio = countHanziRatio(workingSrc);
    const targetRatio = density / 100;

    // CASE 1: Need to REDUCE Hanzi density (e.g., 70% -> 50% -> 30% -> 10%)
    if (existingTokens.length > 0 && currentRatio > targetRatio + 0.05) {
      const keepEvery = density <= 10 ? 5 : (density <= 30 ? 3 : (density <= 50 ? 2 : 1));
      let idx = 0;
      return workingSrc.replace(/\{\{([^|{}]+)\|([^|{}]*)\|([^{}]+)\}\}/g, (match, zh, py, vi) => {
        idx++;
        if (density <= 10) {
          // Keep max 2 core terms per paragraph at 10%
          return idx <= 2 ? match : String(vi || zh).split('|')[0].trim();
        }
        if (density <= 30) {
          return idx % keepEvery === 1 ? match : String(vi || zh).split('|')[0].trim();
        }
        if (density <= 50) {
          return idx % 2 === 1 ? match : String(vi || zh).split('|')[0].trim();
        }
        return match;
      });
    }

    // CASE 2: Need to INCREASE Hanzi density locally using glossary
    if (Array.isArray(glossary) && glossary.length && currentRatio < targetRatio) {
      let out = workingSrc;
      const limitByDensity = { 10: 2, 30: 6, 50: 12, 70: 20, 100: 36 };
      const limit = limitByDensity[density] || 6;
      let applied = existingTokens.length;

      for (const item of glossary) {
        if (applied >= limit) break;
        if (!item.vi || out.includes(`{{${item.zh}|`)) continue;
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
        if (changed) {
          out = parts.join('');
          if (countHanziRatio(out) >= targetRatio) break;
        }
      }
      return out;
    }

    return workingSrc;
  }

  function pickCleanestSourceVariant(ch) {
    const variants = ch && ch.variants && typeof ch.variants === 'object' ? Object.values(ch.variants) : [];
    if (!variants.length) return ch;
    // Prefer the lowest-density variant (most complete Vietnamese narrative semantics) as adaptation anchor
    const sorted = [...variants].sort((a, b) => normalizeDensity(a.density) - normalizeDensity(b.density));
    return sorted[0] || ch;
  }

  function buildChapterAdaptPrompt(life, ch, targetHsk, targetDensity) {
    const hskSpec = getHskSpec(targetHsk);
    const densSpec = getDensitySpec(targetDensity);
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

    const narrativeExample = densSpec.isFullChinese
      ? `{ "type": "narrative", "text": "${DENSITY_SPECS[100].calibrationSample}", "vi": "Bản dịch tiếng Việt mượt của đoạn kể này" }`
      : `{ "type": "narrative", "text": "${densSpec.calibrationSample}", "vi": "" }`;

    const calibrationBlock = buildDensityCalibrationBlock(hskSpec.level, densSpec.percent);

    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
NHIỆM VỤ: Chuyển đổi lại NGÔN NGỮ của chương truyện hiện có sang ĐÚNG NGƯỠNG ĐỊNH LƯỢNG:
- CẤP ĐỘ: ${hskSpec.level} (${hskSpec.vocabRange}) — ${hskSpec.styleGuide}
- MẬT ĐỘ CHỮ HÁN: ${densSpec.percent}% (${densSpec.label}) — ${densSpec.rule}

${calibrationBlock}

QUY TẮC BẮT BUỘC:
1. GIỮ NGUYÊN 100% cốt truyện, diễn biến, thứ tự và số lượng block (${compactBlocks.length} blocks), tên nhân vật (speaker, speakerRole, tone) và ý nghĩa từng câu.
2. MỌI từ/cụm tiếng Trung trong "title" (nếu dùng chữ Hán), "sensory", "narrative.text", "dialogue.zh" và "suggestions[].zh" PHẢI tách từng từ/cụm ngắn 1–4 chữ Hán theo cú pháp {{Chữ Hán|pinyin có dấu thanh|nghĩa Việt ngắn}}. TUYỆT ĐỐI KHÔNG bọc cả câu dài vào 1 cặp {{...}}.
3. Với mỗi block "dialogue": điều chỉnh độ khó từ vựng & cấu trúc câu của "zh" và "zhRaw" đúng chuẩn ${hskSpec.level}, giữ nguyên nghĩa mượt trong "vi".
4. Với mỗi block "narrative":
   ${densSpec.isFullChinese
     ? '- VÌ MẬT ĐỘ LÀ 100% TIẾNG TRUNG: viết TOÀN BỘ "text" bằng tiếng Trung giản thể tự nhiên chuẩn ' + hskSpec.level + ' (KHÔNG để sót từ tiếng Việt trong "text"), và đặt bản dịch tiếng Việt tương ứng vào trường "vi".'
     : '- Viết lại TỪNG ĐOẠN "text" đạt ĐÚNG ngưỡng mật độ ' + densSpec.percent + '% chữ Hán chuẩn ' + hskSpec.level + ' như ví dụ đối chiếu ở trên (tuyệt đối phân biệt rõ giữa 10%, 30%, 50%, 70% và 100%).'}
5. Với "suggestions": giữ đủ ${compactSugs.length} gợi ý, điều chỉnh câu tiếng Trung "zh" & "zhRaw" theo đúng ${hskSpec.level}.
6. Trả về DUY NHẤT 1 đối tượng JSON hợp lệ (không thêm giải thích ngoài JSON):
{
  "title": "${densSpec.isFullChinese ? 'Tiêu đề chương bằng tiếng Trung chuẩn ' + hskSpec.level + ' (bọc cụm {{zh|py|vi}})' : 'Tiêu đề chương phù hợp mật độ ' + densSpec.percent + '%'}",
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
CHƯƠNG GỐC CẦN CHUYỂN ĐỔI SANG [${hskSpec.level} · HÁN ${densSpec.percent}%]:
${JSON.stringify({
  title: anchor.title || ch.title || '',
  sensory: anchor.sensory || ch.sensory || '',
  blocks: compactBlocks,
  suggestions: compactSugs
}, null, 2)}`;

    return { sysPrompt, usrPrompt };
  }

  function buildOpeningAdaptPrompt(life, targetHsk, targetDensity) {
    const hskSpec = getHskSpec(targetHsk);
    const densSpec = getDensitySpec(targetDensity);
    const calibrationBlock = buildDensityCalibrationBlock(hskSpec.level, densSpec.percent);
    const sysPrompt = `Bạn là biên tập viên ngôn ngữ của ứng dụng học tiếng Trung 「人生汉语」.
Hãy viết lại đoạn mở màn (opening) sau đây sang ĐÚNG NGƯỠNG ĐỊNH LƯỢNG:
- Cấp độ: ${hskSpec.level} (${hskSpec.styleGuide})
- Mật độ tiếng Trung: ${densSpec.percent}% — ${densSpec.rule}

${calibrationBlock}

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
    buildDensityCalibrationBlock,
    snapshotChapterVariant,
    applyVariantToChapter,
    findBestOfflineVariant,
    countHanziRatio,
    measureNarrativeDensity,
    chapterMatchesConfig,
    buildLocalGlossary,
    transformTextLocally,
    buildChapterAdaptPrompt,
    buildOpeningAdaptPrompt,
    makeWordContextKey,
    getCachedWordContext,
    putCachedWordContext
  };
})(typeof window !== 'undefined' ? window : globalThis);
