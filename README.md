# 人生汉语 (Nhân Sinh Hán Ngữ)

Ứng dụng Web / PWA học tiếng Trung nhập vai ngôi thứ 3 toàn tri, chạy thuần trên một tệp `index.html` (HTML + CSS + JS), tương thích AI Studio Preview, trình duyệt di động iOS/Android (Safe Area PWA) và GitHub Pages.

## Tính năng chính

- **Điều chỉnh linh hoạt Mật độ Hán, Cấp độ HSK & Độ dài chương:**
  - Mật độ tiếng Trung: `15%`, `30%`, `50%`, `70%`, `100%`.
  - Cấp độ: `HSK 1` – `HSK 6`.
  - Độ dài chương: `Ngắn / Gọn`, `Vừa`, `Dài`, `Đại chương`.
  - Đồng bộ tức thì giữa **Studio Tùy Biến**, **Thanh thao tác nhanh khi chơi**, **Kiến tạo cuộc đời mới**, khung **Xem trước trực tiếp (không đè Pinyin)** và thẻ truyện tại **Thư viện Cuộc Đời**.
- **Tiến triển nhân quả chống lặp cốt truyện (`storyState` + `chapterSummaries`):** Tự động ghi nhận diễn biến, điểm kết trực tiếp, bước chuyển giai đoạn, xung đột kế tiếp và các motip đã dùng sau mỗi chương để mạch truyện luôn tiến về phía trước.
- **Học bản xứ theo nhu cầu (Opt-in):** Chạm vào bất kỳ chữ Hán nào để nghe phát âm `zh-CN` (`0.7×` / `1.0×`), luyện mic khóa `zh-CN` (có cảnh báo nếu máy nhận nhầm tiếng Việt), và tra cách dùng theo 4 hoàn cảnh.
- **Trợ lý AI giao tiếp tự nhiên:** Trò chuyện như người bạn bản xứ theo `hanDensity` & `hskLevel`, hỗ trợ phát âm + mic `zh-CN`, gợi ý sửa câu chỉ mở khi bấm yêu cầu, kiêm chỉnh sửa tâm lý NPC và chỉ đạo kịch bản.
- **Điều phối đa API & chống kẹt:** Quản lý nhiều Gemini API Key (`Luân phiên đều` / `Dự phòng`), tự dò model (`ListModels`), né `404`/`503` (nghỉ 90s), tự phục hồi `MAX_TOKENS`, nguồn dự phòng chuẩn OpenAI (`OpenRouter` / `Groq`), nút dừng tức thì và Nhật ký API minh bạch.
- **Lưu trữ kép & PWA:** Tự động đồng bộ dữ liệu trên `IndexedDB` + `localStorage`, hỗ trợ cài đặt PWA và xuất `manifest.json`, `sw.js`, `icon-512.png`.

## Cấu trúc thư mục

```text
.
├── index.html          # Ứng dụng chính (HTML + CSS + JS thuần)
├── public/
│   ├── icon-512.png    # Biểu tượng ứng dụng PWA (512x512)
│   ├── manifest.json   # Web App Manifest
│   └── sw.js           # Service Worker cho chế độ Offline / PWA
├── package.json        # Cấu hình Vite dev/build/preview
├── .gitignore          # Loại trừ node_modules, dist và tệp .env chứa key
└── README.md           # Tài liệu dự án
```

## Chạy cục bộ & Triển khai GitHub Pages

```bash
npm install
npm run dev       # Chạy thử tại http://localhost:3000
npm run build     # Xuất bản tĩnh vào thư mục dist/
```

> **Lưu ý bảo mật:** Không bao giờ đưa API Key vào mã nguồn hoặc commit tệp `.env`. Người dùng nhập API Key trực tiếp trong giao diện **🔑 Kho API Key**; khóa được lưu cục bộ trên trình duyệt của thiết bị (`IndexedDB` / `localStorage`).
