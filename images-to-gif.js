/**
 * Images to GIF (Picture to GIF) Controller
 * Handles multi-image frame management, reordering, live preview loop, and GIF export.
 */

class ImagesToGifManager {
  constructor() {
    this.frames = []; // Array of { id, url, blob, img }
    this.currentPreviewIndex = 0;
    this.isPlaying = true;
    this.previewTimer = null;
    this.frameDelay = 150; // ms per frame default

    // DOM Elements
    this.stripContainer = document.getElementById('framesStrip');
    this.emptyNotice = document.getElementById('framesEmptyNotice');
    this.previewCanvas = document.getElementById('imgGifPreviewCanvas');
    this.previewCtx = this.previewCanvas.getContext('2d');
    this.previewInfo = document.getElementById('previewFrameInfo');
    this.btnTogglePlay = document.getElementById('btnToggleImgPreview');
    this.frameCountBadge = document.getElementById('frameCountBadge');

    this.initEvents();
  }

  initEvents() {
    if (this.btnTogglePlay) {
      this.btnTogglePlay.addEventListener('click', () => {
        this.isPlaying = !this.isPlaying;
        this.btnTogglePlay.innerHTML = this.isPlaying ? '⏸ Tạm dừng' : '▶ Phát';
        if (this.isPlaying) this.startPreviewLoop();
      });
    }
  }

  async addFrames(files) {
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const url = URL.createObjectURL(file);
      const img = await this._loadImage(url);
      this.frames.push({
        id: 'frame_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        name: file.name || `frame_${this.frames.length + 1}.png`,
        url,
        blob: file,
        img
      });
    }

