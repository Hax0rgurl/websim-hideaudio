// UI wiring moved from inline script
// removed DOM lookups, event listeners, modal + tabs init (now here)
// removed function previewImage() {} (now here)
// removed function previewStego() {} (now here)
// removed function updateCapacityUI() {} (now here)
// removed function encodeAudio() {} (now here)
// removed function decodeAudio() {} (now here)

import { prettyBytes, getImageDimsFromFile, drawScaledImageToCover } from "utils";
import {
  LSB_DEPTH, CHANNELS_USED, PRNG_SEED,
  capacityBytesForDims, embedBitsLSB, extractBitsLSB,
  buildHeader, parseHeader
} from "stego";
import Cropper from "cropperjs";
import QRCode from "qrcode";

// DOM refs
const statusElement = document.getElementById('status');
const previewElement = document.getElementById('preview');
const stegoPreviewElement = document.getElementById('stegoPreview');
const darkModeToggle = document.getElementById('darkModeToggle');
const capacityWrap = document.getElementById('capacityWrap');
const capacityBar = document.getElementById('capacityBar');
const capacityText = document.getElementById('capacityText');
const scaleText = document.getElementById('scaleText');
const imageInfo = document.getElementById('imageInfo');
const audioInfo = document.getElementById('audioInfo');
const downloadStegoBtn = document.getElementById('downloadStegoBtn');
const downloadDecodedBtn = document.getElementById('downloadDecodedBtn');
const downloadDecodedAnchor = document.getElementById('downloadDecodedBtn'); // fix: this is the anchor itself

const encodeBtn = document.getElementById('encodeBtn');
const decodeBtn = document.getElementById('decodeBtn');
const imageInput = document.getElementById('imageInput');
const audioInput = document.getElementById('audioInput');
const stegoInput = document.getElementById('stegoInput');

// Modal refs
const playerModal = document.getElementById('playerModal');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalImage = document.getElementById('modalImage');
const modalAudio = document.getElementById('modalAudio');
const modalPlayBtn = document.getElementById('modalPlayBtn');
const modalPauseBtn = document.getElementById('modalPauseBtn');
const modalLoopChk = document.getElementById('modalLoopChk');
const modalDownloadLink = document.getElementById('modalDownloadLink');
const modalMeta = document.getElementById('modalMeta');

// Cropper modal refs
const cropModal = document.getElementById('cropModal');
const cropCloseBtn = document.getElementById('cropCloseBtn');
const openCropBtn = document.getElementById('openCropBtn');
const cropImage = document.getElementById('cropImage');
const cropZoomInBtn = document.getElementById('cropZoomInBtn');
const cropZoomOutBtn = document.getElementById('cropZoomOutBtn');
const cropResetBtn = document.getElementById('cropResetBtn');
const cropCenterBtn = document.getElementById('cropCenterBtn');
const cropConfirmBtn = document.getElementById('cropConfirmBtn');
const cropMeta = document.getElementById('cropMeta');

// Overlay (QR & Label) modal refs
const overlayModal = document.getElementById('overlayModal');
const overlayCloseBtn = document.getElementById('overlayCloseBtn');
const openOverlayBtn = document.getElementById('openOverlayBtn');
const overlayPreviewCanvas = document.getElementById('overlayPreviewCanvas');

const overlayEnableChk = document.getElementById('overlayEnableChk');
const overlayUrlInput = document.getElementById('overlayUrlInput');
const overlayApplyBtn = document.getElementById('overlayApplyBtn');
const overlayCornerBtns = Array.from(document.querySelectorAll('.overlay-corner-btn'));

const overlayQrSizeRange = document.getElementById('overlayQrSizeRange');
const overlayQrSizeLabel = document.getElementById('overlayQrSizeLabel');
const overlayMarginRange = document.getElementById('overlayMarginRange');
const overlayMarginLabel = document.getElementById('overlayMarginLabel');

const overlayText1 = document.getElementById('overlayText1');
const overlayText2 = document.getElementById('overlayText2');
const overlayFontSelect = document.getElementById('overlayFontSelect');
const overlayFontSizeRange = document.getElementById('overlayFontSizeRange');
const overlayFontSizeLabel = document.getElementById('overlayFontSizeLabel');
const overlayTextColor = document.getElementById('overlayTextColor');
const overlayGlowColor = document.getElementById('overlayGlowColor');
const overlayStrokeWidth = document.getElementById('overlayStrokeWidth');
const overlayStrokeLabel = document.getElementById('overlayStrokeLabel');

