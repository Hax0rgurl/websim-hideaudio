import { state } from "state";
import { renderOverlaysToContext } from "overlays";
import { goToStep } from "wizard";
import { buildHeader, embedBitsLSB, PRNG_SEED, CHANNELS_USED, LSB_DEPTH, capacityBytesForDims } from "stego";
import { drawScaledImageToCover } from "utils";
import { Gallery } from "gallery";

// Refs
const audioInput = document.getElementById('audioInput');
const btnStep4Next = document.getElementById('btnStep4Next');
const capacityWrap = document.getElementById('capacityWrap');
const capacityBar = document.getElementById('capacityBar');
const capacityText = document.getElementById('capacityText');
const scaleText = document.getElementById('scaleText');
const finalStegoPreview = document.getElementById('finalStegoPreview');
const downloadStegoBtn = document.getElementById('downloadStegoBtn');
const openPublishBtn = document.getElementById('openPublishBtn');

// Publish Modal Refs
const publishModal = document.getElementById('publishModal');
const publishCloseBtn = document.getElementById('publishCloseBtn');
const publishTitle = document.getElementById('publishTitle');
const publishArtist = document.getElementById('publishArtist');
const confirmPublishBtn = document.getElementById('confirmPublishBtn');
const statusElement = document.getElementById('status');

function updateDropLabel(inputElement, file) {
  const label = inputElement.closest('.drop-wrap')?.querySelector('.drop-main');
  if (label && file) label.textContent = file.name;
}

export function initEncode(room, galleryInstance) {
  audioInput.addEventListener('change', () => {
    const file = audioInput.files[0];
    if (file) {
      state.currentAudioFile = file;
      updateDropLabel(audioInput, file);
      if (state.croppedImageBitmap) {
         btnStep4Next.disabled = false;
         updateCapacityUI();
      }
    }
  });

  document.getElementById('btnStep4Next').addEventListener('click', encodeAudio);
  
  initPublishModal(galleryInstance);
}

function updateCapacityUI() {
  if (!state.croppedImageBitmap || !state.currentAudioFile) return;
  
  const width = state.croppedImageBitmap.width;
  const height = state.croppedImageBitmap.height;
  const origPixels = width * height;
  const audioSize = state.currentAudioFile.size;
  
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

async function encodeAudio() {
  if (!state.croppedImageBitmap || !state.currentAudioFile) return;
  
  goToStep(5);
  
  // 1. Bake Overlays
  const dim = state.croppedImageBitmap.width;
  const bakeCanvas = document.createElement('canvas');
  bakeCanvas.width = dim;
  bakeCanvas.height = dim;
  const ctx = bakeCanvas.getContext('2d');
  
  await renderOverlaysToContext(ctx, dim, dim);
  
  const bakedBlob = await new Promise(r => bakeCanvas.toBlob(r, 'image/png'));
  const bakedBitmap = await createImageBitmap(bakedBlob);
  
  // 2. Prepare Audio
  const audioBuf = await state.currentAudioFile.arrayBuffer();
  const audioBytes = new Uint8Array(audioBuf);
  const header = buildHeader(audioBytes.length, state.currentAudioFile.type, state.currentAudioFile.name);
  const combined = new Uint8Array(header.length + audioBytes.length);
  combined.set(header, 0); combined.set(audioBytes, header.length);
  
  // 3. Encode
  const pixelsNeeded = Math.ceil(combined.length / (CHANNELS_USED * LSB_DEPTH / 8));
  const origPixels = dim * dim;
  const scale = Math.sqrt((origPixels + pixelsNeeded) / Math.max(origPixels, 1));
  
  const finalCanvas = document.createElement('canvas');
  const { w, h } = drawScaledImageToCover(finalCanvas, bakedBitmap, scale);
  const fCtx = finalCanvas.getContext('2d');
  const imgData = fCtx.getImageData(0,0,w,h);
  
  embedBitsLSB(imgData, combined, PRNG_SEED);
  fCtx.putImageData(imgData, 0,0);
  
  // 4. Result
  finalCanvas.toBlob(blob => {
    state.currentStegoBlob = blob;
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

function initPublishModal(gallery) {
  function openPublish() {
    if (!state.currentStegoBlob) return;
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
    if (!state.currentStegoBlob) return;
    confirmPublishBtn.disabled = true;
    confirmPublishBtn.textContent = 'Uploading...';
    try {
      await gallery.uploadPost(state.currentStegoBlob, publishTitle.value, publishArtist.value);
      statusElement.textContent = 'Song published to Community Gallery!';
      closePublish();
      document.getElementById('tab-gallery').click();
    } catch (e) {
      console.error(e);
      statusElement.textContent = 'Upload failed: ' + e.message;
    } finally {
      confirmPublishBtn.disabled = false;
      confirmPublishBtn.textContent = 'Publish Now';
    }
  });
}