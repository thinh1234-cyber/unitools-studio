/**
 * Main UI Application Controller
 * Handles video playback, interactive dual-handle timeline trimmer,
 * settings state, and conversion pipeline coordination.
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements - Navigation & Engine Status
  const engineBadge = document.getElementById('engineBadge');

  // DOM Elements - Upload & Layout
  const uploadSection = document.getElementById('uploadSection');
  const editorSection = document.getElementById('editorSection');
  const videoFileInput = document.getElementById('videoFileInput');
  const btnSelectFile = document.getElementById('btnSelectFile');
  const btnLoadDemo = document.getElementById('btnLoadDemo');
  const dropZone = document.getElementById('dropZone');
  const btnChangeFile = document.getElementById('btnChangeFile');
  const fileNameDisplay = document.getElementById('fileNameDisplay');
  const fileSizeDisplay = document.getElementById('fileSizeDisplay');

  // DOM Elements - Video Player
  const videoPlayer = document.getElementById('videoPlayer');
  const videoContainer = document.getElementById('videoContainer');
  const videoPlayOverlayBtn = document.getElementById('videoPlayOverlayBtn');
  const playIcon = document.getElementById('playIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const ctrlPlayBtn = document.getElementById('ctrlPlayBtn');
  const ctrlPlayIcon = document.getElementById('ctrlPlayIcon');
  const ctrlPauseIcon = document.getElementById('ctrlPauseIcon');
  const ctrlTimeDisplay = document.getElementById('ctrlTimeDisplay');
  const ctrlMuteBtn = document.getElementById('ctrlMuteBtn');

  // DOM Elements - Timeline Trimmer
  const timelineTrack = document.getElementById('timelineTrack');
  const timelineHighlight = document.getElementById('timelineHighlight');
  const timelinePlayhead = document.getElementById('timelinePlayhead');
  const handleStart = document.getElementById('handleStart');
  const handleEnd = document.getElementById('handleEnd');
  const badgeStart = document.getElementById('badgeStart');
  const badgeEnd = document.getElementById('badgeEnd');
  const tickStart = document.getElementById('tickStart');
  const tickMid = document.getElementById('tickMid');
  const tickEnd = document.getElementById('tickEnd');
  const trimDurationReadout = document.getElementById('trimDurationReadout');
  const toastContainer = document.getElementById('toastContainer');

  // DOM Elements - Settings
  const ratioSelect = document.getElementById('ratioSelect');
  const speedGroup = document.getElementById('speedGroup');
  const fpsSelect = document.getElementById('fpsSelect');
  const qualitySelect = document.getElementById('qualitySelect');
  const btnConvert = document.getElementById('btnConvert');

  // DOM Elements - Modals
  const processingModal = document.getElementById('processingModal');
  const modalStatusTitle = document.getElementById('modalStatusTitle');
  const modalStatusDetail = document.getElementById('modalStatusDetail');
  const progressBar = document.getElementById('progressBar');
  const progressText = document.getElementById('progressText');

  const resultModal = document.getElementById('resultModal');
  const btnCloseResult = document.getElementById('btnCloseResult');
  const btnContinueEdit = document.getElementById('btnContinueEdit');
  const resultGifImg = document.getElementById('resultGifImg');
  const resSize = document.getElementById('resSize');
  const resDuration = document.getElementById('resDuration');
  const resDimensions = document.getElementById('resDimensions');
  const btnDownloadGif = document.getElementById('btnDownloadGif');

  // State
  let currentVideoFile = null;
  let currentVideoBlob = null;
  let currentVideoUrl = null;
  let currentResultGifUrl = null;
  let videoDuration = 8.0; // Default sample duration
  let startTime = 0.0;
  let endTime = 6.0;
  let currentSpeed = 1.0;
  let isDraggingHandle = null; // 'start' | 'end' | null

  // Initialize GIF Engine
  const engine = new GifEngine();
  engine.init((statusMsg) => {
    engineBadge.textContent = statusMsg;
    if (engine.engineType === 'ffmpeg') {
      engineBadge.className = 'badge badge-ready';
      engineBadge.textContent = 'FFmpeg.wasm sẵn sàng';
      const highOpt = qualitySelect && qualitySelect.querySelector('option[value="high"]');
      if (highOpt) highOpt.textContent = 'Cao (2-Pass PaletteGen)';
    } else if (engine.engineType === 'gifshot') {
      engineBadge.className = 'badge badge-info';
      engineBadge.textContent = 'Canvas Mode (github.io)';
      // Update quality dropdown labels so users are not misled about 2-Pass PaletteGen
      const highOpt = qualitySelect && qualitySelect.querySelector('option[value="high"]');
      if (highOpt) highOpt.textContent = 'Cao (Canvas Mode)';
    }
  });

  // =========================================================================
  // Formatting Helpers
  // =========================================================================
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function revokeResultGifUrl() {
    if (currentResultGifUrl) {
      URL.revokeObjectURL(currentResultGifUrl);
      currentResultGifUrl = null;
    }
  }

  function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + sizes[i];
  }

  // =========================================================================
  // Toast Notifications & Non-Blocking Confirm Modal
  // =========================================================================
  const TOAST_TYPES = new Set(['info', 'success', 'error', 'warning']);

  function showToast(message, type = 'info', durationMs = 4000) {
    if (!toastContainer) return;

    const safeType = TOAST_TYPES.has(type) ? type : 'info';
    const toast = document.createElement('div');
    toast.className = `toast toast-${safeType}`;
    toast.setAttribute('role', safeType === 'error' ? 'alert' : 'status');

    const textEl = document.createElement('span');
    textEl.className = 'toast-message';
    textEl.textContent = String(message ?? '');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Đóng thông báo');
    closeBtn.textContent = '×';

    let dismissTimer = null;
    let removed = false;

    const dismiss = () => {
      if (removed) return;
      removed = true;
      if (dismissTimer) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
      }
      toast.classList.add('toast-leaving');
      const removeNode = () => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      };
      toast.addEventListener('transitionend', removeNode, { once: true });
      setTimeout(removeNode, 260);
    };

    closeBtn.addEventListener('click', dismiss);
    toast.appendChild(textEl);
    toast.appendChild(closeBtn);
    toastContainer.appendChild(toast);

    // Trigger compositor enter transition on next frame
    requestAnimationFrame(() => {
      toast.classList.add('toast-visible');
    });

    if (durationMs > 0) {
      dismissTimer = setTimeout(dismiss, durationMs);
    }
  }

  function showConfirm(message, confirmLabel = 'Xác nhận') {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay confirm-modal-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');

      const card = document.createElement('div');
      card.className = 'modal-card confirm-modal-card';

      const msgEl = document.createElement('p');
      msgEl.className = 'confirm-modal-message';
      msgEl.textContent = String(message ?? '');

      const actions = document.createElement('div');
      actions.className = 'confirm-modal-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-secondary btn-sm';
      cancelBtn.textContent = 'Hủy';

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'btn btn-danger btn-sm';
      okBtn.textContent = confirmLabel;

      let settled = false;
      const cleanup = (result) => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        resolve(result);
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cleanup(false);
        }
      };

      cancelBtn.addEventListener('click', () => cleanup(false));
      okBtn.addEventListener('click', () => cleanup(true));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) cleanup(false);
      });
      document.addEventListener('keydown', onKeyDown);

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      card.appendChild(msgEl);
      card.appendChild(actions);
      overlay.appendChild(card);
      document.body.appendChild(overlay);

      okBtn.focus();
    });
  }

  // =========================================================================
  // Video Loading & State Setup
  // =========================================================================
  function loadVideoSource(blob, name, sizeText) {
    currentVideoBlob = blob;
    fileNameDisplay.textContent = name;
    fileNameDisplay.title = name;
    fileSizeDisplay.textContent = sizeText;

    if (currentVideoUrl) {
      URL.revokeObjectURL(currentVideoUrl);
    }
    currentVideoUrl = URL.createObjectURL(blob);
    videoPlayer.src = currentVideoUrl;
    videoPlayer.load();

    uploadSection.classList.add('hidden');
    editorSection.classList.remove('hidden');
  }

  videoPlayer.addEventListener('loadedmetadata', () => {
    const d = videoPlayer.duration;
    videoDuration = Number.isFinite(d) && d > 0 ? d : 8.0;
    startTime = 0.0;
    // Default select up to 6 seconds or video duration
    endTime = Math.min(videoDuration, 6.0);

    // Update Ticks
    tickStart.textContent = '0:00';
    tickMid.textContent = formatTime(videoDuration / 2);
    tickEnd.textContent = formatTime(videoDuration);

    updateTimelineUI();
    updateTimeDisplay();
    videoPlayer.currentTime = startTime;
  });

  // =========================================================================
  // Dual-Handle Timeline Trimmer Logic
  // =========================================================================
  const MIN_DURATION = 0.5; // Min 0.5s segment

  function updateTimelineUI() {
    if (!videoDuration) return;

    const startPercent = Math.max(0, Math.min(100, (startTime / videoDuration) * 100));
    const endPercent = Math.max(0, Math.min(100, (endTime / videoDuration) * 100));

    // Position handles
    handleStart.style.left = `${startPercent}%`;
    handleEnd.style.left = `${endPercent}%`;

    // Sync ARIA values for screen readers
    handleStart.setAttribute('aria-valuenow', startPercent.toFixed(1));
    handleStart.setAttribute('aria-valuetext', formatTime(startTime));
    handleEnd.setAttribute('aria-valuenow', endPercent.toFixed(1));
    handleEnd.setAttribute('aria-valuetext', formatTime(endTime));

    // Position Highlight
    timelineHighlight.style.left = `${startPercent}%`;
    timelineHighlight.style.width = `${endPercent - startPercent}%`;

    // Badges
    badgeStart.style.left = `${startPercent}%`;
    badgeStart.textContent = formatTime(startTime);

    badgeEnd.style.left = `${endPercent}%`;
    badgeEnd.textContent = formatTime(endTime);

    // Live readout
    if (trimDurationReadout) {
      trimDurationReadout.textContent = `Đoạn đã chọn: ${formatTime(startTime)} → ${formatTime(endTime)} (${(endTime - startTime).toFixed(1)}s)`;
    }
  }

  function handleTimelineDrag(clientX) {
    if (!isDraggingHandle || !videoDuration) return;

    const rect = timelineTrack.getBoundingClientRect();
    const offsetX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const targetTime = (offsetX / rect.width) * videoDuration;

    if (isDraggingHandle === 'start') {
      startTime = Math.max(0, Math.min(endTime - MIN_DURATION, targetTime));
      videoPlayer.currentTime = startTime;
    } else if (isDraggingHandle === 'end') {
      endTime = Math.min(videoDuration, Math.max(startTime + MIN_DURATION, targetTime));
      videoPlayer.currentTime = endTime;
    }

    updateTimelineUI();
    updateTimeDisplay();
  }

  function handleTimelineKeydown(which, e) {
    if (!Number.isFinite(videoDuration) || videoDuration <= 0) return;
    const step = e.shiftKey ? 1.0 : 0.1;
    let handled = true;

    if (which === 'start') {
      if (e.key === 'ArrowLeft') {
        startTime = Math.max(0, startTime - step);
      } else if (e.key === 'ArrowRight') {
        startTime = Math.min(endTime - MIN_DURATION, startTime + step);
      } else if (e.key === 'Home') {
        startTime = 0;
      } else if (e.key === 'End') {
        startTime = Math.max(0, endTime - MIN_DURATION);
      } else {
        handled = false;
      }
      if (handled) videoPlayer.currentTime = startTime;
    } else if (which === 'end') {
      if (e.key === 'ArrowLeft') {
        endTime = Math.max(startTime + MIN_DURATION, endTime - step);
      } else if (e.key === 'ArrowRight') {
        endTime = Math.min(videoDuration, endTime + step);
      } else if (e.key === 'Home') {
        endTime = Math.min(videoDuration, startTime + MIN_DURATION);
      } else if (e.key === 'End') {
        endTime = videoDuration;
      } else {
        handled = false;
      }
      if (handled) videoPlayer.currentTime = endTime;
    }

    if (handled) {
      e.preventDefault();
      updateTimelineUI();
      updateTimeDisplay();
    }
  }

  handleStart.addEventListener('keydown', (e) => handleTimelineKeydown('start', e));
  handleEnd.addEventListener('keydown', (e) => handleTimelineKeydown('end', e));

  // Pointer / Touch Dragging
  handleStart.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isDraggingHandle = 'start';
    handleStart.classList.add('dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  });

  handleEnd.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isDraggingHandle = 'end';
    handleEnd.classList.add('dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  });

  function onPointerMove(e) {
    if (isDraggingHandle) {
      handleTimelineDrag(e.clientX);
    }
  }

  function onPointerUp() {
    if (isDraggingHandle) {
      handleStart.classList.remove('dragging');
      handleEnd.classList.remove('dragging');
      isDraggingHandle = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    }
  }

  // Click on Track directly
  timelineTrack.addEventListener('click', (e) => {
    if (e.target === handleStart || e.target === handleEnd) return;
    const rect = timelineTrack.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickTime = (clickX / rect.width) * videoDuration;

    // Move closer handle
    const distToStart = Math.abs(clickTime - startTime);
    const distToEnd = Math.abs(clickTime - endTime);

    if (distToStart < distToEnd) {
      startTime = Math.max(0, Math.min(endTime - MIN_DURATION, clickTime));
      videoPlayer.currentTime = startTime;
    } else {
      endTime = Math.min(videoDuration, Math.max(startTime + MIN_DURATION, clickTime));
      videoPlayer.currentTime = endTime;
    }
    updateTimelineUI();
    updateTimeDisplay();
  });

  // =========================================================================
  // Video Player Controls & Segment Looping
  // =========================================================================
  function updateTimeDisplay() {
    const cur = videoPlayer.currentTime || 0;
    ctrlTimeDisplay.textContent = `${formatTime(cur)} / ${formatTime(videoDuration)}`;
  }

  function togglePlay() {
    if (videoPlayer.paused) {
      if (videoPlayer.currentTime >= endTime || videoPlayer.currentTime < startTime) {
        videoPlayer.currentTime = startTime;
      }
      videoPlayer.play();
    } else {
      videoPlayer.pause();
    }
  }

  videoPlayer.addEventListener('play', () => {
    playIcon.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
    ctrlPlayIcon.classList.add('hidden');
    ctrlPauseIcon.classList.remove('hidden');
    timelinePlayhead.style.display = 'block';
  });

  videoPlayer.addEventListener('pause', () => {
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
    ctrlPlayIcon.classList.remove('hidden');
    ctrlPauseIcon.classList.add('hidden');
  });

  videoPlayer.addEventListener('timeupdate', () => {
    updateTimeDisplay();

    // Auto-loop within selected trim boundaries (skip while scrubbing or paused)
    if (isDraggingHandle === null && !videoPlayer.paused && videoPlayer.currentTime >= endTime) {
      videoPlayer.currentTime = startTime;
    }

    // Update playhead
    if (videoDuration > 0) {
      const curPercent = (videoPlayer.currentTime / videoDuration) * 100;
      timelinePlayhead.style.left = `${curPercent}%`;
    }
  });

  videoPlayOverlayBtn.addEventListener('click', togglePlay);
  ctrlPlayBtn.addEventListener('click', togglePlay);
  videoPlayer.addEventListener('click', togglePlay);

  ctrlMuteBtn.addEventListener('click', () => {
    videoPlayer.muted = !videoPlayer.muted;
    ctrlMuteBtn.style.opacity = videoPlayer.muted ? '0.5' : '1';
  });

  // =========================================================================
  // File Upload Handlers
  // =========================================================================
  function handleSelectedFile(file) {
    if (!file) return;
    currentVideoFile = file;
    const sizeStr = formatBytes(file.size);
    loadVideoSource(file, file.name, sizeStr);
  }

  btnSelectFile.addEventListener('click', () => videoFileInput.click());
  btnChangeFile.addEventListener('click', () => videoFileInput.click());

  videoFileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  // Drag & Drop
  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  });

  // Generate Demo Video using Canvas
  btnLoadDemo.addEventListener('click', async () => {
    const prevText = btnLoadDemo.textContent;
    btnLoadDemo.disabled = true;
    btnLoadDemo.textContent = 'Đang tạo video mẫu...';
    try {
      const blob = await generateDemoVideoBlob();
      loadVideoSource(blob, 'demo-unitools.webm', formatBytes(blob.size));
    } catch (err) {
      console.error('Lỗi tạo video mẫu:', err);
      showToast(`Trình duyệt không hỗ trợ tạo video mẫu tự động: ${err.message || err}. Vui lòng tải lên file video từ máy tính.`, 'error', 6000);
    } finally {
      btnLoadDemo.disabled = false;
      btnLoadDemo.textContent = prevText;
    }
  });

  /**
   * Generates an 8-second animated test video in memory.
   */
  async function generateDemoVideoBlob() {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder API không khả dụng.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);

    let recorderOptions;
    if (typeof MediaRecorder.isTypeSupported === 'function') {
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')) {
        recorderOptions = { mimeType: 'video/webm;codecs=vp8' };
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        recorderOptions = { mimeType: 'video/webm' };
      }
    }

    let mediaRecorder;
    try {
      mediaRecorder = recorderOptions ? new MediaRecorder(stream, recorderOptions) : new MediaRecorder(stream);
    } catch (err) {
      throw new Error('Không thể khởi tạo bộ ghi video WebM.');
    }

    const chunks = [];
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const durationMs = 8000;

    return new Promise((resolve, reject) => {
      mediaRecorder.onerror = (e) => reject(e.error || new Error('Lỗi khi ghi video mẫu.'));
      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'video/webm';
        const webmBlob = new Blob(chunks, { type: mimeType });
        resolve(webmBlob);
      };

      mediaRecorder.start();
      const startTimeStamp = performance.now();
      let frame = 0;

      function drawFrame(now) {
        const elapsedMs = Math.min(durationMs, Math.max(0, (now || performance.now()) - startTimeStamp));
        const progress = elapsedMs / durationMs;
        const timeSec = (elapsedMs / 1000).toFixed(1);

        // Draw animated gradient sky and sunset lake scene
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, '#f97316');
        gradient.addColorStop(0.4, '#fb923c');
        gradient.addColorStop(0.7, '#38bdf8');
        gradient.addColorStop(1, '#0284c7');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Sun
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        const sunY = 120 + Math.sin(progress * Math.PI) * 20;
        ctx.arc(320, sunY, 40, 0, Math.PI * 2);
        ctx.fill();

        // Water reflection & wave ripples
        ctx.fillStyle = 'rgba(2, 132, 199, 0.4)';
        ctx.fillRect(0, 220, canvas.width, 140);

        for (let i = 0; i < 5; i++) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const waveY = 240 + i * 20;
          const phase = progress * Math.PI * 8 + i;
          ctx.moveTo(0, waveY);
          ctx.bezierCurveTo(
            160, waveY + Math.sin(phase) * 6,
            480, waveY - Math.sin(phase) * 6,
            canvas.width, waveY
          );
          ctx.stroke();
        }

        // Overlay Title and Timer
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px Inter, sans-serif';
        ctx.fillText('UniTools Studio - Demo Video Sample', 30, 50);

        ctx.font = '16px Inter, sans-serif';
        ctx.fillText(`Timestamp: ${timeSec}s / 8.0s`, 30, 80);
        ctx.fillText(`Frame: ${frame}`, 30, 105);

        frame++;
        if (elapsedMs < durationMs) {
          requestAnimationFrame(drawFrame);
        } else if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      }

      requestAnimationFrame(drawFrame);
    });
  }

  // =========================================================================
  // Settings Handlers
  // =========================================================================
  speedGroup.addEventListener('click', (e) => {
    const pill = e.target.closest('.speed-pill');
    if (!pill) return;

    speedGroup.querySelectorAll('.speed-pill').forEach(btn => btn.classList.remove('active'));
    pill.classList.add('active');
    currentSpeed = parseFloat(pill.dataset.speed) || 1.0;
    videoPlayer.playbackRate = currentSpeed;
  });

  // =========================================================================
  // Conversion & Export Pipeline
  // =========================================================================
  btnConvert.addEventListener('click', async () => {
    if (!currentVideoBlob) {
      showToast('Vui lòng chọn hoặc tải lên một file video.', 'warning');
      return;
    }

    const ratio = ratioSelect.value;
    const fps = parseInt(fpsSelect.value, 10) || 10;
    const quality = qualitySelect.value;
    const speed = currentSpeed;

    // Show processing modal
    processingModal.classList.remove('hidden');
    modalStatusTitle.textContent = 'Đang xử lý video...';
    modalStatusDetail.textContent = 'Đang phân tích khung hình...';
    progressBar.style.width = '0%';
    progressText.textContent = '0%';

    try {
      const gifBlob = await engine.convert(
        currentVideoBlob,
        {
          startTime,
          endTime,
          fps,
          speed,
          ratio,
          quality,
          sourceWidth: videoPlayer.videoWidth,
          sourceHeight: videoPlayer.videoHeight
        },
        ({ percent, stage }) => {
          progressBar.style.width = `${percent}%`;
          progressText.textContent = `${percent}%`;
          if (stage) modalStatusDetail.textContent = stage;
        }
      );

      // Processing done
      processingModal.classList.add('hidden');

      // Populate Result Modal
      revokeResultGifUrl();
      currentResultGifUrl = URL.createObjectURL(gifBlob);
      resultGifImg.src = currentResultGifUrl;

      resSize.textContent = formatBytes(gifBlob.size);
      resDuration.textContent = `${(endTime - startTime).toFixed(1)}s (${speed}x)`;
      const exportInfo = engine.lastExportInfo;
      resDimensions.textContent = exportInfo && exportInfo.width && exportInfo.height
        ? `${exportInfo.width}×${exportInfo.height}px`
        : ratioSelect.options[ratioSelect.selectedIndex].text;

      const baseName = (fileNameDisplay.textContent || 'animation').replace(/\.[^/.]+$/, '');
      btnDownloadGif.href = currentResultGifUrl;
      btnDownloadGif.download = `${baseName}.gif`;

      resultModal.classList.remove('hidden');
    } catch (err) {
      console.error('Lỗi chuyển đổi GIF:', err);
      processingModal.classList.add('hidden');
      showToast(`Đã xảy ra lỗi khi tạo GIF: ${err.message || err}`, 'error', 6000);
    }
  });

  // Modal Closures
  function closeResultModal() {
    resultModal.classList.add('hidden');
    resultGifImg.removeAttribute('src');
    btnDownloadGif.removeAttribute('href');
    revokeResultGifUrl();
  }

  btnCloseResult.addEventListener('click', closeResultModal);
  btnContinueEdit.addEventListener('click', closeResultModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !resultModal.classList.contains('hidden')) {
      closeResultModal();
    }
  });

  // Shutdown Server Handler (only relevant when served locally by server.py)
  const btnShutdownServer = document.getElementById('btnShutdownServer');
  const shutdownModal = document.getElementById('shutdownModal');
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  if (btnShutdownServer) {
    if (!isLocalHost) {
      btnShutdownServer.classList.add('hidden');
    } else {
      btnShutdownServer.addEventListener('click', async () => {
        const confirmed = await showConfirm('Bạn có chắc chắn muốn tắt server và thoát ứng dụng không?', 'Tắt server');
        if (!confirmed) return;

        try {
          btnShutdownServer.disabled = true;
          btnShutdownServer.innerHTML = '<span>Đang tắt...</span>';

          await fetch('/api/shutdown', { method: 'POST' });

          if (shutdownModal) {
            shutdownModal.classList.remove('hidden');
          }
        } catch (e) {
          // If connection closes because server stopped immediately, show shutdown modal
          if (shutdownModal) {
            shutdownModal.classList.remove('hidden');
          }
        }
      });
    }
  }

  // =========================================================================
  // Main Tab Navigation Controller
  // =========================================================================
  const mainNavTabs = document.getElementById('mainNavTabs');
  const tabPanels = {
    'video-to-gif': document.getElementById('tabVideoToGif'),
    'remove-bg': document.getElementById('tabRemoveBg'),
    'image-to-sticker': document.getElementById('tabImageToSticker')
  };

  function switchTab(targetTabId) {
    if (!tabPanels[targetTabId]) return;

    // Update active tab button
    if (mainNavTabs) {
      mainNavTabs.querySelectorAll('.tab-btn').forEach(btn => {
        const isActive = btn.dataset.tab === targetTabId;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    // Update active tab panel
    Object.keys(tabPanels).forEach(key => {
      if (key === targetTabId) {
        tabPanels[key].classList.remove('hidden');
        tabPanels[key].classList.add('active');
      } else {
        tabPanels[key].classList.add('hidden');
        tabPanels[key].classList.remove('active');
      }
    });

    // Pause video if navigating away from video tab
    if (targetTabId !== 'video-to-gif' && videoPlayer && !videoPlayer.paused) {
      videoPlayer.pause();
    }
  }

  if (mainNavTabs) {
    mainNavTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (btn && btn.dataset.tab) {
        switchTab(btn.dataset.tab);
      }
    });
  }

  // =========================================================================
  // Tab 2: Remove Background Controller (Auto AI + Manual Brush Editor)
  // =========================================================================
  const bgRemover = new BackgroundRemover('bgCanvasArea');
  const bgImgInput = document.getElementById('bgImgInput');
  const btnSelectBgImg = document.getElementById('btnSelectBgImg');
  const btnChangeBgImg = document.getElementById('btnChangeBgImg');
  const btnLoadBgDemo = document.getElementById('btnLoadBgDemo');
  const bgEmptyNotice = document.getElementById('bgEmptyNotice');
  const canvasScrollViewport = document.getElementById('canvasScrollViewport');
  const bgBottomBar = document.getElementById('bgBottomBar');
  const bgStatusText = document.getElementById('bgStatusText');
  const btnAutoRemoveAI = document.getElementById('btnAutoRemoveAI');
  const bgToolGroup = document.getElementById('bgToolGroup');
  const brushSizeSlider = document.getElementById('brushSizeSlider');
  const brushSizeDisplay = document.getElementById('brushSizeDisplay');
  const brushSizeGroup = document.getElementById('brushSizeGroup');
  const wandTolSlider = document.getElementById('wandTolSlider');
  const wandTolDisplay = document.getElementById('wandTolDisplay');
  const wandTolGroup = document.getElementById('wandTolGroup');
  const btnZoomIn = document.getElementById('btnZoomIn');
  const btnZoomOut = document.getElementById('btnZoomOut');
  const btnBgUndo = document.getElementById('btnBgUndo');
  const btnBgRedo = document.getElementById('btnBgRedo');
  const btnBgReset = document.getElementById('btnBgReset');
  const btnDownloadPng = document.getElementById('btnDownloadPng');
  const btnSendToImagesToGif = document.getElementById('btnSendToImagesToGif');

  function updateBgLoadedUI() {
    if (bgEmptyNotice) bgEmptyNotice.classList.add('hidden');
    if (canvasScrollViewport) canvasScrollViewport.classList.remove('hidden');
    if (bgBottomBar) bgBottomBar.classList.remove('hidden');
  }

  if (btnSelectBgImg) btnSelectBgImg.addEventListener('click', () => bgImgInput.click());
  if (btnChangeBgImg) btnChangeBgImg.addEventListener('click', () => bgImgInput.click());

  if (bgImgInput) {
    bgImgInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files[0]) {
        await bgRemover.loadImage(e.target.files[0]);
        updateBgLoadedUI();
        if (bgStatusText) bgStatusText.textContent = `Đã nạp ảnh: ${e.target.files[0].name} (Đã tự động co giãn vừa màn hình)`;
      }
    });
  }

  // Load a demo portrait/avatar for testing
  if (btnLoadBgDemo) {
    btnLoadBgDemo.addEventListener('click', async () => {
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 450;
      const ctx = c.getContext('2d');

      // Solid backdrop
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, 600, 450);

      // Person / character silhouette
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(300, 380, 110, 150, 0, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(300, 200, 75, 0, Math.PI * 2);
      ctx.fill();

      // Eyes & smile
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(275, 190, 8, 0, Math.PI * 2);
      ctx.arc(325, 190, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(300, 220, 30, 0, Math.PI);
      ctx.stroke();

      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      await bgRemover.loadImage(blob);
      updateBgLoadedUI();
      if (bgStatusText) bgStatusText.textContent = 'Đã tải ảnh mẫu thử nghiệm (Tự động fit-to-screen). Thử Auto AI hoặc dùng cọ Tẩy / Đũa thần!';
    });
  }

  // Tool Selection
  if (bgToolGroup) {
    bgToolGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.speed-pill');
      if (!btn || !btn.dataset.tool) return;

      bgToolGroup.querySelectorAll('.speed-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const tool = btn.dataset.tool;
      bgRemover.setTool(tool);

      if (tool === 'wand') {
        if (brushSizeGroup) brushSizeGroup.classList.add('hidden');
        if (wandTolGroup) wandTolGroup.classList.remove('hidden');
        if (bgStatusText) bgStatusText.textContent = 'Chế độ Đũa thần: Nhấp vào màu nền cần xóa.';
      } else {
        if (brushSizeGroup) brushSizeGroup.classList.remove('hidden');
        if (wandTolGroup) wandTolGroup.classList.add('hidden');
        if (bgStatusText) bgStatusText.textContent = tool === 'eraser' 
          ? 'Chế độ Cọ Tẩy: Kéo chuột để xóa vùng thừa.' 
          : 'Chế độ Khôi phục: Kéo chuột để lấy lại nét vẽ gốc.';
      }
    });
  }

  // Sliders
  if (brushSizeSlider) {
    brushSizeSlider.addEventListener('input', () => {
      const val = brushSizeSlider.value;
      if (brushSizeDisplay) brushSizeDisplay.textContent = `${val}px`;
      bgRemover.setBrushSize(val);
    });
  }

  if (wandTolSlider) {
    wandTolSlider.addEventListener('input', () => {
      const val = wandTolSlider.value;
      if (wandTolDisplay) wandTolDisplay.textContent = val;
      bgRemover.setTolerance(val);
    });
  }

  // Zoom
  if (btnZoomIn) btnZoomIn.addEventListener('click', () => bgRemover.setZoom(bgRemover.zoomLevel + 0.25));
  if (btnZoomOut) btnZoomOut.addEventListener('click', () => bgRemover.setZoom(bgRemover.zoomLevel - 0.25));

  // History
  if (btnBgUndo) btnBgUndo.addEventListener('click', () => bgRemover.undo());
  if (btnBgRedo) btnBgRedo.addEventListener('click', () => bgRemover.redo());
  if (btnBgReset) btnBgReset.addEventListener('click', async () => {
    if (await showConfirm('Khôi phục lại ảnh ban đầu?', 'Khôi phục')) bgRemover.reset();
  });

  // Auto AI Remove Background
  if (btnAutoRemoveAI) {
    btnAutoRemoveAI.addEventListener('click', async () => {
      if (!bgRemover.originalImage) {
        showToast('Vui lòng chọn ảnh trước.', 'warning');
        return;
      }

      btnAutoRemoveAI.disabled = true;
      const oldHtml = btnAutoRemoveAI.innerHTML;
      btnAutoRemoveAI.innerHTML = '<span>Đang xử lý AI...</span>';

      try {
        await bgRemover.autoRemoveAI((msg) => {
          if (bgStatusText) bgStatusText.textContent = msg;
        });
      } catch (err) {
        showToast(`Lỗi tách nền: ${err.message || err}`, 'error', 6000);
      } finally {
        btnAutoRemoveAI.disabled = false;
        btnAutoRemoveAI.innerHTML = oldHtml;
      }
    });
  }

  // Download Transparent PNG
  if (btnDownloadPng) {
    btnDownloadPng.addEventListener('click', async () => {
      const blob = await bgRemover.exportPNG();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cutout_transparent.png';
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // =========================================================================
  // Tab 3: Image to Sticker GIF Controller
  // =========================================================================
  const stickerMaker = new StickerMaker();
  const stickerImgInput = document.getElementById('stickerImgInput');
  const btnSelectStickerImg = document.getElementById('btnSelectStickerImg');
  const btnChangeStickerImg = document.getElementById('btnChangeStickerImg');
  const btnLoadSampleSticker = document.getElementById('btnLoadSampleSticker');
  const stickerEmptyNotice = document.getElementById('stickerEmptyNotice');
  const stickerCanvasContainer = document.getElementById('stickerCanvasContainer');
  const stickerAnimGroup = document.getElementById('stickerAnimGroup');
  const stickerBorderGroup = document.getElementById('stickerBorderGroup');
  const stickerCaptionInput = document.getElementById('stickerCaptionInput');
  const stickerSpeedSelect = document.getElementById('stickerSpeedSelect');
  const btnToggleStickerPlay = document.getElementById('btnToggleStickerPlay');
  const btnExportStickerGif = document.getElementById('btnExportStickerGif');
  const btnExportStickerPng = document.getElementById('btnExportStickerPng');
  const stickerFileName = document.getElementById('stickerFileName');

  function updateStickerLoadedUI() {
    if (stickerEmptyNotice) stickerEmptyNotice.classList.add('hidden');
    if (stickerCanvasContainer) stickerCanvasContainer.classList.remove('hidden');
  }

  if (btnSelectStickerImg) btnSelectStickerImg.addEventListener('click', () => stickerImgInput.click());
  if (btnChangeStickerImg) btnChangeStickerImg.addEventListener('click', () => stickerImgInput.click());

  if (stickerImgInput) {
    stickerImgInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files[0]) {
        await stickerMaker.loadImage(e.target.files[0]);
        updateStickerLoadedUI();
        if (stickerFileName) stickerFileName.textContent = e.target.files[0].name;
      }
    });
  }

  // Load sample character sticker
  if (btnLoadSampleSticker) {
    btnLoadSampleSticker.addEventListener('click', async () => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 400;
      const ctx = c.getContext('2d');

      // Transparent background, draw cute sticker character
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(200, 200, 150, 0, Math.PI * 2);
      ctx.fill();

      // Sunglasses (cool emoji sticker)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(100, 150, 80, 50, 12);
      ctx.roundRect(220, 150, 80, 50, 12);
      ctx.fill();

      ctx.lineWidth = 8;
      ctx.strokeStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(180, 175);
      ctx.lineTo(220, 175);
      ctx.stroke();

      // Big grin
      ctx.beginPath();
      ctx.arc(200, 240, 60, 0, Math.PI);
      ctx.stroke();

      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      await stickerMaker.loadImage(blob);
      updateStickerLoadedUI();
      if (stickerFileName) stickerFileName.textContent = 'Cool_Emoji_Sticker.png';
    });
  }

  // Animation effect pills
  if (stickerAnimGroup) {
    stickerAnimGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.speed-pill');
      if (!btn || !btn.dataset.anim) return;

      stickerAnimGroup.querySelectorAll('.speed-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      stickerMaker.setAnimation(btn.dataset.anim);
    });
  }

  // Border pills
  if (stickerBorderGroup) {
    stickerBorderGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.speed-pill');
      if (!btn || !btn.dataset.border) return;

      stickerBorderGroup.querySelectorAll('.speed-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      stickerMaker.setBorderWidth(btn.dataset.border);
    });
  }

  // Caption input
  if (stickerCaptionInput) {
    stickerCaptionInput.addEventListener('input', (e) => {
      stickerMaker.setCaption(e.target.value);
    });
  }

  // Speed
  if (stickerSpeedSelect) {
    stickerSpeedSelect.addEventListener('change', (e) => {
      stickerMaker.setSpeed(e.target.value);
    });
  }

  // Toggle Play
  if (btnToggleStickerPlay) {
    btnToggleStickerPlay.addEventListener('click', () => {
      stickerMaker.isPlaying = !stickerMaker.isPlaying;
      btnToggleStickerPlay.innerHTML = stickerMaker.isPlaying ? '<span>Tạm dừng</span>' : '<span>Phát thử</span>';
    });
  }

  // Bridge: Send cut-out from Tab 2 to Tab 3 Sticker Maker
  if (btnSendToImagesToGif) {
    btnSendToImagesToGif.addEventListener('click', async () => {
      const blob = await bgRemover.exportPNG();
      if (!blob) {
        showToast('Vui lòng chọn ảnh và xóa nền trước.', 'warning');
        return;
      }

      await stickerMaker.loadImage(blob);
      updateStickerLoadedUI();
      switchTab('image-to-sticker');
      if (stickerFileName) stickerFileName.textContent = 'Cutout_Sticker.png';
    });
  }

  // Export Sticker GIF
  if (btnExportStickerGif) {
    btnExportStickerGif.addEventListener('click', async () => {
      if (!stickerMaker.sourceImage) {
        showToast('Vui lòng chọn hoặc nạp một bức ảnh trước.', 'warning');
        return;
      }

      processingModal.classList.remove('hidden');
      modalStatusTitle.textContent = 'Đang xuất Sticker GIF...';
      modalStatusDetail.textContent = 'Đang kết xuất hoạt họa 512x512...';
      progressBar.style.width = '0%';
      progressText.textContent = '0%';

      try {
        const gifBlob = await stickerMaker.exportStickerGIF(({ percent, stage }) => {
          progressBar.style.width = `${percent}%`;
          progressText.textContent = `${percent}%`;
          if (stage) modalStatusDetail.textContent = stage;
        });

        processingModal.classList.add('hidden');

        // Populate Result Modal
        revokeResultGifUrl();
        currentResultGifUrl = URL.createObjectURL(gifBlob);
        resultGifImg.src = currentResultGifUrl;
        resSize.textContent = formatBytes(gifBlob.size);
        const stickerDuration = stickerMaker.lastExportInfo?.duration;
        resDuration.textContent = stickerDuration === 0
          ? 'Ảnh tĩnh (1 frame)'
          : Number.isFinite(stickerDuration)
            ? `${stickerDuration.toFixed(1)}s (Loop)`
            : `${(stickerMaker.totalFrames / stickerMaker.animationSpeed).toFixed(1)}s (Loop)`;
        resDimensions.textContent = '512×512px (Sticker)';
        btnDownloadGif.href = currentResultGifUrl;
        btnDownloadGif.download = `sticker_${stickerMaker.animationEffect}.gif`;
        resultModal.classList.remove('hidden');
      } catch (err) {
        processingModal.classList.add('hidden');
        showToast(`Lỗi tạo Sticker: ${err.message || err}`, 'error', 6000);
      }
    });
  }

  // Export Static Sticker PNG
  if (btnExportStickerPng) {
    btnExportStickerPng.addEventListener('click', async () => {
      if (!stickerMaker.sourceImage) {
        showToast('Vui lòng chọn ảnh trước.', 'warning');
        return;
      }
      const blob = await stickerMaker.exportStickerPNG();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sticker_static.png';
      a.click();
      URL.revokeObjectURL(url);
    });
  }
});
