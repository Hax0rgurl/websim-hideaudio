// General utilities split from index.html

export function prettyBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { bytes /= 1024; i++; } while (bytes >= 1024 && i < units.length - 1);
  return bytes.toFixed(2) + ' ' + units[i];
}

export function getImageDimsFromFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// 32-bit FNV-1a hash to derive a numeric seed from a string
export function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

export function gcd(a, b) {
  while (b !== 0) { const t = b; b = a % b; a = t; }
  return a;
}

export function makeCoprimeStride(n) {
  let s = Math.max(1, Math.floor(n * 0.61803398875)) | 1;
  while (gcd(s, n) !== 1) { s = (s + 2) % n || 1; if (s % 2 === 0) s++; }
  return s;
}

export function capacityBytesForDims(w, h, channelsUsed, lsbDepth) {
  const totalBits = w * h * channelsUsed * lsbDepth;
  return Math.floor(totalBits / 8);
}

export function slotToDataIndex(slot, channelsUsed, lsbDepth) {
  const bitplane = slot % lsbDepth;
  const t = Math.floor(slot / lsbDepth);
  const channel = t % channelsUsed; 
  const pixel = Math.floor(t / channelsUsed);
  const dataIndex = pixel * 4 + channel;
  return { dataIndex, bitplane };
}

export function drawScaledImageToCover(canvas, imageBitmap, scale) {
  const w = Math.ceil(imageBitmap.width * scale);
  const h = Math.ceil(imageBitmap.height * scale);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imageBitmap, 0, 0, imageBitmap.width, imageBitmap.height, 0, 0, w, h);
  return { w, h };
}