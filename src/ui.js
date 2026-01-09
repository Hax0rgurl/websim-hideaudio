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
import { Gallery } from "gallery";
import QRCode from "qrcode";

// Initialize WebsimSocket
const room = new WebsimSocket();
room.initialize();

// DOM refs
const toolsBar = document.getElementById('toolsBar');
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
const openPublishBtn = document.getElementById('openPublishBtn');
const downloadDecodedBtn = document.getElementById('downloadDecodedBtn');
const downloadDecodedAnchor = document.getElementById('downloadDecodedBtn'); // fix: this is the anchor itself

const encodeBtn = document.getElementById('encodeBtn');
const decodeBtn = document.getElementById('decodeBtn');
const imageInput = document.getElementById('imageInput');
const audioInput = document.getElementById('audioInput');
const stegoInput = document.getElementById('stegoInput');

// Modal refs
const playerModal = document.getElementById('playerModal');
const playerModalTitle = document.getElementById('playerModalTitle');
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

// Overlay modal refs
const overlayModal = document.getElementById('overlayModal');
const overlayCloseBtn = document.getElementById('overlayCloseBtn');
const openOverlayBtn = document.getElementById('openOverlayBtn');
const overlayPreviewCanvas = document.getElementById('overlayPreviewCanvas');

// Publish modal refs
const publishModal = document.getElementById('publishModal');
const publishCloseBtn = document.getElementById('publishCloseBtn');
const publishTitle = document.getElementById('publishTitle');
const publishArtist = document.getElementById('publishArtist');
const confirmPublishBtn = document.getElementById('confirmPublishBtn');

// Also wire top-of-page quick tool buttons
const openCropBtnTop = document.getElementById('openCropBtnTop');
const openOverlayBtnTop = document.getElementById('openOverlayBtnTop');

const qrEnableChk = document.getElementById('qrEnableChk');
const qrCornerSel = document.getElementById('qrCornerSel');
const qrUrlInput = document.getElementById('qrUrlInput');
const qrSizeRange = document.getElementById('qrSizeRange');
const qrMarginRange = document.getElementById('qrMarginRange');
const qrOpacityRange = document.getElementById('qrOpacityRange');

const textEnableChk = document.getElementById('textEnableChk');
const textPositionSel = document.getElementById('textPositionSel');
const textContentInput = document.getElementById('textContentInput');
const fontFamilySel = document.getElementById('fontFamilySel');
const fontWeightSel = document.getElementById('fontWeightSel');
const fontSizeRange = document.getElementById('fontSizeRange');
const lineHeightRange = document.getElementById('lineHeightRange');
const fontColorInput = document.getElementById('fontColorInput');
const neonGlowChk = document.getElementById('neonGlowChk');
const textMarginRange = document.getElementById('textMarginRange');

const applyOverlaysBtn = document.getElementById('applyOverlaysBtn');
const resetOverlaysBtn = document.getElementById('resetOverlaysBtn');

// State for cropping/encoding
let currentImageObjectURL = null;
let croppedBlob = null;
let croppedImageBitmap = null;
let originalImageDims = null;
let cropper = null;

// State: cropped base and branded (overlaid) result
let baseCroppedBitmap = null; // square cropped without overlays
let brandedBitmap = null;     // square with overlays baked
let currentStegoBlob = null;  // Final encoded blob ready for download/upload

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
    {tab: document.getElementById('tab-home'), panel: document.getElementById('panel-home'), key: 'home'},
    {tab: document.getElementById('tab-encode'), panel: document.getElementById('panel-encode'), key: 'encode'},
    {tab: document.getElementById('tab-decode'), panel: document.getElementById('panel-decode'), key: 'decode'},
    {tab: document.getElementById('tab-gallery'), panel: document.getElementById('panel-gallery'), key: 'gallery'},
  ];
  function activate(targetKey) {
    tabs.forEach(({tab, panel, key}) => {
      const active = key === targetKey;
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      panel.classList.toggle('active', active);
    });
    localStorage.setItem('astg-tab', targetKey);

    // Toggle Tools Bar (Only show on Encode)
    if (targetKey === 'encode') {
      toolsBar.style.display = 'grid'; 
    } else {
      toolsBar.style.display = 'none';
    }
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
  activate(pref || 'home');

  // Wire Hero Buttons
  const goEncodeBtn = document.getElementById('goEncodeBtn');
  const goGalleryBtn = document.getElementById('goGalleryBtn');
  if (goEncodeBtn) goEncodeBtn.onclick = () => activate('encode');
  if (goGalleryBtn) goGalleryBtn.onclick = () => activate('gallery');
})();