// State for cropping/encoding
let currentImageObjectURL = null;
let croppedBlob = null;
let croppedImageBitmap = null;
let originalImageDims = null;
let cropper = null;

// Overlay state
const defaultOverlay = {
  enabled: false,
  url: 'https://hideaudio.on.websim.com/',
  corner: 'bottom-right',
  qrSizePct: 14,       // % of image width
  marginPct: 2,        // % of image width
  text1: '',
  text2: '',
  font: 'Inter',
  fontSizePct: 3,      // % of image width
  textColor: '#ffffff',
  glowColor: '#ff2aa3',
  strokeWidth: 2
};
let overlaySettings = { ...defaultOverlay };

// Theme persistence
darkModeToggle.addEventListener('click', () => {
  document.body.classList.toggle('dark-mode');
  localStorage.setItem('astg-theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
});
(function initTheme() {
  const pref = localStorage.getItem('astg-theme');
  if (pref === 'dark') document.body.classList.add('dark-mode');
})();

// Tabs
(function initTabs(){
  const tabs = [
    {tab: document.getElementById('tab-encode'), panel: document.getElementById('panel-encode'), key: 'encode'},
    {tab: document.getElementById('tab-decode'), panel: document.getElementById('panel-decode'), key: 'decode'},
  ];
  function activate(targetKey) {
    tabs.forEach(({tab, panel, key}) => {
      const active = key === targetKey;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      panel.classList.toggle('active', active);
    });
    localStorage.setItem('astg-tab', targetKey);
  }
  tabs.forEach(({tab, key}) => {
    tab.addEventListener('click', () => activate(key));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = tabs.findIndex(t => t.key === key);
        const next = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
        tabs[next].tab.focus();
        activate(tabs[next].key);
      }
    });
  });
  const pref = localStorage.getItem('astg-tab');
  activate(pref === 'decode' ? 'decode' : 'encode');
})();

// Load Google Font dynamically
const loadedFonts = new Set();
function ensureGoogleFont(fontFamily) {
  if (!fontFamily || fontFamily === 'Inter' || loadedFonts.has(fontFamily)) return Promise.resolve();
  const id = `gf-${fontFamily.replace(/\s+/g, '-')}`;
  if (!document.getElementById(id)) {
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    const familyParam = fontFamily.replace(/ /g, '+');
    link.href = `https://fonts.googleapis.com/css2?family=${familyParam}&display=swap`;
    document.head.appendChild(link);
  }
  loadedFonts.add(fontFamily);
  return document.fonts.load(`16px "${fontFamily}"`).catch(() => {});
}

// Open/close overlay modal
function openOverlayModal() {
  syncOverlayUIFromState();
  overlayModal.classList.add('open');
  overlayModal.setAttribute('aria-hidden', 'false');
  renderOverlayPreview();
}
function closeOverlayModal() {
  overlayModal.classList.remove('open');
  overlayModal.setAttribute('aria-hidden', 'true');
}
openOverlayBtn.addEventListener('click', openOverlayModal);
overlayCloseBtn.addEventListener('click', closeOverlayModal);
overlayModal.addEventListener('click', (e) => { if (e.target === overlayModal) closeOverlayModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlayModal.classList.contains('open')) closeOverlayModal(); });

// Overlay UI events
overlayCornerBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    overlaySettings.corner = btn.dataset.corner;
    setCornerActive(overlaySettings.corner);
    renderOverlayPreview();
  });
});
[
  overlayEnableChk, overlayUrlInput, overlayQrSizeRange, overlayMarginRange,
  overlayText1, overlayText2, overlayFontSelect, overlayFontSizeRange,
  overlayTextColor, overlayGlowColor, overlayStrokeWidth
].forEach(el => {
  el.addEventListener('input', () => {
    syncOverlayStateFromUI();
    overlayQrSizeLabel.textContent = `${overlaySettings.qrSizePct}%`;
    overlayMarginLabel.textContent = `${overlaySettings.marginPct}%`;
    overlayFontSizeLabel.textContent = `${overlaySettings.fontSizePct}%`;
    overlayStrokeLabel.textContent = `${overlaySettings.strokeWidth}px`;
    renderOverlayPreview();
  });
});

