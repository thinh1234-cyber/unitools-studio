/**
 * Background Remover Engine & Canvas Editor (Fixed & Fully Functional)
 *
 * Fixes:
 * - Proper Alpha Masking: Mask canvas controls alpha (Sa), making erased areas 100% transparent.
 * - Eraser: uses destination-out on maskCanvas (alpha = 0).
 * - Restore: uses source-over with white on maskCanvas (alpha = 255).
 * - Magic Wand: sets alpha = 0 on target color flood-filled region.
 * - Auto AI: correctly copies AI output's alpha channel to mask alpha.
 * - Canvas Background: Checkerboard transparency pattern applied directly to canvas.
 */

class BackgroundRemover {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.originalImage = null;
    this.sourceBlob = null;
    this.imageWidth = 0;
    this.imageHeight = 0;

    // Working Canvases
    this.canvas = document.getElementById('bgRemoverCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d', { willReadFrequently: true }) : null;

    // Mask Canvas: Alpha mask (alpha = 255 for opaque/keep, alpha = 0 for transparent/remove)
    this.maskCanvas = document.createElement('canvas');
    this.maskCtx = this.maskCanvas.getContext('2d', { willReadFrequently: true });

    // Tool State
    this.currentTool = 'eraser'; // 'eraser' | 'restore' | 'wand'
    this.brushSize = 50;
    this.wandTolerance = 35;
    this.zoomLevel = 1.0;

    // Interaction State
    this.isDrawing = false;
    this.lastX = 0;
    this.lastY = 0;

    // History (Undo / Redo)
    this.historyStack = [];
    this.redoStack = [];
    this.maxHistory = 10;

    // Brush cursor indicator
    this.brushCursor = document.getElementById('brushCursor');

