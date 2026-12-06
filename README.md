# 人生汉语 (Nhân Sinh Hán Ngữ)

Ứng dụng Web / PWA học tiếng Trung nhập vai ngôi thứ 3 toàn tri, hỗ trợ phát âm bản xứ `zh-CN`, luyện mic, tra từ theo 4 hoàn cảnh và điều phối đa API (**Gemini**, **OpenRouter**, **Groq**). Đóng gói bằng Vite với `base: './'` để chạy ổn định trên GitHub Pages tại `/hoc-tieng-trung/` (`https://quochao12321fae-bit.github.io/hoc-tieng-trung/`).

## Tính năng chính

- **Tùy biến mật độ Hán, cấp độ HSK & độ dài chương:** Chọn nhanh `15% / 30% / 50% / 70% / 100%`, `HSK 1 – HSK 6`, `Ngắn / Gọn / Vừa / Dài / Đại chương`; xem trước trực tiếp không đè Pinyin.
- **Giao diện tối giản, gọn gàng trên điện thoại:** Bộ icon SVG nét mảnh đồng bộ, thanh điều chỉnh tỷ lệ chữ hệ thống (`80% – 110%`), header siêu gọn khi vào chương học / phòng mô phỏng, thanh công cụ phụ đóng mở 1 chạm.
- **Phát âm & Luyện mic bản xứ (`zh-CN`):** Lọc gọn giọng Phổ thông Đại lục (`zh-CN`), tốc độ `0.7×` / `1.0×`, mic khóa `zh-CN` có cảnh báo nếu thiết bị nhận nhầm tiếng Việt.
- **Tiến triển nhân quả (`storyState` + `chapterSummaries`):** Chống lặp bối cảnh/motip, tự động lưu kép vào `IndexedDB` + `localStorage`.
- **Trợ lý AI giao tiếp tự nhiên:** Trò chuyện như bạn bản xứ theo `hanDensity` & `hskLevel`, gợi ý sửa câu chỉ mở khi người dùng yêu cầu, hỗ trợ chỉnh tâm lý NPC & chỉ đạo kịch bản.
- **Kho Đa API (`Gemini` · `OpenRouter` · `Groq`):** Lưu riêng API Key, Model và Endpoint cho từng nhà cung cấp trong `localStorage`, nút **Test API** xác nhận kết nối thật, tự động chuyển dự phòng khi gặp `429` / lỗi mạng.

## Cấu trúc thư mục

```text
.
├── .github/
│   └── workflows/
│       └── deploy.yml          # Tự động build Vite (dist/) & deploy GitHub Pages
├── public/
│   ├── api-client.js           # Module điều phối đa API (Gemini, OpenRouter, Groq)
│   ├── audio-engine.js         # Bộ phát âm tách luồng (zh-CN tức thì + AI TTS + IndexedDB cache)
│   ├── icon-192.png            # Biểu tượng 人生汉语 (192x192)
│   ├── icon-512.png            # Biểu tượng 人生汉语 (512x512)
│   ├── manifest.json           # Web App Manifest (PWA)
│   └── sw.js                   # Service Worker (tự xóa cache cũ)
├── src/
│   ├── assets/
│   │   └── brand-logo.png      # Ảnh biểu tượng 人生汉语 nhúng trực tiếp qua Vite import
│   ├── brandLogo.ts            # Gắn logo đã bundle vào giao diện (không lỗi 404)
│   └── vite-env.d.ts           # Khai báo kiểu asset cho Vite / TypeScript
├── index.html                  # Giao diện & toàn bộ logic ứng dụng 人生汉语
├── server.ts                   # Máy chủ dev/preview cục bộ (tùy chọn khi chạy Node)
├── vite.config.ts              # Cấu hình Vite (base: './')
├── package.json                # Scripts dev / build / preview / lint
├── tsconfig.json               # Cấu hình TypeScript
├── .env.example                # Mẫu biến môi trường (không chứa key thật)
├── .gitignore                  # Bỏ qua node_modules, dist, .env
└── README.md                   # Hướng dẫn cài đặt & deploy
```

## Triển khai tự động lên GitHub Pages (`/hoc-tieng-trung/`)

1. Đẩy toàn bộ mã nguồn này lên nhánh `main` của repository `hoc-tieng-trung`.
2. Vào tab **Settings → Pages** trên GitHub repository.
3. Ở mục **Build and deployment → Source**, chọn **GitHub Actions** (không chọn *Deploy from a branch*).
4. Mở tab **Actions**, chờ workflow **Deploy 人生汉语 to GitHub Pages** chạy xong (mất khoảng 30–60 giây).
5. Truy cập ứng dụng tại: `https://quochao12321fae-bit.github.io/hoc-tieng-trung/`

## Chạy thử trên máy cá nhân

```bash
npm install
npm run dev       # Chạy thử tại http://localhost:3000
npm run build     # Tạo bản tĩnh hoàn chỉnh trong thư mục dist/
npm run preview   # Xem trước bản build dist/
```

> **Lưu ý bảo mật:** Không bao giờ đưa API Key thật vào mã nguồn hoặc đẩy tệp `.env` lên GitHub. Khi dùng trên GitHub Pages, mở **Studio → API & Dữ liệu** trong ứng dụng để nhập API Key Gemini, OpenRouter hoặc Groq (lưu cục bộ trên trình duyệt của riêng bạn).
