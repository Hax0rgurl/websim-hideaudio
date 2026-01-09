import { openPlayerModal, updatePlayerModalAudio } from "player";
import { extractBitsLSB, parseHeader, PRNG_SEED, capacityBytesForDims } from "stego";

// Refs
const stegoInput = document.getElementById('stegoInput');
const decodeBtn = document.getElementById('decodeBtn');
const statusElement = document.getElementById('status');

export function initDecode() {
  stegoInput.addEventListener('change', () => {
    const file = stegoInput.files[0];
    if (file) {
      const label = stegoInput.closest('.drop-wrap')?.querySelector('.drop-main');
      if (label) label.textContent = file.name;
    }
  });

  decodeBtn.addEventListener('click', decodeAudioHandler);
}

// Logic to decode audio from a Blob (used by both File Input and Gallery)
export async function decodeStegoBlob(blob) {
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

async function decodeAudioHandler() {
  const stegoFile = stegoInput.files[0];
  if (!stegoFile) {
    statusElement.textContent = 'Please select a stego image file.';
    return;
  }
  try {
    statusElement.textContent = 'Decoding...';
    
    const { audioUrl, filename, mimeType, size } = await decodeStegoBlob(stegoFile);
    const imageURL = URL.createObjectURL(stegoFile);
    
    openPlayerModal(imageURL, audioUrl, filename, 'Imported File', mimeType, size);

    statusElement.textContent = 'Audio decoded successfully! A popup player has been opened.';
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error decoding audio: ' + error.message;
  }
}