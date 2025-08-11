import { initTheme } from 'app/theme.js';
import { initTabs } from 'app/tabs.js';
import { initModal } from 'app/modal.js';
import { initUI, previewImage, previewStego, updateCapacityUI } from 'app/ui.js';
import { encodeAudio, decodeAudio } from 'app/actions.js';

// Initialize modules
initTheme();
initTabs();
initModal();
initUI();

// Expose required functions globally to preserve inline HTML handlers
window.previewImage = previewImage;
window.previewStego = previewStego;
window.updateCapacityUI = updateCapacityUI;
window.encodeAudio = encodeAudio;
window.decodeAudio = decodeAudio;