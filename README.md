# UniTools Studio

Bộ công cụ xử lý ảnh & video **100% Client-Side** chạy trực tiếp trên trình duyệt — không upload file lên server, bảo mật và tiện dụng.

🌐 **Live Demo (GitHub Pages):** https://thinh1234-cyber.github.io/unitools-studio/

## Tính năng

1. **Video to GIF**
   - Dual-handle timeline trimmer chọn chính xác đoạn cần cắt (tự động loop preview).
   - Tùy chỉnh **Ratio** (`16:9`, `Original`, `1:1`, `9:16`, `4:3`), **Speed** (`0.5x`–`3x`), **FPS** (`10`–`24`), và **Quality** (2-pass PaletteGen với FFmpeg.wasm).
   - **Dual Engine Architecture:**
     - **FFmpeg.wasm:** Hoạt động khi trình duyệt hỗ trợ `SharedArrayBuffer` (ví dụ chạy local qua `server.py` có header COOP/COEP).
     - **Canvas Fallback (`gifshot`):** Tự động fallback trên môi trường static host như GitHub Pages.
2. **Remove Background**
   - Tách nền ảnh ngay trên trình duyệt bằng `@imgly/background-removal` (tải qua jsDelivr).
3. **Image to Sticker GIF**
   - Tạo GIF sticker động từ hình ảnh ngay trên trình duyệt.

> **Lưu ý:** Nút **Exit** trên thanh navbar chỉ hiển thị khi chạy local (`localhost` / `127.0.0.1`) để dừng `server.py`.

## Cấu trúc thư mục

```text
unitools-studio/
├── index.html          # Giao diện chính 3 tab
├── style.css           # Stylesheet
├── app.js              # Logic điều hướng tab, timeline trimmer, state & UI
├── ffmpeg-engine.js    # Engine FFmpeg.wasm & fallback gifshot
├── bg-remover.js       # Module tách nền ảnh client-side
├── sticker-maker.js    # Module tạo Sticker GIF
├── images-to-gif.js    # Module cũ/tùy chọn (hiện chưa nạp trong index.html)
├── server.py           # Local dev server (bơm header COOP/COEP cho FFmpeg.wasm)
├── run.bat             # Launcher 1-click cho Windows
└── README.md
```

## Chạy local

### Cách 1: Click đúp `run.bat` (Windows)
Mở [run.bat](run.bat) để khởi chạy server cục bộ và tự mở trình duyệt.

### Cách 2: Chạy bằng Python
```bash
python server.py
```
Mặc định mở tại `http://localhost:3000`.
