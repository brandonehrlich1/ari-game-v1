import { publishableKey } from './cloud-key.js';

const ENDPOINT = 'https://aqvqtomrkedtmhrbvkwc.supabase.co/rest/v1/rpc/ari_device';
const TOKEN_KEY = 'arimon-device-token-v1';

let pendingCode = null;
// Capture and erase the secret before any network request or UI interaction.
try {
  const hash = new URLSearchParams(location.hash.slice(1));
  pendingCode = hash.get('join');
  if (pendingCode !== null) {
    hash.delete('join');
    const rest = hash.toString();
    history.replaceState(history.state, '', location.pathname + location.search + (rest ? `#${rest}` : ''));
  }
} catch (_) { pendingCode = null; }

function storedToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; }
}
function setToken(token) { localStorage.setItem(TOKEN_KEY, token); }
function randomHex(size) {
  const bytes = new Uint8Array(size); crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function call(token, action, payload = {}) {
  if (!token) throw new Error('Pair this device first.');
  const response = await fetch(ENDPOINT, {
    method: 'POST', headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000), cache:'no-store', referrerPolicy:'no-referrer',
    body: JSON.stringify({ token, action, payload })
  });
  let result;
  try { result = await response.json(); } catch (_) { throw new Error('The device service returned an invalid response.'); }
  if (!response.ok || result?.error) throw new Error('The device service could not complete that request.');
  return result;
}
export function hasDevice() { return Boolean(storedToken()); }
export function rpc(action, payload = {}) { return call(storedToken(), action, payload); }

