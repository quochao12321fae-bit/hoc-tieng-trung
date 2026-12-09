export type UiLanguage = 'vi' | 'zh' | 'en';

export const UI_LANG_STORAGE_KEY = 'app_ui_language';

export interface UiLanguageOption {
  code: UiLanguage;
  label: string;
  htmlLang: string;
}

export const UI_LANGUAGE_OPTIONS: UiLanguageOption[] = [
  { code: 'vi', label: 'Tiếng Việt', htmlLang: 'vi' },
  { code: 'zh', label: '中文 (简体)', htmlLang: 'zh-CN' },
  { code: 'en', label: 'English', htmlLang: 'en' }
];

export type TranslationDict = Record<string, string>;

export const TRANSLATIONS: Record<UiLanguage, TranslationDict> = {
  vi: {
    // Global Header & Banners
    'nav.back': 'Quay lại',
    'nav.quickTools': 'Tùy chọn chương & công cụ nhanh',
    'nav.assistant': 'AI助手',
    'nav.notebook': 'Sổ Tay',
    'nav.notebookFull': 'Sổ Tay Nhân Sinh',
    'nav.studioMenu': 'Menu Tùy Biến & Cài đặt',
    'banner.offline': 'Bạn đang ngoại tuyến — Dữ liệu đọc truyện & ôn thẻ Offline vẫn khả dụng, gọi AI cần có mạng.',
    'error.defaultTitle': 'Thông báo lỗi hệ thống',
    'error.openApiHub': 'Mở Kho API Key',
    'error.close': 'Đóng thông báo',

    // Common Actions
    'common.close': 'Đóng',
    'common.cancel': 'Hủy',
    'common.save': 'Lưu',
    'common.saved': 'Đã lưu',
    'common.send': 'Gửi',
    'common.add': 'Thêm',
    'common.new': 'Mới',
    'common.delete': 'Xóa',
    'common.clearAll': 'Xóa hết',
    'common.copy': 'Sao chép',
    'common.speakZh': 'Nói tiếng Trung trực tiếp (khóa zh-CN)',
    'common.playNormal': 'Nghe chuẩn 1.0×',
    'common.playSlow': 'Đọc chậm 0.7×',
    'common.playFast': 'Nghe nhanh 1.15×',
    'common.hanDensity': 'Hán {n}%',
    'common.chapterN': 'Chương {n}',
    'common.chaptersCount': '{n} chương',
    'common.protagonist': 'Nhân vật chính',

    // Home Screen
    'home.eyebrow1': 'Ngôi thứ 3 toàn tri',
    'home.eyebrow2': 'Phát âm zh-CN & Luyện mic',
    'home.heroTitle': 'Học Tiếng Trung Cấp Tốc Qua Tiểu Thuyết Nhập Vai & Nhân Quả',
    'home.heroDesc': 'Điều khiển nhân vật chính trong thế giới công sở thực tế, tu tiên hay đồng nhân bám sát nguyên tác. Mỗi chương được dựng dài, giàu chiều sâu bối cảnh, đan xen nhiều lượt thoại tự nhiên kèm tra từ theo 4 hoàn cảnh và lưu trữ an toàn trên IndexedDB + localStorage.',
    'home.statLives': 'Cuộc đời',
    'home.statChapters': 'Chương đã đi',
    'home.statVocab': 'Từ đã lưu',
    'home.statNpcs': 'Nhân vật NPC',
    'home.btnHanLi': 'Hóa thân Hàn Lập (韩立 · 2 chương mẫu)',
    'home.btnForge': 'Kiến Tạo Cuộc Đời Mới',
    'home.btnCustomStory': 'Nhân Sinh Tự Chọn',
    'home.btnSandbox': 'Mô Phỏng Tùy Ý',
    'home.btnBackup': 'Sao lưu JSON',
    'home.btnRestore': 'Khôi phục / Nạp JSON toàn app',
    'home.btnPwa': 'Cài đặt PWA / Xuất tệp',
    'home.libraryTitle': 'Thư Viện Cuộc Đời',
    'home.storageBadge': 'Lưu an toàn cục bộ (IndexedDB + localStorage)',
    'home.enterStory': 'Vào truyện →',
    'home.deleteCustom': 'Xóa mục tự chọn này',
    'home.deleteLife': 'Xóa cuộc đời này',
    'home.worldReal': 'Đời thực & Công sở',
    'home.worldXianxia': 'Tu tiên chính thống',
    'home.worldFanfic': 'Xuyên không Đồng nhân',
    'home.worldFree': 'Tự do',

    // Story Control Bar & Passive Player
    'story.role': 'Vai trò',
    'story.hskTitle': 'Cấp độ HSK',
    'story.densityTitle': 'Mật độ tiếng Trung trong lời dẫn',
    'story.lengthTitle': 'Độ dài mỗi chương',
    'story.lengthShort': 'Ngắn / Gọn',
    'story.lengthMedium': 'Vừa',
    'story.lengthLong': 'Dài',
    'story.lengthEpic': 'Đại chương',
    'story.blindOff': 'Ẩn đáp án',
    'story.blindOn': 'Đang ẩn đáp án',
    'story.listenChapter': 'Nghe cả chương',
    'story.chapterAudioBtn': 'Audio chương (1 API)',
    'story.chapterAudioCached': 'Audio C.{n} (Offline)',
    'story.chapterAudioBuild': 'Audio C.{n} (1 API)',
    'story.vocabBatchBtn': 'Phân tích từ (1 API)',
    'story.directivePill': 'Có chỉ đạo chương tới',
    'story.tocTitle': 'Mục lục chương',
    'story.tocEmptyMeta': 'Chưa có chương',
    'story.tocEmptyHint': 'Khởi tạo Chương 1 để mục lục chương xuất hiện tại đây.',
    'story.playAll': 'Nghe toàn bộ',
    'story.playAuto': 'Phát tự động',
    'story.pause': 'Tạm dừng',
    'story.resume': 'Tiếp tục',
    'story.stop': 'Dừng phát',
    'story.prevSeg': 'Đoạn trước',
    'story.nextSeg': 'Đoạn tiếp',
    'story.optShadowPause': 'Nghỉ 1.5s',
    'story.optRepeat2x': 'Lặp 2×',
    'story.optReadVi': 'Đọc nghĩa VI',
    'story.passiveReadyChapter': 'Sẵn sàng phát liền mạch Chương {n} (từ tiêu đề đến khung câu thực chiến · 0 tốn API)',
    'story.passiveReadyDefault': 'Sẵn sàng nghe thụ động cả chương (hỗ trợ màn hình khóa · 0 tốn API)',
    'story.passiveSrcOffline': 'Offline',
    'story.passiveSrcDevice': 'Giọng máy',
    'story.passiveSegment': 'Đoạn {cur}/{total}',
    'story.scrollBottom': 'Cuộn xuống cuối',
    'story.suggestionsTitle': 'Gợi ý điều khiển nhân vật & câu tiếng Trung',
    'story.collapse': 'Thu gọn',
    'story.expand': 'Mở rộng',
    'story.composerPlaceholder': 'Nhập hành động điều khiển hoặc nói tiếng Trung...',

    // Story Feed Blocks
    'feed.startPoint': 'Khởi điểm: {title}',
    'feed.protagonistLine': 'Nhân vật chính:',
    'feed.viewTranslation': 'Xem bản dịch Việt',
    'feed.viewNarTranslation': 'Xem dịch đoạn kể',
    'feed.noApiTitle': 'Chưa có API Key để viết Chương 1',
    'feed.noApiDesc': 'Hãy nạp ít nhất 1 Gemini API Key (hoặc bật nguồn dự phòng OpenRouter / Groq) để bắt đầu câu chuyện.',
    'feed.generateCh1': 'Khởi tạo Chương 1 bằng AI ({hsk} · Hán {density}%)',
    'feed.userChoice': 'Lựa chọn của {name}',
    'feed.betterExpr': 'Xem gợi ý diễn đạt tự nhiên hơn',
    'feed.intent': 'Ý đồ:',
    'feed.tapReveal': '(chạm để xem/ẩn)',
    'feed.sensoryTitle': 'Không gian & bối cảnh',
    'feed.innerThoughtTitle': 'Nội tâm & tính toán của {name}',
    'feed.causalTitle': 'Nhân – Quả & Biến chuyển thế giới',
    'feed.framesTitle': 'Khung câu thực chiến rút ra từ chương này',
    'feed.examplePrefix': 'VD:',
    'feed.chapterVocabTitle': 'Từ vựng trọng tâm chương ({count} · {hsk})',
    'feed.saveAll': 'Lưu tất cả ({count})',
    'feed.allSaved': 'Đã lưu hết',

    // Notebook Drawer
    'nb.title': 'Sổ Tay Nhân Sinh',
    'nb.subtitle': 'Hồ sơ · NPC · Từ vựng · Khung · Phát âm',
    'nb.close': 'Đóng Sổ Tay',
    'nb.tabMain': 'Chính',
    'nb.tabNpc': 'NPC',
    'nb.tabVocab': 'Từ',
    'nb.tabFrames': 'Khung',
    'nb.tabWeak': 'Âm',
    'nb.hskTitle': 'Giáo Trình Tốc Độ (HSK 1–6)',
    'nb.hskProgress': 'Tiến độ hoàn thành:',
    'nb.hskLessons': 'bài',
    'nb.sharedVocab': 'Từ vựng Sổ Tay SRS dùng chung:',
    'nb.wordsUnit': 'từ',
    'nb.hskSyncNote': 'Các mục từ vựng, khung câu, tập viết 田字格 và điểm yếu phát âm được đồng bộ xuyên suốt giữa Giáo Trình HSK và Truyện Nhập Vai.',
    'nb.openSrs': 'Mở Từ SRS',
    'nb.age': 'Tuổi:',
    'nb.role': 'Cảnh giới / Vai trò:',
    'nb.status': 'Trạng thái:',
    'nb.location': 'Địa điểm:',
    'nb.inventory': 'Hành trang & Vật phẩm ({count})',
    'nb.inventoryEmpty': 'Chưa ghi nhận vật phẩm nào.',
    'nb.inventoryPlaceholder': 'Thêm vật phẩm / linh thạch...',
    'nb.qtyPlaceholder': 'SL',
    'nb.causalProgress': 'Tiến triển nhân quả',
    'nb.stage': 'Giai đoạn:',
    'nb.nextConflict': 'Hướng / xung đột kế tiếp:',
    'nb.causalAutoNote': 'Các mốc tiến triển sẽ tự động ghi nhận sau mỗi chương.',
    'nb.causalSeeds': 'Hạt giống nhân quả',
    'nb.causalSeedsEmpty': 'Chưa có hạt giống nhân quả nào.',
    'nb.directiveTitle': 'Chỉ đạo kịch bản chương tới',
    'nb.clearDirective': 'Xóa chỉ đạo',
    'nb.npcStoryOnly': 'Hồ sơ NPC chỉ áp dụng khi bạn đang chơi trong một Cuộc Đời nhập vai. Dùng tab Từ, Khung hoặc Âm để ôn tập chung với Giáo Trình HSK!',
    'nb.addNpc': 'Thêm NPC thủ công',
    'nb.affection': 'Thiện cảm:',
    'nb.appearance': 'Ngoại hình:',
    'nb.psychology': 'Tâm lý:',
    'nb.npcEmpty': 'Chưa có NPC nào trong cuộc đời này.',
    'nb.srsDueTitle': 'Đến hạn ôn: {count} từ',
    'nb.srsHint': 'Hay quên: 10 phút / 1 ngày · Đã thuộc: 3–7 ngày',
    'nb.srsFilterBtn': 'Lọc ({count})',
    'nb.srsViewBtn': 'Xem',
    'nb.srsDrill60': 'Ôn SRS 60s',
    'nb.hanziWrite': 'Tập viết Hán tự',
    'nb.exportAnki': 'Xuất CSV (Anki / Quizlet)',
    'nb.filterAll': 'Tất cả',
    'nb.filterDue': 'Đến hạn',
    'nb.filterNew': 'Mới lưu',
    'nb.filterHard': 'Hay quên',
    'nb.filterMastered': 'Đã thuộc',
    'nb.vocabEmptyFiltered': 'Không có từ vựng nào trong nhóm SRS này.',
    'nb.vocabEmptyAll': 'Bấm vào bất kỳ chữ Hán nào trong truyện hoặc trong Giáo Trình HSK để lưu và tập viết tại đây.',
    'nb.framesEmpty': 'Các khung câu thực chiến hoặc mẫu ngữ pháp HSK bạn lưu sẽ hiển thị tại đây.',
    'nb.weakTitle': 'Điểm yếu phát âm ({count})',
    'nb.weakDesc': 'Hệ thống tự ghi lại các chữ Hán / thanh điệu bạn hay đọc lệch hoặc thiếu khi luyện mic để ôn tập nhanh mỗi ngày.',
    'nb.weakDrill30': 'Bài luyện 30 giây',
    'nb.weakEmpty': 'Chưa ghi nhận điểm yếu phát âm nào. Hãy bấm nút Mic trên bất kỳ câu thoại nào để luyện nói — các chữ đọc lệch/thiếu sẽ tự lưu về đây!',
    'nb.missCount': 'Sai {n}×',
    'nb.contextLabel': 'Ngữ cảnh:',

    // Sandbox
    'sb.modeFree': 'Chế độ: Tự do',
    'sb.saveAsLife': 'Lưu thành Cuộc Đời',
    'sb.preset1': 'Đồng nhân Mục Thần Ký',
    'sb.preset2': 'Liệt kê nhân vật & ngoại hình',
    'sb.preset3': 'Bắt đầu diễn cảnh',
    'sb.placeholder': "Trao đổi kịch bản đồng nhân, yêu cầu liệt kê nhân vật hoặc gõ 'Bắt đầu'...",

    // Life Forge Modal
    'forge.title': 'Kiến Tạo Cuộc Đời Mới',
    'forge.aiQuick': 'AI Kiến tạo nhanh từ 1 câu ý tưởng',
    'forge.presetHanLi': 'Điền sẵn: Hàn Lập (韩立)',
    'forge.ideaPlaceholder': 'VD: Kỹ sư người Việt sang Thâm Quyến đàm phán dự án...',
    'forge.btnQuick': 'Kiến tạo',
    'forge.worldLabel': 'Bộ Luật Thế Giới',
    'forge.worldReal': 'Đời thực & Công sở hiện đại',
    'forge.worldXianxia': 'Tu tiên chính thống',
    'forge.worldFanfic': 'Xuyên không Đồng nhân (Khóa chặt nguyên tác)',
    'forge.canonLabel': 'Tên bộ truyện gốc (Đồng nhân)',
    'forge.canonPlaceholder': 'VD: Phàm Nhân Tu Tiên, Mục Thần Ký...',
    'forge.nameZhLabel': 'Tên nhân vật bằng chữ Hán (Tự dịch Hán Việt & Pinyin)',
    'forge.namePreviewHint': 'Nhập chữ Hán để tự động chuyển Hán Việt & Pinyin...',
    'forge.manualEdit': 'Sửa tay',
    'forge.agePlaceholder': 'Tuổi',
    'forge.rolePlaceholder': 'Vai trò / Cảnh giới',
    'forge.locPlaceholder': 'Địa điểm khởi đầu',
    'forge.hskLabel': 'Cấp độ HSK',
    'forge.densityLabel': 'Mật độ Hán',
    'forge.lengthLabel': 'Độ dài chương',
    'forge.personalityPlaceholder': 'Tính cách & khí chất nhân vật chính...',
    'forge.openingPlaceholder': 'Bối cảnh mở màn Chương 1...',
    'forge.startBtn': 'Bắt đầu cuộc đời này',

    // Word Inspector & Hanzi Practice & Assistant & Drill
    'wi.trySpeak': 'Thử đọc',
    'wi.writePractice': 'Tập viết',
    'wi.contextsHeading': 'Cách người Trung Quốc dùng theo từng hoàn cảnh:',
    'hw.title': 'Luyện Viết Chữ Hán · 田字格',
    'hw.modeTrace': 'Tô theo nét mờ',
    'hw.modeMemory': 'Ẩn chữ · Tự viết',
    'hw.demo': 'Xem mẫu',
    'hw.hint': 'Gợi ý nét',
    'hw.reset': 'Viết lại',
    'asst.subtitle': 'Trò chuyện & Luyện tiếng Trung nhiều lượt',
    'asst.history': 'Lịch sử',
    'asst.savedSessions': 'Các cuộc trò chuyện đã lưu',
    'asst.newSession': 'Cuộc trò chuyện mới',
    'asst.placeholder': 'Nhắn tiếng Trung hoặc tiếng Việt với AI助手...',
    'drill.title': 'Ôn Phản Xạ 60 Giây (Offline)',

    // Studio Modal Header & Tabs
    'studio.title': 'Studio Tùy Biến & Kho Đa API',
    'studio.devLabel': 'Thiết bị hiện tại: {dev} ({w}×{h})',
    'studio.tabScreen': 'Màn hình',
    'studio.tabTypo': 'Chữ & Màu',
    'studio.tabAudio': 'Âm thanh',
    'studio.tabApi': 'API & Dữ liệu',

    // Studio Tab 1: Language Switcher & Layout & Device Profiles
    'studio.langHeading': 'Ngôn ngữ ứng dụng / 语言 / Language',
    'studio.langHint': 'Chỉ đổi ngôn ngữ giao diện & nút bấm; giữ nguyên 100% nội dung truyện tiếng Trung, Pinyin và dữ liệu học tập.',
    'studio.layoutHeading': '3 Chế độ Bố cục (Tablet & Điện thoại)',
    'layout.standard': 'Tiêu chuẩn (3 cột)',
    'layout.standardDesc': 'Trái mục lục chương · Giữa truyện · Phải Sổ tay',
    'layout.zen': 'Zen Reader',
    'layout.zenDesc': 'Ẩn thanh bên, căn giữa 680px, Sổ tay dạng ngăn kéo',
    'layout.script': 'Kịch bản / Chat',
    'layout.scriptDesc': 'Bong bóng hội thoại Trái/Phải kèm avatar nhân vật',
    'studio.deviceEditing': 'Hồ sơ thiết bị đang chỉnh:',
    'device.mobile': 'Điện thoại',
    'device.tablet': 'Tablet',
    'device.desktop': 'Máy tính',
    'studio.toggleSectionTitle': 'Bật / Tắt thành phần hiển thị cho thiết bị này',
    'studio.toggleSensory': 'Hiện Thẻ Không Khí / Giác Quan',
    'studio.toggleCausal': 'Hiện Hộp Nhân – Quả cuối chương',
    'studio.toggleFrames': 'Hiện Khung Câu Thực Chiến cuối chương',
    'studio.toggleFeedback': 'Hiện Hộp Phân Tích & Sửa Câu Nói',
    'studio.toggleSuggestions': 'Hiện Khung Gợi Ý Điều Khiển Nhân Vật',

    // Studio Tab 2: Typography & 10 Themes
    'studio.previewHeading': 'Xem trước trực tiếp (Không đè Pinyin)',
    'studio.densityHeading': 'Mật độ tiếng Trung',
    'studio.hskHeading': 'Cấp độ HSK',
    'studio.lengthHeading': 'Độ dài mỗi chương',
    'studio.themesHeading': '10 Chủ đề màu sắc (Theme Presets)',
    'theme.giay-co-dien': 'Giấy Cổ Điển (Sepia)',
    'theme.giay-co-dien.short': 'Cổ điển',
    'theme.matcha': 'Trà Xanh Matcha',
    'theme.matcha.short': 'Matcha',
    'theme.clean-slate': 'Công Sở Hiện Đại (Slate)',
    'theme.clean-slate.short': 'Công sở',
    'theme.ink-wash': 'Mực Tàu Thủy Mặc',
    'theme.ink-wash.short': 'Thủy mặc',
    'theme.co-thu': 'Cổ Thư (Giấy Sách Cổ)',
    'theme.co-thu.short': 'Cổ thư',
    'theme.sandstone': 'Cát Sa Mạc (Sandstone)',
    'theme.sandstone.short': 'Sa mạc',
    'theme.nordic-frost': 'Xanh Bắc Âu (Nordic Frost)',
    'theme.nordic-frost.short': 'Bắc Âu',
    'theme.midnight-amber': 'Đêm Khuya Ấm (Midnight Amber)',
    'theme.midnight-amber.short': 'Đêm ấm',
    'theme.forest-night': 'Rừng Đêm (Forest Night)',
    'theme.forest-night.short': 'Rừng đêm',
    'theme.oled-dark': 'Hắc Kim OLED (Pure Dark)',
    'theme.oled-dark.short': 'Hắc kim',
    'studio.zhFontLabel': 'Phông chữ Hán',
    'studio.viFontLabel': 'Phông chữ giao diện',
    'studio.uiScaleLabel': 'Cỡ chữ giao diện (UI Scale)',
    'studio.zhSizeLabel': 'Cỡ chữ Hán',
    'studio.viSizeLabel': 'Cỡ chữ dịch & nội dung',
    'studio.lineHeightLabel': 'Giãn dòng (Chống đè Pinyin)',
    'studio.pinyinModeLabel': 'Chế độ hiển thị Pinyin',
    'studio.pinyinAlways': 'Luôn hiển thị Pinyin phía trên',
    'studio.pinyinHover': 'Chỉ hiện khi chạm / di chuột vào chữ Hán',
    'studio.pinyinHidden': 'Ẩn toàn bộ Pinyin (Luyện đọc mặt chữ)',

    // Studio Tab 3: Audio
    'audio.bannerTitle': 'Phát âm tách luồng thông minh (zh-CN) & Lưu Offline',
    'audio.bannerDesc': 'Từ ngắn (≤ 4 chữ Hán) & Sổ tay phát tức thì không gọi API. Hội thoại dài (> 4 chữ Hán) dùng giọng AI phân vai Nam/Nữ, lưu trực tiếp vào IndexedDB để nghe lại 0.7× / 1.0× không tốn quota.',
    'audio.voiceModeLabel': 'Chế độ chọn giọng đọc AI / thiết bị',
    'audio.voiceModeAuto': 'Tự động theo nhân vật & tình huống (ghi nhớ giọng cho từng nhân vật)',
    'audio.voiceModeManual': 'Chọn thủ công giọng AI cố định',
    'audio.voiceModeDevice': 'Chỉ dùng giọng thiết bị zh-CN (0 tốn API)',
    'audio.manualVoiceLabel': 'Giọng AI cố định (Gemini TTS)',
    'audio.autoChapterTitle': 'Tự động tạo Audio cả chương (1 API) chạy ngầm',
    'audio.autoChapterDesc': 'Gộp toàn bộ thoại (và đoạn kể ở mức Hán 100%) thành 1 bản audio duy nhất sau khi chương hiện ra, lưu IndexedDB để nghe lại 0.7× / 1.0× / 1.15× & Auto-Play không tốn thêm API.',
    'audio.apiTtsTitle': 'Dùng API tạo giọng AI cho hội thoại dài (> 4 chữ Hán)',
    'audio.apiTtsDesc': 'Từ 1–2 chữ Hán, Sổ Tay và tra từ luôn dùng giọng zh-CN trên thiết bị (0 API). Hội thoại dài tự chuyển êm về giọng máy khi offline hoặc hết quota.',
    'audio.uiSfxTitle': 'Hiệu ứng âm thanh khi bấm nút / lật chương / lưu từ',
    'audio.uiSfxDesc': 'Web Audio API siêu nhẹ (0 tải file ngoài, 0 API): tiếng "tách", "lướt giấy", "ting". Tự im lặng khi mic đang ghi âm hoặc audio chương đang phát.',
    'audio.testSfxBtn': 'Nghe thử',
    'audio.speakerMapTitle': 'Giọng nhân vật đã ghi nhớ xuyên chương',
    'audio.speakerMapReset': 'Đặt lại giọng nhân vật',
    'audio.offlineCacheTitle': 'Bộ nhớ âm thanh Offline (IndexedDB)',
    'audio.clearCacheBtn': 'Xóa bộ nhớ âm thanh',
    'audio.sec1Title': '1. Giọng thiết bị cho từ ngắn & dự phòng (zh-CN)',
    'audio.reloadVoices': 'Tải lại giọng',
    'audio.autoBestVoice': 'Tự động giọng zh-CN chuẩn nhất của thiết bị',
    'audio.sec2Title': '2. Tốc độ phát (playbackRate) & sắc thái nhân vật',
    'audio.rateNormal': 'Tốc độ thường',
    'audio.rateSlow': 'Tốc độ chậm',
    'audio.pitch': 'Cao độ máy',
    'audio.rolePitch': 'Phân biệt cao độ theo vai nhân vật khi đọc dự phòng trên máy',
    'audio.autoRead': 'Tự động phát Audio trọn chương khi sang chương mới',
    'audio.sec3Title': '3. Nghe thử trực tiếp',
    'audio.test10': 'Nghe thử 1.0×',
    'audio.test07': 'Nghe chậm 0.7×',
    'audio.testShort': "Thử từ ngắn '你好'",
    'audio.sec4Title': '4. Kiểm tra Mic luyện phát âm (Khóa cứng zh-CN)',
    'audio.micSupported': 'Trình duyệt hỗ trợ Mic',
    'audio.micUnsupported': 'Trình duyệt không hỗ trợ Mic',
    'audio.testMicBtn': "Thử Mic đọc '你好'",
    'audio.tipsSummary': 'Mẹo cài thêm giọng đọc zh-CN nâng cao (iPhone / Android / Edge)',

    // Studio Tab 4: API & Data
    'api.hubTitle': 'Kho Đa API (Gemini · OpenRouter · Groq)',
    'api.hubDesc': 'Mỗi nhà cung cấp được lưu riêng API Key, Model và Endpoint trong bộ nhớ trình duyệt (localStorage), không nhúng key trong mã nguồn.',
    'api.preferredProvider': 'Nhà cung cấp ưu tiên:',
    'api.clearKey': 'Xóa key',
    'api.modelLabel': 'Model (để trống = dùng model mặc định)',
    'api.endpointLabel': 'Endpoint API (HTTPS)',
    'api.resetDefault': 'Khôi phục mặc định',
    'api.statusReady': 'Sẵn sàng kiểm tra kết nối',
    'api.testBtn': 'Test API',
    'api.autoFallback': 'Tự động chuyển sang nhà cung cấp dự phòng khi gặp 429/503/lỗi mạng',
    'api.clearAllKeys': 'Xóa toàn bộ Key',
    'api.multiGemSummary': 'Kho nhiều Key Gemini dự phòng',
    'api.rotationLabel': 'Chiến lược xoay vòng:',
    'api.rotRoundRobin': 'Luân phiên đều',
    'api.rotFailover': 'Dự phòng',
    'api.bulkSummary': '+ Dán hàng loạt nhiều Key Gemini (mỗi dòng 1 key)',
    'api.loadBulkBtn': 'Nạp danh sách Key',
    'api.resetCooldown': 'Xóa trạng thái nghỉ',
    'api.testAll': 'Kiểm tra tất cả',
    'api.stopTest': 'Dừng kiểm tra',
    'api.logTitle': 'Nhật ký API (Theo dõi nhà cung cấp & lỗi chi tiết)',
    'api.clearLog': 'Xóa log',
    'api.storageTitle': 'Lưu trữ PWA & Cache tạm (LRU)',
    'api.persistProtected': 'Persistent Storage: Đã bảo vệ',
    'api.persistLocal': 'Lưu cục bộ chuẩn PWA',
    'api.cacheLimitLabel': 'Giới hạn cache Audio chương (LRU):',
    'api.clearTempAudio': 'Dọn cache âm thanh tạm',
    'api.clearTempVocab': 'Dọn cache từ vựng tạm',
    'api.storageSafeNote': 'Dữ liệu cốt lõi (Sổ Tay, Điểm yếu phát âm, Tiến độ viết chữ Hán, Lịch sử chương, API Key) được lưu tách biệt và không bao giờ bị xóa tự động.',
    'api.backupCompact': 'Sao lưu JSON gọn',
    'api.downloadPwa': 'Tải tệp PWA',
    'api.statChapterAudio': 'Audio chương đã lưu:',
    'api.statLegacyAudio': 'Audio câu rời:',
    'api.statVocabCache': 'Cache từ vựng phân tích trọn gói:',
    'api.statTotalQuota': 'Tổng dung lượng ứng dụng ước tính:',

    // Modals & Toasts
    'pwa.title': 'Cài Đặt PWA & Biểu Tượng',
    'pwa.directReady': 'Thiết bị hỗ trợ cài đặt trực tiếp',
    'pwa.installNow': 'Cài đặt ứng dụng 人生汉语 ngay',
    'npc.addTitle': 'Thêm NPC Mới',
    'toast.langSwitched': 'Đã chuyển ngôn ngữ giao diện sang Tiếng Việt.'
  },

  zh: {
    // Global Header & Banners
    'nav.back': '返回',
    'nav.quickTools': '章节选项与快捷工具',
    'nav.assistant': 'AI助手',
    'nav.notebook': '手账',
    'nav.notebookFull': '人生手账',
    'nav.studioMenu': '自定义与设置菜单',
    'banner.offline': '当前处于离线模式 — 本地阅读与生词卡片复习仍可用，调用 AI 需连接网络。',
    'error.defaultTitle': '系统错误提示',
    'error.openApiHub': '打开 API 密钥库',
    'error.close': '关闭提示',

    // Common Actions
    'common.close': '关闭',
    'common.cancel': '取消',
    'common.save': '收藏',
    'common.saved': '已收藏',
    'common.send': '发送',
    'common.add': '添加',
    'common.new': '新建',
    'common.delete': '删除',
    'common.clearAll': '全部清空',
    'common.copy': '复制',
    'common.speakZh': '直接说中文（锁定 zh-CN）',
    'common.playNormal': '正常语速 1.0×',
    'common.playSlow': '慢速朗读 0.7×',
    'common.playFast': '快速朗读 1.15×',
    'common.hanDensity': '中文 {n}%',
    'common.chapterN': '第 {n} 章',
    'common.chaptersCount': '{n} 章',
    'common.protagonist': '主角',

    // Home Screen
    'home.eyebrow1': '第三人称全知视角',
    'home.eyebrow2': 'zh-CN 语音朗读与口语练习',
    'home.heroTitle': '通过沉浸式互动小说与因果剧情高效学习汉语',
    'home.heroDesc': '在真实职场、修仙或忠实原著的同人世界中操控主角。每一章内容充实、注重场景氛围与自然多轮对话，支持四语境查词，并通过 IndexedDB + localStorage 本地安全保存。',
    'home.statLives': '人生剧本',
    'home.statChapters': '已读章节',
    'home.statVocab': '已收藏词',
    'home.statNpcs': 'NPC 角色',
    'home.btnHanLi': '化身韩立（韩立 · 2章离线示例）',
    'home.btnForge': '创建全新人生',
    'home.btnCustomStory': '自选人生（导入/导出）',
    'home.btnSandbox': '自由沙盒模拟',
    'home.btnBackup': '导出 JSON 备份',
    'home.btnRestore': '恢复 / 导入完整 JSON',
    'home.btnPwa': '安装 PWA / 导出文件',
    'home.libraryTitle': '人生书库',
    'home.storageBadge': '本地安全存储（IndexedDB + localStorage）',
    'home.enterStory': '进入故事 →',
    'home.deleteCustom': '删除此自选剧本',
    'home.deleteLife': '删除此人生剧本',
    'home.worldReal': '现实与现代职场',
    'home.worldXianxia': '正统修仙',
    'home.worldFanfic': '穿越同人',
    'home.worldFree': '自由模式',

    // Story Control Bar & Passive Player
    'story.role': '角色',
    'story.hskTitle': 'HSK 等级',
    'story.densityTitle': '旁白中文密度',
    'story.lengthTitle': '每章篇幅',
    'story.lengthShort': '简短',
    'story.lengthMedium': '适中',
    'story.lengthLong': '较长',
    'story.lengthEpic': '大章',
    'story.blindOff': '隐藏译文',
    'story.blindOn': '已隐藏译文',
    'story.listenChapter': '整章连播',
    'story.chapterAudioBtn': '章节音频 (1 API)',
    'story.chapterAudioCached': '第{n}章音频 (离线)',
    'story.chapterAudioBuild': '第{n}章音频 (1 API)',
    'story.vocabBatchBtn': '批量析词 (1 API)',
    'story.directivePill': '已设下章剧情指令',
    'story.tocTitle': '章节目录',
    'story.tocEmptyMeta': '暂无章节',
    'story.tocEmptyHint': '生成第 1 章后，章节目录将显示在这里。',
    'story.playAll': '连播全书',
    'story.playAuto': '自动播放',
    'story.pause': '暂停',
    'story.resume': '继续',
    'story.stop': '停止播放',
    'story.prevSeg': '上一段',
    'story.nextSeg': '下一段',
    'story.optShadowPause': '停顿 1.5s',
    'story.optRepeat2x': '复读 2×',
    'story.optReadVi': '朗读释义',
    'story.passiveReadyChapter': '已就绪：连贯播放第 {n} 章（从标题到实战句型 · 0 额外 API）',
    'story.passiveReadyDefault': '已就绪：整章沉浸听读（支持锁屏控制 · 0 额外 API）',
    'story.passiveSrcOffline': '离线音频',
    'story.passiveSrcDevice': '系统语音',
    'story.passiveSegment': '第 {cur}/{total} 段',
    'story.scrollBottom': '滚动到底部',
    'story.suggestionsTitle': '角色行动建议与中文表达参考',
    'story.collapse': '收起',
    'story.expand': '展开',
    'story.composerPlaceholder': '输入角色行动指令或直接说中文...',

    // Story Feed Blocks
    'feed.startPoint': '起点：{title}',
    'feed.protagonistLine': '主角：',
    'feed.viewTranslation': '查看译文',
    'feed.viewNarTranslation': '查看旁白译文',
    'feed.noApiTitle': '尚未配置 API Key，无法生成第 1 章',
    'feed.noApiDesc': '请至少添加 1 个 Gemini API Key（或启用 OpenRouter / Groq 备用源）以开启故事。',
    'feed.generateCh1': '用 AI 生成第 1 章（{hsk} · 中文 {density}%）',
    'feed.userChoice': '{name} 的选择',
    'feed.betterExpr': '查看更地道的表达建议',
    'feed.intent': '意图：',
    'feed.tapReveal': '（轻触显示/隐藏）',
    'feed.sensoryTitle': '环境氛围与场景描写',
    'feed.innerThoughtTitle': '{name} 的内心盘算',
    'feed.causalTitle': '因果链条与世界变化',
    'feed.framesTitle': '本章提炼的实战句型框架',
    'feed.examplePrefix': '例句：',
    'feed.chapterVocabTitle': '本章核心词汇（{count} · {hsk}）',
    'feed.saveAll': '全部收藏 ({count})',
    'feed.allSaved': '已全部收藏',

    // Notebook Drawer
    'nb.title': '人生手账',
    'nb.subtitle': '档案 · NPC · 词汇 · 句型 · 发音',
    'nb.close': '关闭手账',
    'nb.tabMain': '档案',
    'nb.tabNpc': 'NPC',
    'nb.tabVocab': '词汇',
    'nb.tabFrames': '句型',
    'nb.tabWeak': '发音',
    'nb.hskTitle': '极速汉语教程 (HSK 1–6)',
    'nb.hskProgress': '完成进度：',
    'nb.hskLessons': '课',
    'nb.sharedVocab': '手账 SRS 共享词汇：',
    'nb.wordsUnit': '词',
    'nb.hskSyncNote': '词汇、句型、田字格练字与发音弱项在 HSK 教程和互动小说之间自动同步。',
    'nb.openSrs': '打开 SRS 词库',
    'nb.age': '年龄：',
    'nb.role': '境界 / 身份：',
    'nb.status': '状态：',
    'nb.location': '位置：',
    'nb.inventory': '行囊与物品 ({count})',
    'nb.inventoryEmpty': '尚未记录任何物品。',
    'nb.inventoryPlaceholder': '添加物品 / 灵石...',
    'nb.qtyPlaceholder': '数量',
    'nb.causalProgress': '因果进展',
    'nb.stage': '当前阶段：',
    'nb.nextConflict': '后续目标 / 冲突：',
    'nb.causalAutoNote': '每一章结束后将自动记录关键进展节点。',
    'nb.causalSeeds': '因果伏笔',
    'nb.causalSeedsEmpty': '暂无因果伏笔记录。',
    'nb.directiveTitle': '下一章剧情导演指令',
    'nb.clearDirective': '清除指令',
    'nb.npcStoryOnly': 'NPC 档案仅在互动小说模式中启用。请切换至「词汇」「句型」或「发音」标签与 HSK 教程联动复习！',
    'nb.addNpc': '手动添加 NPC',
    'nb.affection': '好感度：',
    'nb.appearance': '外貌：',
    'nb.psychology': '心理：',
    'nb.npcEmpty': '当前人生剧本尚无 NPC 记录。',
    'nb.srsDueTitle': '待复习：{count} 词',
    'nb.srsHint': '易忘：10 分钟 / 1 天 · 已掌握：3–7 天',
    'nb.srsFilterBtn': '筛选 ({count})',
    'nb.srsViewBtn': '查看',
    'nb.srsDrill60': '60秒 SRS 速练',
    'nb.hanziWrite': '汉字笔顺练字',
    'nb.exportAnki': '导出 CSV (Anki / Quizlet)',
    'nb.filterAll': '全部',
    'nb.filterDue': '待复习',
    'nb.filterNew': '新收藏',
    'nb.filterHard': '易忘',
    'nb.filterMastered': '已掌握',
    'nb.vocabEmptyFiltered': '此 SRS 分组暂无词汇。',
    'nb.vocabEmptyAll': '点击小说或 HSK 教程中的任意汉字即可收藏并练习书写。',
    'nb.framesEmpty': '您收藏的实战句型与 HSK 语法模板将显示在此处。',
    'nb.weakTitle': '发音弱项 ({count})',
    'nb.weakDesc': '系统会自动记录口语练习中读偏或漏读的汉字与声调，方便每日集中纠音。',
    'nb.weakDrill30': '30秒纠音训练',
    'nb.weakEmpty': '暂无发音弱项。点击任意对话旁的麦克风开始跟读，读错的字会自动收录于此！',
    'nb.missCount': '错 {n}×',
    'nb.contextLabel': '例句语境：',

    // Sandbox
    'sb.modeFree': '模式：自由沙盒',
    'sb.saveAsLife': '保存为人生剧本',
    'sb.preset1': '牧神记同人开局',
    'sb.preset2': '列出核心人物与外貌',
    'sb.preset3': '开始演戏',
    'sb.placeholder': '讨论同人剧本、列出人物设定，或输入「开始」进入正文...',

    // Life Forge Modal
    'forge.title': '创建全新人生',
    'forge.aiQuick': 'AI 一句话快速构思设定',
    'forge.presetHanLi': '预设填入：韩立 (韩立)',
    'forge.ideaPlaceholder': '例：工程师前往深圳谈判项目，或凡人少年踏入修仙界...',
    'forge.btnQuick': '快速生成',
    'forge.worldLabel': '世界观规则',
    'forge.worldReal': '现实生活与现代职场',
    'forge.worldXianxia': '正统修仙世界',
    'forge.worldFanfic': '穿越同人（严格锁定原著设定）',
    'forge.canonLabel': '原著作品名称（同人）',
    'forge.canonPlaceholder': '例：凡人修仙传、牧神记...',
    'forge.nameZhLabel': '主角中文名（自动解析拼音）',
    'forge.namePreviewHint': '输入汉字自动生成拼音与读音预览...',
    'forge.manualEdit': '手动修改',
    'forge.agePlaceholder': '年龄',
    'forge.rolePlaceholder': '身份 / 境界',
    'forge.locPlaceholder': '初始地点',
    'forge.hskLabel': 'HSK 等级',
    'forge.densityLabel': '中文密度',
    'forge.lengthLabel': '章节篇幅',
    'forge.personalityPlaceholder': '主角性格与气质...',
    'forge.openingPlaceholder': '第 1 章开篇背景...',
    'forge.startBtn': '开启这段人生',

    // Word Inspector & Hanzi Practice & Assistant & Drill
    'wi.trySpeak': '跟读测试',
    'wi.writePractice': '田字格练字',
    'wi.contextsHeading': '地道中文在 4 种语境下的用法：',
    'hw.title': '汉字笔顺练习 · 田字格',
    'hw.modeTrace': '描红临摹',
    'hw.modeMemory': '隐藏字形 · 默写',
    'hw.demo': '笔顺演示',
    'hw.hint': '提示一笔',
    'hw.reset': '重写',
    'asst.subtitle': '多轮中文对话与学习辅导',
    'asst.history': '历史',
    'asst.savedSessions': '已保存的对话记录',
    'asst.newSession': '新建对话',
    'asst.placeholder': '用中文或母语向 AI助手 提问...',
    'drill.title': '60 秒离线反射速练',

    // Studio Modal Header & Tabs
    'studio.title': '自定义工作室与多 API 密钥库',
    'studio.devLabel': '当前设备：{dev} ({w}×{h})',
    'studio.tabScreen': '屏幕布局',
    'studio.tabTypo': '字体配色',
    'studio.tabAudio': '语音音频',
    'studio.tabApi': 'API 与数据',

    // Studio Tab 1: Language Switcher & Layout & Device Profiles
    'studio.langHeading': 'Ngôn ngữ ứng dụng / 语言 / Language',
    'studio.langHint': '仅切换应用界面与菜单语言，绝不改动中文小说正文、拼音及本地学习记录。',
    'studio.layoutHeading': '3 种阅读布局（平板与手机适配）',
    'layout.standard': '标准三栏',
    'layout.standardDesc': '左侧章节目录 · 中间正文 · 右侧人生手账',
    'layout.zen': 'Zen 专注阅读',
    'layout.zenDesc': '隐藏侧栏，680px 居中排版，手账改为抽屉展开',
    'layout.script': '剧本 / 聊天模式',
    'layout.scriptDesc': '左右对话气泡配合角色头像，沉浸演戏',
    'studio.deviceEditing': '正在配置设备方案：',
    'device.mobile': '手机',
    'device.tablet': '平板',
    'device.desktop': '桌面电脑',
    'studio.toggleSectionTitle': '当前设备界面模块显示开关',
    'studio.toggleSensory': '显示环境氛围 / 感官卡片',
    'studio.toggleCausal': '显示章末因果总结框',
    'studio.toggleFrames': '显示章末实战句型框架',
    'studio.toggleFeedback': '显示表达优化与纠错提示',
    'studio.toggleSuggestions': '显示角色行动建议面板',

    // Studio Tab 2: Typography & 10 Themes
    'studio.previewHeading': '实时排版预览（绝不重叠拼音）',
    'studio.densityHeading': '中文密度',
    'studio.hskHeading': 'HSK 等级',
    'studio.lengthHeading': '每章篇幅',
    'studio.themesHeading': '10 款主题配色（Theme Presets）',
    'theme.giay-co-dien': '古典宣纸 (Sepia)',
    'theme.giay-co-dien.short': '古典纸',
    'theme.matcha': '清雅抹茶 (Matcha)',
    'theme.matcha.short': '抹茶绿',
    'theme.clean-slate': '现代极简 (Clean Slate)',
    'theme.clean-slate.short': '现代白',
    'theme.ink-wash': '水墨宣纸 (Ink Wash)',
    'theme.ink-wash.short': '水墨灰',
    'theme.co-thu': '古书（泛黄古籍纸）',
    'theme.co-thu.short': '古书',
    'theme.sandstone': '大漠沙岩 (Sandstone)',
    'theme.sandstone.short': '沙岩暖',
    'theme.nordic-frost': '北欧冰蓝 (Nordic Frost)',
    'theme.nordic-frost.short': '北欧蓝',
    'theme.midnight-amber': '深夜护眼暖光 (Midnight Amber)',
    'theme.midnight-amber.short': '深夜暖',
    'theme.forest-night': '幽林暗夜 (Forest Night)',
    'theme.forest-night.short': '幽林夜',
    'theme.oled-dark': '黑金极暗 (OLED Dark)',
    'theme.oled-dark.short': '黑金暗',
    'studio.zhFontLabel': '中文字体',
    'studio.viFontLabel': '界面与释义字体',
    'studio.uiScaleLabel': '界面缩放 (UI Scale)',
    'studio.zhSizeLabel': '汉字字号',
    'studio.viSizeLabel': '释义与界面字号',
    'studio.lineHeightLabel': '行距（防止拼音重叠）',
    'studio.pinyinModeLabel': '拼音显示模式',
    'studio.pinyinAlways': '始终在汉字上方显示拼音',
    'studio.pinyinHover': '仅点击或悬停汉字时显示拼音',
    'studio.pinyinHidden': '完全隐藏拼音（专注认读汉字）',

    // Studio Tab 3: Audio
    'audio.bannerTitle': '智能双轨发音 (zh-CN) 与离线缓存',
    'audio.bannerDesc': '短词（≤ 4 字）与手账即时使用本地语音，0 API 消耗；长对话采用 AI 男女分角色配音并存入 IndexedDB，支持 0.7× / 1.0× 无限回放。',
    'audio.voiceModeLabel': 'AI / 设备语音选择模式',
    'audio.voiceModeAuto': '按角色与情境自动匹配（跨章记忆角色声线）',
    'audio.voiceModeManual': '手动固定单一 AI 声线',
    'audio.voiceModeDevice': '仅使用设备本地 zh-CN 语音（0 消耗 API）',
    'audio.manualVoiceLabel': '固定 AI 声线 (Gemini TTS)',
    'audio.autoChapterTitle': '后台自动生成整章音频 (1 API)',
    'audio.autoChapterDesc': '章节生成后自动合成整章单一音频并缓存至 IndexedDB，支持 0.7× / 1.0× / 1.15× 与自动连播，不再重复消耗 API。',
    'audio.apiTtsTitle': '长对话 (> 4 汉字) 启用 AI 配音',
    'audio.apiTtsDesc': '单词、手账和查词始终使用本地 zh-CN 语音；离线或配额用尽时自动平滑回退至设备语音。',
    'audio.uiSfxTitle': '按键 / 翻章 / 收藏词汇交互音效',
    'audio.uiSfxDesc': '轻量 Web Audio API 合成音效（0 外部文件，0 API）：清脆按键、翻页轻响、双音收藏提示；录音或播放章节音频时自动静音。',
    'audio.testSfxBtn': '试听音效',
    'audio.speakerMapTitle': '已记忆的跨章角色声线',
    'audio.speakerMapReset': '重置角色声线',
    'audio.offlineCacheTitle': '离线音频缓存 (IndexedDB)',
    'audio.clearCacheBtn': '清空音频缓存',
    'audio.sec1Title': '1. 短词与备用设备语音 (zh-CN)',
    'audio.reloadVoices': '刷新语音',
    'audio.autoBestVoice': '自动选择设备最佳 zh-CN 语音',
    'audio.sec2Title': '2. 播放语速 (playbackRate) 与角色音调',
    'audio.rateNormal': '正常语速',
    'audio.rateSlow': '慢速跟读',
    'audio.pitch': '设备音高',
    'audio.rolePitch': '设备备用朗读时按角色自动区分音高',
    'audio.autoRead': '进入新章节时自动播放整章音频',
    'audio.sec3Title': '3. 实时试听',
    'audio.test10': '试听 1.0×',
    'audio.test07': '慢速 0.7×',
    'audio.testShort': '试听短词「你好」',
    'audio.sec4Title': '4. 麦克风发音测试（锁定 zh-CN）',
    'audio.micSupported': '浏览器支持麦克风',
    'audio.micUnsupported': '浏览器不支持麦克风',
    'audio.testMicBtn': '试读「你好」',
    'audio.tipsSummary': '安装高清 zh-CN 语音包指南（iPhone / Android / Edge）',

    // Studio Tab 4: API & Data
    'api.hubTitle': '多 API 密钥库 (Gemini · OpenRouter · Groq)',
    'api.hubDesc': '各服务商的 API Key、模型与 Endpoint 独立保存于浏览器 localStorage 中，不硬编码在源码内。',
    'api.preferredProvider': '首选服务商：',
    'api.clearKey': '清除密钥',
    'api.modelLabel': '模型名称（留空则使用默认模型）',
    'api.endpointLabel': 'API 接口地址 (HTTPS)',
    'api.resetDefault': '恢复默认',
    'api.statusReady': '已就绪，可测试连接',
    'api.testBtn': '测试 API',
    'api.autoFallback': '遇到 429 / 503 或网络异常时自动切换备用服务商',
    'api.clearAllKeys': '清空全部密钥',
    'api.multiGemSummary': '多组备用 Gemini Key 密钥池',
    'api.rotationLabel': '轮询策略：',
    'api.rotRoundRobin': '均衡轮询',
    'api.rotFailover': '故障切换',
    'api.bulkSummary': '+ 批量粘贴多个 Gemini Key（每行一个）',
    'api.loadBulkBtn': '导入密钥列表',
    'api.resetCooldown': '重置冷却状态',
    'api.testAll': '检测全部密钥',
    'api.stopTest': '停止检测',
    'api.logTitle': 'API 调用日志（实时追踪服务商与错误详情）',
    'api.clearLog': '清空日志',
    'api.storageTitle': 'PWA 持久化存储与临时缓存 (LRU)',
    'api.persistProtected': 'Persistent Storage：已受保护',
    'api.persistLocal': '标准 PWA 本地存储',
    'api.cacheLimitLabel': '章节音频缓存上限 (LRU)：',
    'api.clearTempAudio': '清理临时音频缓存',
    'api.clearTempVocab': '清理临时词典缓存',
    'api.storageSafeNote': '核心数据（人生手账、发音弱项、练字进度、章节记录、API 密钥）独立保存，永不自动清除。',
    'api.backupCompact': '精简 JSON 备份',
    'api.downloadPwa': '导出 PWA 文件',
    'api.statChapterAudio': '已缓存章节音频：',
    'api.statLegacyAudio': '零散句音频：',
    'api.statVocabCache': '批量析词缓存：',
    'api.statTotalQuota': '应用总占用估算：',

    // Modals & Toasts
    'pwa.title': '安装 PWA 与应用图标',
    'pwa.directReady': '当前设备支持一键直接安装',
    'pwa.installNow': '立即安装 人生汉语 应用',
    'npc.addTitle': '添加新 NPC',
    'toast.langSwitched': '已将应用界面语言切换为简体中文。'
  },

  en: {
    // Global Header & Banners
    'nav.back': 'Back',
    'nav.quickTools': 'Chapter options & quick tools',
    'nav.assistant': 'AI助手',
    'nav.notebook': 'Notebook',
    'nav.notebookFull': 'Life Notebook',
    'nav.studioMenu': 'Customization Studio & Settings',
    'banner.offline': 'You are offline — Offline reading & SRS flashcards remain available; AI generation requires internet.',
    'error.defaultTitle': 'System Alert',
    'error.openApiHub': 'Open API Key Vault',
    'error.close': 'Dismiss alert',

    // Common Actions
    'common.close': 'Close',
    'common.cancel': 'Cancel',
    'common.save': 'Save',
    'common.saved': 'Saved',
    'common.send': 'Send',
    'common.add': 'Add',
    'common.new': 'New',
    'common.delete': 'Delete',
    'common.clearAll': 'Clear all',
    'common.copy': 'Copy',
    'common.speakZh': 'Speak Chinese directly (zh-CN)',
    'common.playNormal': 'Play normal 1.0×',
    'common.playSlow': 'Play slow 0.7×',
    'common.playFast': 'Play fast 1.15×',
    'common.hanDensity': 'Hanzi {n}%',
    'common.chapterN': 'Chapter {n}',
    'common.chaptersCount': '{n} chapters',
    'common.protagonist': 'Protagonist',

    // Home Screen
    'home.eyebrow1': 'Omniscient 3rd-Person',
    'home.eyebrow2': 'zh-CN Audio & Mic Practice',
    'home.heroTitle': 'Learn Chinese Fast Through Roleplay Novels & Causality',
    'home.heroDesc': 'Guide your protagonist through modern workplace drama, classic cultivation, or canon-faithful fanfiction. Every chapter features rich atmosphere, natural dialogue turns, 4-context word lookup, and safe local persistence via IndexedDB + localStorage.',
    'home.statLives': 'Stories',
    'home.statChapters': 'Chapters',
    'home.statVocab': 'Saved Words',
    'home.statNpcs': 'NPCs',
    'home.btnHanLi': 'Play as Han Li (韩立 · 2 Offline Chapters)',
    'home.btnForge': 'Forge a New Life',
    'home.btnCustomStory': 'Custom Story Import',
    'home.btnSandbox': 'Free Sandbox',
    'home.btnBackup': 'Backup JSON',
    'home.btnRestore': 'Restore / Import Full JSON',
    'home.btnPwa': 'Install PWA / Export',
    'home.libraryTitle': 'Life Library',
    'home.storageBadge': 'Stored safely offline (IndexedDB + localStorage)',
    'home.enterStory': 'Enter Story →',
    'home.deleteCustom': 'Delete custom story',
    'home.deleteLife': 'Delete this story',
    'home.worldReal': 'Modern & Workplace',
    'home.worldXianxia': 'Classic Cultivation',
    'home.worldFanfic': 'Canon Fanfiction',
    'home.worldFree': 'Freeform',

    // Story Control Bar & Passive Player
    'story.role': 'Role',
    'story.hskTitle': 'HSK Level',
    'story.densityTitle': 'Chinese density in narration',
    'story.lengthTitle': 'Chapter length',
    'story.lengthShort': 'Short',
    'story.lengthMedium': 'Medium',
    'story.lengthLong': 'Long',
    'story.lengthEpic': 'Epic',
    'story.blindOff': 'Hide Answers',
    'story.blindOn': 'Answers Hidden',
    'story.listenChapter': 'Listen Chapter',
    'story.chapterAudioBtn': 'Chapter Audio (1 API)',
    'story.chapterAudioCached': 'Ch.{n} Audio (Offline)',
    'story.chapterAudioBuild': 'Ch.{n} Audio (1 API)',
    'story.vocabBatchBtn': 'Analyze Words (1 API)',
    'story.directivePill': 'Next-chapter directive active',
    'story.tocTitle': 'Chapters',
    'story.tocEmptyMeta': 'No chapters yet',
    'story.tocEmptyHint': 'Generate Chapter 1 to populate the chapter table of contents.',
    'story.playAll': 'Play All',
    'story.playAuto': 'Auto-Play',
    'story.pause': 'Pause',
    'story.resume': 'Resume',
    'story.stop': 'Stop playback',
    'story.prevSeg': 'Previous segment',
    'story.nextSeg': 'Next segment',
    'story.optShadowPause': 'Pause 1.5s',
    'story.optRepeat2x': 'Repeat 2×',
    'story.optReadVi': 'Read Meaning',
    'story.passiveReadyChapter': 'Ready for seamless playback of Chapter {n} (title through sentence frames · 0 extra API)',
    'story.passiveReadyDefault': 'Ready for passive chapter listening (lock-screen controls · 0 extra API)',
    'story.passiveSrcOffline': 'Offline',
    'story.passiveSrcDevice': 'Device Voice',
    'story.passiveSegment': 'Seg {cur}/{total}',
    'story.scrollBottom': 'Scroll to bottom',
    'story.suggestionsTitle': 'Action suggestions & Chinese dialogue prompts',
    'story.collapse': 'Collapse',
    'story.expand': 'Expand',
    'story.composerPlaceholder': 'Enter protagonist action or speak Chinese...',

    // Story Feed Blocks
    'feed.startPoint': 'Starting Point: {title}',
    'feed.protagonistLine': 'Protagonist:',
    'feed.viewTranslation': 'Show Translation',
    'feed.viewNarTranslation': 'Show Narration Translation',
    'feed.noApiTitle': 'No API Key configured for Chapter 1',
    'feed.noApiDesc': 'Add at least one Gemini API Key (or enable OpenRouter / Groq fallback) to start generating chapters.',
    'feed.generateCh1': 'Generate Chapter 1 with AI ({hsk} · Hanzi {density}%)',
    'feed.userChoice': "{name}'s Action",
    'feed.betterExpr': 'View more natural Chinese phrasing',
    'feed.intent': 'Intent:',
    'feed.tapReveal': '(tap to reveal/hide)',
    'feed.sensoryTitle': 'Atmosphere & Setting',
    'feed.innerThoughtTitle': "{name}'s Inner Thoughts",
    'feed.causalTitle': 'Causality & World Shifts',
    'feed.framesTitle': 'Practical Sentence Frames From This Chapter',
    'feed.examplePrefix': 'Ex:',
    'feed.chapterVocabTitle': 'Chapter Core Vocabulary ({count} · {hsk})',
    'feed.saveAll': 'Save All ({count})',
    'feed.allSaved': 'All Saved',

    // Notebook Drawer
    'nb.title': 'Life Notebook',
    'nb.subtitle': 'Profile · NPCs · Vocab · Frames · Speech',
    'nb.close': 'Close Notebook',
    'nb.tabMain': 'Main',
    'nb.tabNpc': 'NPC',
    'nb.tabVocab': 'Vocab',
    'nb.tabFrames': 'Frames',
    'nb.tabWeak': 'Speech',
    'nb.hskTitle': 'Fast-Track HSK Course (HSK 1–6)',
    'nb.hskProgress': 'Progress:',
    'nb.hskLessons': 'lessons',
    'nb.sharedVocab': 'Shared SRS Vocabulary:',
    'nb.wordsUnit': 'words',
    'nb.hskSyncNote': 'Vocabulary, sentence frames, Tian Zi Ge handwriting, and pronunciation weaknesses sync seamlessly across HSK lessons and Roleplay Stories.',
    'nb.openSrs': 'Open SRS Vocab',
    'nb.age': 'Age:',
    'nb.role': 'Realm / Role:',
    'nb.status': 'Status:',
    'nb.location': 'Location:',
    'nb.inventory': 'Inventory & Items ({count})',
    'nb.inventoryEmpty': 'No items recorded yet.',
    'nb.inventoryPlaceholder': 'Add item or artifact...',
    'nb.qtyPlaceholder': 'Qty',
    'nb.causalProgress': 'Causal Progression',
    'nb.stage': 'Stage:',
    'nb.nextConflict': 'Next Goal / Conflict:',
    'nb.causalAutoNote': 'Story milestones are recorded automatically after each chapter.',
    'nb.causalSeeds': 'Causal Seeds',
    'nb.causalSeedsEmpty': 'No causal seeds recorded yet.',
    'nb.directiveTitle': 'Next-Chapter Story Directive',
    'nb.clearDirective': 'Clear directive',
    'nb.npcStoryOnly': 'NPC profiles are available while playing a Roleplay Story. Use Vocab, Frames, or Speech tabs to review alongside the HSK Course!',
    'nb.addNpc': 'Add NPC Manually',
    'nb.affection': 'Affection:',
    'nb.appearance': 'Appearance:',
    'nb.psychology': 'Psychology:',
    'nb.npcEmpty': 'No NPCs recorded in this story yet.',
    'nb.srsDueTitle': 'Due for Review: {count} words',
    'nb.srsHint': 'Hard: 10 min / 1 day · Mastered: 3–7 days',
    'nb.srsFilterBtn': 'Filter ({count})',
    'nb.srsViewBtn': 'View',
    'nb.srsDrill60': '60s SRS Drill',
    'nb.hanziWrite': 'Hanzi Writing',
    'nb.exportAnki': 'Export CSV (Anki / Quizlet)',
    'nb.filterAll': 'All',
    'nb.filterDue': 'Due',
    'nb.filterNew': 'New',
    'nb.filterHard': 'Hard',
    'nb.filterMastered': 'Mastered',
    'nb.vocabEmptyFiltered': 'No vocabulary entries in this SRS group.',
    'nb.vocabEmptyAll': 'Tap any Chinese word in a chapter or HSK lesson to save and practice it here.',
    'nb.framesEmpty': 'Saved practical sentence frames and HSK grammar patterns will appear here.',
    'nb.weakTitle': 'Pronunciation Weaknesses ({count})',
    'nb.weakDesc': 'Automatically tracks Chinese characters or tones you missed during mic practice for quick daily drills.',
    'nb.weakDrill30': '30s Speech Drill',
    'nb.weakEmpty': 'No pronunciation weaknesses logged yet. Tap the Mic button on any dialogue line to practice speaking!',
    'nb.missCount': 'Missed {n}×',
    'nb.contextLabel': 'Context:',

    // Sandbox
    'sb.modeFree': 'Mode: Free Sandbox',
    'sb.saveAsLife': 'Save as Story',
    'sb.preset1': 'Tales of Herding Gods Fanfic',
    'sb.preset2': 'List Key Characters & Looks',
    'sb.preset3': 'Start Scene Now',
    'sb.placeholder': "Brainstorm fanfic plot, list characters, or type 'Start' to begin...",

    // Life Forge Modal
    'forge.title': 'Forge a New Life',
    'forge.aiQuick': 'AI Quick Forge from 1 Idea',
    'forge.presetHanLi': 'Preset: Han Li (韩立)',
    'forge.ideaPlaceholder': 'e.g., Engineer negotiating a project in Shenzhen...',
    'forge.btnQuick': 'Generate',
    'forge.worldLabel': 'World Ruleset',
    'forge.worldReal': 'Modern Reality & Workplace',
    'forge.worldXianxia': 'Classic Cultivation (Xianxia)',
    'forge.worldFanfic': 'Transmigration Fanfic (Canon Locked)',
    'forge.canonLabel': 'Original Work Title (Fanfic)',
    'forge.canonPlaceholder': 'e.g., A Record of a Mortal’s Journey to Immortality...',
    'forge.nameZhLabel': 'Protagonist Chinese Name (Auto Pinyin)',
    'forge.namePreviewHint': 'Type Hanzi to preview reading & Pinyin...',
    'forge.manualEdit': 'Edit',
    'forge.agePlaceholder': 'Age',
    'forge.rolePlaceholder': 'Role / Realm',
    'forge.locPlaceholder': 'Starting location',
    'forge.hskLabel': 'HSK Level',
    'forge.densityLabel': 'Hanzi Density',
    'forge.lengthLabel': 'Chapter Length',
    'forge.personalityPlaceholder': 'Protagonist personality & demeanor...',
    'forge.openingPlaceholder': 'Chapter 1 opening setting...',
    'forge.startBtn': 'Begin This Life',

    // Word Inspector & Hanzi Practice & Assistant & Drill
    'wi.trySpeak': 'Speak',
    'wi.writePractice': 'Write',
    'wi.contextsHeading': 'How native speakers use it across 4 contexts:',
    'hw.title': 'Hanzi Stroke Practice · 田字格',
    'hw.modeTrace': 'Trace Outline',
    'hw.modeMemory': 'Blank · Memory',
    'hw.demo': 'Demo',
    'hw.hint': 'Next Stroke',
    'hw.reset': 'Reset',
    'asst.subtitle': 'Multi-turn Chinese chat & study tutor',
    'asst.history': 'History',
    'asst.savedSessions': 'Saved Conversations',
    'asst.newSession': 'New Conversation',
    'asst.placeholder': 'Message AI助手 in Chinese or English...',
    'drill.title': '60s Offline Reflex Drill',

    // Studio Modal Header & Tabs
    'studio.title': 'Customization Studio & Multi-API Vault',
    'studio.devLabel': 'Current device: {dev} ({w}×{h})',
    'studio.tabScreen': 'Display',
    'studio.tabTypo': 'Fonts & Colors',
    'studio.tabAudio': 'Audio',
    'studio.tabApi': 'API & Data',

    // Studio Tab 1: Language Switcher & Layout & Device Profiles
    'studio.langHeading': 'Ngôn ngữ ứng dụng / 语言 / Language',
    'studio.langHint': 'Translates app UI & menus only. Chinese story text, Pinyin, and saved study records stay 100% untouched.',
    'studio.layoutHeading': '3 Layout Modes (Tablet & Mobile)',
    'layout.standard': 'Standard (3-Column)',
    'layout.standardDesc': 'Left chapters · Center story · Right Notebook',
    'layout.zen': 'Zen Reader',
    'layout.zenDesc': 'Hidden sidebars, centered 680px, slide-over Notebook',
    'layout.script': 'Script / Chat',
    'layout.scriptDesc': 'Left/Right dialogue bubbles with character avatars',
    'studio.deviceEditing': 'Editing device profile:',
    'device.mobile': 'Phone',
    'device.tablet': 'Tablet',
    'device.desktop': 'Desktop',
    'studio.toggleSectionTitle': 'Show / Hide UI Blocks for This Device',
    'studio.toggleSensory': 'Show Atmosphere & Sensory Card',
    'studio.toggleCausal': 'Show End-of-Chapter Causality Box',
    'studio.toggleFrames': 'Show Practical Sentence Frames',
    'studio.toggleFeedback': 'Show Expression Feedback & Tips',
    'studio.toggleSuggestions': 'Show Character Action Suggestions',

    // Studio Tab 2: Typography & 10 Themes
    'studio.previewHeading': 'Live Preview (Zero Pinyin Overlap)',
    'studio.densityHeading': 'Chinese Density',
    'studio.hskHeading': 'HSK Level',
    'studio.lengthHeading': 'Chapter Length',
    'studio.themesHeading': '10 Color Themes (Theme Presets)',
    'theme.giay-co-dien': 'Classic Paper (Sepia)',
    'theme.giay-co-dien.short': 'Classic',
    'theme.matcha': 'Matcha Green',
    'theme.matcha.short': 'Matcha',
    'theme.clean-slate': 'Clean Slate',
    'theme.clean-slate.short': 'Slate',
    'theme.ink-wash': 'Ink Wash',
    'theme.ink-wash.short': 'Ink Wash',
    'theme.co-thu': 'Ancient Book (Vintage Parchment)',
    'theme.co-thu.short': 'Ancient Book',
    'theme.sandstone': 'Desert Sandstone',
    'theme.sandstone.short': 'Sandstone',
    'theme.nordic-frost': 'Nordic Frost',
    'theme.nordic-frost.short': 'Nordic',
    'theme.midnight-amber': 'Midnight Amber',
    'theme.midnight-amber.short': 'Midnight',
    'theme.forest-night': 'Forest Night',
    'theme.forest-night.short': 'Forest',
    'theme.oled-dark': 'OLED Gold Dark',
    'theme.oled-dark.short': 'OLED Dark',
    'studio.zhFontLabel': 'Chinese Font (Hanzi)',
    'studio.viFontLabel': 'UI & Translation Font',
    'studio.uiScaleLabel': 'Interface Scale (UI Scale)',
    'studio.zhSizeLabel': 'Hanzi Font Size',
    'studio.viSizeLabel': 'Translation & Body Size',
    'studio.lineHeightLabel': 'Line Height (Anti-Overlap Pinyin)',
    'studio.pinyinModeLabel': 'Pinyin Display Mode',
    'studio.pinyinAlways': 'Always show Pinyin above Hanzi',
    'studio.pinyinHover': 'Show only on tap / hover',
    'studio.pinyinHidden': 'Hide all Pinyin (Hanzi reading drill)',

    // Studio Tab 3: Audio
    'audio.bannerTitle': 'Smart Dual-Path Audio (zh-CN) & Offline Cache',
    'audio.bannerDesc': 'Short words (≤ 4 Hanzi) & Notebook play instantly with zero API usage. Long dialogues use AI voices cached directly in IndexedDB for unlimited 0.7× / 1.0× replay.',
    'audio.voiceModeLabel': 'AI / Device Voice Selection Mode',
    'audio.voiceModeAuto': 'Auto-assign by character & tone (remembered across chapters)',
    'audio.voiceModeManual': 'Fixed manual AI voice',
    'audio.voiceModeDevice': 'Device zh-CN voice only (0 API usage)',
    'audio.manualVoiceLabel': 'Fixed AI Voice (Gemini TTS)',
    'audio.autoChapterTitle': 'Auto-generate full chapter audio (1 API) in background',
    'audio.autoChapterDesc': 'Synthesizes the full chapter into 1 cached audio track in IndexedDB for 0.7× / 1.0× / 1.15× & Auto-Play with zero extra API calls.',
    'audio.apiTtsTitle': 'Use AI TTS for long dialogue (> 4 Hanzi)',
    'audio.apiTtsDesc': 'Short words, Notebook, and Word Inspector always use device zh-CN speech (0 API). Long dialogue falls back smoothly offline.',
    'audio.uiSfxTitle': 'UI sound effects (tap / turn page / save word)',
    'audio.uiSfxDesc': 'Lightweight Web Audio API synthesis (no external files, 0 API): crisp click, page rustle, chime. Automatically muted during mic recording or chapter audio playback.',
    'audio.testSfxBtn': 'Preview SFX',
    'audio.speakerMapTitle': 'Remembered character voices across chapters',
    'audio.speakerMapReset': 'Reset character voices',
    'audio.offlineCacheTitle': 'Offline Audio Storage (IndexedDB)',
    'audio.clearCacheBtn': 'Clear audio cache',
    'audio.sec1Title': '1. Device Voice for Short Words & Fallback (zh-CN)',
    'audio.reloadVoices': 'Reload voices',
    'audio.autoBestVoice': 'Auto-pick best device zh-CN voice',
    'audio.sec2Title': '2. Playback Speed & Character Pitch',
    'audio.rateNormal': 'Normal speed',
    'audio.rateSlow': 'Slow speed',
    'audio.pitch': 'Device pitch',
    'audio.rolePitch': 'Vary device voice pitch by character role',
    'audio.autoRead': 'Auto-play full-chapter audio on new chapters',
    'audio.sec3Title': '3. Live Audio Test',
    'audio.test10': 'Test 1.0×',
    'audio.test07': 'Test Slow 0.7×',
    'audio.testShort': "Test short word '你好'",
    'audio.sec4Title': '4. Mic Pronunciation Test (Locked zh-CN)',
    'audio.micSupported': 'Browser supports Mic',
    'audio.micUnsupported': 'Browser does not support Mic',
    'audio.testMicBtn': "Test Mic with '你好'",
    'audio.tipsSummary': 'Tips to install enhanced zh-CN voices (iPhone / Android / Edge)',

    // Studio Tab 4: API & Data
    'api.hubTitle': 'Multi-API Vault (Gemini · OpenRouter · Groq)',
    'api.hubDesc': 'Each provider stores its own API Key, Model, and Endpoint locally in browser localStorage—never hardcoded in source.',
    'api.preferredProvider': 'Preferred provider:',
    'api.clearKey': 'Clear key',
    'api.modelLabel': 'Model (leave empty for default model)',
    'api.endpointLabel': 'API Endpoint (HTTPS)',
    'api.resetDefault': 'Reset default',
    'api.statusReady': 'Ready to test connection',
    'api.testBtn': 'Test API',
    'api.autoFallback': 'Auto-fallback to backup providers on 429/503 or network error',
    'api.clearAllKeys': 'Clear All Keys',
    'api.multiGemSummary': 'Multi-Gemini Backup Key Pool',
    'api.rotationLabel': 'Rotation strategy:',
    'api.rotRoundRobin': 'Round Robin',
    'api.rotFailover': 'Failover',
    'api.bulkSummary': '+ Paste multiple Gemini Keys in bulk (1 key per line)',
    'api.loadBulkBtn': 'Import Key List',
    'api.resetCooldown': 'Reset cooldowns',
    'api.testAll': 'Test all keys',
    'api.stopTest': 'Stop testing',
    'api.logTitle': 'API Logs (Track providers & detailed errors)',
    'api.clearLog': 'Clear logs',
    'api.storageTitle': 'PWA Persistent Storage & Temp Cache (LRU)',
    'api.persistProtected': 'Persistent Storage: Protected',
    'api.persistLocal': 'Standard PWA Local Storage',
    'api.cacheLimitLabel': 'Chapter Audio Cache Limit (LRU):',
    'api.clearTempAudio': 'Clear temp audio cache',
    'api.clearTempVocab': 'Clear temp vocab cache',
    'api.storageSafeNote': 'Core data (Notebook, Pronunciation Weaknesses, Hanzi Progress, Story Chapters, API Keys) is stored separately and never auto-evicted.',
    'api.backupCompact': 'Compact JSON Backup',
    'api.downloadPwa': 'Download PWA Files',
    'api.statChapterAudio': 'Cached chapter audio:',
    'api.statLegacyAudio': 'Standalone line audio:',
    'api.statVocabCache': 'Batch-analyzed vocab cache:',
    'api.statTotalQuota': 'Estimated total app storage:',

    // Modals & Toasts
    'pwa.title': 'Install PWA & App Icons',
    'pwa.directReady': 'Direct installation supported on this device',
    'pwa.installNow': 'Install 人生汉语 App Now',
    'npc.addTitle': 'Add New NPC',
    'toast.langSwitched': 'App interface language switched to English.'
  }
};

