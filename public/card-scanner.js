// All image processing happens in this browser. No camera frame is uploaded.
const SIDE = 16;
const RATIO = 2.5 / 3.5;
const MIN_SCORE = 0.72;

export function scannerDescriptor(bytes) {
  if (!bytes || bytes.length !== SIDE * SIDE * 3) return null;
  return Float32Array.from(bytes, Number);
}

export function scannerSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  // Normalize each color channel separately to reduce white-balance and exposure shifts.
  let score = 0, channels = 0;
  for (let channel = 0; channel < 3; channel++) {
    let ma = 0, mb = 0;
    for (let i = channel; i < a.length; i += 3) { ma += a[i]; mb += b[i]; }
    ma /= a.length / 3; mb /= b.length / 3;
    let dot = 0, aa = 0, bb = 0;
    for (let i = channel; i < a.length; i += 3) {
      const x = a[i] - ma, y = b[i] - mb;
      dot += x * y; aa += x * x; bb += y * y;
    }
    if (aa && bb) { score += dot / Math.sqrt(aa * bb); channels++; }
  }
  return channels ? Math.max(0, score / channels) : 0;
}

function queryDescriptors(canvas) {
  const descriptors = [];
  const transformed = document.createElement('canvas');
  transformed.width = canvas.width; transformed.height = canvas.height;
  const ctx = transformed.getContext('2d');
  // Search small framing and rotation errors while retaining the full-card descriptor format.
  for (const scale of [1, 0.96, 1.04]) for (const angle of [0, -3, 3]) {
    for (const [dx, dy] of [[0, 0], [-0.03, 0], [0.03, 0], [0, -0.03], [0, 0.03]]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, transformed.width, transformed.height);
      // Extend the edge rather than introduce black pixels at shifted boundaries.
      ctx.drawImage(canvas, 0, 0);
      ctx.translate(transformed.width * (0.5 + dx), transformed.height * (0.5 + dy));
      ctx.rotate(angle * Math.PI / 180); ctx.scale(scale, scale);
      ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      descriptors.push(descriptorFromCanvas(transformed));
    }
  }
  return descriptors;
}

export function decodeDescriptor(value) {
  try {
    if (Array.isArray(value) || ArrayBuffer.isView(value)) return scannerDescriptor(value);
    if (typeof value === 'string') {
      const raw = atob(value);
      return scannerDescriptor(Uint8Array.from(raw, c => c.charCodeAt(0)));
    }
  } catch (_) { /* Invalid descriptors are skipped. */ }
  return null;
}

export function descriptorFromCanvas(canvas) {
  const small = typeof document==='undefined' ? new OffscreenCanvas(SIDE,SIDE) : document.createElement('canvas');
  small.width = small.height = SIDE;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, SIDE, SIDE);
  const rgba = ctx.getImageData(0, 0, SIDE, SIDE).data;
  const rgb = new Uint8Array(SIDE * SIDE * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2]; }
  return scannerDescriptor(rgb);
}

function croppedCanvas(source, x, y, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 250; canvas.height = 350;
  canvas.getContext('2d').drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function centerCrop(source, width, height) {
  const w = Math.min(width, height * RATIO), h = w / RATIO;
  return croppedCanvas(source, (width - w) / 2, (height - h) / 2, w, h);
}

async function descriptorFromUrl(url, crop = false) {
  if (!url) return null;
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = url;
    await image.decode();
    return descriptorFromCanvas(crop ? centerCrop(image, image.naturalWidth, image.naturalHeight) : croppedCanvas(image, 0, 0, image.naturalWidth, image.naturalHeight));
  } catch (_) { return null; }
}

