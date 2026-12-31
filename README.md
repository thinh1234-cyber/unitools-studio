# UniTools Studio

Bộ công cụ xử lý ảnh & video **100% client-side** — không upload file lên server.

**Live Demo:** https://thinh1234-cyber.github.io/unitools-studio/

## Tính năng chính

- **Video to GIF:** Cắt timeline 2 đầu (`←`/`→` bước `0.1s`, giữ `Shift` = `1s`, `Home`/`End`, `Esc` đóng modal), chỉnh Ratio, Speed, FPS, Quality. Dùng **FFmpeg.wasm v0.12 (single-thread)** chạy trực tiếp trên GitHub Pages, tự fallback sang `gifshot` nếu trình duyệt/mạng không tải được WASM.
- **Tách nền (Remove Background):** Xóa nền AI ngay trên trình duyệt bằng `@imgly/background-removal` kèm công cụ Tẩy, Khôi phục, Đũa thần (PNG giữ nền trong suốt).
- **Sticker GIF:** Thêm viền die-cut trắng (offscreen cache) và hiệu ứng chuyển động. *Lưu ý: xuất GIF ở chế độ Canvas sẽ làm phẳng nền trong suốt; tải PNG để giữ alpha.*

## Chạy local

```bash
python server.py
```

Hoặc click đúp [run.bat](run.bat) trên Windows (mặc định mở `http://localhost:3000`, chỉ bind `127.0.0.1` và hỗ trợ nút **Thoát** cục bộ).

## Cấu trúc

```text
unitools-studio/
├── index.html        # Shell 3 tab, SVG sprite & ARIA
├── style.css         # Precision Lightroom theme (responsive >= 360px)
├── app.js            # State, timeline, toast/confirm & tab router
├── ffmpeg-engine.js  # FFmpeg.wasm v0.12 single-thread + fallback gifshot
├── bg-remover.js     # Tách nền AI & canvas tools
├── sticker-maker.js  # Tạo Sticker GIF & silhouette border cache
├── images-to-gif.js  # Module legacy (chưa nạp trong index.html)
├── server.py         # Local dev server (127.0.0.1, COOP/COEP, POST shutdown)
└── run.bat           # Launcher Windows
```

## License

[MIT](LICENSE)
