/**
 * Image to Sticker GIF Generator
 * Converts a picture (transparent PNG or photo) into an animated or static Sticker GIF
 * (Standard 512x512 resolution for Telegram, WhatsApp, Messenger, Zalo).
 *
 * Supports:
 * - Sticker Outline (white border with drop shadow)
 * - Animation Presets: Static, Wiggle (lắc lư), Bounce (nhún nhảy), Pulse (đập tim), Wobble (lượn sóng)
 * - Caption / Meme Text overlay
 * - Export to Sticker GIF via gifshot (flattens alpha onto an opaque background) or transparent PNG
 */

class StickerMaker {
  constructor() {
    this.sourceImage = null;
    this.sourceBlob = null;

    // Sticker canvas (Fixed 512x512 standard sticker resolution)
    this.canvas = document.getElementById('stickerPreviewCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;

    // Animation & Configuration State
    this.animationEffect = 'wiggle'; // 'none' | 'wiggle' | 'bounce' | 'pulse' | 'wobble'
    this.borderWidth = 8; // 0 | 4 | 8 | 12 (px)
    this.borderColor = '#ffffff';
    this.captionText = '';
    this.animationSpeed = 10; // FPS (e.g. 10 FPS)
    this.totalFrames = 12;

    this.currentFrame = 0;
    this.previewTimer = null;
    this.isPlaying = true;
    this.lastExportInfo = null;

    // Offscreen cache for crisp die-cut sticker border
    this._borderCacheCanvas = null;
    this._borderCacheKey = null;
  }

  async loadImage(fileOrBlob) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = typeof fileOrBlob === 'string' ? null : URL.createObjectURL(fileOrBlob);
      const cleanupUrl = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };

      img.onload = () => {
        cleanupUrl();
        this.sourceImage = img;
        this.sourceBlob = fileOrBlob;
        this._borderCacheKey = null;
        this.currentFrame = 0;
        this.drawFrame(0);
        this.startPreview();
        resolve(img);
      };
      img.onerror = (err) => {
        cleanupUrl();
        reject(err);
      };
      img.src = objectUrl || fileOrBlob;
    });
  }

  setAnimation(effect) {
    this.animationEffect = effect;
    this.currentFrame = 0;
    this.drawFrame(0);
  }

  setBorderWidth(width) {
    const nextWidth = parseInt(width, 10) || 0;
    if (nextWidth !== this.borderWidth) {
      this.borderWidth = nextWidth;
      this._borderCacheKey = null;
    }
    this.drawFrame(this.currentFrame);
  }

  setCaption(text) {
    this.captionText = text.trim();
    this.drawFrame(this.currentFrame);
  }

  setSpeed(fps) {
    this.animationSpeed = Math.max(5, Math.min(24, parseInt(fps, 10)));
    this.startPreview();
  }

  startPreview() {
    if (this.previewTimer) clearInterval(this.previewTimer);
    if (!this.sourceImage) return;

    const interval = Math.round(1000 / this.animationSpeed);
    this.previewTimer = setInterval(() => {
      if (this.isPlaying) {
        this.currentFrame = (this.currentFrame + 1) % this.totalFrames;
        this.drawFrame(this.currentFrame);
      }
    }, interval);
  }

  stopPreview() {
    if (this.previewTimer) clearInterval(this.previewTimer);
  }

  /**
   * Render a single frame with transform & sticker effects onto a 512x512 canvas.
   */
  drawFrame(frameIndex, targetCtx = this.ctx) {
    if (!this.sourceImage || !targetCtx) return;

    const canvas = targetCtx.canvas;
    const cw = canvas.width; // 512
    const ch = canvas.height; // 512

    targetCtx.clearRect(0, 0, cw, ch);

    // Calculate base fit dimensions for source image (fitting inside 400x400 to allow room for animation & border)
    const maxBox = 380;
    const aspect = this.sourceImage.width / this.sourceImage.height;
    let imgW = maxBox;
    let imgH = maxBox / aspect;
    if (imgH > maxBox) {
      imgH = maxBox;
      imgW = maxBox * aspect;
    }

    targetCtx.save();

    // Center origin for transforms
    targetCtx.translate(cw / 2, ch / 2 - 15);

    // Apply animation transform based on frameIndex (0 to totalFrames - 1)
    const progress = frameIndex / this.totalFrames; // 0.0 to 1.0
    const rad = progress * Math.PI * 2;

    switch (this.animationEffect) {
      case 'wiggle': {
        // Cheerful tilt left and right (-8 to +8 degrees)
        const angle = Math.sin(rad) * 0.14;
        targetCtx.rotate(angle);
        break;
      }
      case 'bounce': {
        // Bounces up and down
        const dy = -Math.abs(Math.sin(rad)) * 26;
        targetCtx.translate(0, dy);
        // Slight squash & stretch
        const scaleY = 1.0 + Math.sin(rad) * 0.08;
        const scaleX = 1.0 - Math.sin(rad) * 0.04;
        targetCtx.scale(scaleX, scaleY);
        break;
      }
      case 'pulse': {
        // Heartbeat / Pulse scale
        const scale = 1.0 + Math.sin(rad) * 0.12;
        targetCtx.scale(scale, scale);
        break;
      }
      case 'wobble': {
        // Wobble & skew
        const angle = Math.sin(rad) * 0.1;
        const dx = Math.cos(rad) * 12;
        targetCtx.translate(dx, 0);
        targetCtx.rotate(angle);
        break;
      }
      case 'none':
      default:
        // Static
        break;
    }

    // Step 1: Draw cached die-cut sticker (border + image), or plain image if border disabled
    if (this.borderWidth > 0) {
      this._drawStickerBorder(targetCtx, -imgW / 2, -imgH / 2, imgW, imgH);
    } else {
      targetCtx.drawImage(this.sourceImage, -imgW / 2, -imgH / 2, imgW, imgH);
    }

    targetCtx.restore();

    // Step 3: Draw Caption Text if provided
    if (this.captionText) {
      this._drawCaption(targetCtx, cw, ch);
    }
  }

  /**
   * Renders a crisp die-cut sticker outline using an offscreen cached white silhouette.
   */
  _drawStickerBorder(ctx, x, y, w, h) {
    const bw = this.borderWidth;
    const targetW = Math.max(1, Math.round(w));
    const targetH = Math.max(1, Math.round(h));
    const pad = Math.ceil(bw) + 2;
    const cacheKey = `${bw}|${this.borderColor}|${targetW}x${targetH}`;

    if (!this._borderCacheCanvas || this._borderCacheKey !== cacheKey) {
      // Build opaque silhouette mask matching the source image alpha
      const silCanvas = document.createElement('canvas');
      silCanvas.width = targetW;
      silCanvas.height = targetH;
      const silCtx = silCanvas.getContext('2d');
      silCtx.drawImage(this.sourceImage, 0, 0, targetW, targetH);
      silCtx.globalCompositeOperation = 'source-in';
      silCtx.fillStyle = this.borderColor || '#FFFFFF';
      silCtx.fillRect(0, 0, targetW, targetH);

      // Prepare offscreen cache canvas with padding for the outline ring
      if (!this._borderCacheCanvas) {
        this._borderCacheCanvas = document.createElement('canvas');
      }
      const cacheCanvas = this._borderCacheCanvas;
      cacheCanvas.width = targetW + pad * 2;
      cacheCanvas.height = targetH + pad * 2;
      const cacheCtx = cacheCanvas.getContext('2d');

      // Stamp the silhouette in a circular ring without shadowBlur
      const steps = Math.max(16, Math.min(32, Math.round(bw * 2)));
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const ox = Math.cos(angle) * bw;
        const oy = Math.sin(angle) * bw;
        cacheCtx.drawImage(silCanvas, pad + ox, pad + oy);
      }

      // Draw source image cleanly on top once
      cacheCtx.drawImage(this.sourceImage, pad, pad, targetW, targetH);
      this._borderCacheKey = cacheKey;
    }

    ctx.drawImage(this._borderCacheCanvas, x - pad, y - pad);
  }

  /**
   * Draws meme-style caption with white bold font and black outline.
   */
  _drawCaption(ctx, cw, ch) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const fontSize = Math.min(38, Math.max(22, Math.round(cw / (this.captionText.length * 0.7))));
    ctx.font = `900 ${fontSize}px "Impact", "Inter", sans-serif`;

    const textX = cw / 2;
    const textY = ch - 22;

    // Black stroke outline
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeText(this.captionText, textX, textY);

    // White fill
    ctx.fillStyle = '#ffffff';
    ctx.fillText(this.captionText, textX, textY);

    ctx.restore();
  }

  /**
   * Export animated or static Sticker GIF (512x512).
   */
  async exportStickerGIF(onProgress = () => {}) {
    if (!this.sourceImage) {
      throw new Error('Chưa có ảnh để tạo sticker.');
    }

    onProgress({ percent: 15, stage: 'Đang kết xuất các khung hình sticker...' });

    // Render each animation frame to an in-memory canvas
    const frameImages = [];
    const numFrames = this.animationEffect === 'none' ? 1 : this.totalFrames;

    for (let f = 0; f < numFrames; f++) {
      const fCanvas = document.createElement('canvas');
      fCanvas.width = 512;
      fCanvas.height = 512;
      const fCtx = fCanvas.getContext('2d');
      this.drawFrame(f, fCtx);

      const frameDataUrl = fCanvas.toDataURL('image/png');
      frameImages.push(frameDataUrl);
    }

    onProgress({ percent: 45, stage: 'Đang mã hóa định dạng Sticker GIF (512x512)...' });

    // Use gifshot
    return new Promise((resolve, reject) => {
      if (typeof gifshot === 'undefined') {
        reject(new Error('Thư viện tạo GIF chưa sẵn sàng.'));
        return;
      }

      const frameDurationSec = 1 / this.animationSpeed;
      const duration = this.animationEffect === 'none' ? 0 : Number((numFrames * frameDurationSec).toFixed(2));

      // Note: gifshot flattens alpha transparency onto an opaque background
      gifshot.createGIF({
        images: frameImages,
        gifWidth: 512,
        gifHeight: 512,
        interval: frameDurationSec,
        numFrames: frameImages.length,
        progressCallback: (captureProgress) => {
          const percent = Math.min(96, Math.round(45 + captureProgress * 50));
          onProgress({ percent, stage: `Đang xuất file Sticker GIF (${percent}%)...` });
        }
      }, (obj) => {
        if (!obj.error) {
          this.lastExportInfo = {
            numFrames,
            fps: this.animationSpeed,
            duration
          };
          onProgress({ percent: 100, stage: 'Hoàn thành!' });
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
          reject(new Error(obj.errorMsg || 'Không thể tạo file Sticker GIF'));
        }
      });
    });
  }

  /**
   * Export static PNG sticker
   */
  async exportStickerPNG() {
    const fCanvas = document.createElement('canvas');
    fCanvas.width = 512;
    fCanvas.height = 512;
    const fCtx = fCanvas.getContext('2d');
    this.drawFrame(0, fCtx);
    return new Promise(resolve => fCanvas.toBlob(resolve, 'image/png'));
  }
}

window.StickerMaker = StickerMaker;