export async function openDevices() {
  const previous = document.querySelector('.device-overlay');
  if (previous) previous.dispatchEvent(new Event('device-close'));
  if (!document.querySelector('link[data-device-style]')) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('./device.css', import.meta.url).href; link.dataset.deviceStyle = ''; document.head.append(link);
  }
  const overlay = document.createElement('div'); overlay.className = 'device-overlay';
  overlay.innerHTML = `<section class="device-dialog" role="dialog" aria-modal="true" aria-labelledby="device-title">
    <header><div><h2 id="device-title">Your devices</h2><p>One Ari profile, shared only with devices you pair.</p></div><button type="button" class="device-close" aria-label="Close">×</button></header>
    <p class="device-status" role="status"></p>
    <div class="device-pair"><h3>Pair this device</h3><label>Invitation code <input class="device-code" autocomplete="off" spellcheck="false" placeholder="32-character code"></label><label>Device name <input class="device-label" maxlength="80" placeholder="For example, Ari’s iPad"></label><button class="device-join" type="button">Pair device</button></div>
    <div class="device-current"><p class="device-paired"></p><button class="device-forget secondary" type="button">Forget this device</button></div>
    <div class="device-parent"><h3>Parent controls</h3><p>Select your parent key file to manage invitations and devices. It is kept only while these controls are open.</p><label class="device-file">Select parent key file<input type="file" accept="application/json,.json"></label><div class="device-controls" hidden><button class="device-invite" type="button">Create invitation</button><div class="device-invitation" hidden><p>Share this code or link privately. It replaces the previous invitation. It expires in 10 minutes and can be used once.</p><label>Code <input class="device-invite-code" readonly></label><button class="device-copy-code secondary" type="button">Copy code</button><label>Link <input class="device-invite-link" readonly></label><button class="device-copy-link secondary" type="button">Copy link</button></div><h3>Paired devices</h3><div class="device-list"></div><button class="device-refresh secondary" type="button">Refresh list</button></div></div>
  </section>`;
  document.body.append(overlay);
  const $ = selector => overlay.querySelector(selector), status = $('.device-status');
  let closed = false, parentToken = null;
  const close = () => { if (closed) return; closed = true; parentToken = null; document.removeEventListener('keydown', escape); overlay.remove(); };
  const escape = event => { if (event.key === 'Escape') close(); };
  document.addEventListener('keydown', escape); overlay.addEventListener('device-close', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); }); $('.device-close').addEventListener('click', close);
  if (pendingCode) { $('.device-code').value = pendingCode; pendingCode = null; }
  function render() {
    const paired = hasDevice(); $('.device-pair').hidden = paired; $('.device-current').hidden = !paired;
    $('.device-paired').textContent = storedToken() ? 'This device is paired.' : 'Parent access is active for this page.';
    $('.device-controls').hidden = !parentToken;
  }
  async function list() {
    const result = await call(parentToken, 'devices');
    if (!result || !Array.isArray(result.devices)) throw new Error('Unexpected device list.');
    const container = $('.device-list'); container.replaceChildren();
    if (!result.devices.length) { container.textContent = 'No paired devices yet.'; return; }
    for (const device of result.devices) {
      const row = document.createElement('div'); row.className = 'device-row';
      const details = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = device.label || 'Unnamed device'; details.append(title);
      if (device.created) { const date = document.createElement('small'); date.textContent = `Added ${new Date(device.created).toLocaleDateString()}`; details.append(date); }
      const revoke = document.createElement('button'); revoke.type = 'button'; revoke.className = 'secondary'; revoke.textContent = 'Revoke';
      revoke.addEventListener('click', async () => {
        if (!confirm(`Revoke access for ${device.label || 'this device'}?`)) return;
        revoke.disabled = true;
        try { const result = await call(parentToken, 'revoke', { id: device.id }); if (!result?.ok) throw new Error('Unable to revoke device.'); status.textContent = 'Device access revoked.'; await list(); }
        catch (err) { status.textContent = err.message; revoke.disabled = false; }
      });
      row.append(details, revoke); container.append(row);
    }
  }
  $('.device-file input').addEventListener('change', async event => {
    const input = event.target, file = input.files?.[0]; if (!file) return;
    try {
      const value = JSON.parse(await file.text());
      if (typeof value.ariParentKey !== 'string' || !/^[a-f0-9]{32,}$/i.test(value.ariParentKey)) throw new Error('This is not a valid parent key file.');
      const result = await call(value.ariParentKey, 'devices');
      if (!result || !Array.isArray(result.devices)) throw new Error('This parent key could not be verified.');
      if (closed) return;
      const stored = storedToken();
      const authorized = stored && await call(stored,'sync',{revision:0,catches:{}}).then(()=>true,()=>false);
      if (!authorized) {
        const token = randomHex(32);
        const label = $('.device-label').value.trim() || 'Parent device';
        const enrolled = await call(value.ariParentKey, 'enroll', { label, digest: await sha256(token) });
        if (!enrolled?.ok) throw new Error('Unable to enroll this device.');
        setToken(token);
      }
      if (closed) return;
      parentToken = value.ariParentKey; render(); await list();
      status.textContent = 'Parent controls unlocked until you close this window.';
      window.dispatchEvent(new Event('arimon-paired'));
    } catch (_) { status.textContent = 'Parent key could not be verified. Check the file and try again.'; }
    finally { input.value = ''; }
  });
  $('.device-join').addEventListener('click', async () => {
    const code = $('.device-code').value.trim(), label = $('.device-label').value.trim() || 'Ari device';
    if (!/^[a-f0-9]{32}$/i.test(code)) { status.textContent = 'Enter the 32-character invitation code.'; return; }
    const button = $('.device-join'); button.disabled = true;
    try {
      const token = randomHex(32), result = await call(token, 'join', { code, label });
      if (!result?.ok) throw new Error('Invitation was not accepted.');
      setToken(token); $('.device-code').value = ''; render(); status.textContent = 'This device is paired.';
      window.dispatchEvent(new Event('arimon-paired'));
    } catch (_) { status.textContent = 'Pairing failed. Check the code and try again.'; }
    finally { button.disabled = false; }
  });
  $('.device-forget').addEventListener('click', () => {
    if (!confirm('Disconnect sync? Local cards and catches will remain on this device.')) return;
    try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
    parentToken = null; $('.device-invitation').hidden = true; render(); status.textContent = 'Device access forgotten.';
    window.dispatchEvent(new Event('arimon-unpaired'));
  });
  $('.device-invite').addEventListener('click', async () => {
    const button = $('.device-invite'); button.disabled = true;
    try {
      const code = randomHex(16), digest = await sha256(code);
      const result = await call(parentToken, 'invite', { digest });
      if (!result?.ok) throw new Error('Invitation could not be created.');
      const url = new URL(location.href); url.hash = `join=${code}`;
      $('.device-invite-code').value = code; $('.device-invite-link').value = url.href;
      $('.device-invitation').hidden = false; status.textContent = 'Invitation created.';
    } catch (_) { status.textContent = 'Could not create an invitation. Try again.'; }
    finally { button.disabled = false; }
  });
  for (const kind of ['code', 'link']) $('.device-copy-' + kind).addEventListener('click', async () => {
    const field = $('.device-invite-' + kind);
    try { await navigator.clipboard.writeText(field.value); status.textContent = `Invitation ${kind} copied.`; }
    catch (_) { field.focus(); field.select(); status.textContent = `Select and copy the invitation ${kind}.`; }
  });
  $('.device-refresh').addEventListener('click', async () => { try { await list(); status.textContent = 'Device list updated.'; } catch (_) { status.textContent = 'Could not load devices.'; } });
  render(); if (parentToken) list().catch(() => { status.textContent = 'Could not load devices.'; });
  $('.device-close').focus();
}
export function hasInvitation() { return Boolean(pendingCode); }
