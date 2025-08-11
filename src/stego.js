// Steganography core moved from inline script
export const LSB_DEPTH = 1;
export const CHANNELS_USED = 3;
export const PRNG_SEED = 'astg-v1';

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

export function capacityBytesForDims(w, h) {
  const totalBits = w * h * CHANNELS_USED * LSB_DEPTH;
  return Math.floor(totalBits / 8);
}

function slotToDataIndex(slot) {
  const bitplane = slot % LSB_DEPTH;
  const t = Math.floor(slot / LSB_DEPTH);
  const channel = t % CHANNELS_USED; 
  const pixel = Math.floor(t / CHANNELS_USED);
  const dataIndex = pixel * 4 + channel;
  return { dataIndex, bitplane };
}

export function embedBitsLSB(imageData, bytes, seedStr) {
  const data = imageData.data;
  const pixels = Math.floor(data.length / 4);
  const totalSlots = pixels * CHANNELS_USED * LSB_DEPTH;
  const neededBits = bytes.length * 8;
  if (neededBits > totalSlots) throw new Error('Insufficient capacity to embed data.');

  const seed = fnv1a32(seedStr);
  let idx = seed % totalSlots;
  const stride = makeCoprimeStride(totalSlots);

  let bitIndex = 0;
  while (bitIndex < neededBits) {
    const { dataIndex, bitplane } = slotToDataIndex(idx);
    const byte = bytes[bitIndex >> 3];
    const bit = (byte >> (7 - (bitIndex & 7))) & 1;

    const mask = ~(1 << bitplane) & 0xFF;
    data[dataIndex] = (data[dataIndex] & mask) | (bit << bitplane);

    idx = (idx + stride) % totalSlots;
    bitIndex++;
  }
}

export function extractBitsLSB(imageData, outByteLen, seedStr) {
  const data = imageData.data;
  const pixels = Math.floor(data.length / 4);
  const totalSlots = pixels * CHANNELS_USED * LSB_DEPTH;
  const neededBits = outByteLen * 8;
  if (neededBits > totalSlots) throw new Error('Requested length exceeds image LSB capacity.');

  const out = new Uint8Array(outByteLen);

  const seed = fnv1a32(seedStr);
  let idx = seed % totalSlots;
  const stride = makeCoprimeStride(totalSlots);

  for (let bitIndex = 0; bitIndex < neededBits; bitIndex++) {
    const { dataIndex, bitplane } = slotToDataIndex(idx);
    const bit = (data[dataIndex] >> bitplane) & 1;
    const byteIndex = bitIndex >> 3;
    out[byteIndex] = (out[byteIndex] << 1) | bit;
    idx = (idx + stride) % totalSlots;
  }

  const rem = neededBits & 7;
  if (rem !== 0) {
    out[out.length - 1] <<= (8 - rem);
  }

  return out;
}

export function writeBytesIntoImageDataRGB(imageData, bytes) {
  const data = imageData.data;
  const totalRGBSlots = Math.floor(data.length / 4) * 3;
  if (bytes.length > totalRGBSlots) {
    throw new Error('Insufficient capacity to embed data.');
  }
  for (let i = 0; i < bytes.length; i++) {
    const pixelIndex = Math.floor(i / 3);
    const channelIndex = i % 3; 
    const di = pixelIndex * 4 + channelIndex;
    data[di] = bytes[i];
  }
}

export function readBytesFromImageDataRGB(imageData, length) {
  const data = imageData.data;
  const totalRGBSlots = Math.floor(data.length / 4) * 3;
  if (length > totalRGBSlots) {
    throw new Error('Requested length exceeds image RGB capacity.');
  }
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const pixelIndex = Math.floor(i / 3);
    const channelIndex = i % 3; 
    const di = pixelIndex * 4 + channelIndex;
    out[i] = data[di];
  }
  return out;
}

export function buildHeader(audioBytesLength, mime, filename) {
  const enc = new TextEncoder();
  const mimeB = enc.encode(mime || 'application/octet-stream');
  const nameB = enc.encode(filename || 'audio');
  const mimeLen = Math.min(255, mimeB.length);
  const nameLen = Math.min(255, nameB.length);
  const header = new Uint8Array(4 + 4 + 1 + mimeLen + 1 + nameLen);
  header[0] = 0x41; header[1] = 0x53; header[2] = 0x54; header[3] = 0x47; 
  header[4] = (audioBytesLength >>> 24) & 255;
  header[5] = (audioBytesLength >>> 16) & 255;
  header[6] = (audioBytesLength >>> 8) & 255;
  header[7] = audioBytesLength & 255;
  let o = 8;
  header[o++] = mimeLen;
  header.set(mimeB.slice(0, mimeLen), o); o += mimeLen;
  header[o++] = nameLen;
  header.set(nameB.slice(0, nameLen), o);
  return header;
}

export function parseHeader(bytes) {
  if (bytes.length < 10) return null;
  if (!(bytes[0] === 0x41 && bytes[1] === 0x53 && bytes[2] === 0x54 && bytes[3] === 0x47)) return null;
  const len = (bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
  let o = 8;
  const mimeLen = bytes[o++]; if (bytes.length < o + mimeLen + 1) return null;
  const mime = new TextDecoder().decode(bytes.slice(o, o + mimeLen)); o += mimeLen;
  const nameLen = bytes[o++]; if (bytes.length < o + nameLen) return null;
  const name = new TextDecoder().decode(bytes.slice(o, o + nameLen)); o += nameLen;
  return { byteLength: len, mime, name, headerTotal: o };
}