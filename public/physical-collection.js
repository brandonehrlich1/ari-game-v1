import { surface } from './finish.js';
const groups = [
  { id: 'TL', label: 'Top Loaders', count: 26, cols: 3, size: 9, color: '#edbe75', kind: '9-card display' },
  { id: 'MH', label: 'Mini Hits', count: 23, cols: 1, size: 1, capacity: 25, color: '#ef9c9c', kind: 'Single-pocket pages' },
  { id: 'ZIP', label: 'Pokeball Black Zipper', count: 145, cols: 2, size: 4, color: '#a0c6fa', kind: '4-pocket pages' },
  { id: 'GR', label: 'Greninja Binder', count: 137, cols: 3, size: 9, color: '#bdb0fa', kind: '9-pocket pages' },
  { id: 'BOX', label: 'Bulk Box', count: 105, cols: 3, size: 9, color: '#9cd6b6', kind: '9-card display' },
  { id: 'MCD', label: 'McDonald’s loose', count: 2, cols: 3, size: 9, kind: 'Loose cards' },
  { id: 'CODE', label: 'Redemption codes', count: 22, cols: 3, size: 9, kind: 'Code-card count' },
  { id: 'EN', label: 'Energy', count: 18, cols: 3, size: 9, kind: '9-card display' },
  { id: 'TR', label: 'Trainers', count: 16, cols: 3, size: 9, kind: '9-card display' }
];
const aliases = { TOP: 'TL', MINI: 'MH', GRENINJA: 'GR', 'BOX-01': 'BOX', LOOSE: 'MCD', 'BOX-02': 'CODE', 'BOX-03': 'EN', 'BOX-04': 'TR' };
const allGroup = { id: 'all', label: 'All locations', cols: 3, size: 9, kind: 'Collection-wide browse' };
const bySpace = new Map(groups.map(group => [group.id, group]));
const legacyKey = 'arimon.physical.v1';
const legacySeed = groups.flatMap(({ id: space, count }) => Array.from({ length: count }, (_, i) => ({
  id: space + '-' + String(i + 1).padStart(3, '0'),
  space,
  name: space === 'MCD' ? ['Lucario', 'Hawlucha'][i] : '',
  number: space === 'MCD' ? ['006/015', '007/015'][i] : '',
  set: space === 'MCD' ? 'M26 EN' : '',
  status: space === 'MCD' ? 'identified' : 'pending',
  position: '', finish: '', rarity: ''
})));

const $ = id => document.getElementById(id);
function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function button(text, action, className = 'button') {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
const statusLabels = {
  historical_assignment_unverified: 'Historical assignment',
  provisional_grid_order_unverified: 'Provisional grid order',
  video_layout_candidate: 'Video placement candidate',
  category_only: 'Category only',
  cross_evidence_candidate: 'Cross-evidence candidate',
  pending_identity: 'Identity pending',
  photo_confirmed_name: 'Name confirmed from photo'
};
const icons = [
  '<rect x="6.5" y="3" width="11" height="16" rx="2"/><path d="M9 7h6M9 10h4"/>',
  '<rect x="8" y="3" width="10" height="15" rx="2"/><path d="M5 6v12a3 3 0 0 0 3 3h8m-5-12 2-2 2 2-2 2Z"/>',
  '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 12h16m-8-8v16"/><circle cx="12" cy="12" r="3" fill="#202632"/>',
  '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
  '<path d="M4 8h16v11H4zM3 5h18v3H3zm7 7h4"/>'
];
function icon(index) {
  const node = element('span', '', 'space-icon');
  node.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[index] + '</svg>';
  return node;
}
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const clean = value => String(value ?? '').trim();
const keyText = value => clean(value).toLowerCase();
const normalizeNumber = value => keyText(value).replace(/^0+(?=\d)/, '');
const statusText = record => statusLabels[record.status] || record.status || 'Pending verification';
const setName = record => clean(record.setName) || clean(record.set);
const cardNumber = record => clean(record.number) || clean(record.card_number);
const finish = record => clean(record.finish) || clean(record.variant);
const isPrice = record => typeof record.price === 'number' && Number.isFinite(record.price) && record.price >= 0 && clean(record.priceDate) && clean(record.priceSource);
const isCategory = record => record.status === 'category_only' || record.space === 'CODE';
const isIdentity = record => Boolean(clean(record.name)) && !isCategory(record);
const confidenceType = record => {
  if (isCategory(record)) return 'Category only';
  const confidence = keyText(record.confidence).replaceAll('_', ' ');
  if (/unresolved|pending|no match|unmatched|unidentified|unknown|unverified/.test(confidence)) return 'Unresolved';
  if (/provisional|probable|candidate|possible|approximate|low|medium|tentative/.test(confidence)) return 'Provisional';
  if (/confirm|exact|high|verified/.test(confidence)) return 'Confirmed';
  if (record.catalogId) return 'Provisional';
  return 'Unresolved';
};

function parseInventory(input) {
  const cards = Array.isArray(input) ? input : input?.cards;
  if (!Array.isArray(cards)) throw new Error('Choose a collection JSON file containing a cards array.');
  const ids = new Set();
  return cards.map((record, index) => {
    const space = Object.hasOwn(aliases, record?.space) ? aliases[record.space] : record?.space;
    if (!record || Array.isArray(record) || !bySpace.has(space) || typeof record.name !== 'string' || typeof record.id !== 'string' || !record.id.trim()) {
      throw new Error('Record ' + (index + 1) + ' has an invalid ID, name, or container.');
    }
    const id = record.id.trim();
    if (ids.has(id)) throw new Error('Physical ID ' + id + ' appears more than once in this file.');
    ids.add(id);
    if (space === 'CODE') {
      return {
        id, space, name: 'Redemption code', status: 'category_only',
        source: record.source, observation_id: record.observation_id
      };
    }
    return { ...record, id, space };
  });
}

function openVault() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('arimon-collector-vault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage is blocked by another tab.'));
  });
}
function stored(db, mode, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('snapshots', mode);
    const request = operation(tx.objectStore('snapshots'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error || new Error('Storage operation interrupted.'));
    tx.onerror = () => reject(tx.error);
  });
}
let db;
let records = legacySeed;
let previous = null;
let loaded = false;
let starter = true;
let page = 0;
let importRecords = null;
let defaultLayout = true;
let state = new Map();
let duplicates = new Map();

