/**
 * FFmpeg WebAssembly & Canvas GIF Conversion Engine
 * Supports 2-pass PaletteGen for studio-quality GIFs, cropping ratios, speed, and FPS adjustments.
 */
class GifEngine {
  constructor() {
    this.ffmpeg = null;
    this.isLoaded = false;
    this.engineType = 'unknown'; // 'ffmpeg' or 'gifshot'
  }

  /**
   * Initialize the conversion engine.
   * Tests for SharedArrayBuffer support. If available, uses FFmpeg.wasm.
   * If not available, gracefully falls back to gifshot (Canvas Web Worker).
   */
  async init(onStatusChange = () => {}) {
    // Check SharedArrayBuffer availability
    const hasSharedArrayBuffer = typeof window !== 'undefined' && typeof window.SharedArrayBuffer !== 'undefined';
    const hasFFmpegGlobal = typeof FFmpeg !== 'undefined' && typeof FFmpeg.createFFmpeg === 'function';

    if (hasSharedArrayBuffer && hasFFmpegGlobal) {
      try {
        onStatusChange('Loading FFmpeg WebAssembly core...', 10);
        this.ffmpeg = FFmpeg.createFFmpeg({
          log: false,
          corePath: 'https://unpkg.com/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js'
        });

        await this.ffmpeg.load();
        this.isLoaded = true;
        this.engineType = 'ffmpeg';
        onStatusChange('FFmpeg.wasm Ready (Hardware Accelerated)', 100);
        return { success: true, engine: 'ffmpeg' };
      } catch (err) {
        console.warn('FFmpeg load failed, falling back to Canvas engine:', err);
      }
    }

    // Fallback to Canvas / gifshot engine
    this.isLoaded = true;
    this.engineType = 'gifshot';
    onStatusChange('Canvas GIF Engine Ready (Universal Browser Mode)', 100);
    return { success: true, engine: 'gifshot' };
  }

  /**
   * Convert video to GIF with custom trim range, ratio, speed, fps, and quality.
   */
  async convert(videoBlob, options, onProgress = () => {}) {
    if (!this.isLoaded) {
      throw new Error('Engine not initialized yet.');
    }

    const {
      startTime = 0,
      endTime = 5,
      fps = 10,
      speed = 1.0,
      ratio = '16:9',
      quality = 'high'
    } = options;

    const duration = Math.max(0.5, endTime - startTime);

    if (this.engineType === 'ffmpeg') {
      return this._convertWithFFmpeg(videoBlob, { startTime, endTime, duration, fps, speed, ratio, quality }, onProgress);
    } else {
      return this._convertWithGifshot(videoBlob, { startTime, endTime, duration, fps, speed, ratio, quality }, onProgress);
    }
  }