function setCornerActive(corner) {
  overlayCornerBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.corner === corner));
}
function syncOverlayUIFromState() {
  overlayEnableChk.checked = overlaySettings.enabled;
  overlayUrlInput.value = overlaySettings.url || defaultOverlay.url;
  overlayQrSizeRange.value = overlaySettings.qrSizePct;
  overlayQrSizeLabel.textContent = `${overlaySettings.qrSizePct}%`;
  overlayMarginRange.value = overlaySettings.marginPct;
  overlayMarginLabel.textContent = `${overlaySettings.marginPct}%`;
  overlayText1.value = overlaySettings.text1;
  overlayText2.value = overlaySettings.text2;
  overlayFontSelect.value = overlaySettings.font;
  overlayFontSizeRange.value = overlaySettings.fontSizePct;
  overlayFontSizeLabel.textContent = `${overlaySettings.fontSizePct}%`;
  overlayTextColor.value = overlaySettings.textColor;
  overlayGlowColor.value = overlaySettings.glowColor;
  overlayStrokeWidth.value = overlaySettings.strokeWidth;
}
function syncOverlayStateFromUI() {
  overlaySettings.enabled = overlayEnableChk.checked;
  overlaySettings.url = overlayUrlInput.value || defaultOverlay.url;
  overlaySettings.qrSizePct = parseInt(overlayQrSizeRange.value, 10);
  overlaySettings.marginPct = parseInt(overlayMarginRange.value, 10);
  overlaySettings.text1 = overlayText1.value || '';
  overlaySettings.text2 = overlayText2.value || '';
  overlaySettings.font = overlayFontSelect.value;
  overlaySettings.fontSizePct = parseInt(overlayFontSizeRange.value, 10);
  overlaySettings.textColor = overlayTextColor.value;
  overlaySettings.glowColor = overlayGlowColor.value;
  overlaySettings.strokeWidth = parseInt(overlayStrokeWidth.value, 10);
}

function saveOverlaySettings() {
  localStorage.setItem('astg-overlay', JSON.stringify(overlaySettings));
}
function loadOverlaySettings() {
  try {
    const raw = localStorage.getItem('astg-overlay');
    if (!raw) return;
    const obj = JSON.parse(raw);
    overlaySettings = { ...defaultOverlay, ...obj };
  } catch {}
}
loadOverlaySettings();

// Compute active image bitmap for preview rendering
async function getActiveBitmapForPreview() {
  if (croppedImageBitmap) return croppedImageBitmap;
  const imgFile = imageInput.files[0];
  if (imgFile) {
    // Quick center square (no upscaling) for preview
    const tmp = await createImageBitmap(imgFile);
    const side = Math.min(tmp.width, tmp.height);
    const outSide = Math.min(1000, side);
    const sx = Math.floor((tmp.width - side) / 2);
    const sy = Math.floor((tmp.height - side) / 2);
    const c = document.createElement('canvas');
    c.width = outSide; c.height = outSide;
    c.getContext('2d').drawImage(tmp, sx, sy, side, side, 0, 0, outSide, outSide);
    return await createImageBitmap(c);
  }
  return null;
}

