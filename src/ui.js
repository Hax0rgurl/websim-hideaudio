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

// Image previews
function previewImage() {
  const file = imageInput.files[0];
  if (file) {
    const url = URL.createObjectURL(file);
    previewElement.src = url;
    previewElement.style.display = 'block';
    getImageDimsFromFile(file).then(({width, height}) => {
      imageInfo.textContent = `Original size: ${width}×${height}`;
      updateCapacityUI();
    }).catch(() => {
      imageInfo.textContent = '';
    });
  }
}
function previewStego() {
  const file = stegoInput.files[0];
  if (file) {
    const url = URL.createObjectURL(file);
    stegoPreviewElement.src = url;
    stegoPreviewElement.style.display = 'block';
  }
}

// Capacity UI
function updateCapacityUI() {
  const imageFile = imageInput.files[0];
  const audioFile = audioInput.files[0];
  if (!imageFile) {
    capacityWrap.style.display = 'none';
    audioInfo.textContent = audioFile ? `Audio size: ${prettyBytes(audioFile.size)}` : '';
    return;
  }
  getImageDimsFromFile(imageFile).then(({width, height}) => {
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

    const scale = Math.sqrt((origPixels + pixelsNeeded) / origPixels);
    const newW = Math.ceil(width * scale);
    const newH = Math.ceil(height * scale);
    const capacityBytes = capacityBytesForDims(newW, newH);

    capacityWrap.style.display = 'block';
    capacityText.textContent = `Capacity after scale: ${prettyBytes(capacityBytes)} (LSB depth: ${LSB_DEPTH}/channel)`;
    scaleText.textContent = `Scale factor: ${scale.toFixed(3)}x`;

    if (audioFile) {
      audioInfo.textContent = `Audio: ${audioFile.name} (${mime}) • ${prettyBytes(audioFile.size)}`;
      const usedPct = Math.min(100, (totalBytes / capacityBytes) * 100);
      capacityBar.style.width = usedPct.toFixed(1) + '%';
    } else {
      audioInfo.textContent = '';
      capacityBar.style.width = '0%';
    }
  });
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

    const [imageBitmap, audioArrayBuffer] = await Promise.all([
      createImageBitmap(imageFile),
      audioFile.arrayBuffer()
    ]);

    const audioBytes = new Uint8Array(audioArrayBuffer);
    const header = buildHeader(audioBytes.length, audioFile.type, audioFile.name);
    const combined = new Uint8Array(header.length + audioBytes.length);
    combined.set(header, 0);
    combined.set(audioBytes, header.length);

    const origPixels = imageBitmap.width * imageBitmap.height;
    const bitsPerPixel = CHANNELS_USED * LSB_DEPTH;
    const bytesPerPixel = bitsPerPixel / 8;
    const pixelsNeeded = Math.ceil(combined.length / bytesPerPixel);
    const scale = Math.sqrt((origPixels + pixelsNeeded) / origPixels);

    const canvas = document.createElement('canvas');
    const { w, h } = drawScaledImageToCover(canvas, imageBitmap, scale);

    const ctx = canvas.getContext('2d');
    const imageData = ctx.getImageData(0, 0, w, h);

    embedBitsLSB(imageData, combined, PRNG_SEED);
    ctx.putImageData(imageData, 0, 0);

    // Use object URL preview (avoid base64 data URLs)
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
imageInput.addEventListener('change', previewImage);
audioInput.addEventListener('change', updateCapacityUI);
stegoInput.addEventListener('change', previewStego);
encodeBtn.addEventListener('click', encodeAudio);
decodeBtn.addEventListener('click', decodeAudio);