function safeText(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

export async function openCardScanner(cards, onFind) {
  if (!Array.isArray(cards) || typeof onFind !== 'function') throw new TypeError('Cards and a selection callback are required');
  const prior = document.querySelector('.card-scanner-overlay');
  if (prior) prior.dispatchEvent(new Event('scanner-close'));
  if (!document.querySelector('link[data-card-scanner]')) {
    const link = document.createElement('link'); link.rel = 'stylesheet';
    link.href = new URL('./card-scanner.css', import.meta.url).href;
    link.dataset.cardScanner = ''; document.head.append(link);
  }
  const overlay = document.createElement('div'); overlay.className = 'card-scanner-overlay';
  overlay.innerHTML = `<section class="card-scanner" role="dialog" aria-modal="true" aria-labelledby="card-scanner-title">
    <header><div><h2 id="card-scanner-title">Find a card</h2><p>Images stay on this device.</p></div><button class="cs-close" type="button" aria-label="Close scanner">×</button></header>
    <div class="cs-view"><video playsinline muted></video><div class="cs-guide" aria-hidden="true"></div><div class="cs-camera-message">Starting camera…</div></div>
    <div class="cs-actions"><button class="cs-capture" type="button" disabled>Scan card</button><label class="cs-file">Choose a photo<input type="file" accept="image/*"></label></div>
    <p class="cs-help">Place one card inside the guide, with its edges aligned. For a photo, center the card and fill the frame.</p>
    <p class="cs-status" role="status">Preparing your collection…</p><button class="cs-build" type="button" hidden>Load available catalog scans</button><div class="cs-results"></div>
  </section>`;
  document.body.append(overlay);
  const $ = s => overlay.querySelector(s), video = $('video'), status = $('.cs-status'), results = $('.cs-results');
  let stream = null, closed = false, references = [], cameraAttempt = null;
  const close = () => {
    if (closed) return; closed = true;
    if (stream) stream.getTracks().forEach(t => t.stop());
    document.removeEventListener('keydown', escape); overlay.remove();
  };
  const escape = event => { if (event.key === 'Escape') close(); };
  document.addEventListener('keydown', escape);
  overlay.addEventListener('scanner-close', close);
  $('.cs-close').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  $('.cs-close').focus();

  cameraAttempt = (async () => {
    try {
      const {approved}=await import('./approval.js?v=16');
      if(!await approved()){
        if(!closed)$('.cs-camera-message').textContent='Camera locked. Pair in Settings or choose a photo.';
        return;
      }
      if(closed)return;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
      const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (closed) { acquired.getTracks().forEach(t => t.stop()); return; }
      stream = acquired; video.srcObject = stream; await video.play();
      $('.cs-camera-message').hidden = true; $('.cs-capture').disabled = false;
    } catch (_) { if (!closed) $('.cs-camera-message').textContent = 'Camera unavailable. Choose a photo instead.'; }
  })();

  // Group identical catalog art before loading and scoring references. Each copy remains selectable.
  const groups = new Map();
  for (const card of cards) {
    const key = card.catalogId ? `catalog:${card.catalogId}` : card.scan ? `scan:${card.scan}` : `id:${card.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card);
  }
  const missing = [];
  const buildButton = $('.cs-build');
  let ready = (async () => {
    for (const group of groups.values()) {
      if (closed) return;
      const descriptors = [];
      const scan = group.map(c => decodeDescriptor(c.scanDescriptor)).find(Boolean);
      if (scan) descriptors.push(scan);
      // Only data/blob URLs are read automatically: these photos are already on this device.
      for (const card of group) {
        if (typeof card.originalPhoto === 'string' && /^(data:|blob:)/i.test(card.originalPhoto)) {
          const photo = await descriptorFromUrl(card.originalPhoto, true);
          if (photo) descriptors.push(photo);
        }
      }
      if (descriptors.length) references.push({ group, descriptors });
      if (!scan && group[0].scan) missing.push(group);
    }
    if (!closed) {
      buildButton.hidden = !missing.length;
      status.textContent = references.length ? `${references.length} local reference artworks ready. Scan or choose a photo.` : 'No local reference descriptors. You can load available catalog scans, or add descriptors to your private collection.';
    }
  })();
  buildButton.addEventListener('click', () => {
    buildButton.disabled = true;
    ready = (async () => {
      let next = 0, done = 0;
      await Promise.all(Array.from({ length: Math.min(4, missing.length) }, async () => {
        while (next < missing.length && !closed) {
          const group = missing[next++];
          const descriptor = await descriptorFromUrl(group[0].scan);
          if (descriptor) {
            const existing = references.find(ref => ref.group === group);
            if (existing) existing.descriptors.push(descriptor);
            else references.push({ group, descriptors: [descriptor] });
          }
          done++;
          if (!closed) status.textContent = `Loading catalog scans ${done}/${missing.length}…`;
        }
      }));
      if (!closed) {
        buildButton.hidden = true;
        status.textContent = references.length ? `${references.length} reference artworks ready. Scan or choose a photo.` : 'No readable catalog scans. Add descriptors to your private collection and try again.';
      }
    })();
  });
  async function find(canvas) {
    status.textContent = 'Comparing on this device…'; results.replaceChildren();
    await ready;
    if (closed) return;
    let descriptors;
    try { descriptors = queryDescriptors(canvas); }
    catch (_) { status.textContent = 'Could not read this image. Try another photo.'; return; }
    const ranked = references.map(ref => ({ ...ref, score: Math.max(...ref.descriptors.flatMap(reference => descriptors.map(query => scannerSimilarity(query, reference)))) })).sort((a, b) => b.score - a.score);
    if (!ranked.length || ranked[0].score < MIN_SCORE) { status.textContent = 'No strong match. Align the card, improve the light, and try again.'; return; }
    status.textContent = 'Possible matches. Check the artwork and choose your card.';
    for (const hit of ranked.filter(r => r.score >= MIN_SCORE).slice(0, 5)) {
      const item = document.createElement('div'); item.className = 'cs-result';
      const first = hit.group[0];
      if (first.scan) { const img = document.createElement('img'); img.src = first.scan; img.alt = ''; item.append(img); }
      const details = document.createElement('div');
      details.append(safeText('strong', first.name || 'Unknown card'));
      details.append(safeText('p', [first.setName, first.number].filter(Boolean).join(' · ') || 'Printing not identified'));
      if (hit.group.length > 1) details.append(safeText('p', `${hit.group.length} copies share this artwork`));
      for (const card of hit.group) {
        const button = safeText('button', hit.group.length > 1 ? `Choose ${card.id}` : 'Choose this card'); button.type = 'button';
        button.addEventListener('click', () => { close(); onFind(card); }); details.append(button);
      }
      item.append(details); results.append(item);
    }
  }
  $('.cs-capture').addEventListener('click', () => {
    if (!video.videoWidth || !video.videoHeight) return;
    const box = $('.cs-view').getBoundingClientRect(), guide = $('.cs-guide').getBoundingClientRect();
    const scale = Math.max(box.width / video.videoWidth, box.height / video.videoHeight);
    const offsetX = (box.width - video.videoWidth * scale) / 2, offsetY = (box.height - video.videoHeight * scale) / 2;
    const x = (guide.left - box.left - offsetX) / scale, y = (guide.top - box.top - offsetY) / scale;
    find(croppedCanvas(video, x, y, guide.width / scale, guide.height / scale));
  });
  $('.cs-file input').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    const url = URL.createObjectURL(file);
    try { const image = new Image(); image.src = url; await image.decode(); await find(centerCrop(image, image.naturalWidth, image.naturalHeight)); }
    catch (_) { if (!closed) status.textContent = 'Could not open this photo.'; }
    finally { URL.revokeObjectURL(url); event.target.value = ''; }
  });
  void cameraAttempt;
}