  /**
   * High-quality FFmpeg.wasm pipeline with 2-pass PaletteGen.
   */
  async _convertWithFFmpeg(videoBlob, opts, onProgress) {
    const { startTime, endTime, fps, speed, ratio, quality } = opts;
    const { fetchFile } = FFmpeg;

    onProgress({ percent: 15, stage: 'Đang chuẩn bị file video...' });

    const inputName = 'input.mp4';
    const outputName = 'output.gif';

    // Write input video to virtual MEMFS
    this.ffmpeg.FS('writeFile', inputName, await fetchFile(videoBlob));

    // Construct Speed filter
    // speed 2x -> setpts=0.5*PTS; speed 0.5x -> setpts=2.0*PTS
    const speedFactor = (1 / speed).toFixed(4);
    const speedFilter = `setpts=${speedFactor}*PTS`;

    // Construct FPS filter
    const fpsFilter = `fps=${fps}`;

    // Construct Aspect Ratio & Crop / Scale Filter
    let cropScaleFilter = 'scale=min(640\\,iw):-2';
    switch (ratio) {
      case '16:9':
        cropScaleFilter = "crop=w='min(iw,ih*16/9)':h='min(ih,iw*9/16)',scale=min(640\\,iw):-2";
        break;
      case '1:1':
        cropScaleFilter = "crop=w='min(iw,ih)':h='min(iw,ih)',scale=min(480\\,iw):-2";
        break;
      case '9:16':
        cropScaleFilter = "crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)',scale=min(360\\,iw):-2";
        break;
      case '4:3':
        cropScaleFilter = "crop=w='min(iw,ih*4/3)':h='min(ih,iw*3/4)',scale=min(640\\,iw):-2";
        break;
      case 'original':
      default:
        cropScaleFilter = 'scale=min(640\\,iw):-2';
        break;
    }

    // Construct Palette options based on Quality
    let paletteGenArgs = 'palettegen=stats_mode=diff:max_colors=256';
    let paletteUseArgs = 'paletteuse=dither=bayer:bayer_scale=5';

    if (quality === 'medium') {
      paletteGenArgs = 'palettegen=max_colors=128';
      paletteUseArgs = 'paletteuse=dither=floyd_steinberg';
    } else if (quality === 'low') {
      paletteGenArgs = 'palettegen=max_colors=64';
      paletteUseArgs = 'paletteuse=dither=none';
    }

    // Combined filter complex
    const filterComplex = `[0:v] ${speedFilter},${fpsFilter},${cropScaleFilter},split [s0][s1]; [s0] ${paletteGenArgs} [p]; [s1][p] ${paletteUseArgs}`;

    onProgress({ percent: 35, stage: 'Đang phân tích bảng màu & render GIF...' });

    // Track ffmpeg progress
    this.ffmpeg.setProgress(({ ratio: r }) => {
      if (typeof r === 'number' && !isNaN(r)) {
        const percent = Math.min(95, Math.max(35, Math.round(35 + r * 60)));
        onProgress({ percent, stage: `Đang mã hóa khung hình (${percent}%)...` });
      }
    });

    // Run FFmpeg command
    await this.ffmpeg.run(
      '-ss', `${startTime}`,
      '-to', `${endTime}`,
      '-i', inputName,
      '-filter_complex', filterComplex,
      '-f', 'gif',
      outputName
    );

    onProgress({ percent: 98, stage: 'Đang hoàn tất đóng gói file GIF...' });

    // Read result
    const gifData = this.ffmpeg.FS('readFile', outputName);
    const gifBlob = new Blob([gifData.buffer], { type: 'image/gif' });

    // Cleanup MEMFS
    try {
      this.ffmpeg.FS('unlink', inputName);
      this.ffmpeg.FS('unlink', outputName);
    } catch (e) {
      // Ignore cleanup error
    }

    onProgress({ percent: 100, stage: 'Hoàn thành!' });
    return gifBlob;
  }

  /**
   * Fallback using gifshot (Canvas Web Worker).
   */
  async _convertWithGifshot(videoBlob, opts, onProgress) {
    const { startTime, duration, fps, speed, ratio } = opts;
    const videoUrl = URL.createObjectURL(videoBlob);

    onProgress({ percent: 20, stage: 'Đang phân tích video qua Canvas Worker...' });

    // Calculate dimensions based on ratio
    let gifWidth = 480;
    let gifHeight = 270; // 16:9 default
    if (ratio === '1:1') {
      gifWidth = 360;
      gifHeight = 360;
    } else if (ratio === '9:16') {
      gifWidth = 270;
      gifHeight = 480;
    } else if (ratio === '4:3') {
      gifWidth = 480;
      gifHeight = 360;
    }

    const numFrames = Math.max(5, Math.round(duration * fps));
    const effectiveInterval = (1 / (fps * speed));

    return new Promise((resolve, reject) => {
      if (typeof gifshot === 'undefined') {
        reject(new Error('Thư viện tạo GIF chưa được tải. Vui lòng kiểm tra kết nối mạng.'));
        return;
      }

      gifshot.createGIF({
        video: [videoUrl],
        videoDuration: duration,
        offset: startTime,
        gifWidth: gifWidth,
        gifHeight: gifHeight,
        numFrames: numFrames,
        frameDuration: Math.max(1, Math.round(effectiveInterval * 10)),
        progressCallback: (captureProgress) => {
          const percent = Math.min(96, Math.round(20 + captureProgress * 75));
          onProgress({
            percent: percent,
            stage: `Đang render khung hình Canvas (${percent}%)...`
          });
        }
      }, (obj) => {
        URL.revokeObjectURL(videoUrl);
        if (!obj.error) {
          onProgress({ percent: 100, stage: 'Hoàn thành!' });
          // Convert base64 to Blob
          const base64Data = obj.image.split(',')[1];
          const byteCharacters = atob(base64Data);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          const blob = new Blob([byteArray], { type: 'image/gif' });
          resolve(blob);
        } else {
          reject(new Error(obj.errorMsg || 'Không thể tạo GIF'));
        }
      });
    });
  }
}

// Export as global
window.GifEngine = GifEngine;
