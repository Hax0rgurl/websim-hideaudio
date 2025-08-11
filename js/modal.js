import { prettyBytes } from 'app/utils.js';

export function initModal() {
  const playerModal = document.getElementById('playerModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const modalAudio = document.getElementById('modalAudio');
  const modalLoopChk = document.getElementById('modalLoopChk');

  function close() {
    modalAudio.pause();
    playerModal.classList.remove('open');
    playerModal.setAttribute('aria-hidden', 'true');
  }

  modalCloseBtn.addEventListener('click', close);
  playerModal.addEventListener('click', (e) => { if (e.target === playerModal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && playerModal.classList.contains('open')) close(); });

  document.getElementById('modalPlayBtn').addEventListener('click', () => modalAudio.play());
  document.getElementById('modalPauseBtn').addEventListener('click', () => modalAudio.pause());
  modalLoopChk.addEventListener('change', () => { modalAudio.loop = modalLoopChk.checked; });
}

export function openPlayerModal(imageURL, audioURL, filename, mimeType, sizeBytes) {
  const statusElement = document.getElementById('status');

  const playerModal = document.getElementById('playerModal');
  const modalImage = document.getElementById('modalImage');
  const modalAudio = document.getElementById('modalAudio');
  const modalDownloadLink = document.getElementById('modalDownloadLink');
  const modalMeta = document.getElementById('modalMeta');

  modalImage.src = imageURL || '';
  modalAudio.src = audioURL || '';
  modalAudio.loop = !!document.getElementById('modalLoopChk').checked;

  modalDownloadLink.href = audioURL || '#';
  modalDownloadLink.download = filename || 'decoded-audio';

  modalMeta.textContent = `File: ${filename || 'decoded-audio'} • Type: ${mimeType || 'application/octet-stream'} • Size: ${prettyBytes(sizeBytes || 0)}`;

  playerModal.classList.add('open');
  playerModal.setAttribute('aria-hidden', 'false');

  modalAudio.play().catch(() => {
    statusElement.textContent = 'Decoded. Press Play in the popup to start audio.';
  });
}

