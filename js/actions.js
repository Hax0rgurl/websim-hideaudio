import { openPlayerModal } from '../app/modal.js';
import { prettyBytes } from '../app/utils.js';
import {
  LSB_DEPTH, CHANNELS_USED, PRNG_SEED,
  capacityBytesForDims, embedBitsLSB, extractBitsLSB,
  buildHeader, parseHeader, drawScaledImageToCover
} from '../app/stego-core.js';

export async function encodeAudio() {
  const statusElement = document.getElementById('status');
  const downloadStegoBtn = document.getElementById('downloadStegoBtn');
  const stegoPreviewElement = document.getElementById('stegoPreview');

  const imageFile = document.getElementById('imageInput').files[0];
  const audioFile = document.getElementById('audioInput').files[0];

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
    if (typeof window.updateCapacityUI === 'function') window.updateCapacityUI();
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error encoding audio: ' + error.message;
  }
}

export async function decodeAudio() {
  const statusElement = document.getElementById('status');
  const downloadDecodedBtn = document.getElementById('downloadDecodedBtn');
  const downloadDecodedAnchor = document.getElementById('downloadDecodedBtn')?.parentElement;

  const stegoFile = document.getElementById('stegoInput').files[0];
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

    const audioPlayer = document.getElementById('audioPlayer');
    audioPlayer.src = audioUrl;
    audioPlayer.style.display = 'none';

    if (downloadDecodedAnchor && downloadDecodedBtn) {
      downloadDecodedAnchor.href = audioUrl;
      downloadDecodedAnchor.download = filename;
      downloadDecodedBtn.style.display = 'inline-block';
    }

    const imageURL = URL.createObjectURL(stegoFile);
    openPlayerModal(imageURL, audioUrl, filename, mimeType, audioData.byteLength);

    statusElement.textContent = 'Audio decoded successfully! A popup player has been opened.';
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Error decoding audio: ' + error.message;
  }
}