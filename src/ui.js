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
const statusElement = document.getElementById('status');
const darkModeToggle = document.getElementById('darkModeToggle');

// Wizard Refs
const imageInput = document.getElementById('imageInput');
const audioInput = document.getElementById('audioInput');
const stegoInput = document.getElementById('stegoInput');

const wizSteps = [1, 2, 3, 4, 5].map(i => document.getElementById(`wiz-step-${i}`));
const wizDots = [1, 2, 3, 4, 5].map(i => document.getElementById(`dot${i}`));

const btnStep1Next = document.getElementById('btnStep1Next');
const btnStep2Next = document.getElementById('btnStep2Next');
const btnStep2Back = document.getElementById('btnStep2Back');
const btnStep3Next = document.getElementById('btnStep3Next');
const btnStep3Back = document.getElementById('btnStep3Back');
const btnStep4Next = document.getElementById('btnStep4Next');
const btnStep4Back = document.getElementById('btnStep4Back');
const btnRestart = document.getElementById('btnRestart');

// Crop Step Refs
const step2Preview = document.getElementById('step2Preview');
const cropAreaCard = document.getElementById('cropAreaCard');
const previewAreaCard = document.getElementById('previewAreaCard');
const cropImageTarget = document.getElementById('cropImageTarget');
const btnEnableCrop = document.getElementById('btnEnableCrop');
const cropConfirmBtn = document.getElementById('cropConfirmBtn');
const cropZoomInBtn = document.getElementById('cropZoomInBtn');
const cropZoomOutBtn = document.getElementById('cropZoomOutBtn');

// Overlay Step Refs
const overlayCanvas = document.getElementById('overlayCanvas');
const subtabQr = document.getElementById('subtab-qr');
const subtabText = document.getElementById('subtab-text');
const panelQr = document.getElementById('panel-qr');
const panelText = document.getElementById('panel-text');

// Audio Step Refs
const capacityWrap = document.getElementById('capacityWrap');
const capacityBar = document.getElementById('capacityBar');
const capacityText = document.getElementById('capacityText');
const scaleText = document.getElementById('scaleText');
const audioInfo = document.getElementById('audioInfo');

// Finish Step Refs
const finalStegoPreview = document.getElementById('finalStegoPreview');
const downloadStegoBtn = document.getElementById('downloadStegoBtn');
const openPublishBtn = document.getElementById('openPublishBtn');

// Overlay Inputs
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
const fontColorInput = document.getElementById('fontColorInput');
const fontSizeRange = document.getElementById('fontSizeRange');
const lineHeightRange = document.getElementById('lineHeightRange');
const textMarginRange = document.getElementById('textMarginRange');
const neonGlowChk = document.getElementById('neonGlowChk');

// Modal refs (Player)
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

// Publish modal refs
const publishModal = document.getElementById('publishModal');
const publishCloseBtn = document.getElementById('publishCloseBtn');
const publishTitle = document.getElementById('publishTitle');
const publishArtist = document.getElementById('publishArtist');
const confirmPublishBtn = document.getElementById('confirmPublishBtn');

// State for wizard
let currentStep = 1;
let currentImageFile = null;
let currentAudioFile = null;
let cropper = null;
let croppedImageBitmap = null; // The master base image (square)
let currentStegoBlob = null;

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

// Wizard Navigation
function goToStep(step) {
  wizSteps.forEach((el, idx) => {
    el.classList.toggle('active-step', idx + 1 === step);
  });
  wizDots.forEach((el, idx) => {
    el.classList.toggle('active', idx + 1 === step);
    if (idx + 1 < step) el.classList.add('completed');
  });
  currentStep = step;
  
  if (step === 3) { // Overlay step
    renderOverlayPreview();
  }
}

btnStep1Next.addEventListener('click', () => {
  // Auto-prepare step 2 (Auto center crop preview)
  prepareStep2();
  goToStep(2);
});

btnStep2Next.addEventListener('click', () => {
  // Ensure we have a valid bitmap for step 3
  if (!croppedImageBitmap) {
     statusElement.textContent = "Please confirm the image first.";
     return;
  }
  goToStep(3);
});