function readLegacy() {
  try {
    const raw = localStorage.getItem(legacyKey);
    return raw ? parseInventory(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function snapshot(cards = records, initial = starter) {
  return { schema_version: 'collector-vault-2', starter: initial, cards };
}
async function persist(cards, prior, initial = false) {
  if (!db) db = await openVault();
  await stored(db, 'readwrite', store => {
    if (prior) store.put(prior, 'previous');
    return store.put(snapshot(cards, initial), 'current');
  });
}
async function load() {
  const legacy = readLegacy();
  if (legacy) {
    records = legacy;
    starter = false;
  }
  try {
    db = await openVault();
    const [active, backup] = await Promise.all([
      stored(db, 'readonly', store => store.get('current')),
      stored(db, 'readonly', store => store.get('previous'))
    ]);
    if (active) {
      records = parseInventory(active);
      starter = Boolean(active.starter);
    } else if (legacy) {
      await persist(legacy, null);
    }
    previous = backup || null;
  } catch {
    $('status').textContent = 'Browser storage is unavailable. Export a backup of any changes you make.';
  }
  loaded = true;
  refresh();
}
async function update(cards, notice = 'Saved in this browser.') {
  try {
    await persist(cards, null, starter);
    records = cards;
    $('status').textContent = notice;
    refresh();
    return true;
  } catch {
    $('status').textContent = 'Browser storage could not save the changes. Your saved inventory is still available.';
    return false;
  }
}
function replaceCard(record, updates) {
  return records.map(item => item.id === record.id ? { ...item, ...updates } : item);
}

function safeImage(value) {
  if (typeof value !== 'string' || !value) return '';
  if (/^data:image\/(?:jpeg|png|webp|avif|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(value)) return value;
  return safeLink(value);
}
function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}
function originalImage(record) {
  if (record.space === 'CODE') return '';
  return safeImage(record.imageUrl) || safeImage(record.image_url) || safeImage(record.originalPhoto) || safeImage(record.photo);
}
function artwork(record) {
  if (record.space === 'CODE') return [];
  const scan = safeImage(record.scan);
  const original = originalImage(record);
  const catalog = safeImage(record.catalogImage);
  const imageKind = keyText(record.imageKind);
  const scanType = /photo|crop|physical/.test(imageKind) ? 'Physical photograph' : 'Catalog scan';
  return [
    scan && { src: scan, type: scanType },
    catalog && { src: catalog, type: 'Catalog scan' },
    original && { src: original, type: 'Physical photograph' }
  ].filter(Boolean);
}
function appendArtwork(target, art, name, label, lazy = true) {
  if (!art.length) return;
  const image = element('img');
  image.alt = name;
  image.loading = lazy ? 'lazy' : 'eager';
  image.referrerPolicy = 'no-referrer';
  let index = 0;
  const nextImage = () => {
    if (index >= art.length) {
      image.remove();
      if (label) label.textContent = 'Artwork unavailable';
      return;
    }
    const next = art[index++];
    if (label) label.textContent = next.type;
    image.src = next.src;
  };
  image.addEventListener('error', nextImage);
  target.append(image);
  nextImage();
}
function placeholder(record) {
  const node = element('span', '', 'placeholder');
  node.append(icon(0), element('strong', record.name || 'Identity pending'), element('small', cardNumber(record) || record.id));
  return node;
}
function duplicateKey(record) {
  if (!isIdentity(record)) return '';
  if (record.catalogId) return 'catalog:' + keyText(record.catalogId);
  const number = normalizeNumber(cardNumber(record));
  const set = keyText(setName(record));
  return set && number ? 'number:' + keyText(record.name) + ':' + set + ':' + number : 'name:' + keyText(record.name).replace(/\?$/, '').trim();
}
function refresh() {
  state = new Map(records.map(record => [record.id, { art: artwork(record), confidence: confidenceType(record), duplicate: duplicateKey(record) }]));
  duplicates = new Map();
  for (const record of records) {
    const key = state.get(record.id).duplicate;
    if (!key) continue;
    if (!duplicates.has(key)) duplicates.set(key, []);
    duplicates.get(key).push(record);
  }
  updateStats();
  renderSpaces();
  render();
}
function updateStats() {
  const artRecords = records.filter(record => state.get(record.id).art.length);
  const priced = records.filter(record => record.space !== 'CODE' && isPrice(record));
  const total = priced.reduce((sum, record) => sum + record.price, 0);
  const cards = records.filter(record => record.space !== 'CODE').length;
  $('total').textContent = records.length.toLocaleString();
  $('totalNote').textContent = cards + ' excluding codes';
  $('artwork').textContent = artRecords.length.toLocaleString();
  $('artworkNote').textContent = artRecords.filter(record => state.get(record.id).art[0].type === 'Catalog scan').length + ' catalog scans';
  $('value').textContent = priced.length ? usd.format(total) : '—';
  $('valueNote').textContent = priced.length + ' of ' + cards + ' priced in USD';
  $('starter').hidden = !starter;
  $('exportPrevious').hidden = !previous;
}

function fillSelect(select, addAll = false) {
  const append = (target, group) => {
    const opt = element('option', group.label);
    opt.value = group.id;
    target.append(opt);
  };
  if (addAll) append(select, allGroup);
  const extra = element('optgroup');
  extra.label = 'Other inventory';
  groups.forEach((group, index) => append(index < 5 ? select : extra, group));
  select.append(extra);
}
function renderSpaces() {
  const active = $('space').value;
  $('spaces').replaceChildren(...groups.slice(0, 5).map((group, index) => {
    const select = button('', () => selectSpace(group.id), 'space-button');
    select.style.setProperty('--group-color', group.color);
    select.setAttribute('aria-pressed', String(active === group.id));
    select.append(icon(index), element('span', group.label), element('span', records.filter(record => record.space === group.id).length, 'space-count'));
    return select;
  }));
}
function selectSpace(space) {
  $('space').value = space;
  page = 0;
  defaultLayout = true;
  renderSpaces();
  render();
}
function matches(record, query, filter) {
  if (query && !keyText([record.id, record.name, setName(record), cardNumber(record), finish(record), record.position, record.catalogId, record.rarity, record.artist].join(' ')).includes(query)) return false;
  const item = state.get(record.id);
  switch (filter) {
    case 'foil': return ['reverse','holo','confetti','border'].includes(surface(record).kind);
    case 'reverse': case 'normal': case 'confetti': case 'holo': return surface(record).kind === filter;
    case 'unknown': return !surface(record).kind && record.space !== 'CODE';
    case 'review': return item.confidence !== 'Confirmed' && item.confidence !== 'Category only';
    case 'duplicates': return (duplicates.get(item.duplicate)?.length ?? 0) > 1;
    case 'artwork': return Boolean(item.art.length);
    case 'no-artwork': return !item.art.length && record.space !== 'CODE';
    case 'priced': return isPrice(record);
    default: return true;
  }
}
function recordedPages(group, rows) {
  const structured = new Map();
  const assigned = new Set();
  for (const record of rows) {
    const face = Number(record.layout?.face);
    const pocket = Number(record.layout?.pocket);
    if (!Number.isInteger(face) || face < 1 || face > 250 || !Number.isInteger(pocket) || pocket < 1 || pocket > group.size) continue;
    if (!structured.has(face)) structured.set(face, Array(group.size).fill(null));
    const slots = structured.get(face);
    const current = slots[pocket - 1];
    if (current === null) {
      slots[pocket - 1] = record;
      assigned.add(record.id);
    } else {
      if (current) assigned.delete(current.id);
      slots[pocket - 1] = false;
    }
  }
  if (structured.size) {
    const faceCount = Math.max(...structured.keys());
    return {
      pages: Array.from({ length: faceCount }, (_, index) => ({
        label: 'Face ' + (index + 1),
        slots: structured.get(index + 1) || Array(group.size).fill(null)
      })),
      assigned
    };
  }
  const maps = new Map();
  const greninjaSpots = ['upper left', 'upper middle', 'upper right', 'middle left', 'center', 'middle right', 'lower left', 'lower middle', 'lower right'];
  const zipperSpots = ['tl', 'tr', 'bl', 'br'];
  for (const record of rows) {
    const position = keyText(record.position);
    const greninja = group.id === 'GR' && /^(first face|second spread right face), (.+)$/.exec(position);
    const zipper = group.id === 'ZIP' && /^(final spread left|final spread right) (tl|tr|bl|br)$/.exec(position);
    if (!greninja && !zipper) continue;
    const [, label, spot] = greninja || zipper;
    const index = (greninja ? greninjaSpots : zipperSpots).indexOf(spot);
    if (index < 0) continue;
    if (!maps.has(label)) maps.set(label, { label, slots: Array(group.size).fill(null) });
    const sheet = maps.get(label);
    if (sheet.slots[index]) {
      // Conflicting location claims belong in browse order until reviewed.
      sheet.slots[index] = false;
    } else if (sheet.slots[index] === null) {
      sheet.slots[index] = record;
    }
  }
  const order = ['first face', 'second spread right face', 'final spread left', 'final spread right'];
  const pages = order.filter(label => maps.has(label)).map(label => maps.get(label));
  for (const sheet of pages) for (const record of sheet.slots) if (record) assigned.add(record.id);
  return { pages, assigned };
}
function render() {
  const group = bySpace.get($('space').value) || allGroup;
  const query = keyText($('search').value);
  const filter = $('filter').value;
  const locationRecords = group.id === 'all' ? records : records.filter(record => record.space === group.id);
  const rows = locationRecords.filter(record => matches(record, query, filter));
  const canRecord = ['ZIP', 'GR'].includes(group.id);
  const recordedLayout = canRecord ? recordedPages(group, locationRecords) : null;
  if (defaultLayout) $('layout').value = recordedLayout?.pages.length ? 'recorded' : 'catalog';
  $('layout').disabled = !canRecord;
  const recorded = canRecord && $('layout').value === 'recorded';
  const pages = recorded ? recordedLayout.pages.map(sheet => ({
    ...sheet, slots: sheet.slots.map(record => record && matches(record, query, filter) ? record : null)
  })).filter(sheet => (!query && filter === 'all') || sheet.slots.some(Boolean)) : null;
  if (pages) {
    const unpositioned = rows.filter(record => !recordedLayout.assigned.has(record.id));
    for (let index = 0; index < unpositioned.length; index += group.size) {
      pages.push({ label: 'Unpositioned cards', slots: unpositioned.slice(index, index + group.size), unpositioned: true });
    }
  }
  const unfiltered = !query && filter === 'all';
  const capacity = !recorded && unfiltered && group.capacity ? Math.max(group.capacity, rows.length) : rows.length;
  const pageCount = Math.max(1, recorded ? pages.length : Math.ceil(capacity / group.size));
  page = Math.max(0, Math.min(page, pageCount - 1));
  const visible = recorded ? pages[page]?.slots || [] : rows.slice(page * group.size, (page + 1) * group.size);
  $('collectionTitle').textContent = group.label;
  const artCount = locationRecords.filter(record => state.get(record.id).art.length).length;
  const reviewCount = locationRecords.filter(record => matches(record, '', 'review')).length;
  $('collectionMeta').textContent = locationRecords.length + ' records · ' + artCount + ' with artwork · ' + reviewCount + ' to review';
  $('page').textContent = 'Page ' + (page + 1) + ' / ' + pageCount;
  $('prev').disabled = page === 0;
  $('next').disabled = page >= pageCount - 1;
  const pageLabel = pages?.[page]?.label;
  $('binderLabel').textContent = recorded
    ? pageLabel ? pageLabel[0].toUpperCase() + pageLabel.slice(1) + (pages[page].unpositioned ? ' · Inventory order' : ' · Recorded positions') : 'Recorded positions'
    : group.kind + ' · ' + (unfiltered ? 'Inventory order' : rows.length + ' matching');
  const grid = $('cards');
  grid.dataset.columns = group.cols;
  grid.style.setProperty('--cols', group.cols);
  if ((!visible.length && !capacity) || (recorded && !visible.length)) {
    grid.replaceChildren(element('p', recorded ? 'No exact pocket positions are recorded here.' : 'No records match these filters.', 'binder-empty'));
    return;
  }
  const slots = Array.from({ length: group.size }, (_, index) => visible[index]);
  grid.replaceChildren(...slots.map(record => record ? pocket(record) : element('div', recorded && !pages[page]?.unpositioned ? 'Unrecorded' : 'Empty pocket', 'pocket empty-pocket')));
}
function pocket(record) {
  const item = state.get(record.id);
  const node = element('article', '', 'pocket');
  const face = button('', () => inspect(record.id), 'cardface');
  face.setAttribute('aria-label', 'View ' + (record.name || 'identity pending') + ', ' + record.id);
  face.append(placeholder(record));
  appendArtwork(face, item.art, record.name || 'Card artwork');
  const caption = element('div', '', 'caption');
  const title = element('div', '', 'caption-title');
  const name = element('strong', record.name || 'Identity pending');
  name.title = record.name || 'Identity pending';
  title.append(name);
  if (isPrice(record)) title.append(element('span', usd.format(record.price), 'caption-price'));
  const meta = element('div', '', 'caption-meta');
  meta.append(element('span', cardNumber(record) || record.id), element('span', item.confidence, 'caption-state' + (item.confidence === 'Confirmed' ? ' confirmed' : '')));
  const copies = duplicates.get(item.duplicate)?.length ?? 0;
  if (copies > 1) meta.append(element('span', copies + (item.duplicate.startsWith('name:') ? ' named' : ' copies')));
  caption.append(title, meta);
  const f = surface(record);
  if (f.kind || f.catalog || record.finish) caption.append(element('span', f.label === 'Finish unknown' ? 'Options · ' + f.catalog : f.label, 'surface ' + f.kind));
  node.append(face, caption);
  return node;
}

function detailSection(title) {
  const section = element('details', '', 'detail-section');
  section.append(element('summary', title));
  return section;
}
function fact(table, label, value) {
  if (value === undefined || value === null || value === '') return;
  table.append(element('dt', label), element('dd', value));
}
function inspect(id) {
  const record = records.find(item => item.id === id);
  if (!record) return;
  const item = state.get(id);
  const detail = $('detail');
  detail.replaceChildren();
  const shell = element('div', '', 'detail-grid');
  const preview = element('div', '', 'detail-preview');
  const frame = element('div', '', 'preview-art');
  const artworkLabel = element('p', 'Artwork unavailable', 'image-label');
  frame.append(placeholder(record));
  appendArtwork(frame, item.art, record.name || 'Card artwork', artworkLabel, false);
  preview.append(frame, artworkLabel);

  const info = element('div', '', 'detail-copy');
  const title = element('h2', record.name || 'Identity pending');
  title.id = 'cardTitle';
  info.append(title, element('p', record.id + ' · ' + item.confidence, 'detail-subtitle'));
  const facts = element('dl', '', 'details-facts');
  fact(facts, 'Set', setName(record));
  fact(facts, 'Card number', cardNumber(record));
  fact(facts, 'Rarity', record.rarity);
  fact(facts, 'HP', record.hp);
  fact(facts, 'Illustrator', record.artist);
  const f = surface(record);
  if (record.space !== 'CODE') {
    fact(facts, 'Copy finish', f.label);
    if (f.catalog) fact(facts, 'Catalog options', f.catalog);
    if (record.variant) fact(facts, 'Original notes', record.variant);
  }
  fact(facts, 'Location', bySpace.get(record.space).label);
  const layoutPosition = record.layout?.face && record.layout?.pocket ? 'Face ' + record.layout.face + ', pocket ' + record.layout.pocket : '';
  fact(facts, 'Pocket or position', clean(record.position) || layoutPosition || 'Unrecorded');
  if (layoutPosition && record.position) fact(facts, 'Recorded binder pocket', layoutPosition);
  if (record.layout?.time !== undefined && record.layout.time !== '') fact(facts, 'Video time', record.layout.time + ' s');
  fact(facts, 'Identity evidence', statusText(record));
  fact(facts, 'Printing confidence', clean(record.confidence) || item.confidence);
  fact(facts, 'Catalog ID', record.catalogId);
  fact(facts, 'Catalog match', record.matchStatus);
  fact(facts, 'Market estimate', isPrice(record) ? usd.format(record.price) : clean(record.marketValue) || 'Unavailable');
  if (isPrice(record)) {
    fact(facts, 'Price as of', record.priceDate);
    fact(facts, 'Price source', record.priceSource);
  }
  info.append(facts);
  const catalogUrl = safeLink(record.catalogUrl);
  if (catalogUrl && record.space !== 'CODE') {
    const link = element('a', 'View catalog entry');
    link.href = catalogUrl;
    link.target = '_blank';
    link.rel = 'noreferrer';
    info.append(link);
  }
  shell.append(preview, info);
  detail.append(shell);

  if (record.space !== 'CODE') {
    const cardData = detailSection('Card data');
    const printedFacts = element('dl', '', 'details-facts');
    if (Array.isArray(record.types)) fact(printedFacts, 'Types', record.types.join(' · '));
    fact(printedFacts, 'Stage', record.stage);
    fact(printedFacts, 'Regulation mark', record.regulationMark);
    if (printedFacts.children.length) cardData.append(printedFacts);
    for (const [label, entries] of [['Abilities', record.abilities], ['Attacks', record.attacks]]) {
      if (!Array.isArray(entries) || !entries.length) continue;
      cardData.append(element('h3', label));
      const list = element('ul', '', 'card-moves');
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        const move = element('li');
        const cost = Array.isArray(entry.cost) ? entry.cost.join(' · ') : '';
        const damage = clean(entry.damage);
        move.append(element('strong', clean(entry.name) || label));
        if (damage || cost) move.append(element('span', [damage ? damage + ' damage' : '', cost].filter(Boolean).join(' · ')));
        if (entry.effect) move.append(element('p', entry.effect));
        list.append(move);
      }
      cardData.append(list);
    }
    if (cardData.children.length > 1) detail.append(cardData);

    const evidence = detailSection('Evidence and alternatives');
    if (record.source) evidence.append(element('p', 'Source: ' + record.source));
    if (record.observation_id) evidence.append(element('p', 'Observation: ' + record.observation_id));
    for (const note of [record.notes, record.note, record.evidenceNotes, record.evidence]) {
      if (typeof note === 'string' && note.trim()) evidence.append(element('p', note));
      if (Array.isArray(note)) {
        for (const line of note) if (typeof line === 'string' && line.trim()) evidence.append(element('p', line));
      }
    }
    if (Array.isArray(record.alternatives) && record.alternatives.length) {
      evidence.append(element('p', 'Other possible printings'));
      const list = element('ul');
      for (const individual of record.alternatives) list.append(element('li', individual));
      evidence.append(list);
    }
    if (Array.isArray(record.previousPlacements)) {
      for (const placement of record.previousPlacements) {
        evidence.append(element('p', 'Previous location: ' + (bySpace.get(placement.space)?.label || placement.space) + (placement.position ? ' · ' + placement.position : '')));
      }
    }
    if (evidence.children.length === 1) evidence.append(element('p', 'No additional evidence recorded.'));
    detail.append(evidence);

    const original = originalImage(record);
    if (original && original !== item.art[0]?.src) {
      const photo = detailSection('Original physical photograph');
      appendArtwork(photo, [{ src: original, type: 'Physical photograph' }], 'Photo of your physical card');
      detail.append(photo);
    }
    const otherCopies = (duplicates.get(item.duplicate) || []).filter(copy => copy.id !== id);
    if (otherCopies.length) {
      const copies = detailSection(item.duplicate.startsWith('name:') ? 'Other records with this name' : 'Other physical copies');
      const actions = element('div', '', 'candidate-list');
      for (const copy of otherCopies) actions.append(button(copy.id + ' · ' + bySpace.get(copy.space).label, () => inspect(copy.id)));
      copies.append(actions);
      detail.append(copies);
    }
    if (isIdentity(record)) {
      const lookup = detailSection('Find a catalog printing');
      lookup.append(button('Search TCGdex', click => lookupPrinting(record, lookup, click.currentTarget)));
      detail.append(lookup);
    }
  }
  detail.append(editCard(record));
  if (!$('inspect').open) $('inspect').showModal();
  else {
    $('inspect').scrollTop = 0;
    $('closeDetail').focus();
  }
}

function editCard(record) {
  const section = detailSection(record.space === 'CODE' ? 'Move record' : 'Edit or move card');
  const form = element('form');
  const fields = element('div', '', 'editor');
  const inputs = new Map();
  if (record.space !== 'CODE') {
    const specs = [
      ['name', 'Name', record.name], ['setName', 'Set', setName(record)], ['number', 'Collector number', cardNumber(record)],
      ['finish', 'Finish override (e.g. Reverse holo)', record.finish || ''], ['rarity', 'Rarity', record.rarity], ['position', 'Pocket or position', record.position],
      ['imageUrl', 'Photo URL', record.imageUrl], ['marketValue', 'Personal value note', record.marketValue]
    ];
    for (const [name, label, value] of specs) {
      const wrapper = element('label', label);
      const input = element('input');
      input.value = value || '';
      wrapper.append(input);
      fields.append(wrapper);
      inputs.set(name, input);
    }
  }
  const move = element('label', 'Storage location');
  const picker = element('select');
  fillSelect(picker);
  if (record.space === 'CODE') {
    for (const option of picker.options) option.disabled = option.value !== 'CODE';
  } else {
    [...picker.options].find(option => option.value === 'CODE').disabled = true;
  }
  picker.value = record.space;
  move.append(picker);
  fields.append(move);
  const saveButton = element('button', 'Save changes', 'button primary');
  saveButton.type = 'submit';
  const saveStatus = element('p', '', 'status');
  saveStatus.setAttribute('role', 'status');
  form.append(fields, saveButton, saveStatus);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const latest = records.find(item => item.id === record.id);
    if (!latest) return;
    if (inputs.get('imageUrl')?.value && !safeImage(inputs.get('imageUrl').value)) {
      saveStatus.textContent = 'Enter an HTTPS URL or a supported embedded image.';
      return;
    }
    saveButton.disabled = true;
    const edits = Object.fromEntries([...inputs].map(([name, input]) => [name, input.value.trim()]));
    const moved = picker.value !== latest.space;
    const identityChanged = (edits.name ?? latest.name) !== latest.name ||
      (edits.setName ?? setName(latest)) !== setName(latest) ||
      (edits.number ?? cardNumber(latest)) !== cardNumber(latest);
    if (identityChanged) {
      Object.assign(edits, {
        card_number: edits.number,
        set: edits.setName,
        status: 'pending review', confidence: 'Unresolved', catalogId: '', catalogUrl: '',
        catalogImage: '', scanDescriptor: '', artist: '', hp: '', price: null, priceDate: '', priceSource: '',
        types: [], attacks: [], abilities: [], stage: '', regulationMark: '',
        variants: {}, matchStatus: 'Identity edited locally', alternatives: []
      });
      if (itemUsesCatalogScan(latest)) edits.scan = '';
    }
    if (moved) {
      edits.space = picker.value;
      const priorPosition = clean(latest.position) || (latest.layout?.face && latest.layout?.pocket ? 'Face ' + latest.layout.face + ', pocket ' + latest.layout.pocket : '');
      edits.previousPlacements = [...(Array.isArray(latest.previousPlacements) ? latest.previousPlacements : []), { space: latest.space, position: priorPosition }];
      if (edits.position === latest.position) edits.position = '';
      edits.layout = null;
    }
    if (await update(replaceCard(latest, edits), moved ? 'Moved ' + record.id + ' to ' + bySpace.get(picker.value).label + '.' : undefined)) {
      $('inspect').close();
      if (moved) selectSpace(picker.value);
    } else {
      saveStatus.textContent = 'The changes could not be saved in this browser.';
      saveButton.disabled = false;
    }
  });
  section.append(form);
  return section;
}
function itemUsesCatalogScan(record) {
  return Boolean(safeImage(record.scan)) && artwork(record)[0]?.type === 'Catalog scan';
}