// Gallery Integration
const galleryGrid = document.getElementById('galleryGrid');
const gallery = new Gallery(room, galleryGrid, async (post) => {
  // On Play Callback
  // 1. Immediate UI feedback: Open modal in loading state
  openPlayerModal(
    post.image_url, 
    null, // audioURL null indicates loading state
    post.title || 'Untitled Song', 
    post.artist || 'Unknown Artist',
    null, 0
  );

  try {
    statusElement.textContent = `Loading "${post.title}"...`;
    
    // 2. Fetch and decode in background
    const response = await fetch(post.image_url);
    const blob = await response.blob();
    
    // Decode (this can take a moment for large images)
    const { audioUrl, filename, mimeType, size } = await decodeStegoBlob(blob);
    
    // 3. Update modal with ready audio
    updatePlayerModalAudio(audioUrl, mimeType, size);
    statusElement.textContent = `Playing "${post.title}".`;
  } catch (e) {
    console.error(e);
    statusElement.textContent = `Error playing song: ${e.message}`;
    modalMeta.innerHTML = `<span style="color:var(--vw-pink)">Error: ${e.message}</span>`;
  }
});
gallery.init();

function updateDropLabel(inputElement, file) {
  const label = inputElement.closest('.drop-wrap')?.querySelector('.drop-main');
  if (label && file) label.textContent = file.name;
}

// Image previews
function previewImage() {
  const file = imageInput.files[0];
  cleanupCroppedState();
  if (file) {
    updateDropLabel(imageInput, file);
    if (currentImageObjectURL) URL.revokeObjectURL(currentImageObjectURL);
    currentImageObjectURL = URL.createObjectURL(file);
    previewElement.src = currentImageObjectURL;
    previewElement.style.display = 'block';
    getImageDimsFromFile(file).then(({width, height}) => {
      originalImageDims = { width, height };
      imageInfo.textContent = `Original size: ${width}×${height}`;
      updateCapacityUI();
    }).catch(() => {
      imageInfo.textContent = '';
    });
  }
}

// Stego preview unchanged
function previewStego() {
  const file = stegoInput.files[0];
  if (file) {
    updateDropLabel(stegoInput, file);
    const url = URL.createObjectURL(file);
    stegoPreviewElement.src = url;
    stegoPreviewElement.style.display = 'block';
  }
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
  baseCroppedBitmap = null;
  brandedBitmap = null;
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
    const bmp = await createImageBitmap(blob);
    baseCroppedBitmap = bmp;
    croppedImageBitmap = bmp; // start from base crop
    brandedBitmap = null;     // reset overlays on new crop
    updateCapacityUI();
    closeCropperModal();
    statusElement.textContent = 'Crop saved.';
  }, 'image/png');
}

// Cropper controls
openCropBtn.addEventListener('click', openCropper);
openCropBtnTop && openCropBtnTop.addEventListener('click', openCropper);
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
  if (audioFile) updateDropLabel(audioInput, audioFile);
  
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

function openPlayerModal(imageURL, audioURL, title, artist, mimeType, sizeBytes) {
  // Cleanup old URLs if changing
  if (modalImageURL && modalImageURL !== imageURL) URL.revokeObjectURL(modalImageURL);
  if (modalAudioURL && modalAudioURL !== audioURL && modalAudioURL) URL.revokeObjectURL(modalAudioURL);

  modalImageURL = imageURL;
  modalImage.src = imageURL || '';

  // Set Title and Artist Display
  playerModalTitle.innerHTML = `
    <div style="line-height:1.2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width: 90%;">${title}</div>
    <div style="font-size:12px; font-weight:400; opacity:0.7; margin-top:2px;">${artist}</div>
  `;

  if (audioURL) {
    setupAudioInModal(audioURL, mimeType, sizeBytes);
  } else {
    // Loading State
    modalAudioURL = null;
    modalAudio.removeAttribute('src');
    modalAudio.style.opacity = '0.5';
    modalPlayBtn.disabled = true;
    modalPauseBtn.disabled = true;
    modalMeta.innerHTML = '<span class="pulse">Extracting audio from image...</span>';
    modalDownloadLink.style.display = 'none';
  }

  playerModal.classList.add('open');
  playerModal.setAttribute('aria-hidden', 'false');
}