    this.renderStrip();
    this.updatePreviewDimensions();
    this.startPreviewLoop();
  }

  async addFrameFromBlob(blob, name = 'transparent_frame.png') {
    const url = URL.createObjectURL(blob);
    const img = await this._loadImage(url);
    this.frames.push({
      id: 'frame_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name,
      url,
      blob,
      img
    });

    this.renderStrip();
    this.updatePreviewDimensions();
    this.startPreviewLoop();
  }

  _loadImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(img);
      img.src = url;
    });
  }

  removeFrame(index) {
    if (index >= 0 && index < this.frames.length) {
      URL.revokeObjectURL(this.frames[index].url);
      this.frames.splice(index, 1);
      this.renderStrip();
      if (this.currentPreviewIndex >= this.frames.length) {
        this.currentPreviewIndex = 0;
      }
      this.drawCurrentFrame();
    }
  }

  moveFrame(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= this.frames.length) return;
    const item = this.frames.splice(fromIndex, 1)[0];
    this.frames.splice(toIndex, 0, item);
    this.renderStrip();
  }

  clearAll() {
    this.frames.forEach(f => URL.revokeObjectURL(f.url));
    this.frames = [];
    this.renderStrip();
    this.previewCtx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    if (this.previewInfo) this.previewInfo.textContent = '0 / 0';
  }

  renderStrip() {
    if (!this.stripContainer) return;
    this.stripContainer.innerHTML = '';

    if (this.frameCountBadge) {
      this.frameCountBadge.textContent = `${this.frames.length} khung hình`;
    }

    if (this.frames.length === 0) {
      if (this.emptyNotice) this.emptyNotice.classList.remove('hidden');
      return;
    }

    if (this.emptyNotice) this.emptyNotice.classList.add('hidden');

    this.frames.forEach((frame, idx) => {
      const card = document.createElement('div');
      card.className = 'frame-card';

      card.innerHTML = `
        <div class="frame-thumb-box">
          <img src="${frame.url}" alt="Frame ${idx + 1}" class="frame-thumb-img">
          <span class="frame-index-badge">#${idx + 1}</span>
          <button type="button" class="btn-delete-frame" title="Xóa frame">&times;</button>
        </div>
        <div class="frame-card-actions">
          <button type="button" class="btn-move-frame btn-move-left" ${idx === 0 ? 'disabled' : ''} title="Chuyển sang trái">‹</button>
          <button type="button" class="btn-move-frame btn-move-right" ${idx === this.frames.length - 1 ? 'disabled' : ''} title="Chuyển sang phải">›</button>
        </div>
      `;

      // Event handlers
      card.querySelector('.btn-delete-frame').addEventListener('click', (e) => {
        e.stopPropagation();
        this.removeFrame(idx);
      });

      card.querySelector('.btn-move-left').addEventListener('click', (e) => {
        e.stopPropagation();
        this.moveFrame(idx, idx - 1);
      });

      card.querySelector('.btn-move-right').addEventListener('click', (e) => {
        e.stopPropagation();
        this.moveFrame(idx, idx + 1);
      });

      card.addEventListener('click', () => {
        this.currentPreviewIndex = idx;
        this.drawCurrentFrame();
      });

      this.stripContainer.appendChild(card);
    });
  }

  updatePreviewDimensions() {
    if (this.frames.length === 0) return;
    const firstImg = this.frames[0].img;
    const maxW = 560;
    const maxH = 340;
    const aspect = firstImg.width / firstImg.height;

    let w = maxW;
    let h = maxW / aspect;
    if (h > maxH) {
      h = maxH;
      w = maxH * aspect;
    }

    this.previewCanvas.width = Math.round(w);
    this.previewCanvas.height = Math.round(h);
  }

  startPreviewLoop() {
    if (this.previewTimer) clearTimeout(this.previewTimer);

    const loop = () => {
      if (!this.isPlaying || this.frames.length === 0) return;
      this.drawCurrentFrame();
      this.currentPreviewIndex = (this.currentPreviewIndex + 1) % this.frames.length;
      this.previewTimer = setTimeout(loop, this.frameDelay);
    };

    loop();
  }

  drawCurrentFrame() {
    if (this.frames.length === 0) return;
    const frame = this.frames[this.currentPreviewIndex];
    if (!frame || !frame.img) return;

    this.previewCtx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    this.previewCtx.drawImage(
      frame.img,
      0, 0,
      this.previewCanvas.width,
      this.previewCanvas.height
    );

    if (this.previewInfo) {
      this.previewInfo.textContent = `Khung hình ${this.currentPreviewIndex + 1} / ${this.frames.length}`;
    }
  }

  setFrameDelay(delayMs) {
    this.frameDelay = Math.max(20, parseInt(delayMs, 10));
    if (this.isPlaying) {
      this.startPreviewLoop();
    }
  }

  /**
   * Export multiple frames into GIF
   */
  async exportGIF(options = {}, onProgress = () => {}) {
    if (this.frames.length < 2) {
      throw new Error('Vui lòng thêm ít nhất 2 ảnh để tạo ảnh động GIF.');
    }

    const {
      width = 480,
      height = 360,
      delayMs = this.frameDelay
    } = options;

    onProgress({ percent: 10, stage: 'Đang chuẩn bị khung hình...' });

    // Use gifshot
    return new Promise((resolve, reject) => {
      if (typeof gifshot === 'undefined') {
        reject(new Error('Thư viện GIF chưa tải xong.'));
        return;
      }

      const imageUrls = this.frames.map(f => f.url);
      const intervalSec = delayMs / 1000;

      gifshot.createGIF({
        images: imageUrls,
        gifWidth: width,
        gifHeight: height,
        interval: intervalSec,
        numFrames: imageUrls.length,
        progressCallback: (captureProgress) => {
          const percent = Math.min(96, Math.round(10 + captureProgress * 85));
          onProgress({
            percent,
            stage: `Đang kết hợp ${imageUrls.length} khung hình (${percent}%)...`
          });
        }
      }, (obj) => {
        if (!obj.error) {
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
          reject(new Error(obj.errorMsg || 'Không thể tạo GIF từ ảnh'));
        }
      });
    });
  }
}

window.ImagesToGifManager = ImagesToGifManager;