btnStep2Back.addEventListener('click', () => goToStep(1));
btnStep3Back.addEventListener('click', () => goToStep(2));
btnStep3Next.addEventListener('click', () => goToStep(4));
btnStep4Back.addEventListener('click', () => goToStep(3));
btnStep4Next.addEventListener('click', encodeAudio);
btnRestart.addEventListener('click', () => {
  imageInput.value = '';
  audioInput.value = '';
  updateDropLabel(imageInput, null);
  updateDropLabel(audioInput, null);
  currentImageFile = null;
  currentAudioFile = null;
  croppedImageBitmap = null;
  btnStep1Next.disabled = true;
  goToStep(1);
});

// Step 1: Upload
imageInput.addEventListener('change', () => {
  const file = imageInput.files[0];
  if (file) {
    currentImageFile = file;
    updateDropLabel(imageInput, file);
    btnStep1Next.disabled = false;
  }
});

// Step 2: Crop Logic
async function prepareStep2() {
  if (!currentImageFile) return;
  // Initially, just create a bitmap from file and display in preview
  // If user wants to crop, we load cropper.
  const bmp = await createImageBitmap(currentImageFile);
  
  // By default, do a center square crop into memory for the "Skip" case
  const side = Math.min(bmp.width, bmp.height);
  const outSide = Math.min(3000, side);
  
  // Render default center crop
  const c = document.createElement('canvas');
  c.width = outSide; c.height = outSide;
  const ctx = c.getContext('2d');
  const sx = (bmp.width - side) / 2;
  const sy = (bmp.height - side) / 2;
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, outSide, outSide);
  
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  croppedImageBitmap = await createImageBitmap(blob);
  
  step2Preview.src = URL.createObjectURL(blob);
  document.getElementById('imageInfo').textContent = `Current Size: ${outSide}x${outSide} (1:1)`;
  
  // Reset crop UI state
  cropAreaCard.style.display = 'none';
  previewAreaCard.style.display = 'block';
  btnEnableCrop.style.display = 'inline-block';
  btnStep2Next.style.display = 'inline-block';
  if (cropper) { cropper.destroy(); cropper = null; }
}

btnEnableCrop.addEventListener('click', () => {
  // Hide preview, show crop editor
  previewAreaCard.style.display = 'none';
  btnEnableCrop.style.display = 'none';
  btnStep2Next.style.display = 'none';
  cropAreaCard.style.display = 'block';
  
  const url = URL.createObjectURL(currentImageFile);
  cropImageTarget.src = url;
  
  if (cropper) cropper.destroy();
  cropper = new Cropper(cropImageTarget, {
    viewMode: 1,
    aspectRatio: 1,
    dragMode: 'move',
    autoCropArea: 1,
    responsive: true,
    background: false,
    movable: true,
    zoomable: true,
    scalable: false,
    rotatable: false,
    wheelZoomRatio: 0.1
  });
});

cropZoomInBtn.addEventListener('click', () => cropper && cropper.zoom(0.1));
cropZoomOutBtn.addEventListener('click', () => cropper && cropper.zoom(-0.1));

cropConfirmBtn.addEventListener('click', () => {
  if (!cropper) return;
  const canvas = cropper.getCroppedCanvas({
    maxWidth: 3000,
    maxHeight: 3000,
    fillColor: '#000',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high'
  });
  
  canvas.toBlob(async (blob) => {
    croppedImageBitmap = await createImageBitmap(blob);
    step2Preview.src = URL.createObjectURL(blob);
    document.getElementById('imageInfo').textContent = `Cropped Size: ${croppedImageBitmap.width}x${croppedImageBitmap.height}`;
    
    // Switch back to view mode
    cropAreaCard.style.display = 'none';
    previewAreaCard.style.display = 'block';
    btnEnableCrop.style.display = 'inline-block';
    btnStep2Next.style.display = 'inline-block';
    btnEnableCrop.textContent = "Edit Crop";
    cropper.destroy(); cropper = null;
  }, 'image/png');
});

// Step 3: Overlays - TABS
subtabQr.addEventListener('click', () => {
  subtabQr.setAttribute('aria-selected', 'true');
  subtabText.setAttribute('aria-selected', 'false');
  panelQr.style.display = 'block';
  panelText.style.display = 'none';
});
subtabText.addEventListener('click', () => {
  subtabQr.setAttribute('aria-selected', 'false');
  subtabText.setAttribute('aria-selected', 'true');
  panelQr.style.display = 'none';
  panelText.style.display = 'block';
});