export function normalizeUiLanguage(raw: unknown): UiLanguage {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'zh' || val === 'zh-cn' || val === 'zh-hans' || val === 'cn') return 'zh';
  if (val === 'en' || val.startsWith('en-')) return 'en';
  return 'vi';
}

export function getUiLanguage(): UiLanguage {
  try {
    const stored = localStorage.getItem(UI_LANG_STORAGE_KEY);
    if (stored) return normalizeUiLanguage(stored);
  } catch {
    // ignore storage access issues
  }
  return 'vi';
}

export function setUiLanguage(lang: UiLanguage | string): UiLanguage {
  const clean = normalizeUiLanguage(lang);
  try {
    localStorage.setItem(UI_LANG_STORAGE_KEY, clean);
  } catch {
    // ignore storage access issues
  }
  const opt = UI_LANGUAGE_OPTIONS.find((item) => item.code === clean);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = opt ? opt.htmlLang : 'vi';
    document.documentElement.dataset.uiLang = clean;
  }
  return clean;
}

export function t(key: string, vars?: Record<string, string | number>, langOverride?: UiLanguage): string {
  const lang = langOverride ? normalizeUiLanguage(langOverride) : getUiLanguage();
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.vi;
  let text = dict[key] ?? TRANSLATIONS.vi[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export function pickLocalizedField(
  obj: Record<string, unknown> | null | undefined,
  fallbackField = 'vi',
  langOverride?: UiLanguage
): string {
  if (!obj || typeof obj !== 'object') return '';
  const lang = langOverride ? normalizeUiLanguage(langOverride) : getUiLanguage();
  const pickStr = (val: unknown): string => (typeof val === 'string' && val.trim() ? val.trim() : '');
  if (lang === 'en') {
    const enVal = pickStr(obj.en) || pickStr(obj.meaningEn) || pickStr(obj.translationEn);
    if (enVal) return enVal;
  } else if (lang === 'zh') {
    const zhVal = pickStr(obj.zhExplain) || pickStr(obj.zhNote) || pickStr(obj.meaningZh);
    if (zhVal) return zhVal;
  }
  return pickStr(obj[fallbackField]) || pickStr(obj.vi) || pickStr(obj.en) || '';
}

export function applyDomTranslations(root: ParentNode = document, langOverride?: UiLanguage): UiLanguage {
  const lang = langOverride ? normalizeUiLanguage(langOverride) : getUiLanguage();
  const opt = UI_LANGUAGE_OPTIONS.find((item) => item.code === lang);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = opt ? opt.htmlLang : 'vi';
    document.documentElement.dataset.uiLang = lang;
  }

  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    el.textContent = t(key, undefined, lang);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (!key) return;
    if ('placeholder' in el) {
      (el as HTMLInputElement | HTMLTextAreaElement).placeholder = t(key, undefined, lang);
    }
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (!key) return;
    el.title = t(key, undefined, lang);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria;
    if (!key) return;
    el.setAttribute('aria-label', t(key, undefined, lang));
  });

  root.querySelectorAll<HTMLElement>('[data-ui-lang-btn]').forEach((btn) => {
    const code = btn.dataset.uiLangBtn;
    const isActive = code === lang;
    btn.classList.toggle('btn-primary', isActive);
    btn.classList.toggle('btn-outline', !isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  return lang;
}

export interface NshnI18nApi {
  UI_LANG_STORAGE_KEY: string;
  UI_LANGUAGE_OPTIONS: UiLanguageOption[];
  TRANSLATIONS: Record<UiLanguage, TranslationDict>;
  normalizeUiLanguage: typeof normalizeUiLanguage;
  getUiLanguage: typeof getUiLanguage;
  setUiLanguage: typeof setUiLanguage;
  t: typeof t;
  pickLocalizedField: typeof pickLocalizedField;
  applyDomTranslations: typeof applyDomTranslations;
}

declare global {
  interface Window {
    NshnI18n?: NshnI18nApi;
  }
}

export function initI18n(): UiLanguage {
  const api: NshnI18nApi = {
    UI_LANG_STORAGE_KEY,
    UI_LANGUAGE_OPTIONS,
    TRANSLATIONS,
    normalizeUiLanguage,
    getUiLanguage,
    setUiLanguage,
    t,
    pickLocalizedField,
    applyDomTranslations
  };

  if (typeof window !== 'undefined') {
    window.NshnI18n = api;
  }

  const currentLang = getUiLanguage();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        applyDomTranslations(document, getUiLanguage());
        window.dispatchEvent(new CustomEvent('nshn-i18n-ready', { detail: { lang: getUiLanguage() } }));
      }, { once: true });
    } else {
      applyDomTranslations(document, currentLang);
      window.dispatchEvent(new CustomEvent('nshn-i18n-ready', { detail: { lang: currentLang } }));
    }
  }
  return currentLang;
}

initI18n();
