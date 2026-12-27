/**
 * FFmpeg WebAssembly & Canvas GIF Conversion Engine
 * Supports 2-pass PaletteGen for studio-quality GIFs, cropping ratios, speed, and FPS adjustments.
 */
class GifEngine {
  constructor() {
    this.ffmpeg = null;
    this.isLoaded = false;
    this.engineType = 'unknown'; // 'ffmpeg' or 'gifshot'
    this.lastExportInfo = null;
    this._blobUrls = [];
  }

  /**
   * Initialize the conversion engine.
   * Uses FFmpeg.wasm v0.12 single-thread core (no SharedArrayBuffer required).
   * If unavailable or loading fails, gracefully falls back to gifshot (Canvas Web Worker).
   */
  async init(onStatusChange = () => {}) {
    const hasFFmpegV12 =
      typeof window !== 'undefined' &&
      window.FFmpegWASM &&
      typeof window.FFmpegWASM.FFmpeg === 'function' &&
      window.FFmpegUtil &&
      typeof window.FFmpegUtil.toBlobURL === 'function' &&
      typeof window.FFmpegUtil.fetchFile === 'function';

    if (hasFFmpegV12) {
      const createdBlobUrls = [];
      try {
        const { toBlobURL } = window.FFmpegUtil;
        const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';
        const workerSrc = 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/umd/814.ffmpeg.js';

        onStatusChange('Đang tải FFmpeg WebAssembly v0.12...', 10);
        this.ffmpeg = new window.FFmpegWASM.FFmpeg();

        const trackBlobUrl = async (url, mimeType) => {
          const blobUrl = await toBlobURL(url, mimeType);
          createdBlobUrls.push(blobUrl);
          return blobUrl;
        };

        const [classWorkerURL, coreURL, wasmURL] = await Promise.all([
          trackBlobUrl(workerSrc, 'text/javascript'),
          trackBlobUrl(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
          trackBlobUrl(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm')
        ]);

        await this.ffmpeg.load({
          classWorkerURL,
          coreURL,
          wasmURL
        });

        this._blobUrls = createdBlobUrls;
        this.isLoaded = true;
        this.engineType = 'ffmpeg';
        onStatusChange('FFmpeg.wasm v0.12 Ready (Single-Thread)', 100);
        return { success: true, engine: 'ffmpeg' };
      } catch (err) {
        createdBlobUrls.forEach((url) => {
          try {
            URL.revokeObjectURL(url);
          } catch (revokeErr) {
            // Ignore revoke error
          }
        });
        this.ffmpeg = null;
        console.warn('FFmpeg v0.12 load failed, falling back to Canvas engine:', err);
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
      quality = 'high',
      sourceWidth = 0,
      sourceHeight = 0
    } = options;

    const duration = Math.max(0.5, endTime - startTime);

    if (this.engineType === 'ffmpeg') {
      return this._convertWithFFmpeg(
        videoBlob,
        { startTime, endTime, duration, fps, speed, ratio, quality, sourceWidth, sourceHeight },
        onProgress
      );
    } else {
      return this._convertWithGifshot(
        videoBlob,
        { startTime, endTime, duration, fps, speed, ratio, quality, sourceWidth, sourceHeight },
        onProgress
      );
    }
  }

  /**
   * Compute expected output dimensions matching the FFmpeg crop/scale filter.
   */
  _computeOutputDimensions(ratio, sourceWidth, sourceHeight, maxSide = 640) {
    const hasSource = sourceWidth > 0 && sourceHeight > 0;
    const makeEven = (n) => Math.max(2, Math.round(n / 2) * 2);

    const ratioMap = {
      '16:9': { target: 16 / 9, maxW: Math.min(maxSide, 640), fallback: [640, 360] },
      '1:1': { target: 1, maxW: Math.min(maxSide, 480), fallback: [480, 480] },
      '9:16': { target: 9 / 16, maxW: Math.min(maxSide, 360), fallback: [360, 640] },
      '4:3': { target: 4 / 3, maxW: Math.min(maxSide, 640), fallback: [640, 480] }
    };

    if (ratio !== 'original' && ratioMap[ratio]) {
      const cfg = ratioMap[ratio];
      if (!hasSource) return { width: cfg.fallback[0], height: cfg.fallback[1] };

      const cropW = Math.min(sourceWidth, sourceHeight * cfg.target);
      const cropH = Math.min(sourceHeight, sourceWidth / cfg.target);
      const outW = Math.min(cfg.maxW, cropW);
      const outH = (outW / cropW) * cropH;
      return { width: Math.round(outW), height: makeEven(outH) };
    }

    if (!hasSource) return { width: 480, height: 270 };

    const longest = Math.max(sourceWidth, sourceHeight);
    const scale = longest > maxSide ? maxSide / longest : 1;
    return {
      width: Math.max(2, Math.round(sourceWidth * scale)),
      height: makeEven(sourceHeight * scale)
    };
  }

  /**
   * High-quality FFmpeg.wasm pipeline with 2-pass PaletteGen.
   */
  async _convertWithFFmpeg(videoBlob, opts, onProgress) {
    const { startTime, duration, fps, speed, ratio, quality, sourceWidth, sourceHeight } = opts;
    const { fetchFile } = window.FFmpegUtil;

    onProgress({ percent: 15, stage: 'Đang chuẩn bị file video...' });

    const inputName = 'input.mp4';
    const outputName = 'output.gif';

    // Write input video to virtual MEMFS
    await this.ffmpeg.writeFile(inputName, await fetchFile(videoBlob));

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

    // Track ffmpeg v0.12 progress
    const progressHandler = ({ progress }) => {
      if (typeof progress === 'number' && !isNaN(progress)) {
        const percent = Math.min(95, Math.max(35, Math.round(35 + progress * 60)));
        onProgress({ percent, stage: `Đang mã hóa khung hình (${percent}%)...` });
      }
    };
    this.ffmpeg.on('progress', progressHandler);

    let gifBlob;
    try {
      // Use -t (duration) because -ss precedes -i
      await this.ffmpeg.exec([
        '-ss', `${startTime}`,
        '-t', `${duration}`,
        '-i', inputName,
        '-filter_complex', filterComplex,
        '-f', 'gif',
        outputName
      ]);

      onProgress({ percent: 98, stage: 'Đang hoàn tất đóng gói file GIF...' });

      // Read result (use Uint8Array directly to avoid buffer offset/length issues)
      const gifData = await this.ffmpeg.readFile(outputName);
      gifBlob = new Blob([gifData], { type: 'image/gif' });
    } finally {
      this.ffmpeg.off('progress', progressHandler);
      // Cleanup MEMFS
      try {
        await this.ffmpeg.deleteFile(inputName);
      } catch (e) {
        // Ignore cleanup error
      }
      try {
        await this.ffmpeg.deleteFile(outputName);
      } catch (e) {
        // Ignore cleanup error
      }
    }

    const outDims = this._computeOutputDimensions(ratio, sourceWidth, sourceHeight, 640);
    this.lastExportInfo = {
      width: outDims.width,
      height: outDims.height,
      engine: 'ffmpeg',
      duration: duration / speed
    };

    onProgress({ percent: 100, stage: 'Hoàn thành!' });
    return gifBlob;
  }

  /**
   * Fallback using gifshot (Canvas Web Worker).
   */
  async _convertWithGifshot(videoBlob, opts, onProgress) {
    const { startTime, duration, fps, speed, ratio, sourceWidth, sourceHeight } = opts;
    const videoUrl = URL.createObjectURL(videoBlob);

    onProgress({ percent: 20, stage: 'Đang phân tích video qua Canvas Worker...' });

    // Calculate dimensions based on ratio (preserve aspect ratio for 'original')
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
    } else if (ratio === 'original' && sourceWidth > 0 && sourceHeight > 0) {
      const longest = Math.max(sourceWidth, sourceHeight);
      const scale = longest > 480 ? 480 / longest : 1;
      gifWidth = Math.max(2, Math.round(sourceWidth * scale));
      gifHeight = Math.max(2, Math.round(sourceHeight * scale));
    }

    const safeFps = Math.max(1, fps);
    const interval = 1 / safeFps;
    // gifshot frameDuration is in tenths of a second (10 = 1s)
    const frameDuration = Math.max(1, Math.round(10 / Math.max(1, Math.min(10, safeFps * speed))));
    // Cap numFrames so capture does not overshoot endTime
    const numFrames = Math.max(2, Math.min(120, Math.floor(duration * safeFps)));

    return new Promise((resolve, reject) => {
      if (typeof gifshot === 'undefined') {
        URL.revokeObjectURL(videoUrl);
        reject(new Error('Thư viện tạo GIF chưa được tải. Vui lòng kiểm tra kết nối mạng.'));
        return;
      }

      gifshot.createGIF({
        video: [videoUrl],
        offset: startTime,
        interval: interval,
        gifWidth: gifWidth,
        gifHeight: gifHeight,
        numFrames: numFrames,
        frameDuration: frameDuration,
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
          this.lastExportInfo = {
            width: gifWidth,
            height: gifHeight,
            engine: 'gifshot',
            duration: duration / speed
          };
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