async function getCatalog(path) {
  const response = await fetch('https://api.tcgdex.net/v2/en/cards' + path, {
    signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer'
  });
  if (!response.ok) throw new Error('Catalog unavailable.');
  return response.json();
}
function catalogMatches(name) {
  return getCatalog('?name=' + encodeURIComponent(name)).then(rows => rows.filter(row => keyText(row.name) === keyText(name)));
}
function catalogDetails(id) {
  return getCatalog('/' + encodeURIComponent(id));
}
function catalogEdits(card, record) {
  return {
    scanDescriptor: card.id===record.catalogId ? record.scanDescriptor : '',
    catalogId: card.id, variants: card.variants || {},
    catalogUrl: 'https://www.tcgdex.net/database/' + encodeURIComponent(card.id),
    scan: card.image ? card.image + '/high.webp' : record.scan,
    imageKind: card.image ? 'catalog_scan' : record.imageKind,
    setName: card.set?.name || setName(record),
    number: card.localId || cardNumber(record),
    hp: card.hp || '',
    artist: card.illustrator || '',
    rarity: card.rarity || record.rarity,
    types: card.types || [],
    attacks: card.attacks || [],
    abilities: card.abilities || [],
    stage: card.stage || '',
    regulationMark: card.regulationMark || '',
    confidence: 'Confirmed',
    matchStatus: 'Catalog printing selected. Physical finish unverified.'
  };
}
async function lookupPrinting(record, section, launch) {
  section.querySelector('.candidate-list')?.remove();
  const panel = element('div', 'Searching TCGdex…', 'candidate-list');
  panel.setAttribute('role', 'status');
  section.append(panel);
  launch.disabled = true;
  try {
    const catalog = await catalogMatches(record.name);
    panel.textContent = catalog.length ? 'Compare with your physical card before selecting a printing.' : 'No exact name matches.';
    for (const candidate of catalog.slice(0, 100)) {
      const option = button(candidate.name + ' · ' + candidate.id, async () => {
        option.disabled = true;
        try {
          const selected = await catalogDetails(candidate.id);
          const latest = records.find(item => item.id === record.id);
          if (!latest || !confirm('Use ' + selected.id + ' as this card’s catalog printing?')) return;
          const clearPrice = selected.id !== latest.catalogId ? { scanDescriptor: '', price: null, priceDate: '', priceSource: '' } : {};
          if (await update(replaceCard(latest, { ...catalogEdits(selected, latest), ...clearPrice }))) inspect(latest.id);
          else panel.prepend(element('p', 'This printing could not be saved.'));
        } catch {
          panel.prepend(element('p', 'Unable to retrieve this card’s details.'));
        } finally {
          option.disabled = false;
        }
      });
      const photo = safeImage(candidate.image ? candidate.image + '/low.webp' : '');
      if (photo) {
        const thumb = element('img');
        thumb.src = photo;
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.referrerPolicy = 'no-referrer';
        option.prepend(thumb);
      }
      panel.append(option);
    }
  } catch (error) {
    panel.textContent = error.message;
  } finally {
    launch.disabled = false;
  }
}
async function matchCollection() {
  const launch = $('enrich');
  launch.disabled = true;
  const progress = $('matchProgress');
  const queue = records.filter(record => isIdentity(record) && !record.catalogId && setName(record) && cardNumber(record));
  const cache = new Map();
  const edits = new Map();
  let errors = 0;
  let review = 0;
  try {
    for (const [index, record] of queue.entries()) {
      progress.textContent = 'Checking ' + (index + 1) + ' of ' + queue.length + ' records with a set and number.';
      try {
        const name = keyText(record.name);
        if (!cache.has(name)) cache.set(name, await catalogMatches(record.name));
        const number = normalizeNumber(cardNumber(record).split('/')[0]);
        const set = keyText(setName(record));
        const candidates = cache.get(name).filter(row => normalizeNumber(row.localId) === number);
        const exact = [];
        for (const candidate of candidates) {
          const card = await catalogDetails(candidate.id);
          if ([card.set?.id, card.set?.name].some(value => keyText(value) === set)) exact.push(card);
        }
        if (exact.length === 1) edits.set(record.id, { initial: record, patch: { ...catalogEdits(exact[0], record), matchStatus: 'Exact catalog set and number. Physical finish unverified.' } });
        else review++;
      } catch {
        errors++;
      }
    }
    let count = 0;
    const next = records.map(record => {
      const result = edits.get(record.id);
      if (!result || record !== result.initial) return record;
      count++;
      return { ...record, ...result.patch };
    });
    const saved = !count || await update(next);
    progress.textContent = saved
      ? count + ' matched · ' + review + ' need review · ' + errors + ' lookup errors'
      : 'Matches could not be saved to browser storage.';
  } finally {
    launch.disabled = false;
  }
}

