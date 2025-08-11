import { prettyBytes, getImageDimsFromFile } from './utils.js';
import { capacityBytesForDims, LSB_DEPTH, CHANNELS_USED } from './stego-core.js';

export function initUI() {
  // no-op placeholder for future UI wiring if needed
}

export function previewImage() {
  const file = document.getElementById('imageInput').files[0];
  const previewElement = document.getElementById('preview');
  const imageInfo = document.getElementById('imageInfo');
  if (file) {
    const url = URL.createObjectURL(file);
    previewElement.src = url;
    previewElement.style.display = 'block';
    getImageDimsFromFile(file).then(({width, height}) => {
      imageInfo.textContent = `Original size: ${width}×${height}`;
      updateCapacityUI();
    }).catch(() => { imageInfo.textContent = ''; });
  }
}

export function previewStego() {
  const file = document.getElementById('stegoInput').files[0];
  const stegoPreviewElement = document.getElementById('stegoPreview');
  if (file) {
    const url = URL.createObjectURL(file);
    stegoPreviewElement.src = url;
    stegoPreviewElement.style.display = 'block';
  }
}

export function updateCapacityUI() {
  const imageFile = document.getElementById('imageInput').files[0];
  const audioFile = document.getElementById('audioInput').files[0];
  const capacityWrap = document.getElementById('capacityWrap');
  const capacityBar = document.getElementById('capacityBar');
  const capacityText = document.getElementById('capacityText');
  const scaleText = document.getElementById('scaleText');
  const audioInfo = document.getElementById('audioInfo');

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