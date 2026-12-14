const settings = document.getElementById('settings');
const settingsOpen = document.getElementById('settings-open');

function openSettings() {
  if (!settings.open) settings.showModal();
}

settingsOpen.addEventListener('click', openSettings);
document.getElementById('hunt-settings').addEventListener('click', () => {
  document.getElementById('end-hunt').click();
  settingsOpen.focus({ preventScroll: true });
  openSettings();
});
document.getElementById('settings-close').addEventListener('click', () => settings.close());
settings.addEventListener('click', event => {
  if (event.target !== settings) return;
  const rect = settings.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) settings.close();
});
for (const id of ['devices', 'stuffies-open', 'admin-open']) {
  document.getElementById(id).addEventListener('click', () => settings.close(), { capture: true });
}

const syncStatus = document.getElementById('sync-status');
syncStatus.addEventListener('click', () => {
  // The existing sync action either updates its status in place or opens a tool.
  queueMicrotask(() => {
    if (document.querySelector('.device-overlay, #conflict[open]') && settings.open) settings.close();
  });
});