function exportBackup(data, filename) {
  const link = element('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function openLibrary(focusFile = false) {
  if (!$('library').open) $('library').showModal();
  if (focusFile) $('import').focus();
}
async function inspectImport(event) {
  importRecords = null;
  $('importReview').hidden = true;
  $('libraryStatus').textContent = '';
  const file = event.target.files[0];
  if (!file) return;
  $('libraryStatus').textContent = 'Reading collection file…';
  try {
    importRecords = parseInventory(JSON.parse(await file.text()));
    const newIds = new Set(importRecords.map(record => record.id));
    const overlap = records.filter(record => newIds.has(record.id)).length;
    const savedOnly = records.length - overlap;
    const mergeHint = overlap ? ' Matching IDs receive imported fields.' : '';
    $('importSummary').textContent = importRecords.length + ' records ready to import. ' +
      (starter ? 'This will replace the example inventory.' : overlap + ' IDs match your current inventory. A merge keeps ' + savedOnly + ' local-only records.' + mergeHint);
    $('mergeImport').hidden = starter;
    $('importReview').hidden = false;
    $('libraryStatus').textContent = '';
  } catch (error) {
    $('libraryStatus').textContent = error instanceof SyntaxError ? 'The selected file is not valid JSON.' : error.message;
  }
}
async function applyImport(merge) {
  if (!loaded || !importRecords) return;
  const old = snapshot();
  const updated = merge ? new Map(records.map(record => [record.id, record])) : new Map();
  const current = new Map(records.map(record => [record.id, record]));
  for (const record of importRecords) {
    const original = current.get(record.id);
    // Retain private photos for matching physical IDs when the new file lacks one.
    const existingPhoto = original && originalImage(original);
    const base = merge ? updated.get(record.id) : undefined;
    const combined = { ...base, ...record };
    if (existingPhoto && !originalImage(record) && record.space !== 'CODE') combined.imageUrl = existingPhoto;
    updated.set(record.id, combined);
  }
  const next = parseInventory([...updated.values()]);
  $('confirmImport').disabled = true;
  $('mergeImport').disabled = true;
  $('import').disabled = true;
  try {
    await persist(next, old);
    records = next;
    previous = old;
    starter = false;
    page = 0;
    importRecords = null;
    $('import').value = '';
    $('importReview').hidden = true;
    $('libraryStatus').textContent = '';
    $('status').textContent = records.length + ' records imported and saved in this browser.';
    refresh();
    $('library').close();
  } catch {
    $('libraryStatus').textContent = 'The import could not be saved. Check browser storage permissions and available space. Your previous collection is still available.';
  } finally {
    $('confirmImport').disabled = false;
    $('mergeImport').disabled = false;
    $('import').disabled = false;
  }
}

fillSelect($('space'), true);
const requestedSpace=new URLSearchParams(location.search).get('space');
$('space').value = bySpace.has(requestedSpace) ? requestedSpace : 'TL';
$('space').addEventListener('change', () => selectSpace($('space').value));
$('filter').addEventListener('change', () => { page = 0; render(); });
$('layout').addEventListener('change', () => { defaultLayout = false; page = 0; render(); });
$('search').addEventListener('input', () => { page = 0; render(); });
$('prev').addEventListener('click', () => { page--; render(); });
$('next').addEventListener('click', () => { page++; render(); });
$('openLibrary').addEventListener('click', () => openLibrary());
$('starterImport').addEventListener('click', () => openLibrary(true));
$('import').addEventListener('change', inspectImport);
$('confirmImport').addEventListener('click', () => applyImport(false));
$('mergeImport').addEventListener('click', () => applyImport(true));
$('export').addEventListener('click', () => exportBackup(snapshot(), 'arimon-collection-backup.json'));
$('exportPrevious').addEventListener('click', () => {
  if (previous) exportBackup(previous, 'arimon-pre-import-backup.json');
});
$('enrich').addEventListener('click', matchCollection);
load();