// Capacity UI (Simplified for Wizard)
function updateCapacityUI() {
  if (!croppedImageBitmap || !currentAudioFile) return;
  
  const width = croppedImageBitmap.width;
  const height = croppedImageBitmap.height;
  const origPixels = width * height;
  const audioSize = currentAudioFile.size;
  
  // Estimate header size
  const headerBytes = 512; 
  const totalBytes = headerBytes + audioSize;
  
  const bitsPerPixel = CHANNELS_USED * LSB_DEPTH;
  const bytesPerPixel = bitsPerPixel / 8;
  const pixelsNeeded = Math.ceil(totalBytes / bytesPerPixel);
  
  const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));
  const newW = Math.ceil(width * scale);
  const newH = Math.ceil(height * scale);
  const capacityBytes = capacityBytesForDims(newW, newH);
  
  capacityWrap.style.display = 'block';
  capacityText.textContent = `Required Scale: ${scale.toFixed(2)}x`;
  scaleText.textContent = `Output Size: ${newW}x${newH}`;
  
  const usedPct = Math.min(100, (totalBytes / capacityBytes) * 100);
  capacityBar.style.width = usedPct.toFixed(1) + '%';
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

// Unified Overlay Renderer (used for both Preview and Bake)
async function renderOverlaysToContext(ctx, width, height) {
  // 1. Draw Base Image
  if (croppedImageBitmap) {
    ctx.drawImage(croppedImageBitmap, 0, 0, width, height);
  } else {
    ctx.fillStyle = "#333";
    ctx.fillRect(0,0,width,height);
  }

  // Helper: Scale factor relative to 1000px canonical width
  // If image is 2000px, s=2. If image is 500px, s=0.5.
  const s = width / 1000;

  // 2. QR Code
  if (qrEnableChk.checked) {
    const url = (qrUrlInput.value || 'https://hideaudio.on.websim.com/').trim();
    // Size is % of canvas width, range 5-40
    const pct = Number(qrSizeRange.value) / 100;
    const side = Math.round(width * pct);
    const opacity = Number(qrOpacityRange.value) / 100;
    
    // Generate QR
    const qrCanvas = document.createElement('canvas');
    qrCanvas.width = side; qrCanvas.height = side;
    try {
      await QRCode.toCanvas(qrCanvas, url, {
         width: side, margin: 0,
         color: { dark: '#000000', light: '#FFFFFF' }
      });
    } catch(e) {}
    
    // Opacity
    if (opacity < 1) {
      // Draw QR to temp canvas to apply opacity
    }
    
    // Position
    const margin = Number(qrMarginRange.value) * s; 
    let x = margin, y = margin;
    const corner = qrCornerSel.value;
    
    if (corner.includes('right')) x = width - margin - side;
    if (corner.includes('bottom')) y = height - margin - side;
    
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(qrCanvas, x, y);
    ctx.restore();
  }

  // 3. Text Overlay
  if (textEnableChk.checked) {
    const rawText = textContentInput.value;
    if (rawText.trim()) {
      const family = fontFamilySel.value || 'Inter';
      loadGoogleFont(family);
      
      const fontSizeRef = Number(fontSizeRange.value); // 10-100 reference pixels
      const actualFontSize = fontSizeRef * s;
      
      ctx.font = `700 ${actualFontSize}px "${family}", sans-serif`;
      ctx.fillStyle = fontColorInput.value;
      ctx.textBaseline = 'top';
      
      if (neonGlowChk.checked) {
        ctx.shadowColor = fontColorInput.value;
        ctx.shadowBlur = actualFontSize * 0.6;
      } else {
        ctx.shadowBlur = 0;
      }

      const lines = rawText.split('\n');
      const lh = (Number(lineHeightRange.value) / 100) * actualFontSize;
      
      // Measure block
      let maxWidth = 0;
      lines.forEach(line => {
        const m = ctx.measureText(line);
        if (m.width > maxWidth) maxWidth = m.width;
      });
      const totalHeight = lines.length * lh;
      
      // Position
      const margin = Number(textMarginRange.value) * s;
      const pos = textPositionSel.value;
      let x = margin, y = margin;
      
      if (pos.includes('right')) x = width - margin - maxWidth;
      else if (pos === 'center') x = (width - maxWidth) / 2;
      
      if (pos.includes('bottom')) y = height - margin - totalHeight;
      else if (pos === 'center') y = (height - totalHeight) / 2;
      
      // Draw lines
      lines.forEach((line, i) => {
        ctx.fillText(line, x, y + (i * lh));
      });
      
      ctx.shadowBlur = 0; // reset
    }
  }
}