function updatePlayerModalAudio(audioURL, mimeType, sizeBytes) {
  setupAudioInModal(audioURL, mimeType, sizeBytes);
}

function setupAudioInModal(audioURL, mimeType, sizeBytes) {
  modalAudioURL = audioURL;
  modalAudio.src = audioURL;
  modalAudio.style.opacity = '1';
  modalPlayBtn.disabled = false;
  modalPauseBtn.disabled = false;
  modalAudio.loop = !!modalLoopChk.checked;

  modalDownloadLink.href = audioURL || '#';
  // modalDownloadLink.download = 'decoded-audio'; // Managed by UI wiring elsewhere if needed

  modalMeta.textContent = `Type: ${mimeType || 'MP3'} • Size: ${prettyBytes(sizeBytes || 0)}`;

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

// Overlay modal
function openOverlays() {
  const img = getActiveBitmapForOverlay();
  if (!img) {
    statusElement.textContent = 'Please select or crop an image first.';
    return;
  }
  renderOverlayPreview();
  overlayModal.classList.add('open');
  overlayModal.setAttribute('aria-hidden', 'false');
}
function closeOverlays() {
  overlayModal.classList.remove('open');
  overlayModal.setAttribute('aria-hidden', 'true');
}
openOverlayBtn.addEventListener('click', openOverlays);
openOverlayBtnTop && openOverlayBtnTop.addEventListener('click', openOverlays);
overlayCloseBtn.addEventListener('click', closeOverlays);
overlayModal.addEventListener('click', (e) => { if (e.target === overlayModal) closeOverlays(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlayModal.classList.contains('open')) closeOverlays(); });

// Helper: get active base image (prefer branded if exists for preview, but base for editing depends)
function getActiveBitmapForOverlay() {
  // For editing overlays, start from the latest base (if we have branded, still use branded as base so overlays stack)
  // But to allow "Reset Overlays", keep baseCroppedBitmap separate.
  return brandedBitmap || croppedImageBitmap || baseCroppedBitmap || null;
}

// Ensure previews are square on load if not already
function ensureSquarePreviewFrame() {
  // If preview shows non-square src, it's okay; CSS forces square frame with contain
}

// Dynamic Google Font loader
const loadedFonts = new Set();
function loadGoogleFont(family) {
  if (!family || loadedFonts.has(family)) return;
  const link = document.createElement('link');
  const urlFamily = family.replace(/ /g, '+');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${urlFamily}:wght@400;700;900&display=swap`;
  document.head.appendChild(link);
  loadedFonts.add(family);
}

// Compute placement rect by corner + margin and target size
function placeByCorner(ctx, corner, elemW, elemH, marginPx) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  let x = marginPx, y = marginPx;
  if (corner.includes('right')) x = W - marginPx - elemW;
  if (corner.includes('bottom')) y = H - marginPx - elemH;
  return { x, y };
}

// Render QR to an offscreen canvas
async function makeQRCanvas(sidePx, url, opacity = 1) {
  const c = document.createElement('canvas');
  // Initialize dimensions
  c.width = sidePx; 
  c.height = sidePx;
  
  try {
    // Using import from esm.sh, supports promise return
    await QRCode.toCanvas(
      c,
      url || 'https://hideaudio.on.websim.com/',
      {
        errorCorrectionLevel: 'M',
        margin: 0,
        width: sidePx, // Force the QR to match the requested size exactly
        color: { dark: '#000000FF', light: '#FFFFFFFF' }
      }
    );
  } catch (err) {
    console.error("QR Generation failed", err);
    return c; // Return empty canvas on failure
  }

  if (opacity < 1) {
    const ctx = c.getContext('2d');
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = Math.round(d[i + 3] * opacity);
    }
    ctx.putImageData(imgData, 0, 0);
  }
  return c;
}

// Draw text block
function drawTextBlock(ctx, lines, opts) {
  const {
    fontFamily, fontWeight, fontSize, lineHeight, color, neon, position, margin
  } = opts;

  const fam = fontFamily ? `"${fontFamily}", Inter, system-ui, sans-serif` : 'Inter, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = color || '#ffffff';
  ctx.strokeStyle = color || '#ffffff';
  ctx.lineJoin = 'round';

  const lh = (lineHeight || 1.2);
  const sizes = [];
  ctx.font = `${fontWeight || 700} ${fontSize}px ${fam}`;
  let blockW = 0;
  let blockH = 0;
  for (const line of lines) {
    const m = ctx.measureText(line);
    blockW = Math.max(blockW, m.width);
    sizes.push(m.width);
  }
  blockH = Math.ceil(lines.length * fontSize * lh);

  let x = margin, y = margin;
  const W = ctx.canvas.width, H = ctx.canvas.height;

  if (position.includes('right')) x = W - margin - blockW;
  if (position.includes('bottom')) y = H - margin - blockH;
  if (position === 'center') {
    x = (W - blockW) / 2;
    y = (H - blockH) / 2;
  }

  // Neon glow
  if (neon) {
    ctx.shadowColor = color || '#ffffff';
    ctx.shadowBlur = Math.round(fontSize * 0.5);
    ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
  } else {
    ctx.shadowBlur = 0;
    ctx.lineWidth = 0;
  }

  let ty = y;
  for (const line of lines) {
    if (neon && ctx.lineWidth > 0) {
      ctx.strokeText(line, x, ty);
    }
    ctx.fillText(line, x, ty);
    ty += Math.round(fontSize * lh);
  }
}

// Render overlay preview (live)
async function renderOverlayPreview() {
  const img = getActiveBitmapForOverlay();
  if (!img) return;

  // Size preview canvas to a square that matches aspect but scaled to container
  const c = overlayPreviewCanvas;
  // Use devicePixelRatio for crisp preview
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssSize = c.getBoundingClientRect().width || 400;
  c.width = Math.round(cssSize * dpr);
  c.height = c.width; // square

  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Draw base image into square canvas, covering fully (since base is square already, just fit)
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, c.width, c.height);

  // QR overlay
  if (qrEnableChk.checked) {
    const url = (qrUrlInput.value || 'https://hideaudio.on.websim.com/').trim();
    const sizePct = Number(qrSizeRange.value) / 100; // percentage of min dimension
    const side = Math.max(24, Math.round(c.width * sizePct));
    const qrCanvas = await makeQRCanvas(side, url, Number(qrOpacityRange.value) / 100);
    const margin = Number(qrMarginRange.value) * dpr;
    const corner = qrCornerSel.value;
    const { x, y } = placeByCorner(ctx, corner, side, side, margin);
    ctx.drawImage(qrCanvas, x, y);
  }

  // Text overlay
  if (textEnableChk.checked) {
    const lines = textContentInput.value
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 4); // max 4 lines
    if (lines.length > 0) {
      const family = fontFamilySel.value || '';
      if (family) loadGoogleFont(family);
      const opts = {
        fontFamily: family,
        fontWeight: fontWeightSel.value || '700',
        fontSize: Math.round(Number(fontSizeRange.value) * dpr),
        lineHeight: Number(lineHeightRange.value) / 100,
        color: fontColorInput.value || '#ffffff',
        neon: neonGlowChk.checked,
        position: textPositionSel.value,
        margin: Number(textMarginRange.value) * dpr
      };
      drawTextBlock(ctx, lines, opts);
    }
  }
}

// Apply overlays and bake into working image (croppedImageBitmap)
async function applyOverlays() {
  const base = croppedImageBitmap || baseCroppedBitmap;
  if (!base) {
    statusElement.textContent = 'Please crop or select an image first.';
    return;
  }
  // Bake at full base resolution to preserve quality
  const c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(base, 0, 0);

  // QR
  if (qrEnableChk.checked) {
    const url = (qrUrlInput.value || 'https://hideaudio.on.websim.com/').trim();
    const side = Math.max(24, Math.round(Math.min(c.width, c.height) * (Number(qrSizeRange.value) / 100)));
    const qrCanvas = await makeQRCanvas(side, url, Number(qrOpacityRange.value) / 100);
    const margin = Number(qrMarginRange.value);
    const corner = qrCornerSel.value;
    const { x, y } = placeByCorner(ctx, corner, side, side, margin);
    ctx.drawImage(qrCanvas, x, y);
  }

  // Text
  if (textEnableChk.checked) {
    const lines = textContentInput.value
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (lines.length > 0) {
      const fam = fontFamilySel.value || '';
      if (fam) loadGoogleFont(fam);
      const opts = {
        fontFamily: fam,
        fontWeight: fontWeightSel.value || '700',
        fontSize: Math.round(Number(fontSizeRange.value)),
        lineHeight: Number(lineHeightRange.value) / 100,
        color: fontColorInput.value || '#ffffff',
        neon: neonGlowChk.checked,
        position: textPositionSel.value,
        margin: Number(textMarginRange.value)
      };
      drawTextBlock(ctx, lines, opts);
    }
  }

  // Update working bitmap and preview
  const blob = await new Promise(resolve => c.toBlob(resolve, 'image/png'));
  if (blob) {
    const bitmap = await createImageBitmap(blob);
    brandedBitmap = bitmap;
    croppedImageBitmap = bitmap; // treat as active working image
    const url = URL.createObjectURL(blob);
    previewElement.src = url;
    previewElement.style.display = 'block';
    imageInfo.textContent = `Overlays baked • Working size: ${bitmap.width}×${bitmap.height}`;
    updateCapacityUI();
    statusElement.textContent = 'Overlay applied. Your photo is complete.';
    closeOverlays();
  } else {
    statusElement.textContent = 'Failed to bake overlays.';
  }
}

// Reset overlays (clear branded result, keep base crop)
function resetOverlays() {
  brandedBitmap = null;
  statusElement.textContent = 'Overlays cleared. You are back to the base image.';
  renderOverlayPreview();
}

// Wire overlay controls
[
  qrEnableChk, qrCornerSel, qrUrlInput, qrSizeRange, qrMarginRange, qrOpacityRange,
  textEnableChk, textPositionSel, textContentInput, fontFamilySel, fontWeightSel,
  fontSizeRange, lineHeightRange, fontColorInput, neonGlowChk, textMarginRange
].forEach(el => {
  el && el.addEventListener('input', () => {
    if (el === fontFamilySel && fontFamilySel.value) loadGoogleFont(fontFamilySel.value);
    renderOverlayPreview();
  });
});

applyOverlaysBtn.addEventListener('click', applyOverlays);
resetOverlaysBtn.addEventListener('click', resetOverlays);

// Enhance previews to appear square in UI
ensureSquarePreviewFrame();

// Encode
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

    let imageBitmap;
    if (croppedImageBitmap) {
      imageBitmap = croppedImageBitmap; // may already include overlays (Complete My Photo)
    } else {
      // Auto square center-crop without upscaling, max 3000
      const tmpBitmap = await createImageBitmap(imageFile);
      const side = Math.min(tmpBitmap.width, tmpBitmap.height);
      const outSide = Math.min(3000, side); // no upscaling
      const sx = Math.floor((tmpBitmap.width - side) / 2);
      const sy = Math.floor((tmpBitmap.height - side) / 2);

      const canvas = document.createElement('canvas');
      canvas.width = outSide; canvas.height = outSide;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tmpBitmap, sx, sy, side, side, 0, 0, outSide, outSide);
      imageBitmap = await createImageBitmap(canvas);
      // Also reflect in preview/info if user hasn't cropped manually
      previewElement.src = canvas.toDataURL('image/png'); // preview only; not used for download
      previewElement.style.display = 'block';
      imageInfo.textContent = `Auto cropped (center) to ${outSide}×${outSide}. Use Crop Tool to reframe or add overlays.`;
      originalImageDims = { width: outSide, height: outSide };
      updateCapacityUI();
    }

    const audioArrayBuffer = await audioFile.arrayBuffer();

    const audioBytes = new Uint8Array(audioArrayBuffer);
    const header = buildHeader(audioBytes.length, audioFile.type, audioFile.name);
    const combined = new Uint8Array(header.length + audioBytes.length);
    combined.set(header, 0);
    combined.set(audioBytes, header.length);

    const origPixels = imageBitmap.width * imageBitmap.height;
    const bitsPerPixel = CHANNELS_USED * LSB_DEPTH;
    const bytesPerPixel = bitsPerPixel / 8;
    const pixelsNeeded = Math.ceil(combined.length / bytesPerPixel);
    const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));

    const canvas = document.createElement('canvas');
    const { w, h } = drawScaledImageToCover(canvas, imageBitmap, scale);

    const ctx = canvas.getContext('2d');
    const imageData = ctx.getImageData(0, 0, w, h);

    embedBitsLSB(imageData, combined, PRNG_SEED);
    ctx.putImageData(imageData, 0, 0);

    canvas.toBlob((blob) => {
      if (!blob) {
        statusElement.textContent = 'Failed to create stego image blob.';
        return;
      }
      currentStegoBlob = blob; // Save for publish
      
      const url = URL.createObjectURL(blob);
      stegoPreviewElement.src = url;
      stegoPreviewElement.style.display = 'block';

      downloadStegoBtn.style.display = 'inline-block';
      downloadStegoBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'stego_image.png';
        a.click();
        // setTimeout(() => URL.revokeObjectURL(url), 15000); // keep it alive for publishing
      };
      
      openPublishBtn.style.display = 'inline-block';
      
    }, 'image/png');

    statusElement.textContent = `Audio encoded into image successfully! Result size: ${w}×${h} • LSB depth ${LSB_DEPTH}/channel`;
    updateCapacityUI();
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error encoding audio: ' + error.message;
  }
}

// Logic to decode audio from a Blob (used by both File Input and Gallery)
async function decodeStegoBlob(blob) {
  const image = await createImageBitmap(blob);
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
    // Legacy fallback
    const data = imageData.data;
    const audioLength = (data[0] << 16) | (data[1] << 8) | data[2];
    const totalAvailable = Math.floor(data.length / 4) * 3;
    if (audioLength <= 0 || audioLength > totalAvailable) {
      throw new Error('No valid embedded audio found.');
    }
    audioData = new Uint8Array(audioLength);
    for (let i = 0; i < audioLength; i++) {
      const offset = (i + 1) * 4;
      audioData[i] = data[offset + (i % 3)];
    }
    mimeType = 'audio/mp3';
    filename = 'decoded-audio.mp3';
  }

  const audioBlob = new Blob([audioData], { type: mimeType });
  const audioUrl = URL.createObjectURL(audioBlob);
  
  return { audioUrl, filename, mimeType, size: audioData.byteLength };
}

// Decode button handler (File Input)
async function decodeAudio() {
  const stegoFile = stegoInput.files[0];
  if (!stegoFile) {
    statusElement.textContent = 'Please select a stego image file.';
    return;
  }
  try {
    statusElement.textContent = 'Decoding...';
    
    const { audioUrl, filename, mimeType, size } = await decodeStegoBlob(stegoFile);

    const audioPlayer = document.getElementById('audioPlayer');
    audioPlayer.src = audioUrl;
    audioPlayer.style.display = 'none';

    // Audio download disabled per request
    // downloadDecodedAnchor.href = audioUrl;
    // downloadDecodedAnchor.download = filename;
    // downloadDecodedBtn.style.display = 'inline-block';

    const imageURL = URL.createObjectURL(stegoFile);
    // For manual uploads, we use filename as title and 'Imported File' as artist context
    openPlayerModal(imageURL, audioUrl, filename, 'Imported File', mimeType, size);

    statusElement.textContent = 'Audio decoded successfully! A popup player has been opened.';
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error decoding audio: ' + error.message;
  }
}

// Publish Modal Handlers
function openPublish() {
  if (!currentStegoBlob) return;
  publishTitle.value = '';
  publishArtist.value = '';
  publishModal.classList.add('open');
  publishModal.setAttribute('aria-hidden', 'false');
}
function closePublish() {
  publishModal.classList.remove('open');
  publishModal.setAttribute('aria-hidden', 'true');
}
openPublishBtn.addEventListener('click', openPublish);
publishCloseBtn.addEventListener('click', closePublish);
confirmPublishBtn.addEventListener('click', async () => {
  if (!currentStegoBlob) return;
  confirmPublishBtn.disabled = true;
  confirmPublishBtn.textContent = 'Uploading...';
  try {
    await gallery.uploadPost(currentStegoBlob, publishTitle.value, publishArtist.value);
    statusElement.textContent = 'Song published to Community Gallery!';
    closePublish();
    // Switch to gallery tab
    document.getElementById('tab-gallery').click();
  } catch (e) {
    console.error(e);
    statusElement.textContent = 'Upload failed: ' + e.message;
  } finally {
    confirmPublishBtn.disabled = false;
    confirmPublishBtn.textContent = 'Publish Now';
  }
});

// Wire inputs and buttons
imageInput.addEventListener('change', previewImage);
audioInput.addEventListener('change', updateCapacityUI);
stegoInput.addEventListener('change', previewStego);
encodeBtn.addEventListener('click', encodeAudio);
decodeBtn.addEventListener('click', decodeAudio);