    this.initEvents();
  }

  loadImage(fileOrBlob) {
    return new Promise((resolve, reject) => {
      this.sourceBlob = fileOrBlob;
      const img = new Image();
      const objectUrl = typeof fileOrBlob === 'string' ? null : URL.createObjectURL(fileOrBlob);
      const cleanupUrl = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };

      img.onload = () => {
        cleanupUrl();
        this.originalImage = img;

        // Auto-scale working resolution to max 1280px to guarantee smooth performance
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const maxDim = 1280;

        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }

        this.imageWidth = w;
        this.imageHeight = h;

        // Set canvas resolutions
        this.canvas.width = w;
        this.canvas.height = h;

        this.maskCanvas.width = w;
        this.maskCanvas.height = h;

        // Initial state: Full opaque white mask (all visible: alpha = 255)
        this.maskCtx.clearRect(0, 0, w, h);
        this.maskCtx.fillStyle = 'rgba(255, 255, 255, 1.0)';
        this.maskCtx.fillRect(0, 0, w, h);

        this.historyStack = [];
        this.redoStack = [];
        this.saveState();

        this.setZoom(1.0);
        this.render();
        resolve(img);
      };
      img.onerror = (err) => {
        cleanupUrl();
        reject(err);
      };
      img.src = objectUrl || fileOrBlob;
    });
  }

  saveState() {
    if (!this.imageWidth || !this.imageHeight) return;
    const maskData = this.maskCtx.getImageData(0, 0, this.imageWidth, this.imageHeight);
    this.historyStack.push(maskData);
    if (this.historyStack.length > this.maxHistory) {
      this.historyStack.shift();
    }
    this.redoStack = [];
    this.updateUndoRedoButtons();
  }

  undo() {
    if (this.historyStack.length > 1) {
      const currentState = this.historyStack.pop();
      this.redoStack.push(currentState);
      const prevState = this.historyStack[this.historyStack.length - 1];
      this.maskCtx.putImageData(prevState, 0, 0);
      this.render();
      this.updateUndoRedoButtons();
    }
  }

  redo() {
    if (this.redoStack.length > 0) {
      const nextState = this.redoStack.pop();
      this.historyStack.push(nextState);
      this.maskCtx.putImageData(nextState, 0, 0);
      this.render();
      this.updateUndoRedoButtons();
    }
  }

  updateUndoRedoButtons() {
    const btnUndo = document.getElementById('btnBgUndo');
    const btnRedo = document.getElementById('btnBgRedo');
    if (btnUndo) btnUndo.disabled = this.historyStack.length <= 1;
    if (btnRedo) btnRedo.disabled = this.redoStack.length === 0;
  }

  render() {
    if (!this.originalImage || !this.ctx) return;

    // Clear main canvas completely
    this.ctx.clearRect(0, 0, this.imageWidth, this.imageHeight);

    // 1. Draw original image
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.originalImage, 0, 0, this.imageWidth, this.imageHeight);

    // 2. Apply Alpha Mask using destination-in
    // destination-in keeps destination pixels ONLY where maskCanvas has alpha > 0!
    this.ctx.globalCompositeOperation = 'destination-in';
    this.ctx.drawImage(this.maskCanvas, 0, 0);

    // Reset composite operation
    this.ctx.globalCompositeOperation = 'source-over';
  }

  setTool(tool) {
    this.currentTool = tool;
  }

  setBrushSize(size) {
    this.brushSize = parseInt(size, 10);
    this.updateCursorSize();
  }

  setTolerance(val) {
    this.wandTolerance = parseInt(val, 10);
  }

  setZoom(level) {
    this.zoomLevel = Math.max(0.5, Math.min(3.0, level));
    this.updateZoom();
  }

  updateZoom() {
    if (!this.canvas) return;
    this.canvas.style.transform = `scale(${this.zoomLevel})`;
    this.canvas.style.transformOrigin = 'center center';
    const zoomText = document.getElementById('zoomDisplay');
    if (zoomText) zoomText.textContent = `${Math.round(this.zoomLevel * 100)}%`;
  }

  updateCursorSize() {
    if (!this.brushCursor || !this.canvas || !this.imageWidth) return;
    const rect = this.canvas.getBoundingClientRect();
    const displayScale = rect.width / this.imageWidth;
    const visualSize = this.brushSize * displayScale;
    this.brushCursor.style.width = `${visualSize}px`;
    this.brushCursor.style.height = `${visualSize}px`;
  }

  /**
   * Auto Background Removal via @imgly/background-removal (Client-side AI)
   */
  async autoRemoveAI(onProgress = () => {}) {
    if (!this.originalImage) return;

    onProgress('Đang chuẩn bị mô hình AI WebAssembly...');

    try {
      // Create a normalized Blob from the working canvas
      const inputBlob = await new Promise(resolve => {
        const tempC = document.createElement('canvas');
        tempC.width = this.imageWidth;
        tempC.height = this.imageHeight;
        const tempCtx = tempC.getContext('2d');
        tempCtx.drawImage(this.originalImage, 0, 0, this.imageWidth, this.imageHeight);
        tempC.toBlob(resolve, 'image/png');
      });

      onProgress('Đang tải mô hình AI...');
      const { removeBackground } = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal/+esm');

      onProgress('AI đang phân tích và bóc tách chủ thể...');
      const outputBlob = await removeBackground(inputBlob, {
        progress: (key, current, total) => {
          if (total > 0) {
            const percent = Math.round((current / total) * 100);
            onProgress(`Đang tải model neural (${percent}%)...`);
          }
        }
      });

      onProgress('Đang tạo mặt nạ trong suốt...');
      await new Promise((resolve, reject) => {
        const resultImg = new Image();
        const resultUrl = URL.createObjectURL(outputBlob);
        resultImg.onload = () => {
          URL.revokeObjectURL(resultUrl);
          try {
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = this.imageWidth;
            tempCanvas.height = this.imageHeight;
            const tempCtx = tempCanvas.getContext('2d');
            tempCtx.drawImage(resultImg, 0, 0, this.imageWidth, this.imageHeight);

            const imgData = tempCtx.getImageData(0, 0, this.imageWidth, this.imageHeight);
            const maskData = this.maskCtx.createImageData(this.imageWidth, this.imageHeight);

            // Copy AI output's alpha channel directly into mask alpha!
            for (let i = 0; i < imgData.data.length; i += 4) {
              const alpha = imgData.data[i + 3];
              maskData.data[i] = 255;
              maskData.data[i + 1] = 255;
              maskData.data[i + 2] = 255;
              maskData.data[i + 3] = alpha; // 0 for background, 255 for subject
            }

            this.maskCtx.putImageData(maskData, 0, 0);
            this.saveState();
            this.render();
            onProgress('Hoàn tất tách nền tự động!');
            resolve();
          } catch (e) {
            reject(e);
          }
        };
        resultImg.onerror = () => {
          URL.revokeObjectURL(resultUrl);
          reject(new Error('Không thể nạp kết quả AI'));
        };
        resultImg.src = resultUrl;
      });
    } catch (err) {
      console.error('AI background removal failed:', err);
      onProgress('Tách nền AI thất bại — vui lòng thử lại hoặc dùng công cụ Đũa thần thủ công.');
      throw err;
    }
  }

  /**
   * Magic Wand: Flood fill on click location removing matching colors within tolerance
   */
  magicWand(startX, startY) {
    if (!this.originalImage) return;

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = this.imageWidth;
    tempCanvas.height = this.imageHeight;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(this.originalImage, 0, 0, this.imageWidth, this.imageHeight);

    const srcData = tempCtx.getImageData(0, 0, this.imageWidth, this.imageHeight);
    const maskData = this.maskCtx.getImageData(0, 0, this.imageWidth, this.imageHeight);

    const width = this.imageWidth;
    const height = this.imageHeight;

    const clampX = Math.max(0, Math.min(width - 1, startX));
    const clampY = Math.max(0, Math.min(height - 1, startY));
    const startPos = (clampY * width + clampX) * 4;

    const targetR = srcData.data[startPos];
    const targetG = srcData.data[startPos + 1];
    const targetB = srcData.data[startPos + 2];

    const visited = new Uint8Array(width * height);
    const queue = [clampX, clampY];
    visited[clampY * width + clampX] = 1;

    const toleranceSq = this.wandTolerance * this.wandTolerance * 3;

    function colorMatch(pos) {
      const r = srcData.data[pos];
      const g = srcData.data[pos + 1];
      const b = srcData.data[pos + 2];
      const diffR = r - targetR;
      const diffG = g - targetG;
      const diffB = b - targetB;
      return (diffR * diffR + diffG * diffG + diffB * diffB) <= toleranceSq;
    }

    let head = 0;
    const maxPixels = width * height;
    while (head < queue.length && head < maxPixels * 2) {
      const x = queue[head++];
      const y = queue[head++];
      const pixelIndex = y * width + x;
      const dataIndex = pixelIndex * 4;

      // Set mask pixel ALPHA to 0 (completely transparent)
      maskData.data[dataIndex] = 255;
      maskData.data[dataIndex + 1] = 255;
      maskData.data[dataIndex + 2] = 255;
      maskData.data[dataIndex + 3] = 0; // <-- ALPHA = 0!

      const neighbors = [
        [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]
      ];

      for (let i = 0; i < 4; i++) {
        const nx = neighbors[i][0];
        const ny = neighbors[i][1];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nIndex = ny * width + nx;
          if (!visited[nIndex]) {
            visited[nIndex] = 1;
            if (colorMatch(nIndex * 4)) {
              queue.push(nx, ny);
            }
          }
        }
      }
    }

    this.maskCtx.putImageData(maskData, 0, 0);
    this.saveState();
    this.render();
  }

  /**
   * Manual Brush Drawing (Eraser / Restore)
   */
  drawBrush(x, y) {
    this.maskCtx.save();
    this.maskCtx.lineCap = 'round';
    this.maskCtx.lineJoin = 'round';
    this.maskCtx.lineWidth = this.brushSize;

    if (this.currentTool === 'eraser') {
      // ERASER: Erase alpha from maskCanvas using destination-out!
      // This makes the painted region on maskCanvas have alpha = 0!
      this.maskCtx.globalCompositeOperation = 'destination-out';
      this.maskCtx.fillStyle = 'rgba(0, 0, 0, 1.0)';
      this.maskCtx.strokeStyle = 'rgba(0, 0, 0, 1.0)';
    } else if (this.currentTool === 'restore') {
      // RESTORE: Paint opaque white back onto maskCanvas (alpha = 255)!
      this.maskCtx.globalCompositeOperation = 'source-over';
      this.maskCtx.fillStyle = 'rgba(255, 255, 255, 1.0)';
      this.maskCtx.strokeStyle = 'rgba(255, 255, 255, 1.0)';
    }

    this.maskCtx.beginPath();
    this.maskCtx.moveTo(this.lastX, this.lastY);
    this.maskCtx.lineTo(x, y);
    this.maskCtx.stroke();

    this.maskCtx.beginPath();
    this.maskCtx.arc(x, y, this.brushSize / 2, 0, Math.PI * 2);
    this.maskCtx.fill();

    this.maskCtx.restore();

    this.lastX = x;
    this.lastY = y;
    this.render();
  }

  initEvents() {
    const getCanvasCoords = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      return {
        x: Math.round((e.clientX - rect.left) * scaleX),
        y: Math.round((e.clientY - rect.top) * scaleY)
      };
    };

    if (!this.canvas) return;

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.originalImage) return;
      e.preventDefault();
      const coords = getCanvasCoords(e);

      if (this.currentTool === 'wand') {
        this.magicWand(coords.x, coords.y);
        return;
      }

      this.isDrawing = true;
      this.lastX = coords.x;
      this.lastY = coords.y;
      this.drawBrush(coords.x, coords.y);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.brushCursor && this.originalImage) {
        this.brushCursor.style.left = `${e.clientX}px`;
        this.brushCursor.style.top = `${e.clientY}px`;
      }
      if (!this.isDrawing) return;
      const coords = getCanvasCoords(e);
      this.drawBrush(coords.x, coords.y);
    });

    window.addEventListener('pointerup', () => {
      if (this.isDrawing) {
        this.isDrawing = false;
        this.saveState();
      }
    });

    this.canvas.addEventListener('pointerenter', () => {
      if (this.brushCursor && this.originalImage && this.currentTool !== 'wand') {
        this.brushCursor.style.display = 'block';
        this.updateCursorSize();
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      if (this.brushCursor) this.brushCursor.style.display = 'none';
    });
  }

  /**
   * Export final transparent PNG Blob
   */
  async exportPNG() {
    if (!this.originalImage) return null;
    return new Promise((resolve) => {
      this.canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    });
  }

  reset() {
    if (!this.originalImage) return;
    this.maskCtx.clearRect(0, 0, this.imageWidth, this.imageHeight);
    this.maskCtx.fillStyle = 'rgba(255, 255, 255, 1.0)';
    this.maskCtx.fillRect(0, 0, this.imageWidth, this.imageHeight);
    this.saveState();
    this.render();
  }
}

window.BackgroundRemover = BackgroundRemover;
