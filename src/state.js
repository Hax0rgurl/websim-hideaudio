// Shared application state
export const state = {
  currentImageFile: null,
  currentAudioFile: null,
  croppedImageBitmap: null, // The master base image (square)
  currentStegoBlob: null,
  cropper: null
};

// Simple event bus for state changes if needed, 
// currently we just mutate state directly as the app is simple enough.

export function resetState() {
  state.currentImageFile = null;
  state.currentAudioFile = null;
  state.croppedImageBitmap = null;
  state.currentStegoBlob = null;
  if (state.cropper) {
    state.cropper.destroy();
    state.cropper = null;
  }
}