// Render Preview Loop
async function renderOverlayPreview() {
  // Use CSS size of canvas
  const rect = overlayCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  overlayCanvas.width = rect.width * dpr;
  overlayCanvas.height = rect.height * dpr;
  
  const ctx = overlayCanvas.getContext('2d');
  ctx.scale(dpr, dpr); // scale logical drawing ops to match dpr
  // logical width for calc
  const w = rect.width;
  const h = rect.height;
  
  // Clear
  ctx.clearRect(0,0,w,h);
  
  await renderOverlaysToContext(ctx, w, h);
}

// Live Update Wiring
[
  qrEnableChk, qrCornerSel, qrUrlInput, qrSizeRange, qrMarginRange, qrOpacityRange,
  textEnableChk, textPositionSel, textContentInput, fontFamilySel, fontColorInput,
  fontSizeRange, lineHeightRange, textMarginRange, neonGlowChk
].forEach(el => el.addEventListener('input', renderOverlayPreview));

// Encode Step Logic (Modified to use wizard state)
audioInput.addEventListener('change', () => {
  const file = audioInput.files[0];
  if (file) {
    currentAudioFile = file;
    updateDropLabel(audioInput, file);
    // Calc capacity
    if (croppedImageBitmap) {
       // ... existing capacity logic ...
       // For brevity, enabling Next button
       btnStep4Next.disabled = false;
       updateCapacityUI(); // reuse existing logic if possible or adapt
    }
  }
});

async function encodeAudio() {
  if (!croppedImageBitmap || !currentAudioFile) return;
  
  goToStep(5); // Show finish immediately (loading state implicit)
  
  // 1. Bake Overlays at Full Resolution
  const dim = croppedImageBitmap.width; // it's square
  const bakeCanvas = document.createElement('canvas');
  bakeCanvas.width = dim;
  bakeCanvas.height = dim;
  const ctx = bakeCanvas.getContext('2d');
  
  await renderOverlaysToContext(ctx, dim, dim);
  
  // 2. Get Baked Bitmap
  const bakedBlob = await new Promise(r => bakeCanvas.toBlob(r, 'image/png'));
  const bakedBitmap = await createImageBitmap(bakedBlob);
  
  // 3. Prepare Audio Data
  const audioBuf = await currentAudioFile.arrayBuffer();
  const audioBytes = new Uint8Array(audioBuf);
  const header = buildHeader(audioBytes.length, currentAudioFile.type, currentAudioFile.name);
  const combined = new Uint8Array(header.length + audioBytes.length);
  combined.set(header, 0); combined.set(audioBytes, header.length);
  
  // 4. Encode
  const pixelsNeeded = Math.ceil(combined.length / (CHANNELS_USED * LSB_DEPTH / 8));
  const origPixels = dim * dim;
  // Scale logic
  const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));
  
  const finalCanvas = document.createElement('canvas');
  const { w, h } = drawScaledImageToCover(finalCanvas, bakedBitmap, scale);
  const fCtx = finalCanvas.getContext('2d');
  const imgData = fCtx.getImageData(0,0,w,h);
  
  embedBitsLSB(imgData, combined, PRNG_SEED);
  fCtx.putImageData(imgData, 0,0);
  
  // 5. Result
  finalCanvas.toBlob(blob => {
    currentStegoBlob = blob;
    const url = URL.createObjectURL(blob);
    finalStegoPreview.src = url;
    
    downloadStegoBtn.onclick = () => {
       const a = document.createElement('a');
       a.href = url;
       a.download = 'stego_song.png';
       a.click();
    };
  }, 'image/png');
}

// Enhance previews to appear square in UI
ensureSquarePreviewFrame();

// (encodeAudio replaced above)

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