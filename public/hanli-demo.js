/**
 * Nhan Sinh Han Ngu (人生汉语) — Hàn Lập (韩立) Roleplay Preset & Offline 2-Chapter Demo
 *
 * Features:
 * - Built-in canonical Hàn Lập (韩立 · Hán Lì) persona: cautious, calculating, low-profile, always keeps a fallback plan.
 * - Full protagonist state: realm, status, inventory items, and 3 canonical-style NPCs.
 * - 2 complete offline chapters (with NPC speaker roles, tone/intent, Hàn Lập's innerThought,
 *   causal summary, practical sentence frames, 4 strategic dialogue/action directions).
 * - Pre-calibrated 5-tier `% Hán` variants (10%, 30%, 50%, 70%, 100%) on both chapters so
 *   switching density works instantaneously offline (0 API key required) with unmistakable progression.
 */
(function initNshnHanLiDemo(global) {
  'use strict';

  const HAN_LI_LIFE_ID = 'life_hanli_demo';

  function buildChapter1Variants() {
    const baseDialogue1 = {
      type: 'dialogue',
      speaker: 'Triệu Chưởng Quầy',
      speakerRole: 'Chưởng quầy / Thương nhân lão luyện',
      tone: 'Niềm nở nhưng dò xét',
      intent: 'Thăm dò túi tiền và nguồn gốc linh thảo của Hàn Lập',
      zh: '{{道友|dàoyǒu|đạo hữu}}{{请留步|qǐng liúbù|xin dừng bước}}！{{这|zhè|này}}{{两株|liǎng zhū|hai cây}}{{青竹草|qīngzhúcǎo|Thanh Trúc Thảo}}{{成色|chéngsè|phẩm chất}}{{不错|bùcuò|khá tốt}}，{{只是|zhǐshì|chỉ là}}{{年份|niánfèn|niên đại}}{{浅了些|qiǎn le xiē|hơi non một chút}}，{{四块|sì kuài|bốn khối}}{{下品|xiàpǐn|hạ phẩm}}{{灵石|língshí|linh thạch}}{{如何|rúhé|thế nào}}？',
      zhRaw: '道友请留步！这两株青竹草成色不错，只是年份浅了些，四块下品灵石如何？',
      vi: 'Đạo hữu xin dừng bước! Hai cây Thanh Trúc Thảo này phẩm chất khá tốt, chỉ là niên đại hơi non một chút, bốn khối linh thạch hạ phẩm thấy thế nào?'
    };

    const baseDialogue2 = {
      type: 'dialogue',
      speaker: 'Vạn Tiểu Sơn',
      speakerRole: 'Tiền bối / Tán tu già dặn',
      tone: 'Trầm ổn, nhắc nhở kín đáo',
      intent: 'Nhắc khéo Hàn Lập tránh lộ của và để mắt tới kẻ đang rình rập',
      zh: '{{小兄弟|xiǎo xiōngdì|tiểu huynh đệ}}，{{坊市|fāngshì|phường thị}}{{里|lǐ|trong}}{{鱼龙混杂|yúlóng-hùnzá|vàng thau lẫn lộn}}，{{交易|jiāoyì|giao dịch}}{{完|wán|xong}}{{就|jiù|thì}}{{早点|zǎodiǎn|sớm chút}}{{回|huí|về}}{{客栈|kèzhàn|khách điếm}}，{{别|bié|đừng}}{{在|zài|ở}}{{巷口|xiàngkǒu|đầu hẻm}}{{久留|jiǔliú|nán lại lâu}}。',
      zhRaw: '小兄弟，坊市里鱼龙混杂，交易完就早点回客栈，别在巷口久留。',
      vi: 'Tiểu huynh đệ, trong phường thị vàng thau lẫn lộn, giao dịch xong thì sớm về khách điếm đi, đừng nán lại lâu ở đầu hẻm.'
    };

    const suggestions = [
      {
        label: 'Giao dịch / Mặc cả khéo léo',
        action: 'Hàn Lập giữ vẻ bình tĩnh, nhẹ giọng nâng giá Thanh Trúc Thảo lên sáu khối linh thạch hoặc đổi lấy hai lá Kim Cang Phù: "掌柜的说笑了，这药草灵气很足，至少要六块灵石。"',
        zh: '{{掌柜的|zhǎngguì de|chưởng quầy}}{{说笑了|shuōxiào le|nói đùa rồi}}，{{这|zhè|này}}{{药草|yàocǎo|dược thảo}}{{灵气|língqì|linh khí}}{{很足|hěn zú|rất dồi dào}}，{{至少|zhìshǎo|ít nhất}}{{要|yào|cần}}{{六块|liù kuài|sáu khối}}{{灵石|língshí|linh thạch}}。',
        zhRaw: '掌柜的说笑了，这药草灵气很足，至少要六块灵石。',
        vi: 'Chưởng quầy nói đùa rồi, dược thảo này linh khí rất dồi dào, ít nhất cũng phải sáu khối linh thạch.'
      },
      {
        label: 'Thăm dò kín đáo',
        action: 'Hàn Lập chắp tay hỏi nhỏ Vạn Tiểu Sơn xem gần đây ở Thái Nam Cốc có ai đang thu mua đan dược hoặc gây chuyện không: "多谢前辈提醒，不知最近坊市可有什么变故？"',
        zh: '{{多谢|duōxiè|đa tạ}}{{前辈|qiánbèi|tiền bối}}{{提醒|tíxǐng|nhắc nhở}}，{{不知|bùzhī|không biết}}{{最近|zuìjìn|gần đây}}{{坊市|fāngshì|phường thị}}{{可有什么|kě yǒu shénme|có chuyện gì}}{{变故|biàngù|biến cố}}？',
        zhRaw: '多谢前辈提醒，不知最近坊市可有什么变故？',
        vi: 'Đa tạ tiền bối nhắc nhở, không biết gần đây phường thị có biến cố gì chăng?'
      },
      {
        label: 'Giữ mình khiêm tốn · Giấu thực lực',
        action: 'Hàn Lập cố tình tỏ ra là tán tu nghèo túng, gật đầu nhận năm khối linh thạch rồi cất gọn không để lộ túi trữ vật: "晚辈只是个小散修，五块灵石成交，多谢掌柜。"',
        zh: '{{晚辈|wǎnbèi|vãn bối}}{{只是|zhǐshì|chỉ là}}{{个|gè|một}}{{小散修|xiǎo sǎnxiū|tán tu nhỏ bé}}，{{五块|wǔ kuài|năm khối}}{{灵石|língshí|linh thạch}}{{成交|chéngjiāo|chốt giao dịch}}，{{多谢|duōxiè|đa tạ}}{{掌柜|zhǎngguì|chưởng quầy}}。',
        zhRaw: '晚辈只是个小散修，五块灵石成交，多谢掌柜。',
        vi: 'Vãn bối chỉ là một tán tu nhỏ bé, năm khối linh thạch chốt giao dịch, đa tạ chưởng quầy.'
      },
      {
        label: 'Ứng biến & Chừa đường lui',
        action: 'Hàn Lập giả vờ quay đi xem gian hàng phù lục bên cạnh để quan sát kẻ đang theo dõi từ góc hẻm: "我再去别家看看，回头再商量。"',
        zh: '{{我|wǒ|tôi}}{{再|zài|lại}}{{去|qù|đi}}{{别家|biéjiā|tiệm khác}}{{看看|kànkan|xem thử}}，{{回头|huítóu|lát nữa}}{{再|zài|lại}}{{商量|shāngliang|thương lượng}}。',
        zhRaw: '我再去别家看看，回头再商量。',
        vi: 'Tôi sang tiệm khác xem thêm chút đã, lát nữa quay lại thương lượng.'
      }
    ];

    const v10 = {
      hsk: 'HSK 2',
      density: 10,
      title: 'Thái Nam Cốc — Phường Thị Tán Tu',
      sensory: 'Gió núi mang mùi hương dược thảo khô và khói trầm thoang thoảng qua mái ngói rêu phong.',
      innerThought: 'Lão chưởng quầy ép giá xuống một nửa, còn người áo xám ở góc trà lâu cứ liếc nhìn túi trữ vật của ta. Hôm nay tuyệt đối không thể lộ ra quá nhiều linh thảo, bán vừa đủ rồi đổi lấy phù lục phòng thân ngay.',
      causalSummary: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy, vừa nhận ra mưu ép giá vừa nhận được lời cảnh báo ngầm từ tiền bối Vạn Tiểu Sơn.',
      blocks: [
        {
          type: 'narrative',
          text: 'Chiều muộn ở Thái Nam Cốc, con đường đá dẫn vào {{坊市|fāngshì|phường thị}} tấp nập bóng tán tu qua lại. Hàn Lập khoác áo vải xám bình thường, thu liễm khí tức Luyện Khí tầng 7 xuống mức tầm thường rồi mới chậm rãi dừng trước sạp {{药草|yàocǎo|dược thảo}} của Triệu Chưởng Quầy.',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: 'Hàn Lập không vội đáp lời, ánh mắt bình thản lướt qua bàn tính gỗ rồi khẽ chạm vào lá Kim Cang Phù giấu trong tay áo. Cách đó mấy bước, tiền bối Vạn Tiểu Sơn đang nhấp trà bỗng khẽ gõ ngón tay xuống bàn, hạ giọng {{提醒|tíxǐng|nhắc nhở}}.',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v30 = {
      hsk: 'HSK 2',
      density: 30,
      title: 'Thái Nam Cốc — {{坊市|fāngshì|Phường Thị}} Tán Tu',
      sensory: 'Gió núi mang mùi {{药草|yàocǎo|dược thảo}} khô và khói trầm thoang thoảng qua mái ngói {{客栈|kèzhàn|khách điếm}}.',
      innerThought: 'Lão {{掌柜|zhǎngguì|chưởng quầy}} cố tình ép giá, còn gã áo xám ngoài cổng cứ nhìn chằm chằm túi trữ vật. Phải giữ vẻ {{冷静|lěngjìng|bình tĩnh}}, không lộ {{灵石|língshí|linh thạch}} và luôn chừa sẵn {{退路|tuìlù|đường lui}}.',
      causalSummary: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy, vừa nhận ra mưu ép giá vừa nhận được lời cảnh báo ngầm từ tiền bối Vạn Tiểu Sơn.',
      blocks: [
        {
          type: 'narrative',
          text: 'Chiều muộn ở Thái Nam Cốc, con đường đá vào {{坊市|fāngshì|phường thị}} rất {{热闹|rènào|náo nhiệt}}. Hàn Lập mặc áo vải bình thường, {{小心|xiǎoxīn|cẩn thận}} thu liễm tu vi rồi dừng trước sạp {{药草|yàocǎo|dược thảo}} để hỏi giá {{交易|jiāoyì|giao dịch}} với Triệu {{掌柜|zhǎngguì|chưởng quầy}}.',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: 'Hàn Lập giữ vẻ {{冷静|lěngjìng|bình tĩnh}}, ánh mắt lướt nhanh qua {{灵石|língshí|linh thạch}} trên khay rồi âm thầm nắm chặt lá bùa phòng thân trong tay áo. Gần đó, {{前辈|qiánbèi|tiền bối}} Vạn Tiểu Sơn khẽ đặt chén trà xuống và hạ giọng {{提醒|tíxǐng|nhắc nhở}}.',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v50 = {
      hsk: 'HSK 2',
      density: 50,
      title: '{{太南谷|Tàinán Gǔ|Thái Nam Cốc}} — {{散修|Sǎnxiū|Tán Tu}} {{坊市|Fāngshì|Phường Thị}}',
      sensory: 'Gió chiều thổi qua {{石板路|shíbǎnlù|đường lát đá}}, mang theo mùi {{药草|yàocǎo|dược thảo}} và {{灵气|língqì|linh khí}} nhàn nhạt.',
      innerThought: '{{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}} muốn ép giá xuống {{一半|yībàn|một nửa}}, mà phía {{茶楼|chálóu|trà lâu}} lại có người đang {{暗中|ànzhōng|âm thầm}} {{观察|guānchá|quan sát}}. Hôm nay chỉ bán vừa đủ rồi đổi {{符箓|fúlù|phù lục}} phòng thân.',
      causalSummary: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy, vừa nhận ra mưu ép giá vừa nhận được lời cảnh báo ngầm từ tiền bối Vạn Tiểu Sơn.',
      blocks: [
        {
          type: 'narrative',
          text: '{{傍晚|bàngwǎn|Chiều muộn}} ở {{太南谷|Tàinán Gǔ|Thái Nam Cốc}}, {{坊市|fāngshì|phường thị}} vô cùng {{热闹|rènào|náo nhiệt}}. {{韩立|Hán Lì|Hàn Lập}} mặc {{普通|pǔtōng|bình thường}} áo vải xám, {{小心|xiǎoxīn|cẩn thận}} giấu đi {{修为|xiūwéi|tu vi}}, rồi dừng trước quầy của {{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}} để {{商量|shāngliang|thương lượng}} việc {{交易|jiāoyì|giao dịch}} {{青竹草|qīngzhúcǎo|Thanh Trúc Thảo}}.',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}} {{没有|méiyǒu|không}} {{立刻|lìkè|lập tức}} {{答应|dāying|đồng ý}}, nét mặt vẫn rất {{冷静|lěngjìng|bình tĩnh}}, nhưng trong tay áo đã âm thầm kẹp sẵn {{金刚符|jīngāngfú|Kim Cang Phù}}. Lúc ấy, {{前辈|qiánbèi|tiền bối}} {{万小山|Wàn Xiǎoshān|Vạn Tiểu Sơn}} ngồi gần đó khẽ hạ giọng {{提醒|tíxǐng|nhắc nhở}}.',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v70 = {
      hsk: 'HSK 2',
      density: 70,
      title: '{{太南谷|Tàinán Gǔ|Thái Nam Cốc}} · {{散修|Sǎnxiū|Tán Tu}}{{坊市|Fāngshì|Phường Thị}}',
      sensory: '{{山风|shānfēng|Gió núi}} thổi nhẹ mang mùi {{药草|yàocǎo|dược thảo}} và {{茶香|cháxiāng|hương trà}} khắp {{客栈|kèzhàn|khách điếm}}.',
      innerThought: '{{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}}{{明显|míngxiǎn|rõ ràng}} đang {{压价|yājià|ép giá}}，còn ở {{角落|jiǎoluò|góc khuất}} có kẻ đang {{盯着|dīngzhe|nhìn chằm chằm}} {{储物袋|chǔwùdài|túi trữ vật}} của ta. Tuyệt đối không {{露富|lòufù|lộ của}}, phải giữ {{退路|tuìlù|đường lui}}.',
      causalSummary: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy, vừa nhận ra mưu ép giá vừa nhận được lời cảnh báo ngầm từ tiền bối Vạn Tiểu Sơn.',
      blocks: [
        {
          type: 'narrative',
          text: '{{傍晚|bàngwǎn|Chiều muộn}}，{{太南谷|Tàinán Gǔ|Thái Nam Cốc}} đích thực rất {{热闹|rènào|náo nhiệt}}。{{韩立|Hán Lì|Hàn Lập}}{{穿着|chuānzhe|mặc}} bộ {{普通|pǔtōng|bình thường}} {{灰衣|huīyī|áo xám}}，{{小心|xiǎoxīn|cẩn thận}}{{隐藏|yǐncáng|che giấu}}{{修为|xiūwéi|tu vi}}，rồi đến trước quầy {{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}}{{准备|zhǔnbèi|chuẩn bị}}{{交易|jiāoyì|giao dịch}} hai cây {{青竹草|qīngzhúcǎo|Thanh Trúc Thảo}}。',
          vi: 'Chiều muộn, Thái Nam Cốc quả thực rất náo nhiệt. Hàn Lập mặc bộ áo xám bình thường, cẩn thận che giấu tu vi rồi đến trước quầy Triệu Chưởng Quầy chuẩn bị giao dịch hai cây Thanh Trúc Thảo.'
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}}{{神色|shénsè|thần sắc}}{{冷静|lěngjìng|bình tĩnh}}，{{没有|méiyǒu|không}}{{立刻|lìkè|lập tức}}{{回答|huídá|trả lời}}，trong tay áo âm thầm chạm vào {{金刚符|jīngāngfú|Kim Cang Phù}}。Bên cạnh，{{前辈|qiánbèi|tiền bối}} {{万小山|Wàn Xiǎoshān|Vạn Tiểu Sơn}}{{放下|fàngxià|đặt xuống}}{{茶杯|chábēi|chén trà}}，khẽ giọng {{提醒|tíxǐng|nhắc nhở}}。',
          vi: 'Hàn Lập thần sắc bình tĩnh, không trả lời ngay, trong tay áo âm thầm chạm vào lá Kim Cang Phù. Bên cạnh, tiền bối Vạn Tiểu Sơn đặt chén trà xuống, khẽ giọng nhắc nhở.'
        },
        baseDialogue2
      ],
      suggestions
    };

    const v100 = {
      hsk: 'HSK 2',
      density: 100,
      title: '{{太南谷|Tàinán Gǔ|Thái Nam Cốc}}：{{散修|sǎnxiū|tán tu}}{{坊市|fāngshì|phường thị}}',
      sensory: '{{傍晚|bàngwǎn|Chiều muộn}}{{的|de|của}}{{山风|shānfēng|gió núi}}{{吹过|chuīguò|thổi qua}}{{街道|jiēdào|con phố}}，{{带着|dàizhe|mang theo}}{{淡淡的|dàndàn de|nhàn nhạt}}{{药草香|yàocǎoxiāng|hương dược thảo}}。',
      innerThought: '{{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}}{{故意|gùyì|cố ý}}{{压低|yādī|ép thấp}}{{价格|jiàgé|giá cả}}，{{而且|érqiě|hơn nữa}}{{巷口|xiàngkǒu|đầu hẻm}}{{有人|yǒurén|có người}}{{暗中|ànzhōng|âm thầm}}{{观察|guānchá|quan sát}}。{{我|wǒ|ta}}{{必须|bìxū|nhất định phải}}{{保持|bǎochí|giữ}}{{冷静|lěngjìng|bình tĩnh}}，{{绝不|juébù|tuyệt đối không}}{{露富|lòufù|lộ của}}，{{先|xiān|trước hết}}{{留好|liúhǎo|chừa sẵn}}{{退路|tuìlù|đường lui}}。',
      causalSummary: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy, vừa nhận ra mưu ép giá vừa nhận được lời cảnh báo ngầm từ tiền bối Vạn Tiểu Sơn.',
      blocks: [
        {
          type: 'narrative',
          text: '{{傍晚|bàngwǎn|Chiều muộn}}，{{太南谷|Tàinán Gǔ|Thái Nam Cốc}}{{的|de|của}}{{坊市|fāngshì|phường thị}}{{十分|shífēn|vô cùng}}{{热闹|rènào|náo nhiệt}}。{{韩立|Hán Lì|Hàn Lập}}{{穿着|chuānzhe|mặc}}{{普通|pǔtōng|bình thường}}{{灰衣|huīyī|áo xám}}，{{小心|xiǎoxīn|cẩn thận}}{{隐藏|yǐncáng|ẩn giấu}}{{修为|xiūwéi|tu vi}}，{{慢慢|mànmàn|chậm rãi}}{{走到|zǒudào|đi tới}}{{赵掌柜|Zhào zhǎngguì|Triệu Chưởng Quầy}}{{的|de|của}}{{药铺|yàopù|tiệm thuốc}}{{前|qián|trước}}，{{准备|zhǔnbèi|chuẩn bị}}{{交易|jiāoyì|giao dịch}}{{两株|liǎng zhū|hai cây}}{{青竹草|qīngzhúcǎo|Thanh Trúc Thảo}}。',
          vi: 'Chiều muộn, phường thị Thái Nam Cốc vô cùng náo nhiệt. Hàn Lập mặc chiếc áo vải xám bình thường, cẩn thận ẩn giấu tu vi, chậm rãi bước tới trước tiệm thuốc của Triệu Chưởng Quầy để chuẩn bị giao dịch hai cây Thanh Trúc Thảo.'
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}}{{神色|shénsè|thần sắc}}{{十分|shífēn|rất}}{{冷静|lěngjìng|bình tĩnh}}，{{没有|méiyǒu|không}}{{立刻|lìkè|lập tức}}{{答应|dāying|đồng ý}}，{{左手|zuǒshǒu|tay trái}}{{却|què|lại}}{{悄悄|qiāoqiāo|lặng lẽ}}{{握紧|wòjǐn|nắm chặt}}{{袖中|xiùzhōng|trong tay áo}}{{的|de|của}}{{金刚符|jīngāngfú|Kim Cang Phù}}。{{旁边|pángbiān|Bên cạnh}}{{的|de|của}}{{前辈|qiánbèi|tiền bối}}{{万小山|Wàn Xiǎoshān|Vạn Tiểu Sơn}}{{轻轻|qīngqīng|khẽ khàng}}{{放下|fàngxià|đặt xuống}}{{茶杯|chábēi|chén trà}}，{{低声|dīshēng|hạ giọng}}{{提醒|tíxǐng|nhắc nhở}}{{他|tā|hắn}}。',
          vi: 'Hàn Lập thần sắc hết sức bình tĩnh, không đồng ý ngay, tay trái lại lặng lẽ nắm chặt lá Kim Cang Phù trong tay áo. Tiền bối Vạn Tiểu Sơn ngồi bên cạnh khẽ đặt chén trà xuống, hạ giọng nhắc nhở hắn.'
        },
        baseDialogue2
      ],
      suggestions
    };

    return {
      'HSK 2|10': v10,
      'HSK 2|30': v30,
      'HSK 2|50': v50,
      'HSK 2|70': v70,
      'HSK 2|100': v100
    };
  }

  function buildChapter2Variants() {
    const baseDialogue1 = {
      type: 'dialogue',
      speaker: 'Lục Sư Huynh',
      speakerRole: 'Đối thủ / Tán tu âm hiểm',
      tone: 'Cười nhạt, áp sát thử thăm dò',
      intent: 'Chặn đường hẻm vắng để thăm dò thực lực và dọa cướp linh thạch của Hàn Lập',
      zh: '{{这位|zhè wèi|vị này}}{{师弟|shīdì|sư đệ}}，{{天色|tiānsè|sắc trời}}{{暗了|àn le|tối rồi}}，{{一个人|yīgè rén|một mình}}{{带着|dàizhe|mang theo}}{{灵石|língshí|linh thạch}}{{走|zǒu|đi}}{{后巷|hòuxiàng|hẻm sau}}{{可|kě|thật}}{{不太|bùtài|không mấy}}{{安全|ānquán|an toàn}}。{{不如|bùrú|chi bằng}}{{借|jiè|mượn}}{{点|diǎn|chút}}{{盘缠|pánchan|lộ phí}}，{{交个|jiāo gè|kết một}}{{朋友|péngyou|bạn bè}}？',
      zhRaw: '这位师弟，天色暗了，一个人带着灵石走后巷可不太安全。不如借点盘缠，交个朋友？',
      vi: 'Vị sư đệ này, sắc trời tối rồi, một mình mang theo linh thạch đi hẻm sau thật không mấy an toàn đâu. Chi bằng cho mượn chút lộ phí, kết giao bằng hữu nhé?'
    };

    const baseDialogue2 = {
      type: 'dialogue',
      speaker: 'Hàn Lập',
      speakerRole: 'Nhân vật chính · Luyện Khí tầng 7',
      tone: 'Điềm tĩnh, khiêm tốn nhưng ẩn thế phòng thủ',
      intent: 'Giữ khoảng cách ba trượng, mượn uy hộ vệ phường thị để ép đối thủ chùn bước mà không phải động thủ lộ át chủ bài',
      zh: '{{师兄|shīxiōng|Sư huynh}}{{误会了|wùhuì le|hiểu lầm rồi}}。{{在下|zàixià|tại hạ}}{{身上|shēnshang|trên người}}{{只有|zhǐyǒu|chỉ có}}{{几块|jǐ kuài|vài khối}}{{碎灵石|suì língshí|linh thạch vụn}}，{{况且|kuàngqiě|huống chi}}{{前面|qiánmiàn|phía trước}}{{就是|jiùshì|chính là}}{{坊市|fāngshì|phường thị}}{{巡逻队|xúnluóduì|đội tuần tra}}，{{不如|bùrú|chi bằng}}{{各自|gèzì|mỗi người}}{{安好|ānhǎo|bình an}}。',
      zhRaw: '师兄误会了。在下身上只有几块碎灵石，况且前面就是坊市巡逻队，不如各自安好。',
      vi: 'Sư huynh hiểu lầm rồi. Trên người tại hạ chỉ có vài khối linh thạch vụn, huống chi phía trước chính là đội tuần tra phường thị, chi bằng đôi bên đều bình an.'
    };

    const suggestions = [
      {
        label: 'Lùi bước khéo léo · Mượn thế tuần tra',
        action: 'Hàn Lập lùi hai bước về phía ánh đèn phố chính, vừa nói chuyện hòa nhã vừa giữ tay trên Kim Cang Phù: "天色不早了，我还要去见万前辈，告辞了。"',
        zh: '{{天色|tiānsè|Sắc trời}}{{不早了|bùzǎo le|không sớm nữa}}，{{我|wǒ|tôi}}{{还要|háiyào|còn phải}}{{去见|qù jiàn|đi gặp}}{{万前辈|Wàn qiánbèi|Vạn tiền bối}}，{{告辞了|gàocí le|xin cáo từ}}。',
        zhRaw: '天色不早了，我还要去见万前辈，告辞了。',
        vi: 'Sắc trời không còn sớm, tôi còn phải đi gặp Vạn tiền bối, xin cáo từ.'
      },
      {
        label: 'Thăm dò ngược · Tung hỏa mù',
        action: 'Hàn Lập bình tĩnh hỏi ngược xem Lục Sư Huynh có phải đang tìm mua dược liệu hiếm mà Triệu Chưởng Quầy vừa nhắc hay không: "师兄莫非也在找清心草？我可以指条路。"',
        zh: '{{师兄|shīxiōng|Sư huynh}}{{莫非|mòfēi|chẳng lẽ}}{{也|yě|cũng}}{{在找|zài zhǎo|đang tìm}}{{清心草|qīngxīncǎo|Thanh Tâm Thảo}}？{{我|wǒ|tôi}}{{可以|kěyǐ|có thể}}{{指条路|zhǐ tiáo lù|chỉ một lối}}。',
        zhRaw: '师兄莫非也在找清心草？我可以指条路。',
        vi: 'Sư huynh chẳng lẽ cũng đang tìm Thanh Tâm Thảo? Tôi có thể chỉ cho một lối.'
      },
      {
        label: 'Ra thế răn đe · Không lộ át chủ bài',
        action: 'Hàn Lập khẽ thả ra một tia linh áp Luyện Khí tầng 7 đúng một nhịp rồi thu ngay lại, giọng điềm đạm: "真要动手，动静闹大了对谁都没好处。"',
        zh: '{{真要|zhēn yào|Thật sự muốn}}{{动手|dòngshǒu|động thủ}}，{{动静|dòngjìng|động tĩnh}}{{闹大了|nàodà le|làm lớn lên}}{{对谁|duì shéi|với ai}}{{都没|dōu méi|cũng chẳng có}}{{好处|hǎochù|lợi ích gì}}。',
        zhRaw: '真要动手，动静闹大了对谁都没好处。',
        vi: 'Thật sự muốn động thủ, làm lớn chuyện lên thì với ai cũng chẳng có lợi đâu.'
      },
      {
        label: 'Đánh lạc hướng & Rút lui đường phụ',
        action: 'Hàn Lập ném một viên đá nhỏ tạo tiếng động về đầu hẻm đối diện rồi lập tức chuyển thân rẽ sang lối tắt về khách điếm: "前面有人来了，失陪！" ',
        zh: '{{前面|qiánmiàn|Phía trước}}{{有人|yǒurén|có người}}{{来了|lái le|tới rồi}}，{{失陪|shīpéi|thất lễ xin đi trước}}！',
        zhRaw: '前面有人来了，失陪！',
        vi: 'Phía trước có người tới rồi, thất lễ xin đi trước!'
      }
    ];

    const v10 = {
      hsk: 'HSK 2',
      density: 10,
      title: 'Hẻm Đá Sau Phường — Cạm Bẫy & Đường Lui',
      sensory: 'Ánh đèn lồng đầu phố đổ bóng dài trên bức tường đá lạnh, tiếng bước chân chậm rãi vang lên từ phía sau.',
      innerThought: 'Luyện Khí tầng 6 nhưng bước chân gấp gáp, chắc chắn không chỉ một mình. Đánh ở đây dễ lộ Tiểu Lục Bình và Kim Cang Phù. Tốt nhất là giữ khoảng cách ba trượng, nhắc tới đội tuần tra rồi rút thẳng ra trục phố chính.',
      causalSummary: 'Lục Sư Huynh chặn Hàn Lập ở hẻm đá sau phường để dò xét và đòi lộ phí; Hàn Lập giữ khoảng cách, lấy lý lẽ bình tĩnh và bóng dáng đội tuần tra để ép đối phương phải cân nhắc.',
      blocks: [
        {
          type: 'narrative',
          text: 'Sau khi chốt gọn giao dịch với năm khối {{灵石|língshí|linh thạch}}, Hàn Lập cố ý đi vòng qua con hẻm đá nối ra khách điếm để kiểm tra xem có ai bám đuôi không. Quả nhiên, một bóng áo xanh bước ra chắn ngang lối, tay đặt hờ lên chuôi đoản kiếm đầy {{危险|wēixiǎn|nguy hiểm}}.',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: 'Hàn Lập dừng chân đúng ngoài tầm tấn công, vẻ mặt vẫn ôn hòa như không hề hay biết sát ý. Tay trái hắn giấu trong ống tay áo, âm thầm tính sẵn hướng rẽ ra đại lộ {{安全|ānquán|an toàn}} rồi mới thong thả đáp lời.',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v30 = {
      hsk: 'HSK 2',
      density: 30,
      title: 'Hẻm Đá Sau Phường — {{暗算|ànsuàn|Cạm Bẫy}} & {{退路|tuìlù|Đường Lui}}',
      sensory: 'Ánh đèn lồng cuối {{后巷|hòuxiàng|hẻm sau}} hắt bóng dài trên tường đá, không khí bỗng trở nên {{紧张|jǐnzhāng|căng thẳng}}.',
      innerThought: 'Tên {{陆师兄|Lù shīxiōng|Lục Sư Huynh}} này mới Luyện Khí tầng 6 nhưng chưa chắc đi một mình. Không có mười phần chắc thắng thì tuyệt đối không {{动手|dòngshǒu|động thủ}}, cứ kéo hắn về phía {{巡逻队|xúnluóduì|đội tuần tra}}.',
      causalSummary: 'Lục Sư Huynh chặn Hàn Lập ở hẻm đá sau phường để dò xét và đòi lộ phí; Hàn Lập giữ khoảng cách, lấy lý lẽ bình tĩnh và bóng dáng đội tuần tra để ép đối phương phải cân nhắc.',
      blocks: [
        {
          type: 'narrative',
          text: 'Sau khi hoàn tất {{交易|jiāoyì|giao dịch}}, Hàn Lập cố ý đi qua {{后巷|hòuxiàng|hẻm sau}} để kiểm tra xem có ai theo dõi không. Chưa đi được mấy bước, {{陆师兄|Lù shīxiōng|Lục Sư Huynh}} từ góc tối bước ra, ánh mắt đầy {{危险|wēixiǎn|nguy hiểm}} chắn trước mặt hắn.',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: 'Hàn Lập lập tức {{停下|tíngxià|dừng lại}} giữ khoảng cách {{安全|ānquán|an toàn}}. Ngoài mặt hắn vẫn {{冷静|lěngjìng|bình tĩnh}} khiêm tốn, nhưng trong tay áo đã kẹp chặt {{金刚符|jīngāngfú|Kim Cang Phù}} và tính sẵn {{退路|tuìlù|đường lui}}.',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v50 = {
      hsk: 'HSK 2',
      density: 50,
      title: '{{后巷|Hòuxiàng|Hẻm Sau}} {{石路|Shílù|Đường Đá}} — {{暗算|Ànsuàn|Cạm Bẫy}} & {{退路|Tuìlù|Đường Lui}}',
      sensory: '{{天色|Tiānsè|Sắc trời}} dần tối，tiếng bước chân trong {{后巷|hòuxiàng|hẻm sau}} khiến không khí càng {{紧张|jǐnzhāng|căng thẳng}}.',
      innerThought: '{{对手|Duìshǒu|Đối thủ}} có vẻ không đi {{一个人|yīgè rén|một mình}}。{{没有|Méiyǒu|Không có}} {{把握|bǎwò|phần chắc}} thì không nên {{动手|dòngshǒu|động thủ}}，mượn thế {{巡逻队|xúnluóduì|đội tuần tra}} rút về {{客栈|kèzhàn|khách điếm}} mới là thượng sách.',
      causalSummary: 'Lục Sư Huynh chặn Hàn Lập ở hẻm đá sau phường để dò xét và đòi lộ phí; Hàn Lập giữ khoảng cách, lấy lý lẽ bình tĩnh và bóng dáng đội tuần tra để ép đối phương phải cân nhắc.',
      blocks: [
        {
          type: 'narrative',
          text: '{{完成|Wánchéng|Hoàn thành}} {{交易|jiāoyì|giao dịch}} xong，{{韩立|Hán Lì|Hàn Lập}} cố ý rẽ vào {{后巷|hòuxiàng|hẻm sau}} để thử xem ai đang {{跟踪|gēnzōng|theo dõi}}。Quả nhiên，{{陆师兄|Lù shīxiōng|Lục Sư Huynh}} bước ra chặn đường với ánh mắt đầy {{危险|wēixiǎn|nguy hiểm}}。',
          vi: ''
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}} {{立刻|lìkè|lập tức}} {{停下脚步|tíngxià jiǎobù|dừng bước}}，giữ đúng khoảng cách {{安全|ānquán|an toàn}}。Hắn giữ vẻ {{冷静|lěngjìng|bình tĩnh}}，tay áo kẹp sẵn {{金刚符|jīngāngfú|Kim Cang Phù}}，đồng thời quan sát {{退路|tuìlù|đường lui}} rồi thong thả trả lời。',
          vi: ''
        },
        baseDialogue2
      ],
      suggestions
    };

    const v70 = {
      hsk: 'HSK 2',
      density: 70,
      title: '{{坊市|Fāngshì|Phường Thị}}{{后巷|Hòuxiàng|Hẻm Sau}} · {{暗算|Ànsuàn|Cạm Bẫy}} & {{退路|Tuìlù|Đường Lui}}',
      sensory: '{{天色|Tiānsè|Sắc trời}}{{渐渐|jiànjiàn|dần dần}}{{暗下来|àn xiàlái|tối xuống}}，trong {{后巷|hòuxiàng|hẻm sau}} chỉ nghe tiếng {{脚步声|jiǎobùshēng|bước chân}} {{回荡|huídàng|vang vọng}}。',
      innerThought: '{{此人|Cǐrén|Người này}} tuy chỉ {{炼气|liànqì|Luyện Khí}} tầng 6，nhưng {{暗处|ànchù|trong tối}} có thể còn {{同伙|tónghuǒ|đồng bọn}}。{{没有|Méiyǒu|Không có}}{{十成把握|shíchéng bǎwò|mười phần chắc thắng}} tuyệt đối không {{动手|dòngshǒu|động thủ}}，phải {{借势|jièshì|mượn thế}}{{脱身|tuōshēn|thoát thân}}。',
      causalSummary: 'Lục Sư Huynh chặn Hàn Lập ở hẻm đá sau phường để dò xét và đòi lộ phí; Hàn Lập giữ khoảng cách, lấy lý lẽ bình tĩnh và bóng dáng đội tuần tra để ép đối phương phải cân nhắc.',
      blocks: [
        {
          type: 'narrative',
          text: '{{交易|Jiāoyì|Giao dịch}}{{结束|jiéshù|kết thúc}} sau đó，{{韩立|Hán Lì|Hàn Lập}}{{故意|gùyì|cố ý}} đi qua {{后巷|hòuxiàng|hẻm sau}} để kiểm tra xem có ai {{跟踪|gēnzōng|theo dõi}} không。{{果然|Guǒrán|Quả nhiên}}，{{陆师兄|Lù shīxiōng|Lục Sư Huynh}} từ {{暗处|ànchù|chỗ tối}}{{走出来|zǒu chūlái|bước ra}} chặn đường，khí tức đầy {{危险|wēixiǎn|nguy hiểm}}。',
          vi: 'Sau khi kết thúc giao dịch, Hàn Lập cố ý đi qua hẻm sau để kiểm tra xem có ai theo dõi không. Quả nhiên, Lục Sư Huynh từ chỗ tối bước ra chặn đường, khí tức đầy nguy hiểm.'
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}}{{停下脚步|tíngxià jiǎobù|dừng bước}}，{{保持|bǎochí|giữ vững}}{{安全距离|ānquán jùlí|khoảng cách an toàn}}。Hắn {{表面|biǎomiàn|bề ngoài}}{{冷静|lěngjìng|bình tĩnh}}{{客气|kèqi|khách khí}}，{{暗中|ànzhōng|ngầm}} kẹp chặt {{金刚符|jīngāngfú|Kim Cang Phù}} và nhắm sẵn {{退路|tuìlù|đường lui}} rồi mới {{开口|kāikǒu|mở lời}}。',
          vi: 'Hàn Lập dừng bước, giữ vững khoảng cách an toàn. Bề ngoài hắn bình tĩnh khách khí, ngầm kẹp chặt Kim Cang Phù và nhắm sẵn đường lui rồi mới mở lời.'
        },
        baseDialogue2
      ],
      suggestions
    };

    const v100 = {
      hsk: 'HSK 2',
      density: 100,
      title: '{{坊市|Fāngshì|Phường Thị}}{{后巷|Hòuxiàng|Hẻm Sau}}：{{暗算|ànsuàn|cạm bẫy}}{{与|yǔ|và}}{{退路|tuìlù|đường lui}}',
      sensory: '{{天色|Tiānsè|Sắc trời}}{{渐渐|jiànjiàn|dần dần}}{{暗下来|àn xiàlái|tối xuống}}，{{冷清|lěngqīng|vắng vẻ}}{{的|de|của}}{{后巷|hòuxiàng|hẻm sau}}{{里|lǐ|trong}}{{只剩下|zhǐ shèngxià|chỉ còn lại}}{{两道|liǎng dào|hai luồng}}{{脚步声|jiǎobùshēng|tiếng bước chân}}。',
      innerThought: '{{此人|Cǐrén|Kẻ này}}{{虽然|suīrán|tuy rằng}}{{修为|xiūwéi|tu vi}}{{不高|bùgāo|không cao}}，{{但|dàn|nhưng}}{{暗处|ànchù|trong bóng tối}}{{或许|huòxǔ|có lẽ}}{{还有|háiyǒu|vẫn còn}}{{同伙|tónghuǒ|đồng bọn}}。{{没有|Méiyǒu|Không có}}{{把握|bǎwò|phần chắc}}{{绝不|juébù|tuyệt đối không}}{{动手|dòngshǒu|động thủ}}，{{先|xiān|trước hết}}{{借|jiè|mượn}}{{巡逻队|xúnluóduì|đội tuần tra}}{{脱身|tuōshēn|thoát thân}}。',
      causalSummary: 'Lục Sư Huynh chặn Hàn Lập ở hẻm đá sau phường để dò xét và đòi lộ phí; Hàn Lập giữ khoảng cách, lấy lý lẽ bình tĩnh và bóng dáng đội tuần tra để ép đối phương phải cân nhắc.',
      blocks: [
        {
          type: 'narrative',
          text: '{{交易|Jiāoyì|Giao dịch}}{{结束|jiéshù|kết thúc}}{{后|hòu|sau}}，{{韩立|Hán Lì|Hàn Lập}}{{故意|gùyì|cố ý}}{{拐进|guǎijìn|rẽ vào}}{{客栈|kèzhàn|khách điếm}}{{旁边|pángbiān|bên cạnh}}{{的|de|của}}{{石板|shíbǎn|lát đá}}{{后巷|hòuxiàng|hẻm sau}}，{{想|xiǎng|muốn}}{{看看|kànkan|xem thử}}{{是否|shìfǒu|có hay không}}{{有人|yǒurén|có người}}{{跟踪|gēnzōng|theo dõi}}。{{果然|Guǒrán|Quả nhiên}}，{{陆师兄|Lù shīxiōng|Lục Sư Huynh}}{{从|cóng|từ}}{{阴影|yīnyǐng|bóng tối}}{{中|zhōng|trong}}{{走出来|zǒu chūlái|bước ra}}，{{拦住|lánzhù|chặn đứng}}{{了|le|rồi}}{{去路|qùlù|lối đi}}。',
          vi: 'Sau khi kết thúc giao dịch, Hàn Lập cố ý rẽ vào con hẻm đá sau cạnh khách điếm để xem có ai theo dõi không. Quả nhiên, Lục Sư Huynh từ trong bóng tối bước ra chặn đứng lối đi.'
        },
        baseDialogue1,
        {
          type: 'narrative',
          text: '{{韩立|Hán Lì|Hàn Lập}}{{立刻|lìkè|lập tức}}{{停下脚步|tíngxià jiǎobù|dừng bước}}，{{稳稳|wěnwěn|vững vàng}}{{保持|bǎochí|giữ}}着{{安全|ānquán|an toàn}}{{距离|jùlí|khoảng cách}}。{{他|Tā|Hắn}}{{表面|biǎomiàn|bề ngoài}}{{神色|shénsè|thần sắc}}{{平静|píngjìng|bình thản}}，{{袖中|xiùzhōng|trong tay áo}}{{却|què|lại}}{{捏紧|niējǐn|kẹp chặt}}{{了|le|rồi}}{{金刚符|jīngāngfú|Kim Cang Phù}}，{{并|bìng|đồng thời}}{{看准|kànzhǔn|nhắm chuẩn}}{{了|le|rồi}}{{通往|tōngwǎng|dẫn ra}}{{大街|dàjiē|phố lớn}}{{的|de|của}}{{退路|tuìlù|đường lui}}。',
          vi: 'Hàn Lập lập tức dừng bước, vững vàng giữ khoảng cách an toàn. Bề ngoài thần sắc hắn bình thản, nhưng trong tay áo đã kẹp chặt lá Kim Cang Phù và nhắm chuẩn đường lui dẫn ra phố lớn.'
        },
        baseDialogue2
      ],
      suggestions
    };

    return {
      'HSK 2|10': v10,
      'HSK 2|30': v30,
      'HSK 2|50': v50,
      'HSK 2|70': v70,
      'HSK 2|100': v100
    };
  }

  function createHanLiLife() {
    const now = Date.now();
    const ch1Variants = buildChapter1Variants();
    const ch2Variants = buildChapter2Variants();
    const ch1Default = ch1Variants['HSK 2|30'];
    const ch2Default = ch2Variants['HSK 2|30'];

    return {
      id: HAN_LI_LIFE_ID,
      isHanLiPreset: true,
      isOfflineDemo: true,
      title: 'Phàm Nhân Tu Tiên — Hàn Lập Tại Thái Nam Cốc',
      worldType: 'CANON_FANFIC',
      canonWork: 'Phàm Nhân Tu Tiên',
      createdAt: now - 3600000,
      updatedAt: now - 600000,
      config: { hsk: 'HSK 2', density: 30, length: 'Dài', blindMode: false },
      directive: '',
      protagonist: {
        nameZh: '韩立',
        nameVi: 'Hàn Lập',
        namePy: 'Hán Lì',
        age: 18,
        role: 'Luyện Khí tầng 7 · Tán tu ẩn danh',
        realm: 'Luyện Khí tầng 7',
        status: 'Khí tức thu liễm, cảnh giác cao độ',
        location: 'Thái Nam Cốc — Hẻm Đá Sau Phường Thị',
        personality: 'Thận trọng, kín kẽ, mưu tính chu toàn, không chắc thắng tuyệt đối không ra tay, giỏi ẩn mình giữ thế và luôn chừa sẵn ít nhất một đường lui.'
      },
      inventory: [
        { name: 'Tiểu Lục Bình (giấu kín)', qty: '1', note: 'Thần vật thúc sinh linh thảo — tuyệt mật, không để lộ' },
        { name: 'Linh Thạch hạ phẩm', qty: '17 khối', note: '12 khối mang sẵn + 5 khối vừa chốt bán Thanh Trúc Thảo' },
        { name: 'Kim Cang Phù (trung giai)', qty: '3 lá', note: 'Kẹp sẵn trong tay áo phòng đột kích bất ngờ' },
        { name: 'Thanh Trúc Dược Thảo', qty: '1 bó', note: 'Giữ lại một phần phòng cần đổi đan dược' }
      ],
      opening: 'Hoàng hôn buông xuống Thái Nam Cốc. Hàn Lập khoác chiếc áo vải xám tầm thường, thu liễm khí tức Luyện Khí tầng 7, bước vào phường thị tán tu để bán bớt linh thảo và nghe ngóng tin tức đại hội Thăng Tiên.',
      npcs: [
        {
          nameZh: '赵掌柜',
          nameVi: 'Triệu Chưởng Quầy',
          namePy: 'Zhào Zhǎngguì',
          role: 'Chưởng quầy tiệm dược · Thương nhân lão luyện',
          affection: 50,
          appearance: 'Áo dài nâu sẫm, mắt hí tinh ranh, tay luôn gõ nhẹ lên bàn tính gỗ.',
          psychology: 'Thực dụng, quen ép giá tán tu trẻ nhưng rất biết giữ chữ tín với khách có nguồn dược liệu ổn định.',
          thought: 'Tiểu tử này tuổi trẻ mà trầm tĩnh lạ thường, không dễ bị hù dọa — sau này có thể làm mối lâu dài.'
        },
        {
          nameZh: '万小山',
          nameVi: 'Vạn Tiểu Sơn',
          namePy: 'Wàn Xiǎoshān',
          role: 'Tiền bối tán tu · Luyện Khí tầng 9',
          affection: 62,
          appearance: 'Râu ngắn hoa râm, mặc đạo bào bạc màu, phong thái điềm đạm từng trải.',
          psychology: 'Ghét kẻ ỷ mạnh hiếp yếu, sẵn sàng nhắc khéo người biết điều nhưng tuyệt không xen sâu vào ân oán người khác.',
          thought: 'Tiểu huynh đệ kia biết giấu tài lại có lễ độ, nhắc một câu tránh bị đám họ Lục rình rập.'
        },
        {
          nameZh: '陆师兄',
          nameVi: 'Lục Sư Huynh',
          namePy: 'Lù Shīxiōng',
          role: 'Đối thủ · Tán tu âm hiểm (Luyện Khí tầng 6)',
          affection: 22,
          appearance: 'Áo xanh sẫm, ánh mắt sắc lạnh hay liếc túi trữ vật người qua đường, tay đặt hờ chuôi đoản kiếm.',
          psychology: 'Tham lam nhưng đa nghi, chuyên bắt nạt tán tu yếu thế ở góc khuất, song rất sợ đụng phải cao thủ hoặc đội tuần tra.',
          thought: 'Tên áo xám này trông bình thường mà sao lúc dừng chân lại bình tĩnh đến vậy? Phải dò thêm trước khi ra tay.'
        }
      ],
      vocab: [
        { zh: '坊市', py: 'fāngshì', vi: 'phường thị, khu chợ tu sĩ', srsLevel: 'new', savedAt: now - 5400000, contextSentence: { zh: '坊市里鱼龙混杂，交易完就早点回客栈。', vi: 'Trong phường thị vàng thau lẫn lộn, giao dịch xong thì sớm về khách điếm.' } },
        { zh: '灵石', py: 'língshí', vi: 'linh thạch', srsLevel: 'mastered', savedAt: now - 5000000, contextSentence: { zh: '四块下品灵石如何？', vi: 'Bốn khối linh thạch hạ phẩm thấy thế nào?' } },
        { zh: '交易', py: 'jiāoyì', vi: 'giao dịch, trao đổi', srsLevel: 'new', savedAt: now - 4600000, contextSentence: { zh: '交易完就早点回客栈。', vi: 'Giao dịch xong thì sớm về khách điếm.' } },
        { zh: '提醒', py: 'tíxǐng', vi: 'nhắc nhở, cảnh báo', srsLevel: 'hard', savedAt: now - 4200000, contextSentence: { zh: '多谢前辈提醒。', vi: 'Đa tạ tiền bối nhắc nhở.' } },
        { zh: '冷静', py: 'lěngjìng', vi: 'bình tĩnh, điềm tĩnh', srsLevel: 'new', savedAt: now - 3800000, contextSentence: { zh: '韩立保持冷静，没有立刻答应。', vi: 'Hàn Lập giữ bình tĩnh, không đồng ý ngay.' } },
        { zh: '安全', py: 'ānquán', vi: 'an toàn', srsLevel: 'mastered', savedAt: now - 3400000, contextSentence: { zh: '一个人带着灵石走后巷可不太安全。', vi: 'Một mình mang linh thạch đi hẻm sau thật không mấy an toàn.' } },
        { zh: '误会', py: 'wùhuì', vi: 'hiểu lầm', srsLevel: 'hard', savedAt: now - 3000000, contextSentence: { zh: '师兄误会了。', vi: 'Sư huynh hiểu lầm rồi.' } },
        { zh: '退路', py: 'tuìlù', vi: 'đường lui, lối rút lui', srsLevel: 'new', savedAt: now - 2600000, contextSentence: { zh: '他暗中留好了退路。', vi: 'Hắn âm thầm chừa sẵn đường lui.' } }
      ],
      frames: [
        {
          pattern: '[Vật phẩm]成色不错，只是[Điểm trừ]，[Mức giá]如何？',
          py: '... chéngsè bùcuò, zhǐshì ..., ... rúhé?',
          vi: '[Vật phẩm] phẩm chất khá tốt, chỉ là [Điểm trừ], [Mức giá] thấy thế nào? (Mẫu câu mặc cả lịch sự)',
          example: '这株药草成色不错，只是年份浅了些，五块灵石如何？',
          source: 'Chương 1 · Triệu Chưởng Quầy'
        },
        {
          pattern: '多谢[Xưng hô]提醒，不知最近可有什么[Sự việc]？',
          py: 'Duōxiè ... tíxǐng, bùzhī zuìjìn kě yǒu shénme ...?',
          vi: 'Đa tạ [Xưng hô] nhắc nhở, không biết gần đây có [Sự việc] gì không? (Mẫu câu thăm dò kín đáo)',
          example: '多谢前辈提醒，不知最近坊市可有什么变故？',
          source: 'Chương 1 · Giao tiếp tiền bối'
        },
        {
          pattern: '[Xưng hô]误会了，况且[Lý do khách quan]，不如各自安好。',
          py: '... wùhuì le, kuàngqiě ..., bùrú gèzì ānhǎo.',
          vi: '[Xưng hô] hiểu lầm rồi, huống chi [Lý do khách quan], chi bằng đôi bên đều bình an. (Mẫu câu hóa giải xung đột)',
          example: '师兄误会了，况且前面就是巡逻队，不如各自安好。',
          source: 'Chương 2 · Hàn Lập'
        }
      ],
      causalSeeds: [
        'Lục Sư Huynh đã ghi nhớ dáng vẻ của Hàn Lập — nếu không dứt khoát cắt đuôi hoặc mượn uy phường thị, hắn có thể kéo đồng bọn rình rập ở cổng Thái Nam Cốc.',
        'Lời nhắc của tiền bối Vạn Tiểu Sơn hé lộ phường thị sắp có biến động trước thềm đại hội Thăng Tiên.'
      ],
      storyState: {
        currentStage: 'Hàn Lập đang đối mặt trực diện với Lục Sư Huynh trong hẻm đá sau phường thị lúc chạng vạng.',
        lastEndingPoint: 'Hàn Lập dừng cách Lục Sư Huynh ba trượng, tay kẹp Kim Cang Phù, vừa nhắc tới đội tuần tra phía trước để ép đối phương lùi bước.',
        nextGoalOrConflict: 'Cắt đuôi Lục Sư Huynh an toàn không lộ Tiểu Lục Bình, quay về khách điếm gặp lại Vạn Tiểu Sơn hoặc nghe ngóng tin tức đại hội Thăng Tiên.',
        usedMotifs: ['Mặc cả linh thảo ở sạp Triệu Chưởng Quầy', 'Bị tán tu chặn đường hẻm sau đòi lộ phí']
      },
      chapterSummaries: [
        {
          chapterNumber: 1,
          title: 'Thái Nam Cốc — Phường Thị Tán Tu',
          whatHappened: 'Hàn Lập thu liễm khí tức tới sạp dược thảo của Triệu Chưởng Quầy bán Thanh Trúc Thảo, tránh bị ép giá và nhận được lời nhắc nhở kín đáo từ tiền bối Vạn Tiểu Sơn.',
          stageShift: 'Hoàn tất giao dịch đầu tiên nhưng phát hiện có kẻ rình rập túi trữ vật.',
          nextConflict: 'Kẻ bám đuôi ở hẻm sau phường thị.',
          usedMotifs: ['Mặc cả linh thảo']
        },
        {
          chapterNumber: 2,
          title: 'Hẻm Đá Sau Phường — Cạm Bẫy & Đường Lui',
          whatHappened: 'Lục Sư Huynh chặn đường thăm dò ở hẻm đá sau phường; Hàn Lập giữ khoảng cách an toàn, giấu Kim Cang Phù trong tay áo và mượn thế đội tuần tra để giữ thế chủ động.',
          stageShift: 'Hai bên đang giằng co thăm dò ở đầu hẻm lúc trời tối.',
          nextConflict: 'Quyết định cắt đuôi, thương lượng hay răn đe Lục Sư Huynh trước khi rời hẻm.',
          usedMotifs: ['Chặn hẻm đòi lộ phí']
        }
      ],
      chronicle: [],
      chapters: [
        {
          id: 'ch_hanli_demo_1',
          number: 1,
          title: ch1Default.title,
          timeLocation: 'Hoàng hôn · Thái Nam Cốc — Phường Thị Tán Tu',
          sensory: ch1Default.sensory,
          innerThought: ch1Default.innerThought,
          userAction: '',
          userFeedback: null,
          blocks: ch1Default.blocks,
          causalSummary: ch1Default.causalSummary,
          frames: [
            {
              pattern: '[Vật phẩm]成色不错，只是[Điểm trừ]，[Mức giá]如何？',
              py: '... chéngsè bùcuò, zhǐshì ..., ... rúhé?',
              vi: 'Khen khéo trước khi trả giá — rất hay dùng khi mặc cả.',
              example: '这两株青竹草成色不错，只是年份浅了些，四块灵石如何？'
            }
          ],
          suggestions: ch1Default.suggestions,
          configMeta: { hsk: 'HSK 2', density: 30 },
          variants: ch1Variants,
          metaModel: 'Offline Demo · Không cần API Key',
          createdAt: now - 3000000
        },
        {
          id: 'ch_hanli_demo_2',
          number: 2,
          title: ch2Default.title,
          timeLocation: 'Chạng vạng · Hẻm Đá Sau Phường Thị',
          sensory: ch2Default.sensory,
          innerThought: ch2Default.innerThought,
          userAction: 'Hàn Lập gật đầu chốt năm khối linh thạch, giữ vẻ khiêm tốn rồi cố ý rẽ vào hẻm đá sau phường để dò xem có ai bám theo không.',
          userFeedback: null,
          blocks: ch2Default.blocks,
          causalSummary: ch2Default.causalSummary,
          frames: [
            {
              pattern: '[Xưng hô]误会了，况且[Lý do]，不如各自安好。',
              py: '... wùhuì le, kuàngqiě ..., bùrú gèzì ānhǎo.',
              vi: 'Hạ nhiệt căng thẳng nhưng vẫn giữ thế chủ động, tránh xung đột vô ích.',
              example: '师兄误会了，况且前面就是坊市巡逻队，不如各自安好。'
            }
          ],
          suggestions: ch2Default.suggestions,
          configMeta: { hsk: 'HSK 2', density: 30 },
          variants: ch2Variants,
          metaModel: 'Offline Demo · Không cần API Key',
          createdAt: now - 1200000
        }
      ],
      assistantChat: []
    };
  }

  function getHanLiForgePreset() {
    return {
      worldType: 'CANON_FANFIC',
      canonWork: 'Phàm Nhân Tu Tiên',
      nameZh: '韩立',
      nameVi: 'Hàn Lập',
      namePy: 'Hán Lì',
      age: 18,
      role: 'Luyện Khí tầng 7 · Tán tu ẩn danh',
      location: 'Thái Nam Cốc — Phường Thị Tán Tu',
      hsk: 'HSK 2',
      density: 30,
      length: 'Dài',
      personality: 'Thận trọng, kín kẽ, mưu tính chu toàn, không chắc thắng tuyệt đối không ra tay, giỏi ẩn mình giữ thế và luôn chừa sẵn ít nhất một đường lui.',
      opening: 'Hoàng hôn buông xuống Thái Nam Cốc. Hàn Lập khoác chiếc áo vải xám tầm thường, thu liễm khí tức Luyện Khí tầng 7, bước vào phường thị tán tu để bán bớt linh thảo và nghe ngóng tin tức đại hội Thăng Tiên.'
    };
  }

  global.NshnHanLiDemo = {
    HAN_LI_LIFE_ID,
    createHanLiLife,
    getHanLiForgePreset
  };
})(typeof window !== 'undefined' ? window : globalThis);