// Render overlay preview
async function renderOverlayPreview() {
  const ctxCanvas = overlayPreviewCanvas;
  const bmp = await getActiveBitmapForPreview();
  const w = bmp ? bmp.width : 600;
  const h = bmp ? bmp.height : 600;
  ctxCanvas.width = w;
  ctxCanvas.height = h;
  const ctx = ctxCanvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (bmp) {
    ctx.drawImage(bmp, 0, 0, w, h);
  } else {
    // placeholder gradient
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#1e293b');
    grd.addColorStop(1, '#0f172a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
  }

  if (!overlaySettings.enabled) return;

  // Draw overlay onto preview
  await ensureGoogleFont(overlaySettings.font);
  await drawOverlay(ctx, w, h, overlaySettings);
}

// Core overlay drawing
async function drawOverlay(ctx, w, h, settings) {
  const qrSide = Math.round((settings.qrSizePct / 100) * w);
  const margin = Math.round((settings.marginPct / 100) * w);
  const fontPx = Math.max(10, Math.round((settings.fontSizePct / 100) * w));

  // Generate QR to offscreen canvas
  const qrCanvas = document.createElement('canvas');
  qrCanvas.width = qrSide;
  qrCanvas.height = qrSide;
  // Using high correction for scannability after LSB tweaks
  await QRCode.toCanvas(qrCanvas, settings.url || defaultOverlay.url, {
    width: qrSide,
    margin: 1,
    errorCorrectionLevel: 'Q'
  });

  // Compute anchor point
  let x = margin;
  let y = margin;
  if (settings.corner.includes('right')) x = w - margin - qrSide;
  if (settings.corner.includes('bottom')) y = h - margin - qrSide;

  // Draw a soft glass behind QR/text to ensure contrast
  const pad = Math.round(qrSide * 0.12);
  const blockW = qrSide + pad * 2;
  // Estimate text block height
  const hasText = (settings.text1 && settings.text1.trim()) || (settings.text2 && settings.text2.trim());
  const textLines = [settings.text1, settings.text2].filter(Boolean);
  const lineHeight = Math.round(fontPx * 1.2);
  const textPadding = hasText ? pad : 0;
  const blockH = qrSide + pad * 2 + (hasText ? (textPadding + lineHeight * textLines.length) : 0);

  let bx = x - pad;
  let by = y - pad;
  if (settings.corner.includes('bottom')) by = y - pad - (hasText ? 0 : 0);
  if (settings.corner.includes('right')) bx = x - pad;

  ctx.save();
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = '#0b1022';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, bx, by, blockW, blockH, Math.max(8, Math.floor(pad * 0.6)), true, true);
  ctx.restore();

  // Draw QR
  ctx.drawImage(qrCanvas, x, y, qrSide, qrSide);

  // Draw text below QR (inside the same block)
  if (hasText) {
    const tx = x + Math.round(qrSide / 2);
    const tyStart = y + qrSide + textPadding;
    ctx.font = `${fontPx}px "${settings.font}", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Outer glow
    ctx.save();
    ctx.shadowColor = settings.glowColor || '#ff2aa3';
    ctx.shadowBlur = Math.max(6, Math.round(fontPx * 0.6));
    ctx.fillStyle = settings.textColor || '#ffffff';
    textLines.forEach((line, i) => {
      ctx.fillText(line, tx, tyStart + i * lineHeight);
    });
    ctx.restore();

    // Stroke and fill for crispness
    if (settings.strokeWidth > 0) {
      ctx.lineWidth = settings.strokeWidth;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      textLines.forEach((line, i) => {
        ctx.strokeText(line, tx, tyStart + i * lineHeight);
      });
    }
    ctx.fillStyle = settings.textColor || '#ffffff';
    textLines.forEach((line, i) => {
      ctx.fillText(line, tx, tyStart + i * lineHeight);
    });
  }
}

function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

// Cropper helpers
function openCropper() {
  const file = imageInput.files[0];
  if (!file) {
    statusElement.textContent = 'Please choose an image first.';
    return;
  }
  // Load the image into the cropper
  const url = currentImageObjectURL || URL.createObjectURL(file);
  if (!currentImageObjectURL) currentImageObjectURL = url;
  cropImage.src = url;

  // Wait for image load to init cropper
  cropImage.onload = () => {
    if (cropper) { cropper.destroy(); cropper = null; }
    cropper = new Cropper(cropImage, {
      viewMode: 1,
      aspectRatio: 1,
      dragMode: 'move',
      autoCropArea: 1,
      responsive: true,
      background: false,
      checkOrientation: true,
      movable: true,
      zoomable: true,
      scalable: false,
      rotatable: false,
      modal: true,
      wheelZoomRatio: 0.1,
      ready() { updateCropMeta(); }
    });

    cropModal.classList.add('open');
    cropModal.setAttribute('aria-hidden', 'false');
  };
}

function closeCropperModal() {
  cropModal.classList.remove('open');
  cropModal.setAttribute('aria-hidden', 'true');
}

function updateCropMeta() {
  if (!cropper) return;
  const data = cropper.getData(true); // in natural image pixels
  const img = cropper.image;
  const naturalMin = Math.min(img.naturalWidth, img.naturalHeight);
  const target = Math.min(3000, Math.floor(Math.min(naturalMin, data.width)));
  cropMeta.textContent = `Crop box: ${Math.round(data.width)}×${Math.round(data.height)} • Output: ${target}×${target} (max 3000, no upscaling)`;
}

function cleanupCroppedState() {
  if (croppedBlob) URL.revokeObjectURL(croppedImageBitmap?.src || '');
  croppedBlob = null;
  croppedImageBitmap = null;
}

// Handle crop confirm
async function confirmCrop() {
  if (!cropper) return;
  const data = cropper.getData(true);
  const imgEl = cropper.image;
  const naturalMin = Math.min(imgEl.naturalWidth, imgEl.naturalHeight);

  // Output side length: square, max 3000, but do not exceed available crop size or natural min (no upscaling)
  const outSize = Math.min(3000, Math.floor(Math.min(naturalMin, data.width)));

  const canvas = cropper.getCroppedCanvas({
    width: outSize,
    height: outSize,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillColor: '#000'
  });

  if (!canvas) {
    statusElement.textContent = 'Failed to produce cropped canvas.';
    return;
  }

  canvas.toBlob(async (blob) => {
    if (!blob) {
      statusElement.textContent = 'Failed to produce cropped image blob.';
      return;
    }
    croppedBlob = blob;
    const blobURL = URL.createObjectURL(blob);
    // Update preview to cropped result
    previewElement.src = blobURL;
    previewElement.style.display = 'block';
    imageInfo.textContent = `Cropped size: ${outSize}×${outSize}`;
    // Prepare ImageBitmap for encode capacity and processing
    croppedImageBitmap = await createImageBitmap(blob);
    updateCapacityUI();
    closeCropperModal();
    statusElement.textContent = 'Crop saved.';
  }, 'image/png');
}

// Cropper controls
openCropBtn.addEventListener('click', openCropper);
cropCloseBtn.addEventListener('click', closeCropperModal);
cropModal.addEventListener('click', (e) => { if (e.target === cropModal) closeCropperModal(); });
cropZoomInBtn.addEventListener('click', () => { if (cropper) { cropper.zoom(0.1); updateCropMeta(); } });
cropZoomOutBtn.addEventListener('click', () => { if (cropper) { cropper.zoom(-0.1); updateCropMeta(); } });
cropResetBtn.addEventListener('click', () => { if (cropper) { cropper.reset(); updateCropMeta(); } });
cropCenterBtn.addEventListener('click', () => { if (!cropper) return; cropper.reset(); cropper.setData({ ...cropper.getData(true) }); updateCropMeta(); });
cropConfirmBtn.addEventListener('click', confirmCrop);
cropImage?.addEventListener('crop', updateCropMeta);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cropModal.classList.contains('open')) closeCropperModal(); });

// Capacity UI
function getActiveImageDims() {
  if (croppedImageBitmap) return { width: croppedImageBitmap.width, height: croppedImageBitmap.height };
  if (originalImageDims) return originalImageDims;
  return null;
}

function updateCapacityUI() {
  const audioFile = audioInput.files[0];
  const dims = getActiveImageDims();
  if (!dims) {
    capacityWrap.style.display = 'none';
    audioInfo.textContent = audioFile ? `Audio size: ${prettyBytes(audioFile.size)}` : '';
    return;
  }

  const { width, height } = dims;
  const origPixels = width * height;
  const audioSize = audioFile ? audioFile.size : 0;

  const enc = new TextEncoder();
  const mime = audioFile && audioFile.type ? audioFile.type : 'application/octet-stream';
  const name = audioFile ? (audioFile.name || 'audio') : '';
  const mimeBytes = enc.encode(mime);
  const nameBytes = enc.encode(name);
  const headerBytes = 4 + 4 + 1 + Math.min(255, mimeBytes.length) + 1 + Math.min(255, nameBytes.length);
  const totalBytes = headerBytes + audioSize;

  const bitsPerPixel = CHANNELS_USED * LSB_DEPTH;
  const bytesPerPixel = bitsPerPixel / 8;
  const pixelsNeeded = Math.ceil(totalBytes / bytesPerPixel);

  const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));
  const newW = Math.ceil(width * scale);
  const newH = Math.ceil(height * scale);
  const capacityBytes = capacityBytesForDims(newW, newH);

  capacityWrap.style.display = 'block';
  capacityText.textContent = `Capacity after scale: ${prettyBytes(capacityBytes)} (LSB depth: ${LSB_DEPTH}/channel)`;
  scaleText.textContent = `Base image: ${width}×${height} • Scale factor: ${scale.toFixed(3)}x`;

  if (audioFile) {
    audioInfo.textContent = `Audio: ${audioFile.name} (${mime}) • ${prettyBytes(audioFile.size)}`;
    const usedPct = Math.min(100, (totalBytes / capacityBytes) * 100);
    capacityBar.style.width = usedPct.toFixed(1) + '%';
  } else {
    audioInfo.textContent = '';
    capacityBar.style.width = '0%';
  }
}

// Modal player
let modalImageURL = null;
let modalAudioURL = null;

function openPlayerModal(imageURL, audioURL, filename, mimeType, sizeBytes) {
  if (modalImageURL && modalImageURL !== imageURL) URL.revokeObjectURL(modalImageURL);
  if (modalAudioURL && modalAudioURL !== audioURL) URL.revokeObjectURL(modalAudioURL);

  modalImageURL = imageURL;
  modalAudioURL = audioURL;

  modalImage.src = imageURL || '';
  modalAudio.src = audioURL || '';
  modalAudio.loop = !!modalLoopChk.checked;

  modalDownloadLink.href = audioURL || '#';
  modalDownloadLink.download = filename || 'decoded-audio';

  modalMeta.textContent = `File: ${filename || 'decoded-audio'} • Type: ${mimeType || 'application/octet-stream'} • Size: ${prettyBytes(sizeBytes || 0)}`;

  playerModal.classList.add('open');
  playerModal.setAttribute('aria-hidden', 'false');

  modalAudio.play().catch(() => {
    statusElement.textContent = 'Decoded. Press Play in the popup to start audio.';
  });
}
function closePlayerModal() {
  modalAudio.pause();
  playerModal.classList.remove('open');
  playerModal.setAttribute('aria-hidden', 'true');
}
modalCloseBtn.addEventListener('click', closePlayerModal);
playerModal.addEventListener('click', (e) => { if (e.target === playerModal) closePlayerModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && playerModal.classList.contains('open')) closePlayerModal(); });
modalPlayBtn.addEventListener('click', () => modalAudio.play());
modalPauseBtn.addEventListener('click', () => modalAudio.pause());
modalLoopChk.addEventListener('change', () => { modalAudio.loop = modalLoopChk.checked; });

// Encode modification: draw overlay BEFORE embedding
async function encodeAudio() {
  const imageFile = imageInput.files[0];
  const audioFile = audioInput.files[0];
  if (!imageFile || !audioFile) {
    statusElement.textContent = 'Please select both an image and an audio file.';
    return;
  }
  try {
    statusElement.textContent = 'Encoding...';
    downloadStegoBtn.style.display = 'none';

    // Prepare image bitmap (cropped if available or auto-cropped)
    let imageBitmap;
    if (croppedImageBitmap) {
      imageBitmap = croppedImageBitmap;
    } else {
      const tmpBitmap = await createImageBitmap(imageFile);
      const side = Math.min(tmpBitmap.width, tmpBitmap.height);
      const outSide = Math.min(3000, side);
      const sx = Math.floor((tmpBitmap.width - side) / 2);
      const sy = Math.floor((tmpBitmap.height - side) / 2);
      const canvasAuto = document.createElement('canvas');
      canvasAuto.width = outSide; canvasAuto.height = outSide;
      const ctxAuto = canvasAuto.getContext('2d');
      ctxAuto.imageSmoothingEnabled = true;
      ctxAuto.imageSmoothingQuality = 'high';
      ctxAuto.drawImage(tmpBitmap, sx, sy, side, side, 0, 0, outSide, outSide);
      imageBitmap = await createImageBitmap(canvasAuto);
      // Also reflect in preview/info if user hasn't cropped manually
      previewElement.src = canvasAuto.toDataURL('image/png');
      previewElement.style.display = 'block';
      imageInfo.textContent = `Auto cropped (center) to ${outSide}×${outSide}. Use Crop Tool to reframe.`;
      originalImageDims = { width: outSide, height: outSide };
      updateCapacityUI();
    }

    // Read audio and make payload
    const audioArrayBuffer = await audioFile.arrayBuffer();
    const audioBytes = new Uint8Array(audioArrayBuffer);
    const header = buildHeader(audioBytes.length, audioFile.type, audioFile.name);
    const combined = new Uint8Array(header.length + audioBytes.length);
    combined.set(header, 0);
    combined.set(audioBytes, header.length);

    // Determine scale to fit capacity
    const origPixels = imageBitmap.width * imageBitmap.height;
    const bitsPerPixel = CHANNELS_USED * LSB_DEPTH;
    const bytesPerPixel = bitsPerPixel / 8;
    const pixelsNeeded = Math.ceil(combined.length / bytesPerPixel);
    const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));

    // Draw scaled image
    const canvas = document.createElement('canvas');
    const { w, h } = drawScaledImageToCover(canvas, imageBitmap, scale);
    const ctx = canvas.getContext('2d');

    // If overlay enabled, draw it BEFORE embedding
    if (overlaySettings.enabled) {
      await ensureGoogleFont(overlaySettings.font);
      await drawOverlay(ctx, w, h, overlaySettings);
    }

    // Embed payload
    const imageData = ctx.getImageData(0, 0, w, h);
    embedBitsLSB(imageData, combined, PRNG_SEED);
    ctx.putImageData(imageData, 0, 0);

    canvas.toBlob((blob) => {
      if (!blob) {
        statusElement.textContent = 'Failed to create stego image blob.';
        return;
      }
      const url = URL.createObjectURL(blob);
      stegoPreviewElement.src = url;
      stegoPreviewElement.style.display = 'block';

      downloadStegoBtn.style.display = 'inline-block';
      downloadStegoBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'stego_image.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      };
    }, 'image/png');

    statusElement.textContent = `Audio encoded into image successfully! Result size: ${w}×${h} • LSB depth ${LSB_DEPTH}/channel`;
    updateCapacityUI();
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error encoding audio: ' + error.message;
  }
}

// Decode
async function decodeAudio() {
  const stegoFile = stegoInput.files[0];
  if (!stegoFile) {
    statusElement.textContent = 'Please select a stego image file.';
    return;
  }
  try {
    statusElement.textContent = 'Decoding...';
    const image = await createImageBitmap(stegoFile);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = image.width;
    canvas.height = image.height;
    ctx.drawImage(image, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const capacityBytes = capacityBytesForDims(canvas.width, canvas.height);
    const probeLen = Math.min(2048, capacityBytes);
    let audioData, mimeType = 'audio/mp3', filename = 'decoded-audio.mp3';

    try {
      const probe = extractBitsLSB(imageData, probeLen, PRNG_SEED);
      const meta = parseHeader(probe);
      if (meta) {
        const totalLen = meta.headerTotal + meta.byteLength;
        if (totalLen > capacityBytes) throw new Error('Declared length exceeds capacity.');
        const all = extractBitsLSB(imageData, totalLen, PRNG_SEED);
        audioData = all.slice(meta.headerTotal, totalLen);
        mimeType = meta.mime || 'application/octet-stream';
        const defaultExt = (mimeType.split('/')[1] || 'bin').split(';')[0];
        filename = meta.name || ('decoded-audio.' + defaultExt);
        if (!/\.[a-z0-9]+$/i.test(filename)) filename += '.' + defaultExt;
      } else {
        throw new Error('No LSB header found, trying legacy decoding.');
      }
    } catch (e) {
      // Legacy fallback (kept from original implementation)
      const data = imageData.data;
      const audioLength = (data[0] << 16) | (data[1] << 8) | data[2];
      const totalAvailable = Math.floor(data.length / 4) * 3;
      if (audioLength <= 0 || audioLength > totalAvailable) {
        throw new Error('No valid embedded audio found.');
      }
      audioData = new Uint8Array(audioLength);
      for (let i = 0; i < audioLength; i++) {
        const offset = (i + 1) * 4; // +1 to skip first pixel
        audioData[i] = data[offset + (i % 3)];
      }
      mimeType = 'audio/mp3';
      filename = 'decoded-audio.mp3';
    }

    const audioBlob = new Blob([audioData], { type: mimeType });
    const audioUrl = URL.createObjectURL(audioBlob);

    const audioPlayer = document.getElementById('audioPlayer');
    audioPlayer.src = audioUrl;
    audioPlayer.style.display = 'none';

    downloadDecodedAnchor.href = audioUrl;
    downloadDecodedAnchor.download = filename;
    downloadDecodedBtn.style.display = 'inline-block';

    const imageURL = URL.createObjectURL(stegoFile);
    openPlayerModal(imageURL, audioUrl, filename, mimeType, audioData.byteLength);

    statusElement.textContent = 'Audio decoded successfully! A popup player has been opened.';
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error decoding audio: ' + error.message;
  }
}

// Wire inputs and buttons
imageInput.addEventListener('change', () => { previewImage(); renderOverlayPreview(); });
audioInput.addEventListener('change', updateCapacityUI);
stegoInput.addEventListener('change', previewStego);
encodeBtn.addEventListener('click', encodeAudio);
decodeBtn.addEventListener('click', decodeAudio);