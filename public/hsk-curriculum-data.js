/**
 * 人生汉语 — Giáo Trình Tốc Độ (HSK 1–6)
 * Offline-First Curriculum Dataset:
 * - HSK 1–4: 24 full detailed lessons (0 API required)
 * - HSK 5–6: 12 structured lesson blueprints (preview offline + 1-call AI expansion cached permanently)
 */
(function initNshnHskCurriculumData(global) {
  'use strict';

  const LEVEL_META = [
    { level: 1, name: 'HSK 1', subtitle: 'Nền tảng giao tiếp sinh tồn', vocabTarget: '150 từ cốt lõi', builtInOffline: true },
    { level: 2, name: 'HSK 2', subtitle: 'Sinh hoạt & công việc hằng ngày', vocabTarget: '300 từ mở rộng', builtInOffline: true },
    { level: 3, name: 'HSK 3', subtitle: 'Xử lý tình huống & diễn đạt mạch lạc', vocabTarget: '600 từ giao tiếp', builtInOffline: true },
    { level: 4, name: 'HSK 4', subtitle: 'Thảo luận công sở & quan điểm cá nhân', vocabTarget: '1.200 từ trung cấp', builtInOffline: true },
    { level: 5, name: 'HSK 5', subtitle: 'Đọc báo, đàm phán & diễn đạt chuyên sâu', vocabTarget: '2.500 từ cao cấp', builtInOffline: false },
    { level: 6, name: 'HSK 6', subtitle: 'Tư duy phản biện & ngôn ngữ học thuật', vocabTarget: '5.000+ từ tinh thông', builtInOffline: false }
  ];

  // Compact helper builders to keep dataset clean and fast
  const v = (zh, py, vi, pos, exampleZh, examplePy, exampleVi) => ({ zh, py, vi, pos, exampleZh, examplePy, exampleVi });
  const g = (pattern, py, meaning, explanation, examples) => ({ pattern, py, meaning, explanation, examples });
  const d = (speaker, role, zh, py, vi) => ({ speaker, role, zh, py, vi });
  const r = (id, promptVi, promptZh, promptPy, targetZh, targetPy, keywords, options, correctIndex, hintVi) => ({
    id, promptVi, promptZh, promptPy, targetZh, targetPy, keywords, options, correctIndex, hintVi
  });
  const opt = (zh, py, vi) => ({ zh, py, vi });

  const LESSONS = [
    /* ==================== HSK 1 (6 FULL OFFLINE LESSONS) ==================== */
    {
      id: 'hsk1-01', level: 1, order: 1, durationMinutes: 10,
      title: 'Chào hỏi & Làm quen lần đầu', titleZh: '你好，很高兴认识你', titlePy: 'Nǐ hǎo, hěn gāoxìng rènshi nǐ',
      topic: 'Giao tiếp mở đầu', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Biết chào hỏi lịch sự, tự giới thiệu tên và quốc tịch bằng câu đơn giản.',
        suggestedKeywords: ['你好', '我', '叫', '认识', '高兴', '谢谢', '再见'],
        targetGrammar: ['A 叫 B (tên)', '很高兴认识 + người'],
        sampleScenarioVi: 'Gặp bạn học mới tại sảnh lớp học tiếng Trung.'
      },
      vocab: [
        v('你好', 'nǐ hǎo', 'xin chào', 'Thán từ', '你好，请问你叫什么名字？', 'Nǐ hǎo, qǐngwèn nǐ jiào shénme míngzi?', 'Xin chào, xin hỏi bạn tên là gì?'),
        v('叫', 'jiào', 'tên là, gọi là', 'Động từ', '我叫安娜。', 'Wǒ jiào Ānnà.', 'Tôi tên là Anna.'),
        v('名字', 'míngzi', 'tên', 'Danh từ', '你的名字很好听。', 'Nǐ de míngzi hěn hǎotīng.', 'Tên của bạn rất hay.'),
        v('认识', 'rènshi', 'quen biết', 'Động từ', '认识你我很高兴。', 'Rènshi nǐ wǒ hěn gāoxìng.', 'Quen biết bạn tôi rất vui.'),
        v('高兴', 'gāoxìng', 'vui vẻ', 'Tính từ', '今天我很开心也很高兴。', 'Jīntiān wǒ hěn kāixīn yě hěn gāoxìng.', 'Hôm nay tôi rất vui vẻ.'),
        v('越南', 'Yuènán', 'Việt Nam', 'Danh từ', '我是越南人。', 'Wǒ shì Yuènán rén.', 'Tôi là người Việt Nam.'),
        v('谢谢', 'xièxie', 'cảm ơn', 'Động từ', '谢谢你的帮助！', 'Xièxie nǐ de bāngzhù!', 'Cảm ơn sự giúp đỡ của bạn!')
      ],
      grammar: [
        g('主语 + 叫 + 名字', 'Zhǔyǔ + jiào + míngzi', 'Ai đó tên là...', 'Dùng động từ 叫 (jiào) để giới thiệu tên mình hoặc hỏi tên bằng 叫什么名字.', [
          { zh: '我叫李明，你叫什么名字？', py: 'Wǒ jiào Lǐ Míng, nǐ jiào shénme míngzi?', vi: 'Tôi tên là Lý Minh, bạn tên là gì?' }
        ]),
        g('很高兴认识 + 人', 'Hěn gāoxìng rènshi + rén', 'Rất vui được làm quen với...', 'Mẫu câu xã giao chuẩn khi mới gặp lần đầu.', [
          { zh: '你好，很高兴认识你！', py: 'Nǐ hǎo, hěn gāoxìng rènshi nǐ!', vi: 'Chào bạn, rất vui được làm quen với bạn!' }
        ])
      ],
      dialogue: [
        d('Lâm Vi', 'Sinh viên mới', '你好！请问你叫什么名字？', 'Nǐ hǎo! Qǐngwèn nǐ jiào shénme míngzi?', 'Xin chào! Xin hỏi bạn tên là gì?'),
        d('Trần Hạo', 'Bạn cùng lớp', '你好！我叫陈浩。你呢？', 'Nǐ hǎo! Wǒ jiào Chén Hào. Nǐ ne?', 'Chào bạn! Tôi tên là Trần Hạo. Còn bạn?'),
        d('Lâm Vi', 'Sinh viên mới', '我叫林薇，我是越南人。', 'Wǒ jiào Lín Wēi, wǒ shì Yuènán rén.', 'Tôi tên là Lâm Vi, tôi là người Việt Nam.'),
        d('Trần Hạo', 'Bạn cùng lớp', '很高兴认识你，林薇！', 'Hěn gāoxìng rènshi nǐ, Lín Wēi!', 'Rất vui được làm quen với bạn, Lâm Vi!'),
        d('Lâm Vi', 'Sinh viên mới', '我也很高兴认识你！谢谢你。', 'Wǒ yě hěn gāoxìng rènshi nǐ! Xièxie nǐ.', 'Tôi cũng rất vui được làm quen với bạn! Cảm ơn bạn.')
      ],
      reflexPrompts: [
        r('hsk1-01-r1', 'Bạn mới hỏi tên bạn, hãy trả lời: "Tôi tên là Minh, rất vui được quen bạn."', '请问你叫什么名字？', 'Qǐngwèn nǐ jiào shénme míngzi?', '我叫阿明，很高兴认识你', 'Wǒ jiào Āmíng, hěn gāoxìng rènshi nǐ', ['我', '叫', '认识'], [
          opt('我叫阿明，很高兴认识你。', 'Wǒ jiào Āmíng, hěn gāoxìng rènshi nǐ.', 'Tôi tên là Minh, rất vui được làm quen bạn.'),
          opt('我不是越南人，谢谢。', 'Wǒ bú shì Yuènán rén, xièxie.', 'Tôi không phải người Việt Nam, cảm ơn.'),
          opt('再见，明天见。', 'Zàijiàn, míngtiān jiàn.', 'Tạm biệt, ngày mai gặp.')
        ], 0, 'Dùng cấu trúc 我叫... + 很高兴认识你.'),
        r('hsk1-01-r2', 'Hãy nói bạn là người Việt Nam.', '你是哪国人？', 'Nǐ shì nǎ guó rén?', '我是越南人', 'Wǒ shì Yuènán rén', ['越南', '人'], [
          opt('我是老师。', 'Wǒ shì lǎoshī.', 'Tôi là giáo viên.'),
          opt('我是越南人。', 'Wǒ shì Yuènán rén.', 'Tôi là người Việt Nam.'),
          opt('我叫越南。', 'Wǒ jiào Yuènán.', 'Tôi tên là Việt Nam.')
        ], 1, 'Dùng 是 (shì) + 越南人.'),
        r('hsk1-01-r3', 'Khi người khác giúp bạn nhặt sách, hãy đáp lại lịch sự.', '给你，你的书。', 'Gěi nǐ, nǐ de shū.', '谢谢你', 'Xièxie nǐ', ['谢谢'], [
          opt('不客气。', 'Bú kèqi.', 'Không có gì.'),
          opt('我叫林薇。', 'Wǒ jiào Lín Wēi.', 'Tôi tên là Lâm Vi.'),
          opt('谢谢你！', 'Xièxie nǐ!', 'Cảm ơn bạn!')
        ], 2, 'Đáp lời cảm ơn dùng 谢谢你.')
      ]
    },
    {
      id: 'hsk1-02', level: 1, order: 2, durationMinutes: 10,
      title: 'Gia đình & Công việc cơ bản', titleZh: '你家有几口人', titlePy: 'Nǐ jiā yǒu jǐ kǒu rén',
      topic: 'Gia đình & Nghề nghiệp', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Hỏi đáp số thành viên trong gia đình và nghề nghiệp cơ bản.',
        suggestedKeywords: ['家', '爸爸', '妈妈', '工作', '医生', '老师', '几'],
        targetGrammar: ['有 + số lượng + 口人', '在 + nơi + 工作'],
        sampleScenarioVi: 'Trò chuyện với đồng nghiệp mới về gia đình.'
      },
      vocab: [
        v('家', 'jiā', 'nhà, gia đình', 'Danh từ', '我家有四口人。', 'Wǒ jiā yǒu sì kǒu rén.', 'Nhà tôi có 4 người.'),
        v('爸爸', 'bàba', 'bố, ba', 'Danh từ', '我爸爸是医生。', 'Wǒ bàba shì yīshēng.', 'Bố tôi là bác sĩ.'),
        v('妈妈', 'māma', 'mẹ, má', 'Danh từ', '我妈妈在学校工作。', 'Wǒ māma zài xuéxiào gōngzuò.', 'Mẹ tôi làm việc ở trường học.'),
        v('工作', 'gōngzuò', 'làm việc / công việc', 'Động từ/Danh từ', '你在哪里工作？', 'Nǐ zài nǎlǐ gōngzuò?', 'Bạn làm việc ở đâu?'),
        v('医生', 'yīshēng', 'bác sĩ', 'Danh từ', '这位医生很认真。', 'Zhè wèi yīshēng hěn rènzhēn.', 'Vị bác sĩ này rất tận tâm.'),
        v('老师', 'lǎoshī', 'giáo viên', 'Danh từ', '王老师教我们汉语。', 'Wáng lǎoshī jiāo wǒmen Hànyǔ.', 'Thầy Vương dạy chúng tôi tiếng Trung.'),
        v('医院', 'yīyuàn', 'bệnh viện', 'Danh từ', '他在医院工作。', 'Tā zài yīyuàn gōngzuò.', 'Anh ấy làm việc ở bệnh viện.')
      ],
      grammar: [
        g('A 家有几口人？', 'A jiā yǒu jǐ kǒu rén?', 'Nhà bạn có mấy người?', 'Dùng lượng từ 口 (kǒu) khi hỏi và nói số người trong gia đình.', [
          { zh: '我家有三口人：爸爸、妈妈和我。', py: 'Wǒ jiā yǒu sān kǒu rén: bàba, māma hé wǒ.', vi: 'Nhà tôi có 3 người: bố, mẹ và tôi.' }
        ]),
        g('在 + 地点 + 工作', 'Zài + dìdiǎn + gōngzuò', 'Làm việc tại đâu', 'Cụm giới từ 在 + địa điểm luôn đặt TRƯỚC động từ 工作.', [
          { zh: '我姐姐在医院工作。', py: 'Wǒ jiějie zài yīyuàn gōngzuò.', vi: 'Chị gái tôi làm việc ở bệnh viện.' }
        ])
      ],
      dialogue: [
        d('Tiểu Mai', 'Bạn học', '你家有几口人？', 'Nǐ jiā yǒu jǐ kǒu rén?', 'Nhà bạn có mấy người?'),
        d('Quốc Bảo', 'Bạn học', '我家有四口人：爸爸、妈妈、妹妹和我。', 'Wǒ jiā yǒu sì kǒu rén: bàba, māma, mèimei hé wǒ.', 'Nhà tôi có 4 người: bố, mẹ, em gái và tôi.'),
        d('Tiểu Mai', 'Bạn học', '你爸爸做什么工作？', 'Nǐ bàba zuò shénme gōngzuò?', 'Bố bạn làm nghề gì?'),
        d('Quốc Bảo', 'Bạn học', '他是医生，在医院工作。你妈妈呢？', 'Tā shì yīshēng, zài yīyuàn gōngzuò. Nǐ māma ne?', 'Ông ấy là bác sĩ, làm ở bệnh viện. Còn mẹ bạn?'),
        d('Tiểu Mai', 'Bạn học', '我妈妈是汉语老师，她在大学工作。', 'Wǒ māma shì Hànyǔ lǎoshī, tā zài dàxué gōngzuò.', 'Mẹ tôi là giáo viên tiếng Trung, bà làm ở trường đại học.')
      ],
      reflexPrompts: [
        r('hsk1-02-r1', 'Trả lời nhanh: Nhà tôi có 3 người.', '你家有几口人？', 'Nǐ jiā yǒu jǐ kǒu rén?', '我家有三口人', 'Wǒ jiā yǒu sān kǒu rén', ['家', '三', '口'], [
          opt('我家有三口人。', 'Wǒ jiā yǒu sān kǒu rén.', 'Nhà tôi có 3 người.'),
          opt('我工作三年了。', 'Wǒ gōngzuò sān nián le.', 'Tôi làm việc 3 năm rồi.'),
          opt('我在家学习。', 'Wǒ zài jiā xuéxí.', 'Tôi học ở nhà.')
        ], 0, 'Nhớ dùng lượng từ 口 (kǒu) sau số đếm.'),
        r('hsk1-02-r2', 'Nói bố tôi là bác sĩ.', '你爸爸做什么工作？', 'Nǐ bàba zuò shénme gōngzuò?', '我爸爸是医生', 'Wǒ bàba shì yīshēng', ['爸爸', '医生'], [
          opt('我爸爸去医院。', 'Wǒ bàba qù yīyuàn.', 'Bố tôi đi bệnh viện.'),
          opt('我爸爸是医生。', 'Wǒ bàba shì yīshēng.', 'Bố tôi là bác sĩ.'),
          opt('我妈妈是老师。', 'Wǒ māma shì lǎoshī.', 'Mẹ tôi là giáo viên.')
        ], 1, 'Cấu trúc: 我爸爸是 + nghề nghiệp.'),
        r('hsk1-02-r3', 'Nói cô ấy làm việc ở bệnh viện.', '她在哪里工作？', 'Tā zài nǎlǐ gōngzuò?', '她在医院工作', 'Tā zài yīyuàn gōngzuò', ['在', '医院', '工作'], [
          opt('她工作在医院。', 'Tā gōngzuò zài yīyuàn.', '(Sai trật tự từ)'),
          opt('她不去医院。', 'Tā bú qù yīyuàn.', 'Cô ấy không đi bệnh viện.'),
          opt('她在医院工作。', 'Tā zài yīyuàn gōngzuò.', 'Cô ấy làm việc ở bệnh viện.')
        ], 2, 'Đặt 在医院 trước động từ 工作.')
      ]
    },
    {
      id: 'hsk1-03', level: 1, order: 3, durationMinutes: 12,
      title: 'Thời gian & Lịch hẹn trong ngày', titleZh: '现在几点了', titlePy: 'Xiànzài jǐ diǎn le',
      topic: 'Giờ giấc & Lịch trình', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Nói giờ, ngày tháng và hẹn giờ gặp gỡ đơn giản.',
        suggestedKeywords: ['现在', '点', '分', '今天', '明天', '上午', '下午'],
        targetGrammar: ['Số + 点 + (Số + 分)', 'Thời gian + Động từ'],
        sampleScenarioVi: 'Hẹn bạn đi uống cà phê hoặc vào lớp.'
      },
      vocab: [
        v('现在', 'xiànzài', 'bây giờ', 'Danh từ', '现在几点了？', 'Xiànzài jǐ diǎn le?', 'Bây giờ mấy giờ rồi?'),
        v('点', 'diǎn', 'giờ (đồng hồ)', 'Lượng từ', '现在上午九点。', 'Xiànzài shàngwǔ jiǔ diǎn.', 'Bây giờ là 9 giờ sáng.'),
        v('分', 'fēn', 'phút', 'Lượng từ', '八点十五分上课。', 'Bā diǎn shíwǔ fēn shàngkè.', '8 giờ 15 phút vào học.'),
        v('今天', 'jīntiān', 'hôm nay', 'Danh từ', '今天星期几？', 'Jīntiān xīngqī jǐ?', 'Hôm nay thứ mấy?'),
        v('明天', 'míngtiān', 'ngày mai', 'Danh từ', '明天上午我们见面吧。', 'Míngtiān shàngwǔ wǒmen jiànmiàn ba.', 'Sáng mai chúng ta gặp nhau nhé.'),
        v('上午', 'shàngwǔ', 'buổi sáng', 'Danh từ', '上午十点我有空。', 'Shàngwǔ shí diǎn wǒ yǒu kòng.', '10 giờ sáng tôi rảnh.'),
        v('下午', 'xiàwǔ', 'buổi chiều', 'Danh từ', '下午三点去喝茶。', 'Xiàwǔ sān diǎn qù hē chá.', '3 giờ chiều đi uống trà.')
      ],
      grammar: [
        g('Giờ + 点 + Phút + 分', 'diǎn ... fēn', 'Cách nói giờ chính xác', 'Giờ đặt trước 点, phút đặt trước 分; rưỡi dùng 半 (bàn).', [
          { zh: '现在下午两点三十分。', py: 'Xiànzài xiàwǔ liǎng diǎn sānshí fēn.', vi: 'Bây giờ là 2 giờ 30 phút chiều.' }
        ]),
        g('Chủ ngữ + Thời gian + Động từ', 'Zhǔyǔ + Shíjiān + Dòngcí', 'Vị trí trạng ngữ thời gian', 'Từ chỉ thời gian đứng trước hoặc ngay sau chủ ngữ, không đặt cuối câu.', [
          { zh: '我明天上午九点去公司。', py: 'Wǒ míngtiān shàngwǔ jiǔ diǎn qù gōngsī.', vi: 'Sáng mai 9 giờ tôi đến công ty.' }
        ])
      ],
      dialogue: [
        d('An Kỳ', 'Bạn thân', '现在几点了？', 'Xiànzài jǐ diǎn le?', 'Bây giờ mấy giờ rồi?'),
        d('Gia Huy', 'Bạn thân', '现在上午十点二十分。', 'Xiànzài shàngwǔ shí diǎn èrshí fēn.', 'Bây giờ là 10 giờ 20 sáng.'),
        d('An Kỳ', 'Bạn thân', '今天下午你有时间吗？', 'Jīntiān xiàwǔ nǐ yǒu shíjiān ma?', 'Chiều nay bạn có thời gian không?'),
        d('Gia Huy', 'Bạn thân', '有啊，下午三点我去咖啡店。', 'Yǒu a, xiàwǔ sān diǎn wǒ qù kāfēidiàn.', 'Có chứ, 3 giờ chiều tôi đến quán cà phê.'),
        d('An Kỳ', 'Bạn thân', '好的，我们下午三点见！', 'Hǎo de, wǒmen xiàwǔ sān diǎn jiàn!', 'Được, 3 giờ chiều gặp nhau nhé!')
      ],
      reflexPrompts: [
        r('hsk1-03-r1', 'Trả lời giờ hiện tại: 8 giờ sáng.', '现在几点了？', 'Xiànzài jǐ diǎn le?', '现在上午八点', 'Xiànzài shàngwǔ bā diǎn', ['八', '点'], [
          opt('现在上午八点。', 'Xiànzài shàngwǔ bā diǎn.', 'Bây giờ là 8 giờ sáng.'),
          opt('明天下午三点。', 'Míngtiān xiàwǔ sān diǎn.', '3 giờ chiều mai.'),
          opt('今天星期一。', 'Jīntiān xīngqī yī.', 'Hôm nay thứ hai.')
        ], 0, 'Dùng 上午八点.'),
        r('hsk1-03-r2', 'Hẹn gặp lại vào 3 giờ chiều.', '下午我们几点见面？', 'Xiàwǔ wǒmen jǐ diǎn jiànmiàn?', '下午三点见', 'Xiàwǔ sān diǎn jiàn', ['下午', '三点', '见'], [
          opt('下午三点见！', 'Xiàwǔ sān diǎn jiàn!', '3 giờ chiều gặp nhé!'),
          opt('上午八点吃早饭。', 'Shàngwǔ bā diǎn chī zǎofàn.', '8 giờ sáng ăn sáng.'),
          opt('现在十点了。', 'Xiànzài shí diǎn le.', 'Bây giờ 10 giờ rồi.')
        ], 0, 'Cấu trúc ngắn gọn: 下午三点见.'),
        r('hsk1-03-r3', 'Nói: Ngày mai tôi đi học tiếng Trung.', '明天你做什么？', 'Míngtiān nǐ zuò shénme?', '明天我去学汉语', 'Míngtiān wǒ qù xué Hànyǔ', ['明天', '汉语'], [
          opt('昨天我没去。', 'Zuótiān wǒ méi qù.', 'Hôm qua tôi không đi.'),
          opt('明天我去学汉语。', 'Míngtiān wǒ qù xué Hànyǔ.', 'Ngày mai tôi đi học tiếng Trung.'),
          opt('现在我在家。', 'Xiànzài wǒ zài jiā.', 'Bây giờ tôi ở nhà.')
        ], 1, 'Đặt 明天 ở đầu câu trước động từ.')
      ]
    },
    {
      id: 'hsk1-04', level: 1, order: 4, durationMinutes: 12,
      title: 'Gọi món & Đồ uống tại quán', titleZh: '你想喝点儿什么', titlePy: 'Nǐ xiǎng hē diǎnr shénme',
      topic: 'Ăn uống hằng ngày', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Biết gọi món ăn, đồ uống và hỏi giá cơ bản.',
        suggestedKeywords: ['想', '吃', '喝', '茶', '水', '米饭', '多少钱'],
        targetGrammar: ['想 + Động từ (muốn làm gì)', 'Hỏi giá 多少钱'],
        sampleScenarioVi: 'Gọi đồ uống và cơm trưa cùng bạn.'
      },
      vocab: [
        v('想', 'xiǎng', 'muốn, nhớ', 'Động từ', '你想吃什么？', 'Nǐ xiǎng chī shénme?', 'Bạn muốn ăn gì?'),
        v('喝', 'hē', 'uống', 'Động từ', '我想喝一杯热茶。', 'Wǒ xiǎng hē yì bēi rè chá.', 'Tôi muốn uống một tách trà nóng.'),
        v('吃', 'chī', 'ăn', 'Động từ', '我们去吃午饭吧。', 'Wǒmen qù chī wǔfàn ba.', 'Chúng ta đi ăn trưa nhé.'),
        v('茶', 'chá', 'trà', 'Danh từ', '中国茶很香。', 'Zhōngguó chá hěn xiāng.', 'Trà Trung Quốc rất thơm.'),
        v('米饭', 'mǐfàn', 'cơm', 'Danh từ', '请给我一碗米饭。', 'Qǐng gěi wǒ yì wǎn mǐfàn.', 'Xin cho tôi một bát cơm.'),
        v('水', 'shuǐ', 'nước', 'Danh từ', '服务员，请来一杯水。', 'Fúwùyuán, qǐng lái yì bēi shuǐ.', 'Phục vụ ơi, cho một ly nước.'),
        v('多少钱', 'duōshao qián', 'bao nhiêu tiền', 'Đại từ hỏi', '这杯茶多少钱？', 'Zhè bēi chá duōshao qián?', 'Ly trà này bao nhiêu tiền?')
      ],
      grammar: [
        g('想 + 动词', 'xiǎng + dòngcí', 'Muốn làm gì', 'Đặt 想 trước động từ để diễn đạt ý muốn lịch sự.', [
          { zh: '我想喝茶，不想喝咖啡。', py: 'Wǒ xiǎng hē chá, bù xiǎng hē kāfēi.', vi: 'Tôi muốn uống trà, không muốn uống cà phê.' }
        ]),
        g('这个 / 这杯 + 多少钱？', 'duōshao qián', 'Hỏi giá cả', 'Đặt 多少钱 ở cuối câu để hỏi tổng số tiền.', [
          { zh: '一碗米饭和一杯茶一共多少钱？', py: 'Yì wǎn mǐfàn hé yì bēi chá yígòng duōshao qián?', vi: 'Một bát cơm và một tách trà tổng cộng bao nhiêu tiền?' }
        ])
      ],
      dialogue: [
        d('Phục vụ', 'Nhân viên quán', '欢迎光临！您想喝点儿什么？', 'Huānyíng guānglín! Nín xiǎng hē diǎnr shénme?', 'Hoan nghênh quý khách! Ngài muốn uống gì ạ?'),
        d('Minh Quân', 'Khách hàng', '请给我一杯热茶和一瓶水。', 'Qǐng gěi wǒ yì bēi rè chá hé yì píng shuǐ.', 'Cho tôi một tách trà nóng và một chai nước.'),
        d('Phục vụ', 'Nhân viên quán', '好的。您想吃米饭还是面条？', 'Hǎo de. Nín xiǎng chī mǐfàn háishi miàntiáo?', 'Vâng. Ngài muốn ăn cơm hay mì ạ?'),
        d('Minh Quân', 'Khách hàng', '我想吃米饭。请问一共多少钱？', 'Wǒ xiǎng chī mǐfàn. Qǐngwèn yígòng duōshao qián?', 'Tôi muốn ăn cơm. Xin hỏi tổng cộng bao nhiêu tiền?'),
        d('Phục vụ', 'Nhân viên quán', '一共三十五块钱。', 'Yígòng sānshíwǔ kuài qián.', 'Tổng cộng 35 tệ ạ.')
      ],
      reflexPrompts: [
        r('hsk1-04-r1', 'Gọi đồ uống: Tôi muốn uống một tách trà.', '您想喝什么？', 'Nín xiǎng hē shénme?', '我想喝一杯茶', 'Wǒ xiǎng hē yì bēi chá', ['想', '喝', '茶'], [
          opt('我想喝一杯茶。', 'Wǒ xiǎng hē yì bēi chá.', 'Tôi muốn uống một tách trà.'),
          opt('我想去商店。', 'Wǒ xiǎng qù shāngdiàn.', 'Tôi muốn đi cửa hàng.'),
          opt('我吃米饭。', 'Wǒ chī mǐfàn.', 'Tôi ăn cơm.')
        ], 0, 'Dùng 我想喝...'),
        r('hsk1-04-r2', 'Hỏi giá: Cái này bao nhiêu tiền?', '这个菜很好吃。', 'Zhège cài hěn hǎochī.', '这个多少钱', 'Zhège duōshao qián', ['多少', '钱'], [
          opt('现在几点？', 'Xiànzài jǐ diǎn?', 'Bây giờ mấy giờ?'),
          opt('这个多少钱？', 'Zhège duōshao qián?', 'Cái này bao nhiêu tiền?'),
          opt('你喝什么？', 'Nǐ hē shénme?', 'Bạn uống gì?')
        ], 1, 'Dùng cụm 多少钱 ở cuối câu.'),
        r('hsk1-04-r3', 'Nói bạn muốn ăn cơm.', '你吃米饭还是面条？', 'Nǐ chī mǐfàn háishi miàntiáo?', '我想吃米饭', 'Wǒ xiǎng chī mǐfàn', ['吃', '米饭'], [
          opt('我不喝水。', 'Wǒ bù hē shuǐ.', 'Tôi không uống nước.'),
          opt('一共二十块。', 'Yígòng èrshí kuài.', 'Tổng cộng 20 tệ.'),
          opt('我想吃米饭。', 'Wǒ xiǎng chī mǐfàn.', 'Tôi muốn ăn cơm.')
        ], 2, 'Ghép 我想吃 + 米饭.')
      ]
    },
    {
      id: 'hsk1-05', level: 1, order: 5, durationMinutes: 12,
      title: 'Mua sắm & Số lượng tiền tệ', titleZh: '这个太贵了', titlePy: 'Zhège tài guì le',
      topic: 'Mua sắm cơ bản', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Hỏi mua đồ, nhận xét đắt/rẻ và mặc cả nhẹ nhàng.',
        suggestedKeywords: ['买', '东西', '衣服', '贵', '便宜', '太', '块'],
        targetGrammar: ['太 + Tính từ + 了', '这个 / 那个 + lượng từ'],
        sampleScenarioVi: 'Mua áo hoặc sách ở cửa hàng.'
      },
      vocab: [
        v('买', 'mǎi', 'mua', 'Động từ', '我想买一件衣服。', 'Wǒ xiǎng mǎi yí jiàn yīfu.', 'Tôi muốn mua một chiếc áo.'),
        v('衣服', 'yīfu', 'quần áo', 'Danh từ', '这件衣服真漂亮！', 'Zhè jiàn yīfu zhēn piàoliang!', 'Chiếc áo này thật đẹp!'),
        v('苹果', 'píngguǒ', 'táo', 'Danh từ', '我买两斤苹果。', 'Wǒ mǎi liǎng jīn píngguǒ.', 'Tôi mua 2 cân táo.'),
        v('贵', 'guì', 'đắt', 'Tính từ', '这件衣服太贵了。', 'Zhè jiàn yīfu tài guì le.', 'Chiếc áo này đắt quá.'),
        v('漂亮', 'piàoliang', 'đẹp', 'Tính từ', '你的包很漂亮。', 'Nǐ de bāo hěn piàoliang.', 'Túi của bạn rất đẹp.'),
        v('块', 'kuài', 'tệ / đồng (khẩu ngữ)', 'Lượng từ', '这一杯十五块钱。', 'Zhè yì bēi shíwǔ kuài qián.', 'Ly này 15 tệ.'),
        v('都', 'dōu', 'đều', 'Phó từ', '苹果和茶我都喜欢。', 'Píngguǒ hé chá wǒ dōu xǐhuan.', 'Táo và trà tôi đều thích.')
      ],
      grammar: [
        g('太 + 形容词 + 了', 'Tài + xíngróngcí + le', 'Quá... rồi!', 'Diễn tả mức độ cao (đắt quá, đẹp quá, tốt quá).', [
          { zh: '太好了！这件衣服很漂亮。', py: 'Tài hǎo le! Zhè jiàn yīfu hěn piàoliang.', vi: 'Tuyệt quá! Chiếc áo này rất đẹp.' }
        ]),
        g('A 和 B + 都 + Động từ', 'A hé B dōu ...', 'Cả A và B đều...', 'Phó từ 都 (dōu) luôn đứng trước động từ/tính từ chính.', [
          { zh: '这两件衣服我都很喜欢。', py: 'Zhè liǎng jiàn yīfu wǒ dōu hěn xǐhuan.', vi: 'Cả hai chiếc áo này tôi đều rất thích.' }
        ])
      ],
      dialogue: [
        d('Người bán', 'Chủ tiệm', '请问您想买什么？', 'Qǐngwèn nín xiǎng mǎi shénme?', 'Xin hỏi bạn muốn mua gì?'),
        d('Thu Hà', 'Khách mua', '我想看看那件蓝色的衣服。', 'Wǒ xiǎng kànkan nà jiàn lánsè de yīfu.', 'Tôi muốn xem thử chiếc áo màu xanh kia.'),
        d('Người bán', 'Chủ tiệm', '这件很漂亮，只要两百块。', 'Zhè jiàn hěn piàoliang, zhǐyào liǎngbǎi kuài.', 'Chiếc này rất đẹp, chỉ 200 tệ thôi.'),
        d('Thu Hà', 'Khách mua', '两百块太贵了！一百五可以吗？', 'Liǎngbǎi kuài tài guì le! Yìbǎi wǔ kěyǐ ma?', '200 tệ đắt quá! 150 tệ được không?'),
        d('Người bán', 'Chủ tiệm', '好吧，卖给你，今天都很开心！', 'Hǎo ba, mài gěi nǐ, jīntiān dōu hěn kāixīn!', 'Được rồi, bán cho bạn đấy, hôm nay đều vui vẻ!')
      ],
      reflexPrompts: [
        r('hsk1-05-r1', 'Thấy áo đắt quá, bạn nói: "Cái này đắt quá!"', '这件衣服三百块钱。', 'Zhè jiàn yīfu sānbǎi kuài qián.', '这个太贵了', 'Zhège tài guì le', ['太', '贵', '了'], [
          opt('这个太贵了！', 'Zhège tài guì le!', 'Cái này đắt quá!'),
          opt('我不想喝水。', 'Wǒ bù xiǎng hē shuǐ.', 'Tôi không muốn uống nước.'),
          opt('谢谢老师。', 'Xièxie lǎoshī.', 'Cảm ơn thầy.')
        ], 0, 'Dùng cấu trúc 太 + 贵 + 了.'),
        r('hsk1-05-r2', 'Khen chiếc áo rất đẹp.', '你看这件衣服怎么样？', 'Nǐ kàn zhè jiàn yīfu zěnmeyàng?', '这件衣服很漂亮', 'Zhè jiàn yīfu hěn piàoliang', ['衣服', '漂亮'], [
          opt('今天星期五。', 'Jīntiān xīngqī wǔ.', 'Hôm nay thứ sáu.'),
          opt('这件衣服很漂亮。', 'Zhè jiàn yīfu hěn piàoliang.', 'Chiếc áo này rất đẹp.'),
          opt('我有三本书。', 'Wǒ yǒu sān běn shū.', 'Tôi có 3 quyển sách.')
        ], 1, 'Dùng tính từ 漂亮 (piàoliang).'),
        r('hsk1-05-r3', 'Nói bạn muốn mua táo.', '你要买什么水果？', 'Nǐ yào mǎi shénme shuǐguǒ?', '我想买苹果', 'Wǒ xiǎng mǎi píngguǒ', ['买', '苹果'], [
          opt('我在家吃苹果。', 'Wǒ zài jiā chī píngguǒ.', 'Tôi ở nhà ăn táo.'),
          opt('苹果太贵了。', 'Píngguǒ tài guì le.', 'Táo đắt quá.'),
          opt('我想买苹果。', 'Wǒ xiǎng mǎi píngguǒ.', 'Tôi muốn mua táo.')
        ], 2, 'Ghép 我想买 + 苹果.')
      ]
    },
    {
      id: 'hsk1-06', level: 1, order: 6, durationMinutes: 12,
      title: 'Di chuyển & Thời tiết hôm nay', titleZh: '今天天气怎么样', titlePy: 'Jīntiān tiānqì zěnmeyàng',
      topic: 'Thời tiết & Đi lại', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Hỏi thời tiết, chọn phương tiện đi lại và nói hành động đã xảy ra với 了.',
        suggestedKeywords: ['天气', '冷', '热', '下雨', '坐', '出租车', '火车站'],
        targetGrammar: ['怎么样 (như thế nào)', '坐 + phương tiện + 去 + nơi'],
        sampleScenarioVi: 'Bắt taxi đi ga tàu hoặc hỏi thời tiết trước khi ra ngoài.'
      },
      vocab: [
        v('天气', 'tiānqì', 'thời tiết', 'Danh từ', '今天天气非常好。', 'Jīntiān tiānqì fēicháng hǎo.', 'Thời tiết hôm nay rất tốt.'),
        v('冷', 'lěng', 'lạnh', 'Tính từ', '今天有点儿冷，多穿点衣服。', 'Jīntiān yǒudiǎnr lěng, duō chuān diǎn yīfu.', 'Hôm nay hơi lạnh, mặc thêm áo nhé.'),
        v('热', 'rè', 'nóng', 'Tính từ', '夏天很热。', 'Xiàtiān hěn rè.', 'Mùa hè rất nóng.'),
        v('下雨', 'xiàyǔ', 'trời mưa', 'Động từ', '外面下雨了，别忘了带伞。', 'Wàimiàn xiàyǔ le, bié wàng le dài sǎn.', 'Ngoài trời mưa rồi, đừng quên mang ô.'),
        v('坐', 'zuò', 'ngồi / đi (bằng phương tiện)', 'Động từ', '我坐飞机去北京。', 'Wǒ zuò fēijī qù Běijīng.', 'Tôi đi Bắc Kinh bằng máy bay.'),
        v('出租车', 'chūzūchē', 'xe taxi', 'Danh từ', '我们坐出租车去吧。', 'Wǒmen zuò chūzūchē qù ba.', 'Chúng ta đi taxi nhé.'),
        v('火车站', 'huǒchēzhàn', 'ga tàu hỏa', 'Danh từ', '火车站离这儿不远。', 'Huǒchēzhàn lí zhèr bù yuǎn.', 'Ga tàu cách đây không xa.')
      ],
      grammar: [
        g('...怎么样？', '... zěnmeyàng?', '... như thế nào?', 'Dùng để hỏi tính chất, tình trạng của thời tiết, sự việc.', [
          { zh: '明天北京的天气怎么样？', py: 'Míngtiān Běijīng de tiānqì zěnmeyàng?', vi: 'Thời tiết Bắc Kinh ngày mai thế nào?' }
        ]),
        g('坐 + 交通工具 + 去 + 地方', 'zuò + phương tiện + qù + địa điểm', 'Đi đâu bằng phương tiện gì', 'Phương tiện giao thông đứng sau 坐 và trước 去.', [
          { zh: '我坐出租车去火车站。', py: 'Wǒ zuò chūzūchē qù huǒchēzhàn.', vi: 'Tôi đi taxi đến ga tàu hỏa.' }
        ])
      ],
      dialogue: [
        d('Hải Nam', 'Đồng nghiệp', '今天天气怎么样？', 'Jīntiān tiānqì zěnmeyàng?', 'Thời tiết hôm nay thế nào?'),
        d('Bảo Ngọc', 'Đồng nghiệp', '今天有点儿冷，而且下雨了。', 'Jīntiān yǒudiǎnr lěng, érqiě xiàyǔ le.', 'Hôm nay hơi lạnh, lại còn mưa rồi.'),
        d('Hải Nam', 'Đồng nghiệp', '那你怎么去火车站？', 'Nà nǐ zěnme qù huǒchēzhàn?', 'Vậy bạn đến ga tàu thế nào?'),
        d('Bảo Ngọc', 'Đồng nghiệp', '下雨了，我坐出租车去。', 'Xiàyǔ le, wǒ zuò chūzūchē qù.', 'Trời mưa rồi, tôi bắt taxi đi.'),
        d('Hải Nam', 'Đồng nghiệp', '好的，路上小心！', 'Hǎo de, lùshang xiǎoxīn!', 'Được rồi, đi đường cẩn thận nhé!')
      ],
      reflexPrompts: [
        r('hsk1-06-r1', 'Hỏi thời tiết hôm nay như thế nào?', '明天我去上海。', 'Míngtiān wǒ qù Shànghǎi.', '今天天气怎么样', 'Jīntiān tiānqì zěnmeyàng', ['天气', '怎么样'], [
          opt('今天天气怎么样？', 'Jīntiān tiānqì zěnmeyàng?', 'Thời tiết hôm nay thế nào?'),
          opt('今天星期几？', 'Jīntiān xīngqī jǐ?', 'Hôm nay thứ mấy?'),
          opt('你坐什么车？', 'Nǐ zuò shénme chē?', 'Bạn đi xe gì?')
        ], 0, 'Dùng 天气 + 怎么样.'),
        r('hsk1-06-r2', 'Nói: Tôi đi taxi đến ga tàu.', '你怎么去火车站？', 'Nǐ zěnme qù huǒchēzhàn?', '我坐出租车去火车站', 'Wǒ zuò chūzūchē qù huǒchēzhàn', ['坐', '出租车', '火车站'], [
          opt('我坐火车去出租车。', 'Wǒ zuò huǒchē qù chūzūchē.', '(Ngược nghĩa)'),
          opt('我坐出租车去火车站。', 'Wǒ zuò chūzūchē qù huǒchēzhàn.', 'Tôi đi taxi đến ga tàu.'),
          opt('火车站很冷。', 'Huǒchēzhàn hěn lěng.', 'Ga tàu rất lạnh.')
        ], 1, 'Cấu trúc: 坐出租车 + 去火车站.'),
        r('hsk1-06-r3', 'Báo tin ngoài trời mưa rồi, hơi lạnh.', '外面冷吗？', 'Wàimiàn lěng ma?', '下雨了有点冷', 'Xiàyǔ le yǒudiǎnr lěng', ['下雨', '冷'], [
          opt('很热，我想喝茶。', 'Hěn rè, wǒ xiǎng hē chá.', 'Rất nóng, tôi muốn uống trà.'),
          opt('不下雨，我去买东西。', 'Bú xiàyǔ, wǒ qù mǎi dōngxi.', 'Không mưa, tôi đi mua đồ.'),
          opt('下雨了，有点儿冷。', 'Xiàyǔ le, yǒudiǎnr lěng.', 'Trời mưa rồi, hơi lạnh.')
        ], 2, 'Ghép 下雨了 + 冷.')
      ]
    },

    /* ==================== HSK 2 (6 FULL OFFLINE LESSONS) ==================== */
    {
      id: 'hsk2-01', level: 2, order: 1, durationMinutes: 12,
      title: 'Kế hoạch du lịch & Kỳ nghỉ', titleZh: '九月去北京旅游最好', titlePy: 'Jiǔyuè qù Běijīng lǚyóu zuì hǎo',
      topic: 'Du lịch & Thời điểm', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Đề xuất thời điểm thích hợp để du lịch và lý do bằng 要/最.',
        suggestedKeywords: ['旅游', '觉得', '最', '为什么', '因为', '准备', '天气'],
        targetGrammar: ['为什么...？因为...', '觉得 + câu nhận định'],
        sampleScenarioVi: 'Rủ bạn lên kế hoạch đi du lịch Bắc Kinh vào mùa thu.'
      },
      vocab: [
        v('旅游', 'lǚyóu', 'du lịch', 'Động từ', '我喜欢和朋友一起去旅游。', 'Wǒ xǐhuan hé péngyou yìqǐ qù lǚyóu.', 'Tôi thích đi du lịch cùng bạn bè.'),
        v('觉得', 'juéde', 'cảm thấy, cho rằng', 'Động từ', '我觉得九月去最合适。', 'Wǒ juéde jiǔyuè qù zuì héshì.', 'Tôi thấy đi vào tháng 9 hợp nhất.'),
        v('最', 'zuì', 'nhất', 'Phó từ', '秋天这里的风景最美。', 'Qiūtiān zhèlǐ de fēngjǐng zuì měi.', 'Mùa thu phong cảnh ở đây đẹp nhất.'),
        v('为什么', 'wèishénme', 'tại sao', 'Đại từ hỏi', '你为什么想去上海？', 'Nǐ wèishénme xiǎng qù Shànghǎi?', 'Tại sao bạn muốn đi Thượng Hải?'),
        v('因为', 'yīnwèi', 'bởi vì', 'Liên từ', '因为那时候不冷也不热。', 'Yīnwèi nà shíhou bù lěng yě bú rè.', 'Bởi vì lúc đó không lạnh cũng không nóng.'),
        v('准备', 'zhǔnbèi', 'chuẩn bị', 'Động từ', '我已经准备好行李了。', 'Wǒ yǐjīng zhǔnbèi hǎo xíngli le.', 'Tôi đã chuẩn bị xong hành lý rồi.'),
        v('运动', 'yùndòng', 'vận động, thể thao', 'Động từ/Danh từ', '爬山也是一种很好的运动。', 'Páshān yě shì yì zhǒng hěn hǎo de yùndòng.', 'Leo núi cũng là một môn thể thao rất tốt.')
      ],
      grammar: [
        g('为什么...？因为...', 'Wèishénme ...? Yīnwèi ...', 'Tại sao...? Bởi vì...', 'Cặp câu hỏi - đáp nguyên nhân chuẩn HSK 2.', [
          { zh: '你为什么九月去？因为九月天气不冷也不热。', py: 'Nǐ wèishénme jiǔyuè qù? Yīnwèi jiǔyuè tiānqì bù lěng yě bú rè.', vi: 'Tại sao bạn đi tháng 9? Vì thời tiết tháng 9 không lạnh không nóng.' }
        ]),
        g('最 + 形容词 / 心理动词', 'Zuì + xíngróngcí', 'Nhất (so sánh tuyệt đối)', 'Đặt 最 ngay trước tính từ hoặc động từ tâm lý (喜欢, 讨厌).', [
          { zh: '我最喜欢秋天去旅游。', py: 'Wǒ zuì xǐhuan qiūtiān qù lǚyóu.', vi: 'Tôi thích nhất đi du lịch vào mùa thu.' }
        ])
      ],
      dialogue: [
        d('Khánh Linh', 'Bạn đồng hành', '你今年打算什么时候去北京旅游？', 'Nǐ jīnnián dǎsuàn shénme shíhou qù Běijīng lǚyóu?', 'Năm nay bạn định khi nào đi du lịch Bắc Kinh?'),
        d('Tuấn Kiệt', 'Bạn đồng hành', '我觉得九月去北京旅游最好。', 'Wǒ juéde jiǔyuè qù Běijīng lǚyóu zuì hǎo.', 'Tôi thấy tháng 9 đi du lịch Bắc Kinh là tốt nhất.'),
        d('Khánh Linh', 'Bạn đồng hành', '为什么？九月人不多吗？', 'Wèishénme? Jiǔyuè rén bù duō ma?', 'Tại sao? Tháng 9 không đông người à?'),
        d('Tuấn Kiệt', 'Bạn đồng hành', '因为九月天气不冷也不热，爬山很舒服。', 'Yīnwèi jiǔyuè tiānqì bù lěng yě bú rè, páshān hěn shūfu.', 'Bởi vì tháng 9 thời tiết không lạnh không nóng, leo núi rất dễ chịu.'),
        d('Khánh Linh', 'Bạn đồng hành', '太好了，我也开始准备机票吧！', 'Tài hǎo le, wǒ yě kāishǐ zhǔnbèi jīpiào ba!', 'Tuyệt quá, tôi cũng bắt đầu chuẩn bị vé máy bay đây!')
      ],
      reflexPrompts: [
        r('hsk2-01-r1', 'Giải thích lý do: Bởi vì tháng 9 thời tiết rất dễ chịu.', '你为什么九月去北京？', 'Nǐ wèishénme jiǔyuè qù Běijīng?', '因为九月天气很好', 'Yīnwèi jiǔyuè tiānqì hěn hǎo', ['因为', '天气'], [
          opt('因为九月天气很好。', 'Yīnwèi jiǔyuè tiānqì hěn hǎo.', 'Bởi vì tháng 9 thời tiết rất đẹp.'),
          opt('为什么九月冷？', 'Wèishénme jiǔyuè lěng?', 'Tại sao tháng 9 lạnh?'),
          opt('我准备去公司。', 'Wǒ zhǔnbèi qù gōngsī.', 'Tôi chuẩn bị đi công ty.')
        ], 0, 'Mở đầu bằng 因为 (yīnwèi).'),
        r('hsk2-01-r2', 'Nói bạn thích nhất đi du lịch vào mùa thu.', '你最喜欢什么时候旅游？', 'Nǐ zuì xǐhuan shénme shíhou lǚyóu?', '我最喜欢秋天去旅游', 'Wǒ zuì xǐhuan qiūtiān qù lǚyóu', ['最', '喜欢', '旅游'], [
          opt('我旅游最喜欢。', 'Wǒ lǚyóu zuì xǐhuan.', '(Sai trật tự)'),
          opt('我最喜欢秋天去旅游。', 'Wǒ zuì xǐhuan qiūtiān qù lǚyóu.', 'Tôi thích nhất đi du lịch vào mùa thu.'),
          opt('我觉得明天很热。', 'Wǒ juéde míngtiān hěn rè.', 'Tôi thấy ngày mai rất nóng.')
        ], 1, 'Đặt 最 trước 喜欢.'),
        r('hsk2-01-r3', 'Hỏi bạn đã chuẩn bị xong chưa.', '我们明天出发。', 'Wǒmen míngtiān chūfā.', '你准备好了吗', 'Nǐ zhǔnbèi hǎo le ma', ['准备', '好了'], [
          opt('你为什么吃饭？', 'Nǐ wèishénme chīfàn?', 'Tại sao bạn ăn cơm?'),
          opt('我买了两件衣服。', 'Wǒ mǎi le liǎng jiàn yīfu.', 'Tôi mua 2 chiếc áo.'),
          opt('你准备好了吗？', 'Nǐ zhǔnbèi hǎo le ma?', 'Bạn đã chuẩn bị xong chưa?')
        ], 2, 'Dùng bổ ngữ kết quả 准备好.')
      ]
    },
    {
      id: 'hsk2-02', level: 2, order: 2, durationMinutes: 12,
      title: 'Thói quen sáng sớm & Sức khỏe', titleZh: '我每天六点起床', titlePy: 'Wǒ měitiān liù diǎn qǐchuáng',
      topic: 'Sinh hoạt & Sức khỏe', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Nói về thói quen hằng ngày, tập thể dục và lời khuyên giữ sức khỏe.',
        suggestedKeywords: ['每天', '起床', '跑步', '身体', '生病', '休息', '药'],
        targetGrammar: ['每 + lượng từ + 都...', 'S + 已经 + V + 了'],
        sampleScenarioVi: 'Hỏi thăm bạn bị cảm mệt và nhắc nghỉ ngơi.'
      },
      vocab: [
        v('每天', 'měitiān', 'mỗi ngày', 'Đại từ', '我每天早上都跑步。', 'Wǒ měitiān zǎoshang dōu pǎobù.', 'Sáng nào tôi cũng chạy bộ.'),
        v('起床', 'qǐchuáng', 'ngủ dậy', 'Động từ', '他每天六点半起床。', 'Tā měitiān liù diǎn bàn qǐchuáng.', 'Anh ấy mỗi ngày dậy lúc 6 giờ rưỡi.'),
        v('跑步', 'pǎobù', 'chạy bộ', 'Động từ', '周末去公园跑步吧。', 'Zhōumò qù gōngyuán pǎobù ba.', 'Cuối tuần ra công viên chạy bộ nhé.'),
        v('身体', 'shēntǐ', 'cơ thể, sức khỏe', 'Danh từ', '最近你的身体怎么样？', 'Zuìjìn nǐ de shēntǐ zěnmeyàng?', 'Gần đây sức khỏe bạn thế nào?'),
        v('生病', 'shēngbìng', 'bị ốm', 'Động từ', '他生病了，今天不能来上班。', 'Tā shēngbìng le, jīntiān bù néng lái shàngbān.', 'Anh ấy bị ốm rồi, hôm nay không đi làm được.'),
        v('休息', 'xiūxi', 'nghỉ ngơi', 'Động từ', '你太累了，快休息一下吧。', 'Nǐ tài lèi le, kuài xiūxi yíxià ba.', 'Bạn mệt quá rồi, mau nghỉ ngơi chút đi.'),
        v('药', 'yào', 'thuốc', 'Danh từ', '记得按时吃药，多喝热水。', 'Jìde ànshí chī yào, duō hē rè shuǐ.', 'Nhớ uống thuốc đúng giờ, uống nhiều nước ấm.')
      ],
      grammar: [
        g('每 + 量词 + 都...', 'Měi ... dōu ...', 'Mỗi... đều...', 'Khi dùng 每 (mỗi), phía sau thường đi kèm phó từ 都 (đều) để nhấn mạnh.', [
          { zh: '我每天早上都喝一杯温水。', py: 'Wǒ měitiān zǎoshang dōu hē yì bēi wēnshuǐ.', vi: 'Mỗi sáng tôi đều uống một ly nước ấm.' }
        ]),
        g('已经...了', 'Yǐjīng ... le', 'Đã ... rồi', 'Diễn tả hành động đã hoàn thành hoặc trạng thái đã xuất hiện.', [
          { zh: '我已经吃药了，现在好多了。', py: 'Wǒ yǐjīng chī yào le, xiànzài hǎo duō le.', vi: 'Tôi đã uống thuốc rồi, giờ đỡ nhiều rồi.' }
        ])
      ],
      dialogue: [
        d('Minh Anh', 'Đồng nghiệp', '你每天几点起床？脸色看起来有点累。', 'Nǐ měitiān jǐ diǎn qǐchuáng? Liǎnsè kàn qǐlái yǒudiǎn lèi.', 'Mỗi ngày bạn dậy lúc mấy giờ? Sắc mặt trông hơi mệt đấy.'),
        d('Văn Hùng', 'Đồng nghiệp', '我每天六点起床跑步，但是昨天淋雨生病了。', 'Wǒ měitiān liù diǎn qǐchuáng pǎobù, dànshì zuótiān línyǔ shēngbìng le.', 'Tôi mỗi ngày dậy 6 giờ chạy bộ, nhưng hôm qua dính mưa nên bị ốm rồi.'),
        d('Minh Anh', 'Đồng nghiệp', '你去医院看病了吗？吃药没有？', 'Nǐ qù yīyuàn kànbìng le ma? Chī yào méiyǒu?', 'Bạn đã đi bệnh viện khám chưa? Uống thuốc chưa?'),
        d('Văn Hùng', 'Đồng nghiệp', '我已经吃药了，谢谢关心。', 'Wǒ yǐjīng chī yào le, xièxie guānxīn.', 'Tôi uống thuốc rồi, cảm ơn bạn quan tâm.'),
        d('Minh Anh', 'Đồng nghiệp', '今天早点回家休息吧，身体最重要！', 'Jīntiān zǎodiǎn huí jiā xiūxi ba, shēntǐ zuì zhòngyào!', 'Hôm nay về nhà nghỉ ngơi sớm đi, sức khỏe là quan trọng nhất!')
      ],
      reflexPrompts: [
        r('hsk2-02-r1', 'Nói: Sáng nào tôi cũng chạy bộ.', '你每天早上做什么运动？', 'Nǐ měitiān zǎoshang zuò shénme yùndòng?', '我每天早上都跑步', 'Wǒ měitiān zǎoshang dōu pǎobù', ['每天', '都', '跑步'], [
          opt('我每天早上都跑步。', 'Wǒ měitiān zǎoshang dōu pǎobù.', 'Sáng nào tôi cũng chạy bộ.'),
          opt('我明天吃药。', 'Wǒ míngtiān chī yào.', 'Ngày mai tôi uống thuốc.'),
          opt('我已经起床了。', 'Wǒ yǐjīng qǐchuáng le.', 'Tôi dậy rồi.')
        ], 0, 'Nhớ cặp 每天...都...'),
        r('hsk2-02-r2', 'Trả lời bạn đã uống thuốc rồi.', '你吃药了吗？', 'Nǐ chī yào le ma?', '我已经吃药了', 'Wǒ yǐjīng chī yào le', ['已经', '吃药', '了'], [
          opt('我不想生病。', 'Wǒ bù xiǎng shēngbìng.', 'Tôi không muốn bị ốm.'),
          opt('我已经吃药了。', 'Wǒ yǐjīng chī yào le.', 'Tôi đã uống thuốc rồi.'),
          opt('他每天六点起床。', 'Tā měitiān liù diǎn qǐchuáng.', 'Anh ấy mỗi ngày dậy lúc 6 giờ.')
        ], 1, 'Dùng 已经 + 吃药 + 了.'),
        r('hsk2-02-r3', 'Khuyên bạn nên nghỉ ngơi nhiều hơn.', '今天我头很疼。', 'Jīntiān wǒ tóu hěn téng.', '你多休息吧', 'Nǐ duō xiūxi ba', ['休息'], [
          opt('你去跑步吧。', 'Nǐ qù pǎobù ba.', 'Bạn đi chạy bộ đi.'),
          opt('现在九点了。', 'Xiànzài jiǔ diǎn le.', 'Bây giờ 9 giờ rồi.'),
          opt('你多休息一下吧。', 'Nǐ duō xiūxi yíxià ba.', 'Bạn nghỉ ngơi nhiều chút nhé.')
        ], 2, 'Dùng động từ 休息 (xiūxi).')
      ]
    },
    {
      id: 'hsk2-03', level: 2, order: 3, durationMinutes: 12,
      title: 'Hỏi đường & Chỉ dẫn vị trí', titleZh: '离这儿远不远', titlePy: 'Lí zhèr yuǎn bu yuǎn',
      topic: 'Giao thông & Phương hướng', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Hỏi khoảng cách với 离, chỉ đường rẽ trái/phải và đi bộ mấy phút.',
        suggestedKeywords: ['离', '远', '近', '往', '左', '右', '旁边'],
        targetGrammar: ['A 离 B 很近/不远', '往 + hướng + 走'],
        sampleScenarioVi: 'Hỏi đường ra ga tàu điện ngầm gần công ty.'
      },
      vocab: [
        v('离', 'lí', 'cách (khoảng cách)', 'Giới từ', '公司离我家很近。', 'Gōngsī lí wǒ jiā hěn jìn.', 'Công ty cách nhà tôi rất gần.'),
        v('远', 'yuǎn', 'xa', 'Tính từ', '地铁站离这儿远吗？', 'Dìtiězhàn lí zhèr yuǎn ma?', 'Ga tàu điện ngầm cách đây có xa không?'),
        v('近', 'jìn', 'gần', 'Tính từ', '走五分钟就到了，很近。', 'Zǒu wǔ fēnzhōng jiù dào le, hěn jìn.', 'Đi bộ 5 phút là tới, rất gần.'),
        v('往', 'wǎng', 'về phía, hướng về', 'Giới từ', '一直往前走，然后往右拐。', 'Yìzhí wǎng qián zǒu, ránhòu wǎng yòu guǎi.', 'Đi thẳng về phía trước, rồi rẽ phải.'),
        v('左边', 'zuǒbian', 'bên trái', 'Phương vị từ', '银行在超市的左边。', 'Yínháng zài chāoshì de zuǒbian.', 'Ngân hàng ở bên trái siêu thị.'),
        v('右边', 'yòubian', 'bên phải', 'Phương vị từ', '医院就在路右边。', 'Yīyuàn jiù zài lù yòubian.', 'Bệnh viện ở ngay bên phải đường.'),
        v('旁边', 'pángbiān', 'bên cạnh', 'Phương vị từ', '咖啡店在学校旁边。', 'Kāfēidiàn zài xuéxiào pángbiān.', 'Quán cà phê ở cạnh trường học.')
      ],
      grammar: [
        g('A 离 B + 远 / 近', 'A lí B yuǎn / jìn', 'A cách B xa hay gần', 'Dùng giới từ 离 (lí) nối hai địa điểm, không dùng 距离 ở trình độ sơ cấp.', [
          { zh: '我家离地铁站只有五分钟路程。', py: 'Wǒ jiā lí dìtiězhàn zhǐyǒu wǔ fēnzhōng lùchéng.', vi: 'Nhà tôi cách ga tàu điện ngầm chỉ 5 phút đi bộ.' }
        ]),
        g('往 + 方向 + 走 / 拐', 'Wǎng + hướng + zǒu / guǎi', 'Đi / rẽ về hướng...', 'Hướng gồm: 前 (trước), 左 (trái), 右 (phải).', [
          { zh: '往前走两百米，往左拐就到了。', py: 'Wǎng qián zǒu liǎngbǎi mǐ, wǎng zuǒ guǎi jiù dào le.', vi: 'Đi thẳng 200m, rẽ trái là tới.' }
        ])
      ],
      dialogue: [
        d('Du khách', 'Người hỏi đường', '请问，地铁站离这儿远不远？', 'Qǐngwèn, dìtiězhàn lí zhèr yuǎn bu yuǎn?', 'Xin hỏi, ga tàu điện ngầm cách đây có xa không?'),
        d('Người dân', 'Người chỉ đường', '不远，很近！走路大概五分钟。', 'Bù yuǎn, hěn jìn! Zǒulù dàgài wǔ fēnzhōng.', 'Không xa đâu, rất gần! Đi bộ khoảng 5 phút.'),
        d('Du khách', 'Người hỏi đường', '请问怎么走呢？', 'Qǐngwèn zěnme zǒu ne?', 'Xin hỏi đi như thế nào ạ?'),
        d('Người dân', 'Người chỉ đường', '您一直往前走，到路口往右拐。', 'Nín yìzhí wǎng qián zǒu, dào lùkǒu wǎng yòu guǎi.', 'Bạn cứ đi thẳng về phía trước, đến ngã tư rẽ phải.'),
        d('Du khách', 'Người hỏi đường', '银行旁边就是吗？太谢谢您了！', 'Yínháng pángbiān jiù shì ma? Tài xièxie nín le!', 'Ngay cạnh ngân hàng phải không ạ? Cảm ơn bác nhiều!')
      ],
      reflexPrompts: [
        r('hsk2-03-r1', 'Hỏi xem trường học cách đây có xa không.', '你想去学校吗？', 'Nǐ xiǎng qù xuéxiào ma?', '学校离这儿远吗', 'Xuéxiào lí zhèr yuǎn ma', ['学校', '离', '远'], [
          opt('学校离这儿远吗？', 'Xuéxiào lí zhèr yuǎn ma?', 'Trường học cách đây có xa không?'),
          opt('学校在医院里。', 'Xuéxiào zài yīyuàn lǐ.', 'Trường học ở trong bệnh viện.'),
          opt('我去学校跑步。', 'Wǒ qù xuéxiào pǎobù.', 'Tôi đến trường chạy bộ.')
        ], 0, 'Dùng A 离 B 远吗?'),
        r('hsk2-03-r2', 'Chỉ đường: Đi thẳng về phía trước, rồi rẽ trái.', '请问超市怎么走？', 'Qǐngwèn chāoshì zěnme zǒu?', '往前走往左拐', 'Wǎng qián zǒu wǎng zuǒ guǎi', ['往', '前', '左'], [
          opt('超市在家里。', 'Chāoshì zài jiā lǐ.', 'Siêu thị ở trong nhà.'),
          opt('一直往前走，然后往左拐。', 'Yìzhí wǎng qián zǒu, ránhòu wǎng zuǒ guǎi.', 'Cứ đi thẳng, sau đó rẽ trái.'),
          opt('离这儿很近。', 'Lí zhèr hěn jìn.', 'Cách đây rất gần.')
        ], 1, 'Dùng 往前走 + 往左拐.'),
        r('hsk2-03-r3', 'Nói: Quán trà ở bên cạnh ngân hàng.', '茶馆在哪里？', 'Cháguǎn zài nǎlǐ?', '茶馆在银行旁边', 'Cháguǎn zài yínháng pángbiān', ['银行', '旁边'], [
          opt('银行在茶馆。', 'Yínháng zài cháguǎn.', '(Sai nghĩa)'),
          opt('我坐出租车去银行。', 'Wǒ zuò chūzūchē qù yínháng.', 'Tôi đi taxi tới ngân hàng.'),
          opt('茶馆在银行旁边。', 'Cháguǎn zài yínháng pángbiān.', 'Quán trà ở bên cạnh ngân hàng.')
        ], 2, 'Cấu trúc: A 在 B 旁边.')
      ]
    },
    {
      id: 'hsk2-04', level: 2, order: 4, durationMinutes: 12,
      title: 'So sánh & Lựa chọn công việc', titleZh: '他比我高一点儿', titlePy: 'Tā bǐ wǒ gāo yìdiǎnr',
      topic: 'So sánh & Đánh giá', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Sử dụng thành thạo câu so sánh với 比 và diễn đạt mức độ chênh lệch.',
        suggestedKeywords: ['比', '便宜', '快', '慢', '一样', '但是', '虽然'],
        targetGrammar: ['A 比 B + Tính từ (+ 一点儿 / 得多)', '虽然...但是...'],
        sampleScenarioVi: 'So sánh hai phương án đi làm hoặc hai chiếc điện thoại.'
      },
      vocab: [
        v('比', 'bǐ', 'so với', 'Giới từ', '今天比昨天暖和多了。', 'Jīntiān bǐ zuótiān nuǎnhuo duō le.', 'Hôm nay ấm hơn hôm qua nhiều.'),
        v('便宜', 'piányi', 'rẻ', 'Tính từ', '坐地铁比打车便宜。', 'Zuò dìtiě bǐ dǎchē piányi.', 'Đi tàu điện ngầm rẻ hơn bắt taxi.'),
        v('快', 'kuài', 'nhanh', 'Tính từ', '坐高铁去比坐汽车快得多。', 'Zuò gāotiě qù bǐ zuò qìchē kuài de duō.', 'Đi tàu cao tốc nhanh hơn đi ô tô nhiều.'),
        v('慢', 'màn', 'chậm', 'Tính từ', '请您说慢一点儿。', 'Qǐng nín shuō màn yìdiǎnr.', 'Xin ngài nói chậm một chút.'),
        v('一样', 'yíyàng', 'giống nhau', 'Tính từ', '这两个手机的价格一样。', 'Zhè liǎng ge shǒujī de jiàgé yíyàng.', 'Giá hai chiếc điện thoại này giống nhau.'),
        v('虽然', 'suīrán', 'mặc dù', 'Liên từ', '虽然有点远，但是环境很好。', 'Suīrán yǒudiǎn yuǎn, dànshì huánjìng hěn hǎo.', 'Tuy hơi xa nhưng môi trường rất tốt.'),
        v('但是', 'dànshì', 'nhưng', 'Liên từ', '这件好看，但是太贵了。', 'Zhè jiàn hǎokàn, dànshì tài guì le.', 'Chiếc này đẹp nhưng đắt quá.')
      ],
      grammar: [
        g('A 比 B + 形容词 + 一点儿 / 得多', 'A bǐ B + adj + yìdiǎnr / de duō', 'A hơn B một chút / nhiều', 'Không dùng 很 trước tính từ trong câu có 比.', [
          { zh: '坐地铁比坐公交车快一点儿。', py: 'Zuò dìtiě bǐ zuò gōngjiāochē kuài yìdiǎnr.', vi: 'Đi tàu điện ngầm nhanh hơn xe buýt một chút.' }
        ]),
        g('虽然...，但是...', 'Suīrán ..., dànshì ...', 'Tuy... nhưng...', 'Trong tiếng Trung bắt buộc có 但是 đi kèm 虽然 để nối vế đối lập.', [
          { zh: '坐出租车虽然贵一点儿，但是很方便。', py: 'Zuò chūzūchē suīrán guì yìdiǎnr, dànshì hěn fāngbiàn.', vi: 'Đi taxi tuy hơi đắt một chút nhưng rất tiện.' }
        ])
      ],
      dialogue: [
        d('Hải Yến', 'Đồng nghiệp', '你觉得坐地铁上班好，还是骑车好？', 'Nǐ juéde zuò dìtiě shàngbān hǎo, háishi qíchē hǎo?', 'Bạn thấy đi làm bằng tàu điện ngầm tốt hay đạp xe tốt?'),
        d('Đức Anh', 'Đồng nghiệp', '坐地铁比骑车快得多，而且不怕下雨。', 'Zuò dìtiě bǐ qíchē kuài de duō, érqiě bú pà xiàyǔ.', 'Đi tàu điện ngầm nhanh hơn đạp xe nhiều, lại không sợ mưa.'),
        d('Hải Yến', 'Đồng nghiệp', '但是地铁早高峰人很多吧？', 'Dànshì dìtiě zǎogāofēng rén hěn duō ba?', 'Nhưng giờ cao điểm sáng tàu điện đông người lắm nhỉ?'),
        d('Đức Anh', 'Đồng nghiệp', '虽然人多，但是时间很准，比开车省心。', 'Suīrán rén duō, dànshì shíjiān hěn zhǔn, bǐ kāichē shěngxīn.', 'Tuy đông người nhưng giờ rất chuẩn, đỡ đau đầu hơn lái xe.'),
        d('Hải Yến', 'Đồng nghiệp', '我也觉得这样更方便！', 'Wǒ yě juéde zhèyàng gèng fāngbiàn!', 'Tôi cũng thấy như vậy tiện hơn!')
      ],
      reflexPrompts: [
        r('hsk2-04-r1', 'So sánh: Chiếc áo này rẻ hơn chiếc kia.', '这两件衣服哪件便宜？', 'Zhè liǎng jiàn yīfu nǎ jiàn piányi?', '这件比那件便宜', 'Zhè jiàn bǐ nà jiàn piányi', ['比', '便宜'], [
          opt('这件比那件便宜。', 'Zhè jiàn bǐ nà jiàn piányi.', 'Chiếc này rẻ hơn chiếc kia.'),
          opt('这件很比那件便宜。', 'Zhè jiàn hěn bǐ nà jiàn piányi.', '(Sai: không dùng 很)'),
          opt('两件都一样贵。', 'Liǎng jiàn dōu yíyàng guì.', 'Cả hai chiếc đắt như nhau.')
        ], 0, 'Nhớ cấu trúc A 比 B + 便宜.'),
        r('hsk2-04-r2', 'Dùng 虽然...但是: Tuy hôm nay hơi lạnh nhưng rất vui.', '今天去玩儿怎么样？', 'Jīntiān qù wánr zěnmeyàng?', '虽然有点冷但是很开心', 'Suīrán yǒudiǎnr lěng dànshì hěn kāixīn', ['虽然', '但是'], [
          opt('因为冷所以开心。', 'Yīnwèi lěng suǒyǐ kāixīn.', 'Vì lạnh nên vui.'),
          opt('虽然今天有点冷，但是我很开心。', 'Suīrán jīntiān yǒudiǎnr lěng, dànshì wǒ hěn kāixīn.', 'Tuy hôm nay hơi lạnh nhưng tôi rất vui.'),
          opt('今天比昨天冷得多。', 'Jīntiān bǐ zuótiān lěng de duō.', 'Hôm nay lạnh hơn hôm qua nhiều.')
        ], 1, 'Dùng cặp từ nối 虽然...但是...'),
        r('hsk2-04-r3', 'Nhờ đối phương nói chậm lại một chút.', '你听懂了吗？', 'Nǐ tīng dǒng le ma?', '请说慢一点儿', 'Qǐng shuō màn yìdiǎnr', ['慢', '一点'], [
          opt('请说快一点儿。', 'Qǐng shuō kuài yìdiǎnr.', 'Xin nói nhanh hơn chút.'),
          opt('我一样不懂。', 'Wǒ yíyàng bù dǒng.', 'Tôi cũng không hiểu.'),
          opt('请您说慢一点儿。', 'Qǐng nín shuō màn yìdiǎnr.', 'Xin ngài nói chậm một chút.')
        ], 2, 'Dùng 说慢一点儿.')
      ]
    },
    {
      id: 'hsk2-05', level: 2, order: 5, durationMinutes: 12,
      title: 'Kinh nghiệm & Hoạt động đã làm', titleZh: '我看过那个电影', titlePy: 'Wǒ kànguo nàge diànyǐng',
      topic: 'Trải nghiệm cá nhân', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Kể trải nghiệm đã từng làm (过) và khoảng thời gian kéo dài của hành động.',
        suggestedKeywords: ['过', '电影', '次', '小时', '帮', '给', '快乐'],
        targetGrammar: ['Động từ + 过 (đã từng)', 'Động từ + 一下 (làm thử chút)'],
        sampleScenarioVi: 'Rủ bạn cuối tuần đi xem phim hoặc chia sẻ sách đã đọc.'
      },
      vocab: [
        v('过', 'guo', 'đã từng (trợ từ)', 'Trợ từ', '我去过北京两次。', 'Wǒ qùguo Běijīng liǎng cì.', 'Tôi từng đi Bắc Kinh hai lần.'),
        v('电影', 'diànyǐng', 'phim điện ảnh', 'Danh từ', '这部电影非常有意思。', 'Zhè bù diànyǐng fēicháng yǒu yìsi.', 'Bộ phim này rất thú vị.'),
        v('次', 'cì', 'lần', 'Lượng từ', '这个地方我来过一次。', 'Zhège dìfang wǒ láiguo yí cì.', 'Nơi này tôi từng đến một lần.'),
        v('小时', 'xiǎoshí', 'tiếng đồng hồ', 'Danh từ', '我每天学习汉语两个小时。', 'Wǒ měitiān xuéxí Hànyǔ liǎng ge xiǎoshí.', 'Mỗi ngày tôi học tiếng Trung 2 tiếng.'),
        v('帮助', 'bāngzhù', 'giúp đỡ', 'Động từ/Danh từ', '谢谢你帮助我练习发音。', 'Xièxie nǐ bāngzhù wǒ liànxí fāyīn.', 'Cảm ơn bạn giúp tôi luyện phát âm.'),
        v('介绍', 'jièshào', 'giới thiệu', 'Động từ', '我给你介绍一下我的朋友。', 'Wǒ gěi nǐ jièshào yíxià wǒ de péngyou.', 'Để tôi giới thiệu với bạn người bạn của tôi.'),
        v('意思', 'yìsi', 'ý nghĩa, thú vị', 'Danh từ', '我觉得学中文很有意思。', 'Wǒ juéde xué Zhōngwén hěn yǒu yìsi.', 'Tôi thấy học tiếng Trung rất thú vị.')
      ],
      grammar: [
        g('动词 + 过', 'Dòngcí + guo', 'Đã từng làm gì', 'Nhấn mạnh kinh nghiệm trong quá khứ; phủ định dùng 没 + V + 过.', [
          { zh: '你喝过正宗的北京烤鸭汤吗？我没喝过。', py: 'Nǐ hēguo zhèngzōng de Běijīng kǎoyā tāng ma? Wǒ méi hēguo.', vi: 'Bạn từng uống canh vịt quay Bắc Kinh chính hiệu chưa? Tôi chưa từng.' }
        ]),
        g('给 + 人 + 动词 + 一下', 'Gěi + rén + V + yíxià', 'Làm giúp ai điều gì đó một chút', 'Làm giọng điệu thân thiện, tự nhiên khi đề nghị hoặc giúp đỡ.', [
          { zh: '请你帮我看一下这个句子对不对。', py: 'Qǐng nǐ bāng wǒ kàn yíxià zhège jùzi duì bu duì.', vi: 'Nhờ bạn xem giúp tôi câu này đúng chưa nhé.' }
        ])
      ],
      dialogue: [
        d('Trúc Linh', 'Bạn học', '这部新电影你看过吗？', 'Zhè bù xīn diànyǐng nǐ kànguo ma?', 'Bộ phim mới này bạn xem qua chưa?'),
        d('Hoàng Long', 'Bạn học', '我看过一次，觉得特别有意思！', 'Wǒ kànguo yí cì, juéde tèbié yǒu yìsi!', 'Tôi xem qua một lần rồi, thấy cực kỳ hay!'),
        d('Trúc Linh', 'Bạn học', '它大概多长时间？我想周末去看。', 'Tā dàgài duō cháng shíjiān? Wǒ xiǎng zhōumò qù kàn.', 'Nó khoảng bao lâu? Tôi muốn cuối tuần đi xem.'),
        d('Hoàng Long', 'Bạn học', '大概两个小时。我可以给你介绍一下故事。', 'Dàgài liǎng ge xiǎoshí. Wǒ kěyǐ gěi nǐ jièshào yíxià gùshi.', 'Khoảng 2 tiếng. Tôi có thể giới thiệu sơ nội dung cho bạn.'),
        d('Trúc Linh', 'Bạn học', '先别剧透，等我看完再聊！谢谢你的帮助。', 'Xiān bié jùtòu, děng wǒ kàn wán zài liáo! Xièxie nǐ de bāngzhù.', 'Đừng spoil vội nhé, đợi tôi xem xong rồi bàn tiếp! Cảm ơn bạn.')
      ],
      reflexPrompts: [
        r('hsk2-05-r1', 'Nói bạn đã từng đi Trung Quốc một lần.', '你去过中国吗？', 'Nǐ qùguo Zhōngguó ma?', '我去过中国一次', 'Wǒ qùguo Zhōngguó yí cì', ['去过', '一次'], [
          opt('我去过中国一次。', 'Wǒ qùguo Zhōngguó yí cì.', 'Tôi từng đi Trung Quốc một lần.'),
          opt('我没去中国明天。', 'Wǒ méi qù Zhōngguó míngtiān.', '(Sai ngữ pháp)'),
          opt('中国很大。', 'Zhōngguó hěn dà.', 'Trung Quốc rất rộng.')
        ], 0, 'Dùng V + 过 + tân ngữ + 一次.'),
        r('hsk2-05-r2', 'Trả lời bạn chưa từng xem bộ phim này.', '你看过这部电影吗？', 'Nǐ kànguo zhè bù diànyǐng ma?', '我没看过', 'Wǒ méi kànguo', ['没', '看过'], [
          opt('我不看过。', 'Wǒ bú kànguo.', '(Sai: phải dùng 没)'),
          opt('我没看过这部电影。', 'Wǒ méi kànguo zhè bù diànyǐng.', 'Tôi chưa từng xem bộ phim này.'),
          opt('这部电影两个小时。', 'Zhè bù diànyǐng liǎng ge xiǎoshí.', 'Phim này dài 2 tiếng.')
        ], 1, 'Phủ định của 过 luôn dùng 没 (méi).'),
        r('hsk2-05-r3', 'Nhờ bạn giới thiệu sơ cho mình một chút.', '这是我的新书。', 'Zhè shì wǒ de xīn shū.', '请给我介绍一下', 'Qǐng gěi wǒ jièshào yíxià', ['介绍', '一下'], [
          opt('请给我买一下。', 'Qǐng gěi wǒ mǎi yíxià.', 'Mua giúp tôi chút.'),
          opt('这本书很便宜。', 'Zhè běn shū hěn piányi.', 'Cuốn sách này rất rẻ.'),
          opt('请给我介绍一下吧。', 'Qǐng gěi wǒ jièshào yíxià ba.', 'Hãy giới thiệu qua cho tôi chút nhé.')
        ], 2, 'Dùng 介绍一下.')
      ]
    },
    {
      id: 'hsk2-06', level: 2, order: 6, durationMinutes: 12,
      title: 'Chờ đợi, Đang diễn ra & Nhắc nhở', titleZh: '门开着呢', titlePy: 'Mén kāizhe ne',
      topic: 'Trạng thái tiếp diễn', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Diễn tả trạng thái đang duy trì với 着 và sự việc sắp xảy ra với 要...了.',
        suggestedKeywords: ['着', '正在', '等', '门', '别', '快要', '进'],
        targetGrammar: ['V + 着 (trạng thái tiếp diễn)', '别 + Động từ (Đừng làm gì)'],
        sampleScenarioVi: 'Đến văn phòng gặp sếp hoặc nhắc bạn không cần vội.'
      },
      vocab: [
        v('正在', 'zhèngzài', 'đang', 'Phó từ', '老师正在教室里讲课。', 'Lǎoshī zhèngzài jiàoshì lǐ jiǎngkè.', 'Giáo viên đang giảng bài trong lớp.'),
        v('等', 'děng', 'đợi, chờ', 'Động từ', '请等我五分钟，马上就来。', 'Qǐng děng wǒ wǔ fēnzhōng, mǎshàng jiù lái.', 'Vui lòng đợi tôi 5 phút, tôi ra ngay.'),
        v('门', 'mén', 'cửa', 'Danh từ', '门开着呢，请进吧。', 'Mén kāizhe ne, qǐng jìn ba.', 'Cửa đang mở đấy, mời vào.'),
        v('穿', 'chuān', 'mặc, đi (giày)', 'Động từ', '他今天穿着一件白衬衫。', 'Tā jīntiān chuānzhe yí jiàn bái chènshān.', 'Hôm nay anh ấy mặc một chiếc áo sơ mi trắng.'),
        v('别', 'bié', 'đừng', 'Phó từ', '别着急，时间还早呢。', 'Bié zháojí, shíjiān hái zǎo ne.', 'Đừng vội, thời gian vẫn còn sớm mà.'),
        v('进', 'jìn', 'vào', 'Động từ', '请进，坐下喝杯茶。', 'Qǐng jìn, zuòxia hē bēi chá.', 'Mời vào, ngồi xuống uống tách trà.'),
        v('找', 'zhǎo', 'tìm kiếm', 'Động từ', '请问您找哪位？', 'Qǐngwèn nín zhǎo nǎ wèi?', 'Xin hỏi anh/chị tìm ai ạ?')
      ],
      grammar: [
        g('动词 + 着 (+ 呢)', 'Dòngcí + zhe (ne)', 'Trạng thái đang duy trì', 'Biểu thị kết quả của động tác đang tồn tại (cửa đang mở, đèn đang bật, mặc sẵn áo).', [
          { zh: '桌子上放着一杯热咖啡呢。', py: 'Zhuōzi shàng fàngzhe yì bēi rè kāfēi ne.', vi: 'Trên bàn đang đặt một ly cà phê nóng đấy.' }
        ]),
        g('别 + 动词 / 形容词', 'Bié + V / Adj', 'Đừng...', 'Dùng để khuyên ngăn hoặc nhắc nhở lịch sự.', [
          { zh: '外面下着雨呢，别忘了拿伞。', py: 'Wàimiàn xiàzhe yǔ ne, bié wàng le ná sǎn.', vi: 'Ngoài trời đang mưa đấy, đừng quên cầm ô.' }
        ])
      ],
      dialogue: [
        d('Thư ký', 'Lễ tân', '您好，请问您找哪位？', 'Nínhǎo, qǐngwèn nín zhǎo nǎ wèi?', 'Chào anh, xin hỏi anh tìm ai ạ?'),
        d('Quốc Trung', 'Khách hẹn', '我找王经理，我约了下午两点。', 'Wǒ zhǎo Wáng jīnglǐ, wǒ yuē le xiàwǔ liǎng diǎn.', 'Tôi tìm Giám đốc Vương, tôi đã hẹn 2 giờ chiều.'),
        d('Thư ký', 'Lễ tân', '他正在开会，请您在这儿等一下。', 'Tā zhèngzài kāihuì, qǐng nín zài zhèr děng yíxià.', 'Ông ấy đang họp, mời anh đợi ở đây một lát.'),
        d('Quốc Trung', 'Khách hẹn', '好的，没关系。', 'Hǎo de, méi guānxi.', 'Vâng, không sao đâu.'),
        d('Thư ký', 'Lễ tân', '会议室门开着呢，一会儿他出来就叫您。', 'Huìyìshì mén kāizhe ne, yíhuìr tā chūlái jiù jiào nín.', 'Cửa phòng họp đang mở đấy, lát nữa ông ấy ra sẽ gọi anh.')
      ],
      reflexPrompts: [
        r('hsk2-06-r1', 'Báo với khách: Ông ấy đang họp, vui lòng đợi chút.', '请问张经理在吗？', 'Qǐngwèn Zhāng jīnglǐ zài ma?', '他正在开会请等一下', 'Tā zhèngzài kāihuì qǐng děng yíxià', ['正在', '开会', '等'], [
          opt('他正在开会，请等一下。', 'Tā zhèngzài kāihuì, qǐng děng yíxià.', 'Ông ấy đang họp, vui lòng đợi chút.'),
          opt('他开会过两次。', 'Tā kāihuì guo liǎng cì.', 'Ông ấy họp qua 2 lần.'),
          opt('门没开。', 'Mén méi kāi.', 'Cửa không mở.')
        ], 0, 'Dùng 正在 + 开会.'),
        r('hsk2-06-r2', 'Nói: Cửa đang mở đấy, mời vào!', '我可以进来吗？', 'Wǒ kěyǐ jìnlái ma?', '门开着呢请进', 'Mén kāizhe ne qǐng jìn', ['开着', '进'], [
          opt('别进来！', 'Bié jìnlái!', 'Đừng vào!'),
          opt('门开着呢，请进吧！', 'Mén kāizhe ne, qǐng jìn ba!', 'Cửa đang mở đấy, mời vào!'),
          opt('门离这儿很近。', 'Mén lí zhèr hěn jìn.', 'Cửa cách đây rất gần.')
        ], 1, 'Dùng 着 để chỉ trạng thái mở sẵn.'),
        r('hsk2-06-r3', 'Nhắc bạn đừng vội, hãy đợi một chút.', '我怕迟到了！', 'Wǒ pà chídào le!', '别着急等一下', 'Bié zháojí děng yíxià', ['别', '着急'], [
          opt('你跑快点儿。', 'Nǐ pǎo kuài diǎnr.', 'Bạn chạy nhanh lên.'),
          opt('已经迟到了。', 'Yǐjīng chídào le.', 'Đã trễ rồi.'),
          opt('别着急，再等一下。', 'Bié zháojí, zài děng yíxià.', 'Đừng vội, đợi thêm chút nữa.')
        ], 2, 'Dùng 别着急.')
      ]
    },

    /* ==================== HSK 3 (6 FULL OFFLINE LESSONS) ==================== */
    {
      id: 'hsk3-01', level: 3, order: 1, durationMinutes: 13,
      title: 'Kế hoạch cuối tuần & Thỏa thuận', titleZh: '周末你有什么打算', titlePy: 'Zhōumò nǐ yǒu shénme dǎsuàn',
      topic: 'Dự định & Hẹn hò', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Trao đổi dự định cuối tuần, dùng bổ ngữ kết quả và câu hỏi lựa chọn.',
        suggestedKeywords: ['打算', '周末', '带', '作业', '一直', '游戏', '跟'],
        targetGrammar: ['打算 + V (dự định)', 'V + 好 / 完 (bổ ngữ kết quả)'],
        sampleScenarioVi: 'Bàn kế hoạch đi leo núi hoặc dã ngoại cuối tuần.'
      },
      vocab: [
        v('打算', 'dǎsuàn', 'dự định, kế hoạch', 'Động từ/Danh từ', '这个周末你有什么打算？', 'Zhège zhōumò nǐ yǒu shénme dǎsuàn?', 'Cuối tuần này bạn có dự định gì không?'),
        v('周末', 'zhōumò', 'cuối tuần', 'Danh từ', '周末我想好好休息一下。', 'Zhōumò wǒ xiǎng hǎohāo xiūxi yíxià.', 'Cuối tuần tôi muốn nghỉ ngơi thật tốt.'),
        v('带', 'dài', 'mang theo, dẫn theo', 'Động từ', '出门记得把雨伞带上。', 'Chūmén jìde bǎ yǔsǎn dài shàng.', 'Ra ngoài nhớ mang theo ô nhé.'),
        v('一直', 'yìzhí', 'suốt, luôn, thẳng', 'Phó từ', '他一直认真学习中文。', 'Tā yìzhí rènzhēn xuéxí Zhōngwén.', 'Anh ấy luôn chăm chỉ học tiếng Trung.'),
        v('搬', 'bān', 'chuyển (nhà, đồ)', 'Động từ', '下个月我要搬到新家了。', 'Xià ge yuè wǒ yào bān dào xīn jiā le.', 'Tháng sau tôi sẽ chuyển sang nhà mới.'),
        v('照顾', 'zhàogu', 'chăm sóc', 'Động từ', '妈妈在家照顾奶奶。', 'Māma zài jiā zhàogu nǎinai.', 'Mẹ ở nhà chăm sóc bà nội.'),
        v('放心', 'fàngxīn', 'yên tâm', 'Động từ', '你放心，这件事我早就办好了。', 'Nǐ fàngxīn, zhè jiàn shì wǒ zǎo jiù bàn hǎo le.', 'Bạn yên tâm, việc này tôi làm xong từ sớm rồi.')
      ],
      grammar: [
        g('主语 + 打算 + 动词', 'Zhǔyǔ + dǎsuàn + V', 'Dự định làm gì', 'Dùng cho kế hoạch có cân nhắc trước; cũng có thể làm danh từ (有什么打算).', [
          { zh: '我打算周六把工作做完，周日去爬山。', py: 'Wǒ dǎsuàn zhōuliù bǎ gōngzuò zuò wán, zhōurì qù páshān.', vi: 'Tôi định thứ bảy làm xong hết việc, chủ nhật đi leo núi.' }
        ]),
        g('动词 + 好 / 完', 'Dòngcí + hǎo / wán', 'Làm xong / làm ổn thỏa', 'Bổ ngữ kết quả 完 nhấn mạnh kết thúc; 好 nhấn mạnh trạng thái hoàn thiện, sẵn sàng.', [
          { zh: '我已经把行囊收拾好了。', py: 'Wǒ yǐjīng bǎ xíngnáng shōushi hǎo le.', vi: 'Tôi đã thu dọn hành lý ổn thỏa rồi.' }
        ])
      ],
      dialogue: [
        d('Lan Phương', 'Bạn thân', '周末快到了，你有什么打算？', 'Zhōumò kuài dào le, nǐ yǒu shénme dǎsuàn?', 'Sắp cuối tuần rồi, bạn có dự định gì không?'),
        d('Quang Minh', 'Bạn thân', '我打算把作业写完，然后去西湖骑车。', 'Wǒ dǎsuàn bǎ zuòyè xiě wán, ránhòu qù Xīhú qíchē.', 'Tôi định làm xong bài tập, rồi đi đạp xe quanh Hồ Tây.'),
        d('Lan Phương', 'Bạn thân', '听起来不错！我也一起去，好吗？', 'Tīng qǐlái búcuò! Wǒ yě yìqǐ qù, hǎo ma?', 'Nghe hay đấy! Tôi cũng đi cùng nhé, được không?'),
        d('Quang Minh', 'Bạn thân', '太好了，记得带上水和防晒霜。', 'Tài hǎo le, jìde dài shàng shuǐ hé fángshàishuāng.', 'Tuyệt quá, nhớ mang theo nước và kem chống nắng nhé.'),
        d('Lan Phương', 'Bạn thân', '放心吧，我早就准备好了！', 'Fàngxīn ba, wǒ zǎo jiù zhǔnbèi hǎo le!', 'Yên tâm đi, tôi chuẩn bị xong từ sớm rồi!')
      ],
      reflexPrompts: [
        r('hsk3-01-r1', 'Trả lời: Cuối tuần tôi dự định đi leo núi cùng bạn.', '这个周末你有什么打算？', 'Zhège zhōumò nǐ yǒu shénme dǎsuàn?', '我打算和朋友去爬山', 'Wǒ dǎsuàn hé péngyou qù páshān', ['打算', '爬山'], [
          opt('我打算和朋友一起去爬山。', 'Wǒ dǎsuàn hé péngyou yìqǐ qù páshān.', 'Tôi dự định đi leo núi cùng bạn.'),
          opt('昨天我去了爬山。', 'Zuótiān wǒ qù le páshān.', 'Hôm qua tôi đi leo núi.'),
          opt('周末一直在下雨。', 'Zhōumò yìzhí zài xiàyǔ.', 'Cuối tuần trời mưa suốt.')
        ], 0, 'Dùng 我打算 + hành động.'),
        r('hsk3-01-r2', 'Báo tin bạn đã làm xong hết công việc rồi.', '你的报告写完了吗？', 'Nǐ de bàogào xiě wán le ma?', '我已经写完了', 'Wǒ yǐjīng xiě wán le', ['写完'], [
          opt('我打算写。', 'Wǒ dǎsuàn xiě.', 'Tôi định viết.'),
          opt('我已经写完了，你放心吧。', 'Wǒ yǐjīng xiě wán le, nǐ fàngxīn ba.', 'Tôi viết xong rồi, bạn yên tâm nhé.'),
          opt('我还没带。', 'Wǒ hái méi dài.', 'Tôi vẫn chưa mang.')
        ], 1, 'Dùng bổ ngữ kết quả 写完.'),
        r('hsk3-01-r3', 'Nhắc bạn yên tâm, đồ đạc đều chuẩn bị ổn thỏa rồi.', '东西都收拾好了吗？', 'Dōngxi dōu shōushi hǎo le ma?', '放心准备好了', 'Fàngxīn zhǔnbèi hǎo le', ['放心', '好'], [
          opt('我不知道打算什么。', 'Wǒ bù zhīdào dǎsuàn shénme.', 'Tôi không biết định gì.'),
          opt('我忘记带了。', 'Wǒ wàngjì dài le.', 'Tôi quên mang rồi.'),
          opt('放心吧，都准备好了！', 'Fàngxīn ba, dōu zhǔnbèi hǎo le!', 'Yên tâm đi, đều chuẩn bị xong xuôi rồi!')
        ], 2, 'Ghép 放心吧 + 准备好了.')
      ]
    },
    {
      id: 'hsk3-02', level: 3, order: 2, durationMinutes: 13,
      title: 'Câu chữ 把 (Xử lý sự vật)', titleZh: '请把空调打开', titlePy: 'Qǐng bǎ kōngtiáo dǎkāi',
      topic: 'Ngữ pháp trọng tâm HSK 3', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Làm chủ cấu trúc câu chữ 把 để sai khiến, sắp xếp đồ đạc và giải quyết việc.',
        suggestedKeywords: ['把', '空调', '关', '放', '拿', '解决', '桌子'],
        targetGrammar: ['Chủ ngữ + 把 + Tân ngữ + Động từ + Thành phần khác'],
        sampleScenarioVi: 'Sắp xếp bàn làm việc và bật điều hòa trong phòng họp.'
      },
      vocab: [
        v('把', 'bǎ', 'đem, lấy (trợ từ xử trí)', 'Giới từ', '请把门关上。', 'Qǐng bǎ mén guān shàng.', 'Xin hãy đóng cửa lại.'),
        v('空调', 'kōngtiáo', 'điều hòa', 'Danh từ', '屋里太热了，把空调打开吧。', 'Wūlǐ tài rè le, bǎ kōngtiáo dǎkāi ba.', 'Trong phòng nóng quá, bật điều hòa lên đi.'),
        v('关', 'guān', 'tắt, đóng', 'Động từ', '离开办公室别忘了关灯。', 'Líkāi bàngōngshì bié wàng le guān dēng.', 'Rời văn phòng đừng quên tắt đèn.'),
        v('放', 'fàng', 'đặt, để', 'Động từ', '请把合同放在我桌子上。', 'Qǐng bǎ hétong fàng zài wǒ zhuōzi shàng.', 'Hãy đặt hợp đồng lên bàn của tôi.'),
        v('拿', 'ná', 'cầm, lấy', 'Động từ', '把那份资料拿过来给我。', 'Bǎ nà fèn zīliào ná guòlái gěi wǒ.', 'Lấy tập tài liệu kia sang đây cho tôi.'),
        v('收拾', 'shōushi', 'thu dọn, sắp xếp', 'Động từ', '我把房间收拾干净了。', 'Wǒ bǎ fángjiān shōushi gānjìng le.', 'Tôi dọn phòng sạch sẽ rồi.'),
        v('忘记', 'wàngjì', 'quên', 'Động từ', '我差点把钥匙忘记了。', 'Wǒ chàdiǎn bǎ yàoshi wàngjì le.', 'Tôi suýt nữa quên chìa khóa.')
      ],
      grammar: [
        g('A + 把 + B + 动词 + Kết quả / Vị trí', 'A bǎ B + V + complement', 'Câu chữ 把 cơ bản', 'Tân ngữ B phải xác định (đã biết), và sau động từ BẮT BUỘC có thành phần bổ sung (了, 在..., 好, 干净...).', [
          { zh: '请把你的名字写在这张纸上。', py: 'Qǐng bǎ nǐ de míngzi xiě zài zhè zhāng zhǐ shàng.', vi: 'Xin viết tên bạn lên tờ giấy này.' }
        ]),
        g('Phủ định & Động từ năng nguyện với 把', '别 / 没 / 要 + 把...', 'Đặt trợ từ trước 把', 'Các từ 没, 别, 想, 可以 đều đứng TRƯỚC chữ 把, không đứng sau.', [
          { zh: '别把手机忘在出租车上！', py: 'Bié bǎ shǒujī wàng zài chūzūchē shàng!', vi: 'Đừng bỏ quên điện thoại trên xe taxi nhé!' }
        ])
      ],
      dialogue: [
        d('Trưởng nhóm', 'Quản lý', '小陈，会议室里有点闷，把空调打开吧。', 'Xiǎo Chén, huìyìshì lǐ yǒudiǎn mēn, bǎ kōngtiáo dǎkāi ba.', 'Tiểu Trần à, trong phòng họp hơi ngột ngạt, bật điều hòa lên đi.'),
        d('Tiểu Trần', 'Nhân viên', '好的，我马上去开。合同要放在哪里？', 'Hǎo de, wǒ mǎshàng qù kāi. Hétong yào fàng zài nǎlǐ?', 'Vâng, em mở ngay đây. Hợp đồng đặt ở đâu ạ?'),
        d('Trưởng nhóm', 'Quản lý', '把合同放在中间的桌子上，顺便把门关好。', 'Bǎ hétong fàng zài zhōngjiān de zhuōzi shàng, shùnbiàn bǎ mén guān hǎo.', 'Đặt hợp đồng lên bàn ở giữa, tiện tay đóng kỹ cửa giúp anh.'),
        d('Tiểu Trần', 'Nhân viên', '明白了！我已经把文件都整理好了。', 'Míngbai le! Wǒ yǐjīng bǎ wénjiàn dōu zhěnglǐ hǎo le.', 'Em rõ rồi! Em cũng đã sắp xếp xong hết tài liệu rồi ạ.'),
        d('Trưởng nhóm', 'Quản lý', '很好，下班前别忘了把灯关掉。', 'Hěn hǎo, xiàbān qián bié wàng le bǎ dēng guān diào.', 'Tốt lắm, trước khi tan làm đừng quên tắt hết đèn nhé.')
      ],
      reflexPrompts: [
        r('hsk3-02-r1', 'Dùng câu chữ 把 nói: "Xin hãy đặt sách lên bàn."', '这本书放哪里？', 'Zhè běn shū fàng nǎlǐ?', '请把书放在桌子上', 'Qǐng bǎ shū fàng zài zhuōzi shàng', ['把', '放', '桌子'], [
          opt('请把书放在桌子上。', 'Qǐng bǎ shū fàng zài zhuōzi shàng.', 'Xin hãy đặt sách lên bàn.'),
          opt('请放把书桌子上。', 'Qǐng fàng bǎ shū zhuōzi shàng.', '(Sai vị trí 把)'),
          opt('桌子上有一本书。', 'Zhuōzi shàng yǒu yì běn shū.', 'Trên bàn có một quyển sách.')
        ], 0, 'Cấu trúc: 把 + 书 + 放在桌子上.'),
        r('hsk3-02-r2', 'Nhờ người khác mở điều hòa bằng câu chữ 把.', '屋子里太热了！', 'Wūzi lǐ tài rè le!', '请把空调打开', 'Qǐng bǎ kōngtiáo dǎkāi', ['把', '空调', '打开'], [
          opt('请打开空调把。', 'Qǐng dǎkāi kōngtiáo bǎ.', '(Sai ngữ pháp)'),
          opt('请把空调打开吧。', 'Qǐng bǎ kōngtiáo dǎkāi ba.', 'Hãy mở điều hòa lên đi.'),
          opt('空调坏了。', 'Kōngtiáo huài le.', 'Điều hòa hỏng rồi.')
        ], 1, 'Dùng 把空调打开.'),
        r('hsk3-02-r3', 'Nhắc đồng nghiệp đừng quên tắt đèn.', '我们现在下班了。', 'Wǒmen xiànzài xiàbān le.', '别忘了关灯', 'Bié wàng le guān dēng', ['别', '关'], [
          opt('请把灯打开。', 'Qǐng bǎ dēng dǎkāi.', 'Xin hãy bật đèn.'),
          opt('我把灯买了。', 'Wǒ bǎ dēng mǎi le.', 'Tôi mua đèn rồi.'),
          opt('别忘了把灯关上！', 'Bié wàng le bǎ dēng guān shàng!', 'Đừng quên tắt đèn nhé!')
        ], 2, 'Đặt 别忘了 trước 把灯关上.')
      ]
    },
    {
      id: 'hsk3-03', level: 3, order: 3, durationMinutes: 13,
      title: 'Tìm đồ thất lạc & Bổ ngữ khả năng', titleZh: '我找不到了', titlePy: 'Wǒ zhǎo bu dào le',
      topic: 'Xử lý sự cố thường ngày', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Diễn đạt có thể/không thể đạt kết quả với 得/不 và diễn tả lo lắng/yên tâm.',
        suggestedKeywords: ['找到', '着', '着急', '丢', '清楚', '声音', '刚才'],
        targetGrammar: ['V + 得 / 不 + Kết quả (khả năng)', '刚才 vs 刚'],
        sampleScenarioVi: 'Làm rơi thẻ hoặc chìa khóa và nhờ bạn tìm giúp.'
      },
      vocab: [
        v('着急', 'zháojí', 'lo lắng, sốt ruột', 'Tính từ', '别着急，慢慢找。', 'Bié zháojí, mànmàn zhǎo.', 'Đừng sốt ruột, cứ tìm từ từ.'),
        v('刚才', 'gāngcái', 'vừa nãy', 'Danh từ', '我刚才还看见你的手机呢。', 'Wǒ gāngcái hái kànjiàn nǐ de shǒujī ne.', 'Vừa nãy tôi vẫn còn thấy điện thoại của bạn mà.'),
        v('清楚', 'qīngchu', 'rõ ràng', 'Tính từ', '黑板上的字我看不清楚。', 'Hēibǎn shàng de zì wǒ kàn bu qīngchu.', 'Chữ trên bảng tôi nhìn không rõ.'),
        v('声音', 'shēngyīn', 'âm thanh, giọng nói', 'Danh từ', '请大声点儿，我听不清楚。', 'Qǐng dàshēng diǎnr, wǒ tīng bu qīngchu.', 'Nói to hơn chút đi, tôi nghe không rõ.'),
        v('丢', 'diū', 'mất, đánh rơi', 'Động từ', '我的门卡好像丢了。', 'Wǒ de ménkǎ hǎoxiàng diū le.', 'Thẻ cửa của tôi hình như mất rồi.'),
        v('找到', 'zhǎodào', 'tìm thấy', 'Động từ', '太好了，终于找到了！', 'Tài hǎo le, zhōngyú zhǎodào le!', 'Tuyệt quá, cuối cùng cũng tìm thấy rồi!'),
        v('放心', 'fàngxīn', 'yên tâm', 'Động từ', '有我在，你不用担心。', 'Yǒu wǒ zài, nǐ búyòng dānxīn.', 'Có tôi ở đây, bạn không cần lo.')
      ],
      grammar: [
        g('动词 + 得 / 不 + 结果 (Bổ ngữ khả năng)', 'V + de / bu + R', 'Có thể / Không thể làm được gì', 'Chen 得 (có thể) hoặc 不 (không thể) vào giữa động từ và bổ ngữ kết quả (看清楚 -> 看不清楚).', [
          { zh: '房间太暗了，我看不见钥匙在哪里。', py: 'Fángjiān tài àn le, wǒ kàn bu jiàn yàoshi zài nǎlǐ.', vi: 'Phòng tối quá, tôi không nhìn thấy chìa khóa ở đâu.' }
        ]),
        g('刚才 (danh từ) vs 刚 (phó từ)', 'gāngcái vs gāng', 'Phân biệt "vừa nãy" và "vừa mới"', '刚才 có thể đứng đầu câu trước chủ ngữ; 刚 luôn đứng sau chủ ngữ và ngay trước động từ.', [
          { zh: '刚才小王刚打来电话。', py: 'Gāngcái Xiǎo Wáng gāng dǎ lái diànhuà.', vi: 'Lúc nãy Tiểu Vương vừa mới gọi điện tới.' }
        ])
      ],
      dialogue: [
        d('Minh Thư', 'Bạn cùng phòng', '糟了，我的钱包找不到了！', 'Zāo le, wǒ de qiánbāo zhǎo bu dào le!', 'Chết rồi, ví tiền của tôi tìm không thấy nữa rồi!'),
        d('Gia Linh', 'Bạn cùng phòng', '先别着急，你刚才去过哪里？', 'Xiān bié zháojí, nǐ gāngcái qùguo nǎlǐ?', 'Đừng vội, vừa nãy bạn đi đâu thế?'),
        d('Minh Thư', 'Bạn cùng phòng', '我刚从楼下超市买水回来。', 'Wǒ gāng cóng lóuxià chāoshì mǎi shuǐ huílái.', 'Tôi vừa mới từ siêu thị dưới lầu mua nước về.'),
        d('Gia Linh', 'Bạn cùng phòng', '你看门口那件外套，是不是在口袋里？', 'Nǐ kàn ménkǒu nà jiàn wàitào, shì bu shì zài kǒudai lǐ?', 'Bạn nhìn chiếc áo khoác ở cửa xem, có phải trong túi áo không?'),
        d('Minh Thư', 'Bạn cùng phòng', '找到了！谢谢你，差点吓死我了。', 'Zhǎodào le! Xièxie nǐ, chàdiǎn xiàsǐ wǒ le.', 'Tìm thấy rồi! Cảm ơn bạn, suýt nữa dọa chết tôi.')
      ],
      reflexPrompts: [
        r('hsk3-03-r1', 'Nói bạn nghe không rõ lời đối phương.', '你听见我说什么了吗？', 'Nǐ tīngjiàn wǒ shuō shénme le ma?', '我听不清楚', 'Wǒ tīng bu qīngchu', ['听', '不', '清楚'], [
          opt('我听不清楚，请再说一遍。', 'Wǒ tīng bu qīngchu, qǐng zài shuō yí biàn.', 'Tôi nghe không rõ, xin nói lại lần nữa.'),
          opt('我不听清楚。', 'Wǒ bù tīng qīngchu.', '(Sai cấu trúc khả năng)'),
          opt('声音太小了所以找到了。', 'Shēngyīn tài xiǎo le suǒyǐ zhǎodào le.', '(Không hợp nghĩa)')
        ], 0, 'Dùng 听 + 不 + 清楚.'),
        r('hsk3-03-r2', 'Báo: Chìa khóa của tôi tìm không thấy rồi!', '你为什么还不进门？', 'Nǐ wèishénme hái bù jìnmén?', '钥匙找不到了', 'Yàoshi zhǎo bu dào le', ['找', '不到'], [
          opt('我刚找到钥匙。', 'Wǒ gāng zhǎodào yàoshi.', 'Tôi vừa tìm thấy chìa khóa.'),
          opt('我的钥匙找不到了！', 'Wǒ de yàoshi zhǎo bu dào le!', 'Chìa khóa của tôi tìm không thấy rồi!'),
          opt('门开着呢。', 'Mén kāizhe ne.', 'Cửa đang mở đấy.')
        ], 1, 'Dùng bổ ngữ khả năng 找不到.'),
        r('hsk3-03-r3', 'An ủi bạn: Đừng lo, vừa nãy tôi thấy trên bàn rồi.', '我的电脑丢了吗？', 'Wǒ de diànnǎo diū le ma?', '别着急刚才在桌子上', 'Bié zháojí gāngcái zài zhuōzi shàng', ['别着急', '刚才'], [
          opt('我已经丢了。', 'Wǒ yǐjīng diū le.', 'Tôi mất rồi.'),
          opt('你看不清楚。', 'Nǐ kàn bu qīngchu.', 'Bạn nhìn không rõ.'),
          opt('别着急，我刚才在桌子上看见了。', 'Bié zháojí, wǒ gāngcái zài zhuōzi shàng kànjiàn le.', 'Đừng lo, vừa nãy tôi thấy trên bàn rồi.')
        ], 2, 'Ghép 别着急 + 刚才...')
      ]
    },
    {
      id: 'hsk3-04', level: 3, order: 4, durationMinutes: 13,
      title: 'Phỏng vấn & Thái độ làm việc', titleZh: '她总是笑着跟客人说话', titlePy: 'Tā zǒngshì xiàozhe gēn kèrén shuōhuà',
      topic: 'Công sở & Giao tiếp', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Miêu tả tác phong chuyên nghiệp bằng cấu trúc V1着 V2 và đánh giá đồng nghiệp.',
        suggestedKeywords: ['总是', '热情', '认真', '经验', '机会', '经理', '决定'],
        targetGrammar: ['V1 + 着 + V2 (làm V2 trong trạng thái V1)', '越来越 + Tính từ'],
        sampleScenarioVi: 'Trao đổi với quản lý về kinh nghiệm làm việc và thái độ phục vụ.'
      },
      vocab: [
        v('总是', 'zǒngshì', 'luôn luôn', 'Phó từ', '他总是提前十分钟到公司。', 'Tā zǒngshì tíqián shí fēnzhōng dào gōngsī.', 'Anh ấy luôn đến công ty sớm 10 phút.'),
        v('热情', 'rèqíng', 'nhiệt tình', 'Tính từ', '这里的工作人员非常热情。', 'Zhèlǐ de gōngzuò rényuán fēicháng rèqíng.', 'Nhân viên ở đây vô cùng nhiệt tình.'),
        v('认真', 'rènzhēn', 'nghiêm túc, chăm chỉ', 'Tính từ', '只要认真准备，一定没问题。', 'Zhǐyào rènzhēn zhǔnbèi, yídìng méi wèntí.', 'Chỉ cần chuẩn bị nghiêm túc thì chắc chắn không vấn đề gì.'),
        v('经验', 'jīngyàn', 'kinh nghiệm', 'Danh từ', '我在这个行业有三年的工作经验。', 'Wǒ zài zhège hángyè yǒu sān nián de gōngzuò jīngyàn.', 'Tôi có 3 năm kinh nghiệm trong ngành này.'),
        v('机会', 'jīhuì', 'cơ hội', 'Danh từ', '这是一次很难得的学习机会。', 'Zhè shì yí cì hěn nándé de xuéxí jīhuì.', 'Đây là một cơ hội học tập rất hiếm có.'),
        v('决定', 'juédìng', 'quyết định', 'Động từ/Danh từ', '公司决定下周开始新项目。', 'Gōngsī juédìng xià zhōu kāishǐ xīn xiàngmù.', 'Công ty quyết định tuần sau bắt đầu dự án mới.'),
        v('越来越', 'yuèláiyuè', 'càng ngày càng', 'Phó từ', '你的汉语水平越来越高了！', 'Nǐ de Hànyǔ shuǐpíng yuèláiyuè gāo le!', 'Trình độ tiếng Trung của bạn càng ngày càng cao!')
      ],
      grammar: [
        g('V1 + 着 + V2', 'V1 + zhe + V2', 'Vừa ở trạng thái V1 vừa làm V2', 'Diễn tả phương thức hoặc điệu bộ đi kèm hành động chính.', [
          { zh: '小李总是笑着跟客户沟通。', py: 'Xiǎo Lǐ zǒngshì xiàozhe gēn kèhù gōutōng.', vi: 'Tiểu Lý luôn vừa mỉm cười vừa trao đổi với khách hàng.' }
        ]),
        g('越来越 + 形容词', 'yuèláiyuè + Adj', 'Càng ngày càng...', 'Không dùng thêm 很 giữa 越来越 và tính từ.', [
          { zh: '我做这份工作越来越有经验了。', py: 'Wǒ zuò zhè fèn gōngzuò yuèláiyuè yǒu jīngyàn le.', vi: 'Tôi làm công việc này càng ngày càng có kinh nghiệm.' }
        ])
      ],
      dialogue: [
        d('Giám đốc', 'Người phỏng vấn', '你以前有做过类似工作的经验吗？', 'Nǐ yǐqián yǒu zuòguo lèisì gōngzuò de jīngyàn ma?', 'Trước đây bạn từng có kinh nghiệm làm công việc tương tự chưa?'),
        d('Hà My', 'Ứng viên', '有的，我在外贸公司工作过两年，学到了很多。', 'Yǒu de, wǒ zài wàimào gōngsī gōngzuò guo liǎng nián, xuédào le hěn duō.', 'Có ạ, tôi từng làm ở công ty ngoại thương 2 năm, học được rất nhiều.'),
        d('Giám đốc', 'Người phỏng vấn', '你觉得跟客户沟通最重要的是什么？', 'Nǐ juéde gēn kèhù gōutōng zuì zhòngyào de shì shénme?', 'Bạn thấy khi giao tiếp với khách hàng điều gì quan trọng nhất?'),
        d('Hà My', 'Ứng viên', '我觉得要热情、认真，总是站着或笑着倾听客户的需求。', 'Wǒ juéde yào rèqíng, rènzhēn, zǒngshì xiàozhe qīngtīng kèhù de xūqiú.', 'Tôi thấy cần nhiệt tình, nghiêm túc, luôn mỉm cười lắng nghe nhu cầu của khách.'),
        d('Giám đốc', 'Người phỏng vấn', '说得很好！我们决定给你这个机会，下周一来上班吧。', 'Shuō de hěn hǎo! Wǒmen juédìng gěi nǐ zhège jīhuì, xià zhōuyī lái shàngbān ba.', 'Nói rất hay! Chúng tôi quyết định trao cho bạn cơ hội này, thứ hai tuần tới đi làm nhé.')
      ],
      reflexPrompts: [
        r('hsk3-04-r1', 'Khen bạn: Tiếng Trung của bạn càng ngày càng tốt!', '我学汉语已经一年了。', 'Wǒ xué Hànyǔ yǐjīng yì nián le.', '你的汉语越来越好了', 'Nǐ de Hànyǔ yuèláiyuè hǎo le', ['越来越', '好'], [
          opt('你的汉语越来越好了！', 'Nǐ de Hànyǔ yuèláiyuè hǎo le!', 'Tiếng Trung của bạn càng ngày càng tốt!'),
          opt('你的汉语越来越很好。', 'Nǐ de Hànyǔ yuèláiyuè hěn hǎo.', '(Sai: thừa 很)'),
          opt('你总是迟到。', 'Nǐ zǒngshì chídào.', 'Bạn luôn đi muộn.')
        ], 0, 'Nhớ không dùng 很 sau 越来越.'),
        r('hsk3-04-r2', 'Giới thiệu: Tôi có 2 năm kinh nghiệm làm việc.', '请问你的工作经历怎么样？', 'Qǐngwèn nǐ de gōngzuò jīnglì zěnmeyàng?', '我有两年工作经验', 'Wǒ yǒu liǎng nián gōngzuò jīngyàn', ['两年', '经验'], [
          opt('我决定不去了。', 'Wǒ juédìng bú qù le.', 'Tôi quyết định không đi nữa.'),
          opt('我有两年的工作经验。', 'Wǒ yǒu liǎng nián de gōngzuò jīngyàn.', 'Tôi có 2 năm kinh nghiệm làm việc.'),
          opt('这个机会太贵了。', 'Zhège jīhuì tài guì le.', 'Cơ hội này đắt quá.')
        ], 1, 'Dùng 工作经验.'),
        r('hsk3-04-r3', 'Nói: Cô ấy luôn vừa cười vừa nói chuyện.', '大家为什么喜欢小王？', 'Dàjiā wèishénme xǐhuan Xiǎo Wáng?', '她总是笑着说话', 'Tā zǒngshì xiàozhe shuōhuà', ['笑着', '说话'], [
          opt('她工作很不认真。', 'Tā gōngzuò hěn bú rènzhēn.', 'Cô ấy làm việc không nghiêm túc.'),
          opt('她刚才决定回家。', 'Tā gāngcái juédìng huí jiā.', 'Vừa nãy cô ấy quyết định về nhà.'),
          opt('她总是笑着跟大家说话。', 'Tā zǒngshì xiàozhe gēn dàjiā shuōhuà.', 'Cô ấy luôn mỉm cười nói chuyện với mọi người.')
        ], 2, 'Dùng cấu trúc 笑着 + 说话.')
      ]
    },
    {
      id: 'hsk3-05', level: 3, order: 5, durationMinutes: 14,
      title: 'Khám bệnh & Lời khuyên bác sĩ', titleZh: '我最近老是头疼', titlePy: 'Wǒ zuìjìn lǎoshì tóuténg',
      topic: 'Y tế & Chăm sóc bản thân', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Mô tả triệu chứng (sốt, đau đầu), hiểu dặn dò của bác sĩ và diễn đạt nhân quả.',
        suggestedKeywords: ['最近', '发烧', '感冒', '检查', '注意', '影响', '健康'],
        targetGrammar: ['除了...以外，还/都...', '越 A 越 B'],
        sampleScenarioVi: 'Đi khám bác sĩ vì cảm cúm và thiếu ngủ.'
      },
      vocab: [
        v('最近', 'zuìjìn', 'gần đây', 'Danh từ', '我最近工作太忙了，没睡好。', 'Wǒ zuìjìn gōngzuò tài máng le, méi shuì hǎo.', 'Gần đây tôi bận quá, ngủ không ngon.'),
        v('发烧', 'fāshāo', 'bị sốt', 'Động từ', '他有点儿发烧，得量一下体温。', 'Tā yǒudiǎnr fāshāo, děi liáng yíxià tǐwēn.', 'Anh ấy hơi sốt, phải đo nhiệt độ chút.'),
        v('感冒', 'gǎnmào', 'bị cảm', 'Động từ/Danh từ', '最近天气变化大，容易感冒。', 'Zuìjìn tiānqì biànhuà dà, róngyì gǎnmào.', 'Gần đây thời tiết thay đổi nhiều, dễ bị cảm.'),
        v('检查', 'jiǎnchá', 'kiểm tra, khám', 'Động từ', '医生帮我仔细检查了一下。', 'Yīshēng bāng wǒ zǐxì jiǎnchá le yíxià.', 'Bác sĩ khám kỹ giúp tôi một lượt.'),
        v('注意', 'zhùyì', 'chú ý', 'Động từ', '平时要注意饮食和休息。', 'Píngshí yào zhùyì yǐnshí hé xiūxi.', 'Bình thường phải chú ý ăn uống và nghỉ ngơi.'),
        v('影响', 'yǐngxiǎng', 'ảnh hưởng', 'Động từ/Danh từ', '熬夜会影响身体健康。', 'Áoyè yě huì yǐngxiǎng shēntǐ jiànkāng.', 'Thức khuya sẽ ảnh hưởng sức khỏe.'),
        v('健康', 'jiànkāng', 'khỏe mạnh / sức khỏe', 'Tính từ/Danh từ', '祝您身体健康，工作顺利！', 'Zhù nín shēntǐ jiànkāng, gōngzuò shùnlì!', 'Chúc ngài sức khỏe dồi dào, công việc thuận lợi!')
      ],
      grammar: [
        g('除了...以外，还 / 都...', 'Chúle ... yǐwài, hái / dōu ...', 'Ngoài... ra, còn / đều...', 'Cụm 还 dùng để bổ sung thêm; 都 dùng để tổng kết toàn bộ.', [
          { zh: '除了按时吃药以外，还要多喝水。', py: 'Chúle ànshí chī yào yǐwài, hái yào duō hē shuǐ.', vi: 'Ngoài uống thuốc đúng giờ ra, còn phải uống nhiều nước.' }
        ]),
        g('越 A 越 B', 'Yuè A yuè B', 'Càng A càng B', 'Diễn tả sự biến đổi kéo theo nhau của hai hành động/trạng thái.', [
          { zh: '天气越冷，越要注意保暖。', py: 'Tiānqì yuè lěng, yuè yào zhùyì bǎonuǎn.', vi: 'Trời càng lạnh càng phải chú ý giữ ấm.' }
        ])
      ],
      dialogue: [
        d('Bác sĩ', 'Bác sĩ khám', '您哪里不舒服？什么时候开始的？', 'Nín nǎlǐ bù shūfu? Shénme shíhou kāishǐ de?', 'Bạn khó chịu ở đâu? Bắt đầu từ khi nào?'),
        d('Thanh Tâm', 'Bệnh nhân', '我最近老是头疼，昨天晚上还发烧了。', 'Wǒ zuìjìn lǎoshì tóuténg, zuótiān wǎnshang hái fāshāo le.', 'Gần đây tôi hay đau đầu, tối qua còn bị sốt nữa.'),
        d('Bác sĩ', 'Bác sĩ khám', '我检查了一下，是普通感冒，不用太担心。', 'Wǒ jiǎnchá le yíxià, shì pǔtōng gǎnmào, búyòng tài dānxīn.', 'Tôi khám qua rồi, là cảm cúm thông thường, không cần quá lo.'),
        d('Thanh Tâm', 'Bệnh nhân', '那会影响上班吗？我明天还有会。', 'Nà huì yǐngxiǎng shàngbān ma? Wǒ míngtiān hái yǒu huì.', 'Vậy có ảnh hưởng đi làm không ạ? Mai tôi còn có cuộc họp.'),
        d('Bác sĩ', 'Bác sĩ khám', '除了按时吃药以外，还得好好休息，越早睡好得越快。', 'Chúle ànshí chī yào yǐwài, hái děi hǎohāo xiūxi, yuè zǎo shuì hǎo de yuè kuài.', 'Ngoài uống thuốc đúng giờ, còn phải nghỉ ngơi tốt, ngủ càng sớm càng mau khỏi.')
      ],
      reflexPrompts: [
        r('hsk3-05-r1', 'Khai bệnh với bác sĩ: Tôi bị cảm và hơi sốt.', '您今天感觉怎么样？', 'Nín jīntiān gǎnjué zěnmeyàng?', '我感冒了有点发烧', 'Wǒ gǎnmào le yǒudiǎnr fāshāo', ['感冒', '发烧'], [
          opt('我感冒了，还有点发烧。', 'Wǒ gǎnmào le, hái yǒudiǎnr fāshāo.', 'Tôi bị cảm, lại hơi sốt nữa.'),
          opt('我打算去旅游。', 'Wǒ dǎsuàn qù lǚyóu.', 'Tôi dự định đi du lịch.'),
          opt('我已经检查完了。', 'Wǒ yǐjīng jiǎnchá wán le.', 'Tôi kiểm tra xong rồi.')
        ], 0, 'Ghép 感冒 + 发烧.'),
        r('hsk3-05-r2', 'Dặn dò: Ngoài uống thuốc ra, còn phải chú ý nghỉ ngơi.', '医生，我还要注意什么？', 'Yīshēng, wǒ hái yào zhùyì shénme?', '除了吃药还要休息', 'Chúle chī yào hái yào xiūxi', ['除了', '还', '休息'], [
          opt('不用吃药了。', 'Búyòng chī yào le.', 'Không cần uống thuốc nữa.'),
          opt('除了吃药以外，还要注意休息。', 'Chúle chī yào yǐwài, hái yào zhùyì xiūxi.', 'Ngoài uống thuốc ra, còn phải chú ý nghỉ ngơi.'),
          opt('越来越不舒服。', 'Yuèláiyuè bù shūfu.', 'Càng ngày càng khó chịu.')
        ], 1, 'Dùng 除了...以外，还要...'),
        r('hsk3-05-r3', 'Nói câu: Ngủ càng sớm thì càng khỏe mạnh.', '为什么不能熬夜？', 'Wèishénme bù néng áoyè?', '越早睡越健康', 'Yuè zǎo shuì yuè jiànkāng', ['越', '健康'], [
          opt('因为太贵了。', 'Yīnwèi tài guì le.', 'Vì đắt quá.'),
          opt('把药放在桌子上。', 'Bǎ yào fàng zài zhuōzi shàng.', 'Đặt thuốc lên bàn.'),
          opt('越早睡，身体越健康。', 'Yuè zǎo shuì, shēntǐ yuè jiànkāng.', 'Ngủ càng sớm, cơ thể càng khỏe mạnh.')
        ], 2, 'Dùng cấu trúc 越 A 越 B.')
      ]
    },
    {
      id: 'hsk3-06', level: 3, order: 6, durationMinutes: 14,
      title: 'Cách học & Thói quen hiệu quả', titleZh: '只有多说才能说好', titlePy: 'Zhǐyǒu duō shuō cái néng shuō hǎo',
      topic: 'Phương pháp học tập', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Chia sẻ kinh nghiệm học tiếng Trung bằng câu điều kiện 只有...才... và 只要...就...',
        suggestedKeywords: ['办法', '练习', '习惯', '水平', '主要', '必须', '提高'],
        targetGrammar: ['只有 A，才 B (Chỉ có A mới B)', '只要 A，就 B (Chỉ cần A là B)'],
        sampleScenarioVi: 'Trao đổi bí quyết luyện nói tiếng Trung lưu loát.'
      },
      vocab: [
        v('办法', 'bànfǎ', 'cách thức, biện pháp', 'Danh từ', '你有什么好办法记住生词吗？', 'Nǐ yǒu shénme hǎo bànfǎ jìzhù shēngcí ma?', 'Bạn có cách nào hay để nhớ từ mới không?'),
        v('练习', 'liànxí', 'luyện tập', 'Động từ/Danh từ', '学语言最重要的是天天练习。', 'Xué yǔyán zuì zhòngyào de shì tiāntiān liànxí.', 'Học ngôn ngữ quan trọng nhất là luyện tập mỗi ngày.'),
        v('习惯', 'xíguàn', 'thói quen / quen với', 'Danh từ/Động từ', '养成每天听十分钟的好习惯。', 'Yǎngchéng měitiān tīng shí fēnzhōng de hǎo xíguàn.', 'Hình thành thói quen tốt nghe 10 phút mỗi ngày.'),
        v('水平', 'shuǐpíng', 'trình độ', 'Danh từ', '只要坚持，你的口语水平一定会提高。', 'Zhǐyào jiānchí, nǐ de kǒuyǔ shuǐpíng yídìng huì tígāo.', 'Chỉ cần kiên trì, trình độ nói của bạn nhất định sẽ tăng.'),
        v('提高', 'tígāo', 'nâng cao, cải thiện', 'Động từ', '多跟母语者交流能快速提高听力。', 'Duō gēn mǔyǔzhě jiāoliú néng kuàisù tígāo tīnglì.', 'Giao tiếp nhiều với người bản xứ giúp nâng cao khả năng nghe rất nhanh.'),
        v('主要', 'zhǔyào', 'chủ yếu', 'Tính từ', '学不好主要是因为怕说错。', 'Xué bu hǎo zhǔyào shì yīnwèi pà shuō cuò.', 'Học chưa tốt chủ yếu vì sợ nói sai.'),
        v('必须', 'bìxū', 'nhất định phải, bắt buộc', 'Phó từ', '想考过 HSK 4，必须掌握这些句型。', 'Xiǎng kǎo guò HSK 4, bìxū zhǎngwò zhèxiē jùxíng.', 'Muốn thi đỗ HSK 4, nhất định phải nắm vững các mẫu câu này.')
      ],
      grammar: [
        g('只有 + 条件，才 + 结果', 'Zhǐyǒu ... cái ...', 'Chỉ có ... mới ...', 'Nhấn mạnh điều kiện duy nhất bắt buộc có để đạt kết quả.', [
          { zh: '只有每天开口说，才能真正提高口语水平。', py: 'Zhǐyǒu měitiān kāikǒu shuō, cái néng zhēnzhèng tígāo kǒuyǔ shuǐpíng.', vi: 'Chỉ có mở miệng nói mỗi ngày mới thực sự nâng cao được trình độ nói.' }
        ]),
        g('只要 + 条件，就 + 结果', 'Zhǐyào ... jiù ...', 'Chỉ cần ... là ...', 'Điều kiện đủ, tạo cảm giác khích lệ, dễ thực hiện.', [
          { zh: '只要你每天花十五分钟，就能看到进步。', py: 'Zhǐyào nǐ měitiān huā shíwǔ fēnzhōng, jiù néng kàndào jìnbù.', vi: 'Chỉ cần bạn dành 15 phút mỗi ngày là thấy tiến bộ ngay.' }
        ])
      ],
      dialogue: [
        d('Ngọc Diệp', 'Bạn học', '你的中文说得这么流利，有什么好办法吗？', 'Nǐ de Zhōngwén shuō de zhème liúlì, yǒu shénme hǎo bànfǎ ma?', 'Tiếng Trung của bạn nói lưu loát thế, có bí quyết gì không?'),
        d('Hữu Phước', 'Bạn học', '其实没什么秘密，主要还是习惯。', 'Qíshí méi shénme mìmì, zhǔyào háishi xíguàn.', 'Thật ra chẳng có bí mật gì, chủ yếu vẫn là thói quen thôi.'),
        d('Ngọc Diệp', 'Bạn học', '我背了很多词，但一开口还是紧张。', 'Wǒ bèi le hěn duō cí, dàn yì kāikǒu háishi jǐnzhāng.', 'Tôi học thuộc nhiều từ lắm, nhưng cứ mở miệng là vẫn run.'),
        d('Hữu Phước', 'Bạn học', '别怕说错！只有多练习，水平才能提高。', 'Bié pà shuō cuò! Zhǐyǒu duō liànxí, shuǐpíng cái néng tígāo.', 'Đừng sợ nói sai! Chỉ có luyện tập nhiều, trình độ mới nâng cao được.'),
        d('Ngọc Diệp', 'Bạn học', '明白了，只要每天练十五分钟，我肯定也能行！', 'Míngbai le, zhǐyào měitiān liàn shíwǔ fēnzhōng, wǒ kěndìng yě néng xíng!', 'Hiểu rồi, chỉ cần mỗi ngày luyện 15 phút, chắc chắn tôi cũng làm được!')
      ],
      reflexPrompts: [
        r('hsk3-06-r1', 'Dùng 只有...才: Chỉ có luyện nhiều mới nâng cao trình độ được.', '怎么才能学好汉语？', 'Zěnme cái néng xuéhǎo Hànyǔ?', '只有多练习才能提高水平', 'Zhǐyǒu duō liànxí cái néng tígāo shuǐpíng', ['只有', '练习', '才'], [
          opt('只有多练习，才能提高水平。', 'Zhǐyǒu duō liànxí, cái néng tígāo shuǐpíng.', 'Chỉ có luyện tập nhiều mới nâng cao trình độ được.'),
          opt('只要多练习，才能提高。', 'Zhǐyào duō liànxí, cái néng tígāo.', '(Lệch cặp 只要-就)'),
          opt('我不需要办法。', 'Wǒ bù xūyào bànfǎ.', 'Tôi không cần cách.')
        ], 0, 'Nhớ cặp từ 只有...才...'),
        r('hsk3-06-r2', 'Khích lệ bạn: Chỉ cần kiên trì thì nhất định thành công.', '我怕学不会怎么办？', 'Wǒ pà xué bu huì zěnme bàn?', '只要坚持就能成功', 'Zhǐyào jiānchí jiù néng chénggōng', ['只要', '就'], [
          opt('只有坚持，就成功。', 'Zhǐyǒu jiānchí, jiù chénggōng.', '(Lệch cặp từ)'),
          opt('只要每天坚持，就一定能成功！', 'Zhǐyào měitiān jiānchí, jiù yídìng néng chénggōng!', 'Chỉ cần kiên trì mỗi ngày là nhất định thành công!'),
          opt('明天必须休息。', 'Míngtiān bìxū xiūxi.', 'Ngày mai nhất định phải nghỉ.')
        ], 1, 'Dùng cặp 只要...就...'),
        r('hsk3-06-r3', 'Nói: Tạo thói quen tốt rất quan trọng.', '为什么每天都要听录音？', 'Wèishénme měitiān dōu yào tīng lùyīn?', '养成好习惯很重要', 'Yǎngchéng hǎo xíguàn hěn zhòngyào', ['习惯', '重要'], [
          opt('这是我的新电影。', 'Zhè shì wǒ de xīn diànyǐng.', 'Đây là phim mới của tôi.'),
          opt('把作业关掉。', 'Bǎ zuòyè guān diào.', 'Tắt bài tập đi.'),
          opt('因为养成好习惯非常重要。', 'Yīnwèi yǎngchéng hǎo xíguàn fēicháng zhòngyào.', 'Vì rèn thói quen tốt rất quan trọng.')
        ], 2, 'Dùng danh từ 习惯 (thói quen).')
      ]
    },

    /* ==================== HSK 4 (6 FULL OFFLINE LESSONS) ==================== */
    {
      id: 'hsk4-01', level: 4, order: 1, durationMinutes: 14,
      title: 'Phỏng vấn xin việc & Năng lực cốt lõi', titleZh: '首先要有自信和责任感', titlePy: 'Shǒuxiān yào yǒu zìxìn hé zérèngǎn',
      topic: 'Tuyển dụng & Sự nghiệp', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Trình bày điểm mạnh cá nhân, tinh thần trách nhiệm và kỹ năng phối hợp nhóm.',
        suggestedKeywords: ['招聘', '材料', '自信', '能力', '符合', '负责', '压力'],
        targetGrammar: ['不仅...，而且... (Không những... mà còn...)', '对 + đối tượng + 负责'],
        sampleScenarioVi: 'Buổi phỏng vấn vòng cuối với trưởng bộ phận nhân sự.'
      },
      vocab: [
        v('招聘', 'zhāopìn', 'tuyển dụng', 'Động từ', '贵公司这次招聘什么岗位？', 'Guì gōngsī zhè cì zhāopìn shénme gǎngwèi?', 'Lần này quý công ty tuyển vị trí gì ạ?'),
        v('自信', 'zìxìn', 'tự tin', 'Tính từ', '面试时保持自信能给人留下好印象。', 'Miànshì shí bǎochí zìxìn néng gěi rén liúxià hǎo yìnxiàng.', 'Giữ sự tự tin khi phỏng vấn giúp tạo ấn tượng tốt.'),
        v('能力', 'nénglì', 'năng lực', 'Danh từ', '我不仅有专业知识，还有沟通能力。', 'Wǒ bùjǐn yǒu zhuānyè zhīshi, hái yǒu gōutōng nénglì.', 'Tôi không chỉ có kiến thức chuyên môn mà còn có năng lực giao tiếp.'),
        v('符合', 'fúhé', 'phù hợp với', 'Động từ', '你的背景非常符合我们的要求。', 'Nǐ de bèijǐng fēicháng fúhé wǒmen de yāoqiú.', 'Hồ sơ của bạn rất phù hợp với yêu cầu của chúng tôi.'),
        v('负责', 'fùzé', 'chịu trách nhiệm, phụ trách', 'Động từ', '我对团队的最终结果负责。', 'Wǒ duì tuánduì de zuìzhōng jiéguǒ fùzé.', 'Tôi chịu trách nhiệm về kết quả cuối cùng của nhóm.'),
        v('压力', 'yālì', 'áp lực', 'Danh từ', '面对工作压力时，我会先列出重点。', 'Miànduì gōngzuò yālì shí, wǒ huì xiān lièchū zhòngdiǎn.', 'Khi đối mặt áp lực công việc, tôi sẽ liệt kê việc trọng tâm trước.'),
        v('沟通', 'gōutōng', 'giao tiếp, trao đổi', 'Động từ', '顺畅的沟通能减少很多误会。', 'Shùnchàng de gōutōng néng jiǎnshǎo hěn duō wùhuì.', 'Giao tiếp trôi chảy giúp giảm rất nhiều hiểu lầm.')
      ],
      grammar: [
        g('不仅...，而且 / 还...', 'Bùjǐn ..., érqiě / hái ...', 'Không những... mà còn...', 'Dùng nối hai vế bổ sung ý tiến tầng; nếu cùng chủ ngữ, 不仅 đứng sau chủ ngữ.', [
          { zh: '她不仅做事认真，而且很擅长和客户沟通。', py: 'Tā bùjǐn zuòshì rènzhēn, érqiě hěn shàncháng gēn kèhù gōutōng.', vi: 'Cô ấy không chỉ làm việc nghiêm túc mà còn rất giỏi giao tiếp với khách.' }
        ]),
        g('对 + 对象 + 负责', 'Duì ... fùzé', 'Chịu trách nhiệm đối với...', 'Cụm giới từ 对 luôn đặt trước 负责.', [
          { zh: '每个人要对自己的工作质量负责。', py: 'Měi ge rén yào duì zìjǐ de gōngzuò zhìliàng fùzé.', vi: 'Mỗi người phải chịu trách nhiệm về chất lượng công việc của mình.' }
        ])
      ],
      dialogue: [
        d('Giám đốc HR', 'Người phỏng vấn', '你的简历非常符合我们这次招聘的条件。', 'Nǐ de jiǎnlì fēicháng fúhé wǒmen zhè cì zhāopìn de tiáojiàn.', 'CV của bạn rất phù hợp với điều kiện tuyển dụng lần này của chúng tôi.'),
        d('Minh Triết', 'Ứng viên', '谢谢您的认可，我对这个岗位非常有兴趣。', 'Xièxie nín de rènkě, wǒ duì zhège gǎngwèi fēicháng yǒu xìngqù.', 'Cảm ơn sự ghi nhận của anh, tôi rất hứng thú với vị trí này.'),
        d('Giám đốc HR', 'Người phỏng vấn', '如果遇到很大的工作压力，你通常会怎么处理？', 'Rúguǒ yùdào hěn dà de gōngzuò yālì, nǐ tōngcháng huì zěnme chǔlǐ?', 'Nếu gặp áp lực công việc lớn, thường bạn sẽ xử lý thế nào?'),
        d('Minh Triết', 'Ứng viên', '我会保持冷静，不仅主动跟同事沟通，而且会对结果负责到底。', 'Wǒ huì bǎochí lěngjìng, bùjǐn zhǔdòng gēn tóngshì gōutōng, érqiě huì duì jiéguǒ fùzé dàodǐ.', 'Tôi sẽ giữ bình tĩnh, không chỉ chủ động trao đổi với đồng nghiệp mà còn chịu trách nhiệm đến cùng.'),
        d('Giám đốc HR', 'Người phỏng vấn', '很好，这种自信和责任感正是我们需要的。', 'Hěn hǎo, zhè zhǒng zìxìn hé zérèngǎn zhèngshì wǒmen xūyào de.', 'Rất tốt, sự tự tin và tinh thần trách nhiệm này chính là điều chúng tôi cần.')
      ],
      reflexPrompts: [
        r('hsk4-01-r1', 'Dùng 不仅...而且: Tôi không những biết tiếng Trung mà còn có năng lực giao tiếp.', '你最大的优势是什么？', 'Nǐ zuì dà de yōushì shì shénme?', '我不仅懂中文而且沟通能力强', 'Wǒ bùjǐn dǒng Zhōngwén érqiě gōutōng nénglì qiáng', ['不仅', '而且', '沟通'], [
          opt('我不仅会中文，而且沟通能力也很强。', 'Wǒ bùjǐn huì Zhōngwén, érqiě gōutōng nénglì yě hěn qiáng.', 'Tôi không những biết tiếng Trung mà năng lực giao tiếp cũng rất tốt.'),
          opt('我虽然会中文，但是没压力。', 'Wǒ suīrán huì Zhōngwén, dànshì méi yālì.', '(Sai ý)'),
          opt('我符合公司招聘。', 'Wǒ fúhé gōngsī zhāopìn.', 'Tôi hợp tuyển dụng.')
        ], 0, 'Dùng 不仅...而且...'),
        r('hsk4-01-r2', 'Khẳng định: Tôi chịu trách nhiệm với công việc của mình.', '项目出了问题怎么办？', 'Xiàngmù chū le wèntí zěnme bàn?', '我对自己的工作负责', 'Wǒ duì zìjǐ de gōngzuò fùzé', ['对', '工作', '负责'], [
          opt('这是别人的压力。', 'Zhè shì biérén de yālì.', 'Đây là áp lực của người khác.'),
          opt('我会对自己的工作负责到底。', 'Wǒ huì duì zìjǐ de gōngzuò fùzé dàodǐ.', 'Tôi sẽ chịu trách nhiệm đến cùng với công việc của mình.'),
          opt('我已经拒绝招聘了。', 'Wǒ yǐjīng jùjué zhāopìn le.', 'Tôi đã từ chối tuyển dụng.')
        ], 1, 'Cấu trúc 对...负责.'),
        r('hsk4-01-r3', 'Nói: Kinh nghiệm của tôi rất phù hợp với yêu cầu.', '你为什么申请这个职位？', 'Nǐ wèishénme shēnqǐng zhège zhíwèi?', '我的经验符合要求', 'Wǒ de jīngyàn fúhé yāoqiú', ['符合', '要求'], [
          opt('我喜欢自信。', 'Wǒ xǐhuan zìxìn.', 'Tôi thích tự tin.'),
          opt('这个职位太贵了。', 'Zhège zhíwèi tài guì le.', 'Vị trí này đắt quá.'),
          opt('我的经验非常符合贵公司的要求。', 'Wǒ de jīngyàn fēicháng fúhé guì gōngsī de yāoqiú.', 'Kinh nghiệm của tôi rất phù hợp với yêu cầu quý công ty.')
        ], 2, 'Dùng động từ 符合 (fúhé).')
      ]
    },
    {
      id: 'hsk4-02', level: 4, order: 2, durationMinutes: 14,
      title: 'Họp nhóm & Đề xuất giải pháp', titleZh: '既然发现了问题，就要及时解决', titlePy: 'Jìrán fāxiàn le wèntí, jiù yào jíshí jiějué',
      topic: 'Vận hành & Giải quyết vấn đề', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Báo cáo tiến độ dự án, nêu nguyên nhân và đề xuất giải pháp bằng 既然...就...',
        suggestedKeywords: ['既然', '及时', '解决', '方案', '商量', '进度', '效率'],
        targetGrammar: ['既然 + sự thật đã rõ，就 + kết luận', '不管 + A 还是 B，都...'],
        sampleScenarioVi: 'Cuộc họp khẩn xử lý chậm tiến độ giao hàng.'
      },
      vocab: [
        v('既然', 'jìrán', 'đã, một khi đã', 'Liên từ', '既然决定做了，就要坚持下去。', 'Jìrán juédìng zuò le, jiù yào jiānchí xiàqù.', 'Một khi đã quyết định làm thì phải kiên trì tới cùng.'),
        v('及时', 'jíshí', 'kịp thời', 'Tính từ', '发现错误后要及时修改。', 'Fāxiàn cuòwù hòu yào jíshí xiūgǎi.', 'Sau khi phát hiện sai sót cần sửa kịp thời.'),
        v('解决', 'jiějué', 'giải quyết', 'Động từ', '我们一起想办法解决这个难题。', 'Wǒmen yìqǐ xiǎng bànfǎ jiějué zhège nántí.', 'Chúng ta cùng nghĩ cách giải quyết bài toán khó này.'),
        v('方案', 'fāngàn', 'phương án', 'Danh từ', '这个方案比原来的更可行。', 'Zhège fāngàn bǐ yuánlái de gèng kěxíng.', 'Phương án này khả thi hơn phương án ban đầu.'),
        v('商量', 'shāngliang', 'bàn bạc, thương lượng', 'Động từ', '这件事我得和团队商量一下。', 'Zhè jiàn shì wǒ děi hé tuánduì shāngliang yíxià.', 'Việc này tôi phải bàn bạc với cả nhóm một chút.'),
        v('进度', 'jìndù', 'tiến độ', 'Danh từ', '我们要加快项目进度，保证按时交付。', 'Wǒmen yào jiākuài xiàngmù jìndù, bǎozhèng ànshí jiāofù.', 'Chúng ta cần đẩy nhanh tiến độ dự án, đảm bảo bàn giao đúng hạn.'),
        v('效率', 'xiàolǜ', 'hiệu suất, hiệu quả', 'Danh từ', '换了新工具后，工作效率明显提高了。', 'Huàn le xīn gōngjù hòu, gōngzuò xiàolǜ míngxiǎn tígāo le.', 'Sau khi đổi công cụ mới, hiệu suất công việc tăng rõ rệt.')
      ],
      grammar: [
        g('既然...，就...', 'Jìrán ..., jiù ...', 'Một khi đã... thì...', 'Nêu một sự thật đã xảy ra hoặc đã thừa nhận, từ đó suy ra quyết định/hành động hợp lý.', [
          { zh: '既然客户有新需求，我们就得调整方案。', py: 'Jìrán kèhù yǒu xīn xūqiú, wǒmen jiù děi tiáozhěng fāngàn.', vi: 'Đã là khách hàng có nhu cầu mới thì ta phải điều chỉnh phương án.' }
        ]),
        g('不管...，都...', 'Bùguǎn ..., dōu ...', 'Bất kể..., đều...', 'Mệnh đề sau 不管 là câu lựa chọn hoặc đại từ nghi vấn (谁/什么/怎么).', [
          { zh: '不管遇到什么困难，大家都要先冷静沟通。', py: 'Bùguǎn yùdào shénme kùnnan, dàjiā dōu yào xiān lěngjìng gōutōng.', vi: 'Bất kể gặp khó khăn gì, mọi người đều phải bình tĩnh trao đổi trước.' }
        ])
      ],
      dialogue: [
        d('Quản lý', 'Trưởng dự án', '这周的项目进度有点慢，大家知道原因吗？', 'Zhè zhōu de xiàngmù jìndù yǒudiǎn màn, dàjiā zhīdào yuányīn ma?', 'Tiến độ dự án tuần này hơi chậm, mọi người biết nguyên nhân chưa?'),
        d('Bảo Long', 'Thành viên', '主要是材料晚了两天，不过我已经跟供应方商量好了。', 'Zhǔyào shì cáiliào wǎn le liǎng tiān, búguò wǒ yǐjīng gēn gōngyìngfāng shāngliang hǎo le.', 'Chủ yếu do vật tư trễ 2 ngày, nhưng em đã bàn ổn với nhà cung cấp rồi.'),
        d('Quản lý', 'Trưởng dự án', '很好！既然找到了原因，我们就要及时解决，别影响交付。', 'Hěn hǎo! Jìrán zhǎodào le yuányīn, wǒmen jiù yào jíshí jiějué, bié yǐngxiǎng jiāofù.', 'Tốt lắm! Đã tìm ra nguyên nhân thì phải giải quyết kịp thời, đừng ảnh hưởng bàn giao.'),
        d('Bảo Long', 'Thành viên', '这是我整理的B方案，能把效率提高百分之二十。', 'Zhè shì wǒ zhěnglǐ de B fāngàn, néng bǎ xiàolǜ tígāo bǎifēn zhī èrshí.', 'Đây là phương án B em tổng hợp, có thể tăng hiệu suất thêm 20%.'),
        d('Quản lý', 'Trưởng dự án', '不管多忙，咱们今天下班前就把新方案定下来！', 'Bùguǎn duō máng, zánmen jīntiān xiàbān qián jiù bǎ xīn fāngàn dìng xiàlái!', 'Bất kể bận thế nào, hôm nay trước khi tan ca ta chốt luôn phương án mới nhé!')
      ],
      reflexPrompts: [
        r('hsk4-02-r1', 'Nói: Đã phát hiện vấn đề thì phải giải quyết kịp thời.', '这个漏洞有点麻烦。', 'Zhège lòudòng yǒudiǎn máfan.', '既然发现了就要及时解决', 'Jìrán fāxiàn le jiù yào jíshí jiějué', ['既然', '及时', '解决'], [
          opt('既然发现了问题，就要及时解决。', 'Jìrán fāxiàn le wèntí, jiù yào jíshí jiějué.', 'Một khi đã phát hiện vấn đề thì phải giải quyết kịp thời.'),
          opt('虽然发现了，但是不解决。', 'Suīrán fāxiàn le, dànshì bù jiějué.', 'Tuy phát hiện nhưng không giải quyết.'),
          opt('明天再商量效率。', 'Míngtiān zài shāngliang xiàolǜ.', 'Ngày mai bàn tiếp.')
        ], 0, 'Dùng 既然...就 + 及时解决.'),
        r('hsk4-02-r2', 'Đề xuất: Việc này tôi bàn bạc với nhóm rồi phản hồi.', '今天能给答复吗？', 'Jīntiān néng gěi dáfù ma?', '我和团队商量一下', 'Wǒ hé tuánduì shāngliang yíxià', ['商量'], [
          opt('我不负责这个。', 'Wǒ bú fùzé zhège.', 'Tôi không phụ trách việc này.'),
          opt('我先和团队商量一下方案。', 'Wǒ xiān hé tuánduì shāngliang yíxià fāngàn.', 'Để tôi bàn bạc phương án với nhóm trước đã.'),
          opt('进度已经结束了。', 'Jìndù yǐjīng jiéshù le.', 'Tiến độ kết thúc rồi.')
        ], 1, 'Dùng động từ 商量 (thương lượng/bàn bạc).'),
        r('hsk4-02-r3', 'Khẳng định: Bất kể bận đến đâu đều phải bảo đảm hiệu suất.', '任务太多了，怎么办？', 'Rènwu tài duō le, zěnme bàn?', '不管多忙都要保证效率', 'Bùguǎn duō máng dōu yào bǎozhèng xiàolǜ', ['不管', '都', '效率'], [
          opt('既然忙就不做了。', 'Jìrán máng jiù bú zuò le.', 'Đã bận thì thôi không làm.'),
          opt('今天没空商量。', 'Jīntiān méi kòng shāngliang.', 'Hôm nay không rảnh bàn.'),
          opt('不管多忙，都要保证工作效率。', 'Bùguǎn duō máng, dōu yào bǎozhèng gōngzuò xiàolǜ.', 'Bất kể bận thế nào, đều phải bảo đảm hiệu suất công việc.')
        ], 2, 'Dùng cặp 不管...都...')
      ]
    },
    {
      id: 'hsk4-03', level: 4, order: 3, durationMinutes: 14,
      title: 'Khách hàng & Xử lý phàn nàn', titleZh: '实在抱歉，我马上为您核实', titlePy: 'Shízài bàoqiàn, wǒ mǎshàng wèi nín héshí',
      topic: 'Dịch vụ & Chăm sóc khách hàng', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Xin lỗi khéo léo, xoa dịu khách hàng, kiểm chứng thông tin và đưa phương án đền bù.',
        suggestedKeywords: ['抱歉', '核实', '耐心', '误会', '态度', '赔偿', '理解'],
        targetGrammar: ['实在 + Tính từ (quả thực)', '为 + Đối tượng + Động từ'],
        sampleScenarioVi: 'Xử lý đơn hàng giao nhầm cho khách VIP.'
      },
      vocab: [
        v('抱歉', 'bàoqiàn', 'xin lỗi, áy náy', 'Tính từ', '实在抱歉，让您久等了。', 'Shízài bàoqiàn, ràng nín jiǔ děng le.', 'Thật sự xin lỗi đã để ngài đợi lâu.'),
        v('核实', 'héshí', 'xác minh, đối chiếu', 'Động từ', '请给我五分钟，我马上帮您核实情况。', 'Qǐng gěi wǒ wǔ fēnzhōng, wǒ mǎshàng bāng nín héshí qíngkuàng.', 'Xin cho tôi 5 phút, tôi lập tức xác minh tình hình giúp ngài.'),
        v('耐心', 'nàixīn', 'kiên nhẫn', 'Tính từ/Danh từ', '感谢您的耐心等待与配合。', 'Gǎnxiè nín de nàixīn děngdài yǔ pèihé.', 'Cảm ơn sự kiên nhẫn chờ đợi và phối hợp của quý khách.'),
        v('误会', 'wùhuì', 'hiểu lầm', 'Danh từ/Động từ', '这中间可能有一点儿误会。', 'Zhè zhōngjiān kěnéng yǒu yìdiǎnr wùhuì.', 'Trong chuyện này có thể có chút hiểu lầm.'),
        v('态度', 'tàidu', 'thái độ', 'Danh từ', '她的服务态度温和又专业。', 'Tā de fúwù tàidu wēnhé yòu zhuānyè.', 'Thái độ phục vụ của cô ấy ôn hòa mà chuyên nghiệp.'),
        v('理解', 'lǐjiě', 'thông cảm, hiểu', 'Động từ', '我非常理解您现在的心情。', 'Wǒ fēicháng lǐjiě nín xiànzài de xīnqíng.', 'Tôi rất thấu hiểu tâm trạng hiện tại của ngài.'),
        v('满意', 'mǎnyì', 'hài lòng', 'Tính từ', '我们会尽力给您一个满意的答复。', 'Wǒmen huì jìnlì gěi nín yí ge mǎnyì de dáfù.', 'Chúng tôi sẽ cố gắng hết sức đưa ra câu trả lời hài lòng cho ngài.')
      ],
      grammar: [
        g('实在 + 抱歉 / 不好意思', 'Shízài + bàoqiàn', 'Quả thực rất xin lỗi', 'Phó từ 实在 nhấn mạnh tính chân thành khi nhận lỗi hoặc đánh giá khách quan.', [
          { zh: '实在抱歉，这是我们工作上的失误。', py: 'Shízài bàoqiàn, zhè shì wǒmen gōngzuò shàng de shīwù.', vi: 'Thật sự xin lỗi, đây là sơ suất trong công việc của chúng tôi.' }
        ]),
        g('为 + 宾语 + 动词', 'Wèi + bīnyǔ + V', 'Làm gì cho ai (trang trọng)', 'Trang trọng hơn 给 trong văn phong dịch vụ khách hàng và công sở.', [
          { zh: '我马上为您重新安排发货。', py: 'Wǒ mǎshàng wèi nín chóngxīn ānpái fāhuò.', vi: 'Tôi sẽ lập tức sắp xếp gửi lại hàng cho ngài.' }
        ])
      ],
      dialogue: [
        d('Khách hàng', 'Khách VIP', '你们发过来的货物型号好像不对！', 'Nǐmen fā guòlái de huòwù xínghào hǎoxiàng bú duì!', 'Mã hàng bên các bạn gửi sang hình như không đúng rồi!'),
        d('Thu Trang', 'CSKH', '实在抱歉！我非常理解您的着急，请把订单号发给我。', 'Shízài bàoqiàn! Wǒ fēicháng lǐjiě nín de zháojí, qǐng bǎ dìngdānhào fā gěi wǒ.', 'Thật sự xin lỗi! Tôi rất hiểu sự sốt ruột của ngài, xin gửi giúp tôi mã đơn hàng.'),
        d('Khách hàng', 'Khách VIP', '单号是8092，我明天早上就要用。', 'Dānhào shì 8092, wǒ míngtiān zǎoshang jiù yào yòng.', 'Mã đơn là 8092, sáng mai tôi phải dùng rồi.'),
        d('Thu Trang', 'CSKH', '我马上为您核实仓库记录，十分钟内给您满意的解决。', 'Wǒ mǎshàng wèi nín héshí cāngkù jìlù, shí fēnzhōng nèi gěi nín mǎnyì de jiějué.', 'Tôi lập tức xác minh lại kho giúp ngài, trong 10 phút sẽ có hướng xử lý hài lòng.'),
        d('Khách hàng', 'Khách VIP', '看你态度这么认真，那我耐心等一会儿。', 'Kàn nǐ tàidu zhème rènzhēn, nà wǒ nàixīn děng yíhuìr.', 'Thấy thái độ cô nghiêm túc vậy thì tôi kiên nhẫn đợi một lát vậy.')
      ],
      reflexPrompts: [
        r('hsk4-03-r1', 'Xin lỗi khách và báo sẽ xác minh ngay.', '我的包裹怎么还没到？', 'Wǒ de bāoguǒ zěnme hái méi dào?', '实在抱歉马上为您核实', 'Shízài bàoqiàn mǎshàng wèi nín héshí', ['抱歉', '核实'], [
          opt('实在抱歉，我马上为您核实。', 'Shízài bàoqiàn, wǒ mǎshàng wèi nín héshí.', 'Thật sự xin lỗi, tôi lập tức xác minh giúp ngài.'),
          opt('这不是我的误会。', 'Zhè bú shì wǒ de wùhuì.', 'Đây không phải hiểu lầm của tôi.'),
          opt('你态度太慢了。', 'Nǐ tàidu tài màn le.', 'Thái độ bạn chậm quá.')
        ], 0, 'Ghép 实在抱歉 + 为您核实.'),
        r('hsk4-03-r2', 'Bày tỏ sự đồng cảm: Tôi rất hiểu tâm trạng của bạn.', '等了这么久我真生气！', 'Děng le zhème jiǔ wǒ zhēn shēngqì!', '我非常理解您的心情', 'Wǒ fēicháng lǐjiě nín de xīnqíng', ['理解', '心情'], [
          opt('你别生气了。', 'Nǐ bié shēngqì le.', 'Bạn đừng giận nữa.'),
          opt('我非常理解您现在的心情。', 'Wǒ fēicháng lǐjiě nín xiànzài de xīnqíng.', 'Tôi rất thấu hiểu tâm trạng hiện tại của ngài.'),
          opt('我们没有态度。', 'Wǒmen méiyǒu tàidu.', 'Chúng tôi không có thái độ.')
        ], 1, 'Dùng động từ 理解 (thấu hiểu).'),
        r('hsk4-03-r3', 'Cảm ơn khách đã kiên nhẫn chờ đợi.', '好的，我再等五分钟。', 'Hǎo de, wǒ zài děng wǔ fēnzhōng.', '感谢您的耐心等待', 'Gǎnxiè nín de nàixīn děngdài', ['耐心', '等待'], [
          opt('我已经满意了。', 'Wǒ yǐjīng mǎnyì le.', 'Tôi hài lòng rồi.'),
          opt('刚才有个误会。', 'Gāngcái yǒu ge wùhuì.', 'Vừa nãy có hiểu lầm.'),
          opt('非常感谢您的耐心等待！', 'Fēicháng gǎnxiè nín de nàixīn děngdài!', 'Rất cảm ơn sự kiên nhẫn chờ đợi của ngài!')
        ], 2, 'Dùng cụm 耐心等待.')
      ]
    },
    {
      id: 'hsk4-04', level: 4, order: 4, durationMinutes: 14,
      title: 'Chi tiêu thông minh & Cân bằng cuộc sống', titleZh: '省钱不如会花钱', titlePy: 'Shěngqián bùrú huì huāqián',
      topic: 'Tài chính cá nhân', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Bàn về tiêu dùng hợp lý, đầu tư cho bản thân bằng 不如 và 不仅...反而...',
        suggestedKeywords: ['消费', '省钱', '浪费', '价值', '合理', '后悔', '考虑'],
        targetGrammar: ['A 不如 B (A không bằng B)', '值得 + Động từ (đáng để làm gì)'],
        sampleScenarioVi: 'Hai người bạn bàn về việc mua khóa học kỹ năng hay giữ tiền tiết kiệm.'
      },
      vocab: [
        v('消费', 'xiāofèi', 'tiêu dùng, chi tiêu', 'Động từ/Danh từ', '年轻人应该养成理性消费的习惯。', 'Niánqīngrén yīnggāi yǎngchéng lǐxìng xiāofèi de xíguàn.', 'Người trẻ nên rèn thói quen tiêu dùng lý trí.'),
        v('浪费', 'làngfèi', 'lãng phí', 'Động từ/Tính từ', '买回来不用才是最浪费的。', 'Mǎi huílái bú yòng cái shì zuì làngfèi de.', 'Mua về không dùng mới là lãng phí nhất.'),
        v('价值', 'jiàzhí', 'giá trị', 'Danh từ', '真正有价值的是知识与经验。', 'Zhēnzhèng yǒu jiàzhí de shì zhīshi yǔ jīngyàn.', 'Thứ thực sự có giá trị là tri thức và kinh nghiệm.'),
        v('合理', 'hélǐ', 'hợp lý', 'Tính từ', '只要预算合理，就可以放心安排。', 'Zhǐyào yùsuàn hélǐ, jiù kěyǐ fàngxīn ānpái.', 'Chỉ cần ngân sách hợp lý là có thể yên tâm sắp xếp.'),
        v('后悔', 'hòuhuǐ', 'hối hận', 'Động từ', '为了省一点钱错过机会，以后会后悔的。', 'Wèile shěng yìdiǎn qián cuòguò jīhuì, yǐhòu huì hòuhuǐ de.', 'Vì tiết kiệm chút tiền mà lỡ cơ hội, sau này sẽ hối hận đấy.'),
        v('考虑', 'kǎolǜ', 'cân nhắc, suy nghĩ', 'Động từ', '我再仔细考虑两天再做决定。', 'Wǒ zài zǐxì kǎolǜ liǎng tiān zài zuò juédìng.', 'Để tôi cân nhắc kỹ thêm 2 ngày rồi quyết định.'),
        v('值得', 'zhídé', 'đáng, xứng đáng', 'Động từ', '投资自己永远是最值得的事情。', 'Tóuzī zìjǐ yǒngyuǎn shì zuì zhídé de shìqing.', 'Đầu tư cho bản thân luôn là việc đáng giá nhất.')
      ],
      grammar: [
        g('A 不如 B (+ Tính từ / Động từ)', 'A bùrú B', 'A không bằng B / Thà B còn hơn A', 'Dùng để so sánh hai lựa chọn và khuyên chọn vế B.', [
          { zh: '天天熬夜省时间，不如早睡提高白天的效率。', py: 'Tiāntiān áoyè shěng shíjiān, bùrú zǎoshuì tígāo báitiān de xiàolǜ.', vi: 'Ngày nào cũng thức khuya tiết kiệm giờ không bằng ngủ sớm tăng hiệu suất ban ngày.' }
        ]),
        g('值得 + 动词 / 名词', 'zhídé + V / N', 'Đáng để...', 'Diễn tả giá trị tương xứng với công sức hoặc tiền bạc bỏ ra.', [
          { zh: '这本书内容扎实，非常值得反复阅读。', py: 'Zhè běn shū nèiróng zhāshí, fēicháng zhídé fǎnfù yuèdú.', vi: 'Cuốn sách này nội dung chắc chắn, rất đáng đọc đi đọc lại.' }
        ])
      ],
      dialogue: [
        d('Gia Bảo', 'Bạn thân', '这个课程要两千块，我有点舍不得，你说要不要报？', 'Zhège kèchéng yào liǎngqiān kuài, wǒ yǒudiǎn shěbude, nǐ shuō yào bu yào bào?', 'Khóa học này tốn 2000 tệ, tôi hơi tiếc tiền, bạn bảo có nên đăng ký không?'),
        d('Khả Hân', 'Bạn thân', '我觉得如果是为了提升能力，这笔消费很值得。', 'Wǒ juéde rúguǒ shì wèile tíshēng nénglì, zhè bǐ xiāofèi hěn zhídé.', 'Tôi thấy nếu để nâng cao năng lực thì khoản chi này rất đáng.'),
        d('Gia Bảo', 'Bạn thân', '可我怕买了之后没时间学，那样就浪费了。', 'Kě wǒ pà mǎi le zhīhòu méi shíjiān xué, nàyàng jiù làngfèi le.', 'Nhưng tôi sợ mua xong không có thời gian học, thế thì lãng phí lắm.'),
        d('Khả Hân', 'Bạn thân', '那就先合理安排时间。盲目省钱不如把钱花在有价值的地方。', 'Nà jiù xiān hélǐ ānpái shíjiān. Mángmù shěngqián bùrú bǎ qián huā zài yǒu jiàzhí de dìfang.', 'Vậy hãy sắp xếp thời gian hợp lý trước. Tiết kiệm mù quáng không bằng tiêu vào chỗ có giá trị.'),
        d('Gia Bảo', 'Bạn thân', '有道理，免得以后后悔，我再认真考虑一下计划！', 'Yǒu dàolǐ, miǎnde yǐhòu hòuhuǐ, wǒ zài rènzhēn kǎolǜ yíxià jìhuà!', 'Có lý đấy, kẻo sau này hối hận, để tôi cân nhắc kỹ kế hoạch thêm chút!')
      ],
      reflexPrompts: [
        r('hsk4-04-r1', 'Dùng 值得 nói: Đầu tư cho sức khỏe rất đáng giá.', '花钱健身有必要吗？', 'Huāqián jiànshēn yǒu bìyào ma?', '为了健康很值得', 'Wèile jiànkāng hěn zhídé', ['值得'], [
          opt('为了健康消费非常值得。', 'Wèile jiànkāng xiāofèi fēicháng zhídé.', 'Chi tiêu vì sức khỏe vô cùng đáng giá.'),
          opt('这样太浪费了。', 'Zhèyàng tài làngfèi le.', 'Như vậy lãng phí quá.'),
          opt('我考虑不健康。', 'Wǒ kǎolǜ bú jiànkāng.', '(Sai nghĩa)')
        ], 0, 'Dùng tính từ/động từ 值得.'),
        r('hsk4-04-r2', 'Dùng 不如: Mua đồ rẻ nhưng hỏng nhanh không bằng mua loại bền.', '买便宜的还是耐用的？', 'Mǎi piányi de háishi nàiyòng de?', '买便宜的不如买质量好的', 'Mǎi piányi de bùrú mǎi zhìliàng hǎo de', ['不如'], [
          opt('质量好的太贵了。', 'Zhìliàng hǎo de tài guì le.', 'Loại tốt đắt quá.'),
          opt('买便宜的不如买质量好的。', 'Mǎi piányi de bùrú mǎi zhìliàng hǎo de.', 'Mua đồ rẻ không bằng mua đồ chất lượng tốt.'),
          opt('我从不消费。', 'Wǒ cóngbù xiāofèi.', 'Tôi không bao giờ tiêu dùng.')
        ], 1, 'Dùng cấu trúc A 不如 B.'),
        r('hsk4-04-r3', 'Nói: Để tôi cân nhắc thêm rồi quyết định.', '你确定要签合同了吗？', 'Nǐ quèdìng yào qiān hétong le ma?', '我再考虑一下', 'Wǒ zài kǎolǜ yíxià', ['考虑'], [
          opt('我现在很后悔。', 'Wǒ xiànzài hěn hòuhuǐ.', 'Giờ tôi rất hối hận.'),
          opt('这没有价值。', 'Zhè méiyǒu jiàzhí.', 'Cái này không có giá trị.'),
          opt('让我再仔细考虑一下。', 'Ràng wǒ zài zǐxì kǎolǜ yíxià.', 'Để tôi cân nhắc kỹ thêm một chút.')
        ], 2, 'Dùng động từ 考虑 (cân nhắc).')
      ]
    },
    {
      id: 'hsk4-05', level: 4, order: 5, durationMinutes: 14,
      title: 'Công nghệ & Làm việc từ xa', titleZh: '网络拉近了人与人的距离', titlePy: 'Wǎngluò lājìn le rén yǔ rén de jùlí',
      topic: 'Công nghệ & Truyền thông', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Thảo luận mặt tích cực và hạn chế của Internet và làm việc từ xa.',
        suggestedKeywords: ['网络', '交流', '方便', '信息', '保护', '隐私', '不过'],
        targetGrammar: ['随着 + xu hướng，...', '一方面...，另一方面...'],
        sampleScenarioVi: 'Trao đổi quan điểm về làm việc từ xa và an toàn thông tin.'
      },
      vocab: [
        v('随着', 'suízhe', 'cùng với, theo (sự phát triển)', 'Giới từ', '随着科技的发展，远程办公越来越普遍。', 'Suízhe kējì de fāzhǎn, yuǎnchéng bàngōng yuèláiyuè pǔbiàn.', 'Cùng với sự phát triển công nghệ, làm việc từ xa ngày càng phổ biến.'),
        v('交流', 'jiāoliú', 'giao lưu, trao đổi', 'Động từ/Danh từ', '线上视频让跨国交流变得很轻松。', 'Xiànshàng shìpín ràng kuàguó jiāoliú biànde hěn qīngsōng.', 'Video trực tuyến giúp giao lưu xuyên quốc gia trở nên nhẹ nhàng.'),
        v('信息', 'xìnxī', 'thông tin', 'Danh từ', '在网上发送重要信息时要格外小心。', 'Zài wǎngshàng fāsòng zhòngyào xìnxī shí yào géwài xiǎoxīn.', 'Khi gửi thông tin quan trọng trên mạng cần hết sức cẩn thận.'),
        v('保护', 'bǎohù', 'bảo vệ', 'Động từ', '我们必须学会保护个人隐私。', 'Wǒmen bìxū xuéhuì bǎohù gèrén yǐnsī.', 'Chúng ta phải học cách bảo vệ quyền riêng tư cá nhân.'),
        v('普遍', 'pǔbiàn', 'phổ biến', 'Tính từ', '无现金支付在城市里已经很普遍了。', 'Wú xiànjīn zhīfù zài chéngshì lǐ yǐjīng hěn pǔbiàn le.', 'Thanh toán không tiền mặt ở thành phố đã rất phổ biến rồi.'),
        v('不过', 'búguò', 'tuy nhiên, nhưng mà', 'Liên từ', '远程办公很自由，不过对自律要求也高。', 'Yuǎnchéng bàngōng hěn zìyóu, búguò duì zìlǜ yāoqiú yě gāo.', 'Làm từ xa rất tự do, nhưng đòi hỏi tính tự giác cũng cao.'),
        v('丰富', 'fēngfù', 'phong phú', 'Tính từ/Động từ', '网上的学习资源越来越丰富了。', 'Wǎngshàng de xuéxí zīyuán yuèláiyuè fēngfù le.', 'Tài nguyên học tập trên mạng ngày càng phong phú.')
      ],
      grammar: [
        g('随着 + 名词性短语，...', 'Suízhe ..., ...', 'Cùng với..., theo đà...', 'Thường đặt ở đầu câu nêu bối cảnh biến đổi theo thời gian.', [
          { zh: '随着生活节奏加快，大家更重视效率了。', py: 'Suízhe shēnghuó jiézòu jiākuài, dàjiā gèng zhòngshì xiàolǜ le.', vi: 'Cùng với nhịp sống tăng nhanh, mọi người coi trọng hiệu suất hơn.' }
        ]),
        g('一方面...，另一方面...', 'Yìfāngmiàn ..., lìng yìfāngmiàn ...', 'Một mặt..., mặt khác...', 'Dùng để phân tích hai khía cạnh song song hoặc đối chiếu ưu/nhược điểm.', [
          { zh: '网络一方面方便了联系，另一方面也带来信息安全问题。', py: 'Wǎngluò yìfāngmiàn fāngbiàn le liánxì, lìng yìfāngmiàn yě dài lái xìnxī ānquán wèntí.', vi: 'Mạng một mặt giúp liên lạc tiện hơn, mặt khác cũng mang lại vấn đề an toàn thông tin.' }
        ])
      ],
      dialogue: [
        d('Hải Đăng', 'Kỹ sư', '随着网络技术的发展，现在很多公司都支持远程办公了。', 'Suízhe wǎngluò jìshù de fāzhǎn, xiànzài hěn duō gōngsī dōu zhīchí yuǎnchéng bàngōng le.', 'Cùng với sự phát triển công nghệ mạng, giờ nhiều công ty đã hỗ trợ làm từ xa rồi.'),
        d('Thúy Nga', 'Nhà thiết kế', '是啊，一方面省去了堵车时间，另一方面团队交流也挺方便的。', 'Shì a, yìfāngmiàn shěngqù le dǔchē shíjiān, lìng yìfāngmiàn tuánduì jiāoliú yě tǐng fāngbiàn de.', 'Đúng vậy, một mặt đỡ thời gian kẹt xe, mặt khác trao đổi nhóm cũng khá tiện.'),
        d('Hải Đăng', 'Kỹ sư', '不过在家工作久了，有时候会觉得和同事缺少面对面沟通。', 'Búguò zài jiā gōngzuò jiǔ le, yǒu shíhou huì juéde hé tóngshì quēshǎo miànduìmiàn gōutōng.', 'Nhưng làm ở nhà lâu, đôi khi thấy thiếu giao tiếp trực tiếp với đồng nghiệp.'),
        d('Thúy Nga', 'Nhà thiết kế', '而且还要注意保护公司的敏感信息，不能随便连公共Wi-Fi。', 'Érqiě hái yào zhùyì bǎohù gōngsī de mǐngǎn xìnxī, bù néng suíbiàn lián gōnggòng Wi-Fi.', 'Hơn nữa còn phải chú ý bảo vệ thông tin nhạy cảm của công ty, không được tùy tiện bắt Wi-Fi công cộng.'),
        d('Hải Đăng', 'Kỹ sư', '没错，安全永远是第一位的！', 'Méicuò, ānquán yǒngyuǎn shì dì-yī wèi de!', 'Chuẩn luôn, an toàn luôn là ưu tiên số một!')
      ],
      reflexPrompts: [
        r('hsk4-05-r1', 'Nêu xu hướng: Cùng với sự phát triển công nghệ, học trực tuyến rất phổ biến.', '现在学习方式有什么变化？', 'Xiànzài xuéxí fāngshì yǒu shénme biànhuà?', '随着科技发展网上学习很普遍', 'Suízhe kējì fāzhǎn wǎngshàng xuéxí hěn pǔbiàn', ['随着', '普遍'], [
          opt('随着科技发展，网上学习已经很普遍了。', 'Suízhe kējì fāzhǎn, wǎngshàng xuéxí yǐjīng hěn pǔbiàn le.', 'Cùng với sự phát triển công nghệ, học trực tuyến đã rất phổ biến.'),
          opt('我保护了网络信息。', 'Wǒ bǎohù le wǎngluò xìnxī.', 'Tôi đã bảo vệ thông tin mạng.'),
          opt('交流非常浪费。', 'Jiāoliú fēicháng làngfèi.', 'Giao lưu rất lãng phí.')
        ], 0, 'Dùng 随着 + phát triển, ... + 普遍.'),
        r('hsk4-05-r2', 'Nhắc nhở: Cần chú ý bảo vệ thông tin cá nhân.', '网上注册账号要注意什么？', 'Wǎngshàng zhùcè zhànghào yào zhùyì shénme?', '注意保护个人信息', 'Zhùyì bǎohù gèrén xìnxī', ['保护', '信息'], [
          opt('多看丰富电影。', 'Duō kàn fēngfù diànyǐng.', 'Xem nhiều phim phong phú.'),
          opt('要注意保护个人信息安全。', 'Yào zhùyì bǎohù gèrén xìnxī ānquán.', 'Phải chú ý bảo vệ an toàn thông tin cá nhân.'),
          opt('一方面很贵，一方面便宜。', 'Yìfāngmiàn hěn guì, yìfāngmiàn piányi.', '(Chưa đúng cấu trúc)')
        ], 1, 'Dùng cụm 保护...信息.'),
        r('hsk4-05-r3', 'Phân tích hai mặt: Một mặt tiện lợi, mặt khác cần tự giác.', '你喜欢在家办公吗？', 'Nǐ xǐhuan zài jiā bàngōng ma?', '一方面方便另一方面要自律', 'Yìfāngmiàn fāngbiàn lìng yìfāngmiàn yào zìlǜ', ['一方面', '另一方面'], [
          opt('只要自由就行。', 'Zhǐyào zìyóu jiù xíng.', 'Chỉ cần tự do là được.'),
          opt('不过我不交流。', 'Búguò wǒ bù jiāoliú.', 'Nhưng tôi không giao lưu.'),
          opt('一方面很方便，另一方面也需要自律。', 'Yìfāngmiàn hěn fāngbiàn, lìng yìfāngmiàn yě xūyào zìlǜ.', 'Một mặt rất tiện, mặt khác cũng cần sự tự giác.')
        ], 2, 'Dùng 一方面..., 另一方面...')
      ]
    },
    {
      id: 'hsk4-06', level: 4, order: 6, durationMinutes: 15,
      title: 'Tổng kết mục tiêu & Thích nghi văn hóa', titleZh: '入乡随俗，适应新环境', titlePy: 'Rùxiāng-suísú, shìyìng xīn huánjìng',
      topic: 'Văn hóa & Định hướng tương lai', hasBuiltInDetail: true,
      outline: {
        objectiveVi: 'Diễn đạt sự thích nghi môi trường mới, tôn trọng khác biệt văn hóa và tổng kết mục tiêu.',
        suggestedKeywords: ['适应', '文化', '尊重', '鼓励', '收获', '无论', '坚持'],
        targetGrammar: ['无论...，都... (Bất luận thế nào đều...)', '受 + người + 鼓励 / 影响'],
        sampleScenarioVi: 'Chia sẻ cảm nhận sau một năm làm việc/du học ở môi trường mới.'
      },
      vocab: [
        v('适应', 'shìyìng', 'thích nghi', 'Động từ', '刚来的时候不太习惯，现在已经完全适应了。', 'Gāng lái de shíhou bú tài xíguàn, xiànzài yǐjīng wánquán shìyìng le.', 'Mới tới còn chưa quen, giờ đã hoàn toàn thích nghi rồi.'),
        v('文化', 'wénhuà', 'văn hóa', 'Danh từ', '了解当地文化有助于更好地交朋友。', 'Liǎojiě dāngdì wénhuà yǒuzhùyú gèng hǎo de jiāo péngyou.', 'Hiểu văn hóa địa phương giúp kết bạn tốt hơn.'),
        v('尊重', 'zūnzhòng', 'tôn trọng', 'Động từ', '无论在哪里，都要尊重别人的习惯。', 'Wúlùn zài nǎlǐ, dōu yào zūnzhòng biérén de xíguàn.', 'Bất luận ở đâu đều phải tôn trọng thói quen của người khác.'),
        v('鼓励', 'gǔlì', 'động viên, khích lệ', 'Động từ/Danh từ', '老师的鼓励给了我很大的信心。', 'Lǎoshī de gǔlì gěi le wǒ hěn dà de xìnxīn.', 'Sự khích lệ của thầy đã cho tôi rất nhiều niềm tin.'),
        v('收获', 'shōuhuò', 'thu hoạch, gặt hái', 'Động từ/Danh từ', '这一年的经历让我收获颇丰。', 'Zhè yì nián de jīnglì ràng wǒ shōuhuò pō fēng.', 'Trải nghiệm một năm này giúp tôi gặt hái rất nhiều.'),
        v('无论', 'wúlùn', 'bất luận, dù cho', 'Liên từ', '无论遇到什么挑战，我都不会放弃。', 'Wúlùn yùdào shénme tiǎozhàn, wǒ dōu bú huì fàngqì.', 'Dù gặp thử thách nào, tôi cũng sẽ không bỏ cuộc.'),
        v('坚持', 'jiānchí', 'kiên trì', 'Động từ', '成功往往属于能坚持到最后的人。', 'Chénggōng wǎngwǎng shǔyú néng jiānchí dào zuìhòu de rén.', 'Thành công thường thuộc về người kiên trì đến cuối cùng.')
      ],
      grammar: [
        g('无论...，都...', 'Wúlùn ..., dōu ...', 'Bất luận / Dù thế nào..., đều...', 'Trang trọng hơn 不管 một chút, thường dùng trong phát biểu, viết luận.', [
          { zh: '无论过程多辛苦，最后的收获都是值得的。', py: 'Wúlùn guòchéng duō xīnkǔ, zuìhòu de shōuhuò dōu shì zhídé de.', vi: 'Dù quá trình vất vả thế nào, thành quả cuối cùng đều xứng đáng.' }
        ]),
        g('得到 / 受到 + Danh từ trừu tượng', 'dédào / shòudào + ...', 'Nhận được sự khích lệ / ảnh hưởng', 'Thường kết hợp với 鼓励 (khích lệ), 表扬 (khen ngợi), 影响 (ảnh hưởng).', [
          { zh: '我在团队里受到了很多前辈的鼓励。', py: 'Wǒ zài tuánduì lǐ shòudào le hěn duō qiánbèi de gǔlì.', vi: 'Trong nhóm tôi nhận được rất nhiều sự khích lệ từ các anh chị đi trước.' }
        ])
      ],
      dialogue: [
        d('Tiền bối', 'Người hướng dẫn', '你来这里工作快一年了，对新环境适应得怎么样？', 'Nǐ lái zhèlǐ gōngzuò kuài yì nián le, duì xīn huánjìng shìyìng de zěnmeyàng?', 'Bạn đến đây làm việc gần một năm rồi, thích nghi môi trường mới thế nào?'),
        d('Tường Vi', 'Nhân viên trẻ', '一开始文化差异挺大的，不过大家一直鼓励我，现在完全适应了。', 'Yì kāishǐ wénhuà chāyì tǐng dà de, búguò dàjiā yìzhí gǔlì wǒ, xiànzài wánquán shìyìng le.', 'Ban đầu khác biệt văn hóa khá lớn, nhưng mọi người luôn động viên nên giờ em thích nghi hoàn toàn rồi.'),
        d('Tiền bối', 'Người hướng dẫn', '这一年你觉得自己最大的收获是什么？', 'Zhè yì nián nǐ juéde zìjǐ zuì dà de shōuhuò shì shénme?', 'Một năm qua bạn thấy thu hoạch lớn nhất của mình là gì?'),
        d('Tường Vi', 'Nhân viên trẻ', '我学会了尊重不同的想法，遇到困难也更能坚持了。', 'Wǒ xuéhuì le zūnzhòng bùtóng de xiǎngfǎ, yùdào kùnnan yě gèng néng jiānchí le.', 'Em học được cách tôn trọng các ý kiến khác biệt và kiên trì hơn khi gặp khó khăn.'),
        d('Tiền bối', 'Người hướng dẫn', '无论未来走到哪一步，保持这份心态就一定能越走越远。', 'Wúlùn wèilái zǒu dào nǎ yí bù, bǎochí zhè fèn xīntài jiù yídìng néng yuè zǒu yuè yuǎn.', 'Dù tương lai đi tới bước nào, giữ vững tâm thế này nhất định sẽ tiến càng xa.')
      ],
      reflexPrompts: [
        r('hsk4-06-r1', 'Chia sẻ: Lúc đầu hơi lạ nhưng giờ đã thích nghi hoàn toàn.', '你习惯这里的生活了吗？', 'Nǐ xíguàn zhèlǐ de shēnghuó le ma?', '现在已经完全适应了', 'Xiànzài yǐjīng wánquán shìyìng le', ['适应'], [
          opt('现在已经完全适应了。', 'Xiànzài yǐjīng wánquán shìyìng le.', 'Giờ đã hoàn toàn thích nghi rồi.'),
          opt('我还没尊重环境。', 'Wǒ hái méi zūnzhòng huánjìng.', 'Tôi vẫn chưa tôn trọng môi trường.'),
          opt('文化非常浪费。', 'Wénhuà fēicháng làngfèi.', 'Văn hóa rất lãng phí.')
        ], 0, 'Dùng động từ 适应 (thích nghi).'),
        r('hsk4-06-r2', 'Dùng 无论...都: Dù gặp khó khăn nào tôi cũng kiên trì.', '如果项目失败了呢？', 'Rúguǒ xiàngmù shībài le ne?', '无论多难我都会坚持', 'Wúlùn duō nán wǒ dōu huì jiānchí', ['无论', '都', '坚持'], [
          opt('既然难就放弃。', 'Jìrán nán jiù fàngqì.', 'Đã khó thì bỏ cuộc.'),
          opt('无论多难，我都会坚持下去。', 'Wúlùn duō nán, wǒ dōu huì jiānchí xiàqù.', 'Bất luận khó đến đâu, tôi đều sẽ kiên trì tiếp.'),
          opt('我的收获很少。', 'Wǒ de shōuhuò hěn shǎo.', 'Thu hoạch của tôi rất ít.')
        ], 1, 'Dùng cặp 无论...都 + 坚持.'),
        r('hsk4-06-r3', 'Nói: Cần tôn trọng sự khác biệt văn hóa.', '和外国同事合作要注意什么？', 'Hé wàiguó tóngshì hézuò yào zhùyì shénme?', '要尊重彼此的文化', 'Yào zūnzhòng bǐcǐ de wénhuà', ['尊重', '文化'], [
          opt('不用互相交流。', 'Búyòng hùxiāng jiāoliú.', 'Không cần giao lưu lẫn nhau.'),
          opt('只需要保护自己。', 'Zhǐ xūyào bǎohù zìjǐ.', 'Chỉ cần bảo vệ bản thân.'),
          opt('最重要的是尊重彼此的文化和习惯。', 'Zuì zhòngyào de shì zūnzhòng bǐcǐ de wénhuà hé xíguàn.', 'Quan trọng nhất là tôn trọng văn hóa và thói quen của nhau.')
        ], 2, 'Ghép 尊重 + 文化.')
      ]
    },

    /* ==================== HSK 5 (6 BLUEPRINT LESSONS — AI 1-CALL EXPANSION) ==================== */
    {
      id: 'hsk5-01', level: 5, order: 1, durationMinutes: 15,
      title: 'Kinh tế số & Xu hướng tiêu dùng mới', titleZh: '数字经济与消费升级', titlePy: 'Shùzì jīngjì yǔ xiāofèi shēngjí',
      topic: 'Kinh tế & Xã hội', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Phân tích tác động của thương mại điện tử, thanh toán số và xu hướng tiêu dùng trải nghiệm.',
        suggestedKeywords: ['趋势', '促进', '平台', '体验', '竞争', '转型', '显著'],
        targetGrammar: ['以...为基础 (lấy... làm nền tảng)', '可见 (có thể thấy rằng)'],
        sampleScenarioVi: 'Thảo luận bàn tròn về chuyển đổi mô hình bán lẻ truyền thống sang trực tuyến.'
      }
    },
    {
      id: 'hsk5-02', level: 5, order: 2, durationMinutes: 15,
      title: 'Nghệ thuật đàm phán & Nhượng bộ khéo léo', titleZh: '双赢谈判的艺术', titlePy: 'Shuāngyíng tánpàn de yìshù',
      topic: 'Thương mại & Đàm phán', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Thương lượng điều khoản hợp tác, nhượng bộ có điều kiện và giữ vững nguyên tắc đôi bên cùng có lợi.',
        suggestedKeywords: ['谈判', '妥协', '底线', '利益', '达成', '共识', '双赢'],
        targetGrammar: ['在...的前提下 (trên tiền đề...)', '与其...，不如...'],
        sampleScenarioVi: 'Đàm phán gia hạn hợp đồng phân phối chiến lược.'
      }
    },
    {
      id: 'hsk5-03', level: 5, order: 3, durationMinutes: 15,
      title: 'Tâm lý học hạnh phúc & Áp lực đô thị', titleZh: '快节奏下的心理平衡', titlePy: 'Kuài jiézòu xià de xīnlǐ pínghéng',
      topic: 'Tâm lý & Đời sống', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Diễn đạt trạng thái tâm lý tinh tế, giải tỏa lo âu và cân bằng giữa tham vọng với an yên.',
        suggestedKeywords: ['焦虑', '调节', '心态', '倾诉', '释放', '追求', '满足'],
        targetGrammar: ['难免 (khó tránh khỏi)', '说到底 (nói cho cùng thì)'],
        sampleScenarioVi: 'Tâm sự chuyên sâu giữa hai người bạn lâu năm sau giờ làm.'
      }
    },
    {
      id: 'hsk5-04', level: 5, order: 4, durationMinutes: 15,
      title: 'Phát triển bền vững & Trách nhiệm xanh', titleZh: '环保意识与可持续发展', titlePy: 'Huánbǎo yìshí yǔ kě chíxù fāzhǎn',
      topic: 'Môi trường & Đô thị', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Trình bày giải pháp giảm phát thải, tái chế tài nguyên và trách nhiệm xã hội của doanh nghiệp.',
        suggestedKeywords: ['能源', '排放', '回收', '持续', '措施', '呼吁', '生态'],
        targetGrammar: ['从而 (từ đó mà)', '并非...而是...'],
        sampleScenarioVi: 'Thuyết trình đề án văn phòng xanh trước ban giám đốc.'
      }
    },
    {
      id: 'hsk5-05', level: 5, order: 5, durationMinutes: 15,
      title: 'Văn hóa ẩm thực & Tinh thần lễ nghĩa', titleZh: '餐桌上的中国礼仪', titlePy: 'Cānzhuō shàng de Zhōngguó lǐyí',
      topic: 'Văn hóa & Giao tế', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Hiểu quy tắc bàn tiệc thương mại, cách mời rượu, sắp xếp chỗ ngồi và giao tiếp khéo léo.',
        suggestedKeywords: ['讲究', '敬酒', '礼貌', '场合', '周到', '热情', '融洽'],
        targetGrammar: ['免不了 (không tránh khỏi)', '难怪 (chẳng trách)'],
        sampleScenarioVi: 'Tiếp đón đối tác quan trọng tại nhà hàng truyền thống.'
      }
    },
    {
      id: 'hsk5-06', level: 5, order: 6, durationMinutes: 15,
      title: 'Đọc hiểu báo chí & Phân tích tin tức', titleZh: '深度报道与客观视角', titlePy: 'Shēndù bàodào yǔ kèguān shìjiǎo',
      topic: 'Truyền thông & Thời sự', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Tóm tắt bản tin kinh tế – xã hội, phân biệt sự kiện với bình luận chủ quan.',
        suggestedKeywords: ['报道', '客观', '现象', '揭示', '依据', '引发', '争议'],
        targetGrammar: ['据...报道 (theo bản tin từ...)', '总而言之 (tổng kết lại)'],
        sampleScenarioVi: 'Trao đổi bình luận về một hiện tượng xã hội nóng trên mặt báo.'
      }
    },

    /* ==================== HSK 6 (6 BLUEPRINT LESSONS — AI 1-CALL EXPANSION) ==================== */
    {
      id: 'hsk6-01', level: 6, order: 1, durationMinutes: 15,
      title: 'Trí tuệ nhân tạo & Đạo đức công nghệ', titleZh: '人工智能时代的伦理思考', titlePy: 'Réngōng zhìnéng shídài de lúnlǐ sīkǎo',
      topic: 'Khoa học & Triết lý công nghệ', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Tranh luận sâu sắc về ranh giới giữa tự động hóa, sáng tạo con người và đạo đức thuật toán.',
        suggestedKeywords: ['颠覆', '伦理', '替代', '潜移默化', '规范', '双刃剑', '驾驭'],
        targetGrammar: ['固然...，然而... (Quả thực... thế nhưng...)', '无非 (chẳng qua chỉ là)'],
        sampleScenarioVi: 'Diễn đàn chuyên gia bàn về tác động dài hạn của AI đối với thị trường lao động.'
      }
    },
    {
      id: 'hsk6-02', level: 6, order: 2, durationMinutes: 15,
      title: 'Thành ngữ bốn chữ & Văn phong tu từ', titleZh: '成语运用与表达升华', titlePy: 'Chéngyǔ yùnyòng yǔ biǎodá shēnghuá',
      topic: 'Ngôn ngữ & Tu từ học', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Vận dụng tự nhiên các thành ngữ cốt lõi HSK 6 vào tranh luận và văn viết tinh luyện.',
        suggestedKeywords: ['循序渐进', '一举两得', '雪中送炭', '半途而废', '精益求精', '水到渠成', '见仁见智'],
        targetGrammar: ['Vận dụng thành ngữ làm vị ngữ & định ngữ', 'Đảo ngữ nhấn mạnh'],
        sampleScenarioVi: 'Phản biện và nâng tầm câu nói thông thường thành lập luận súc tích.'
      }
    },
    {
      id: 'hsk6-03', level: 6, order: 3, durationMinutes: 15,
      title: 'Quản trị khủng hoảng truyền thông', titleZh: '公关危机与舆论引导', titlePy: 'Gōngguān wēijī yǔ yúlùn yǐndǎo',
      topic: 'Quản trị cấp cao', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Xây dựng thông cáo phản hồi khủng hoảng, cân bằng minh bạch thông tin và bảo vệ uy tín thương hiệu.',
        suggestedKeywords: ['危机', '澄清', '舆论', '挽回', '坦诚', '公信力', '妥善'],
        targetGrammar: ['当务之急 (việc cấp bách hàng đầu)', '倘若...则...'],
        sampleScenarioVi: 'Họp ban điều hành xử lý tin đồn thất thiệt lan truyền nhanh.'
      }
    },
    {
      id: 'hsk6-04', level: 6, order: 4, durationMinutes: 15,
      title: 'Triết lý phương Đông & Nghệ thuật sống', titleZh: '知足常乐与顺其自然', titlePy: 'Zhīzú chánglè yǔ shùnqí-zìrán',
      topic: 'Văn hóa tư tưởng', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Đối thoại về tư tưởng Nho – Đạo trong đời sống hiện đại và thái độ ứng xử trước biến cố.',
        suggestedKeywords: ['豁达', '淡泊', '得失', '境界', '沉淀', '领悟', '从容'],
        targetGrammar: ['与其...毋宁... (Thà... còn hơn...)', '何尝不是 (há chẳng phải là)'],
        sampleScenarioVi: 'Cuộc đàm đạo bên ấm trà về thành bại và sự trưởng thành.'
      }
    },
    {
      id: 'hsk6-05', level: 6, order: 5, durationMinutes: 15,
      title: 'Chuỗi cung ứng toàn cầu & Địa kinh tế', titleZh: '全球供应链的重塑与机遇', titlePy: 'Quánqiú gōngyìngliàn de chóngsù yǔ jīyù',
      topic: 'Kinh tế vĩ mô', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Phân tích dịch chuyển chuỗi cung ứng, rủi ro địa chính trị và cơ hội cho doanh nghiệp khu vực.',
        suggestedKeywords: ['重塑', '韧性', '格局', '壁垒', '互补', '布局', '枢纽'],
        targetGrammar: ['鉴于... (Xét thấy...)', '归根结底 (quy cho cùng)'],
        sampleScenarioVi: 'Báo cáo phân tích chiến lược mở rộng nhà máy tại Đông Nam Á.'
      }
    },
    {
      id: 'hsk6-06', level: 6, order: 6, durationMinutes: 15,
      title: 'Hùng biện & Bảo vệ luận điểm phản biện', titleZh: '逻辑思辨与多维论证', titlePy: 'Luójí sībiàn yǔ duōwéi lùnzhèng',
      topic: 'Tư duy phản biện', hasBuiltInDetail: false,
      outline: {
        objectiveVi: 'Tổ chức lập luận chặt chẽ, bác bỏ ngụy biện khéo léo và tổng kết thuyết phục bằng văn phong HSK 6.',
        suggestedKeywords: ['论证', '反驳', '片面', '立足点', '不言而喻', '深思熟虑', '折中'],
        targetGrammar: ['诚然...但也不容忽视... (Quả đúng vậy... nhưng cũng không thể xem nhẹ...)', '由此可见'],
        sampleScenarioVi: 'Phiên tranh biện mô phỏng về cân bằng giữa tăng trưởng nhanh và ổn định dài hạn.'
      }
    }
  ];

  function getLevels() {
    return LEVEL_META.map((m) => ({ ...m }));
  }

  function getLessonsByLevel(level) {
    const lv = Number(level);
    return LESSONS.filter((l) => l.level === lv);
  }

  function getLessonById(id) {
    return LESSONS.find((l) => l.id === id) || null;
  }

  function getAllLessons() {
    return LESSONS;
  }

  function getNextLesson(currentId) {
    const idx = LESSONS.findIndex((l) => l.id === currentId);
    if (idx < 0 || idx + 1 >= LESSONS.length) return null;
    return LESSONS[idx + 1];
  }

  global.NshnHskData = {
    LEVEL_META,
    LESSONS,
    getLevels,
    getLessonsByLevel,
    getLessonById,
    getAllLessons,
    getNextLesson
  };
})(typeof window !== 'undefined' ? window : globalThis);
