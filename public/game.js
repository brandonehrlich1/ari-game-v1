import {watchCards} from './live-card.js?v=17';
import {approved} from './approval.js?v=17';
import { surface } from './finish.js';
import { pin } from './integrity.js';
/* AriMon Card Hunt — game logic (static / self-contained). */
import { resolveConfig } from './storage.js';
import { modelKey, openModelPreview, closeModelPreview, mountToys, rendererLibrary, loadLibrary } from './stuffies-3d.js?v=6';
import { hasDevice, openDevices, hasInvitation } from './device.js';
import { syncNow } from './sync.js?v=17';
import { openCardScanner } from './card-scanner.js?v=17';
import { readPhysical, chooseRewards } from './universe.js?v=17';
import { stopScan, initStuffies, renderStuffiesBinder, claimedStuffyCards, startStuffiesHunt, pauseStuffiesHunt, tryStuffyTap, stuffyTapPending } from './stuffies.js?v=17';

const FT_PER_M = 3.28084;
const ARI_SPHERE_ASSET = 'assets/F5BAFFD4-8565-45B8-8E75-AEC99FAD12BB.png';
const TENNIS_BALL_RADIUS_M = 0.0335;
const FALLBACK_BALL_RADIUS_M = 0.0052;
const MIN_TAP_TARGET_RADIUS_M = 0.18;

const MIN_BALL_TAP_RADIUS_PX = 22;
const COLLECTION_KEY = 'arimon.collection.v1';
const FALLBACK_TOTAL_BALLS = 4;
const MAX_VISIBLE_FALLBACK_BALLS = 2;

const FALLBACK_CARDS = [
  { id: '001', name: 'Turtwig Ari', number: '001/151', src: 'assets/cards/001-turtwig-ari.png' }
];

const els = {
  gate: document.getElementById('gate'),
  start: document.getElementById('start'),
  mode: document.getElementById('mode'),
  hud: document.getElementById('hud'),
  scene: document.getElementById('scene'),
  cam: document.getElementById('cam'),
  flash: document.getElementById('flash'),
  count: document.getElementById('count'),
  total: document.getElementById('total'),
  regen: document.getElementById('regen'),
  reticle: document.getElementById('reticle'),
  toast: document.getElementById('toast'),
  video: document.getElementById('passthrough'),
  reveal: document.getElementById('reveal'),
  revealTitle: document.getElementById('reveal-title'),
  revealImg: document.getElementById('reveal-img'),
  revealClose: document.getElementById('reveal-close'),
  galleryOpen: document.getElementById('gallery-open'),
  gallery: document.getElementById('gallery'),
  galleryClose: document.getElementById('gallery-close'),
  galleryGrid: document.getElementById('gallery-grid'),
  galleryProgress: document.getElementById('gallery-progress')
};

const state = {
  config: null,
  cards: FALLBACK_CARDS,
  totalCards: 267,
  spawns: [],
  found: new Set(),
  collection: new Set(),
  xr: false,
  running: false,
  huntSeeded: false,
  visibleZoneIndex: 0,
  zoneTimer: null
};
let revealPending = false, galleryPending = false;
const $ = id => document.getElementById(id);
const FINDS = 'arimon.finds.v1';
let physical = [], finds = loadCollection(FINDS), shelf = 'ari', viewingBinder = false;
let binderReturn, galleryOrigin, galleryGeneration = 0;
let flat = false, initialZone, session = 0, syncTimer, syncState, revealTimer;
let dataReady;
function ensureDataLoaded() {
  return dataReady ??= Promise.all([loadCards(), resolveConfig().catch(() => ({}))]).then(([,config]) => {
    state.config = config;
    els.total.textContent = state.totalCards;
    for (const id of loadCollection()) state.collection.add(id);
    updateCollectionCount();
  });
}

async function loadCards() {
  try {
    const res = await fetch('data/cards.json?v=17', {cache:'no-cache',signal:AbortSignal.timeout(8000)});
    if (!res.ok) throw new Error(`cards.json ${res.status}`);
    const data = await res.json();
    const cards = Array.isArray(data.cards) ? data.cards.filter((c) => c?.id && typeof c.src === 'string' && c.src) : [];
    if (!cards.length) throw new Error('cards.json has no cards');
    state.cards = [...new Map(cards.map(card => [String(card.id), {...card, id:String(card.id)}])).values()];
    state.totalCards = data.total || state.cards.length;
  } catch (e) {
    console.warn('Using fallback cards:', e);
    state.cards = FALLBACK_CARDS;
    state.totalCards = state.cards.length;
  }
}

function loadCollection(key = COLLECTION_KEY) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveCollection(key = COLLECTION_KEY, records = state.collection) {
  for (const id of loadCollection(key)) records.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...records]));
    scheduleSync();
  } catch {
    $('mode').textContent = 'Storage is full. New finds are available for this session only.';
    toast('Could not save on this device');
  }
}
function updateCollectionCount() {
  const n = state.cards.filter(c => state.collection.has(c.id)).length;
  els.count.textContent = n;
  $('ari-summary').textContent = n + ' of ' + state.totalCards + ' caught';
  const count = physical.filter(c => finds.has(c.id)).length;
  $('physical-summary').textContent = physical.length ? physical.length + ' cards · ' + count + ' found' : 'Pair a device or import your vault';
  $('mixed').disabled = !physical.length;
}
function sphereStyle() { return state.config?.defaultSphere || {}; }

function generateSpawns() {
  const sp = state.config?.spawn || {};
  const configuredCount = sp.count ?? 12;
  const count = state.xr ? configuredCount : FALLBACK_TOTAL_BALLS;
  const pts = [];

  if (state.xr) {
    const minM = (sp.minSpacingFeet ?? 10) / FT_PER_M;
    const radiusM = (sp.spreadRadiusFeet ?? 60) / FT_PER_M;
    let attempts = 0;
    while (pts.length < count && attempts < count * 80) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radiusM;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (pts.some((p) => Math.hypot(p.x - x, p.z - z) < minM)) continue;
      pts.push({ x, z, y: toddlerHeightForIndex(pts.length), zone: pts.length });
    }
  } else {
    // Room Hunt v3: a normal room gets four Ari Balls total.
    // This keeps the hunt from reading as a 360° orbit while preserving varied room zones.
    const layout = [
      { label: 'left low discovery', angle: -112, dist: 8.6, y: 0.64 },
      { label: 'front table discovery', angle: -10, dist: 7.8, y: 1.08 },
      { label: 'right play-height discovery', angle: 82, dist: 9.4, y: 0.82 },
      { label: 'behind surprise', angle: 164, dist: 10.4, y: 1.34 }
    ];
    for (let i = 0; i < count; i++) {
      const l = layout[i % layout.length];
      const a = l.angle * Math.PI / 180;
      pts.push({ x: Math.sin(a) * l.dist, z: -Math.cos(a) * l.dist, y: l.y, zone: i, label: l.label });
    }
  }

  const rewards = chooseRewards(state.cards, $('mixed').checked ? physical : [], state.collection, finds, Math.random, physical, pts.length);
  state.spawns = pts.map((p, i) => ({
    id: `spawn-${Date.now()}-${i}`,
    x: p.x,
    z: p.z,
    y: p.y ?? 0.8,
    zone: p.zone ?? i,
    label: p.label || `zone-${i}`,
    card: rewards[i % rewards.length]
  }));
  state.huntSeeded = false;
  state.visibleZoneIndex = 0;
}

function toddlerHeightForIndex(i) {
  const heights = [0.58, 0.78, 1.02, 1.18, 0.64, 1.34, 0.88, 1.58];
  return heights[i % heights.length];
}

function clearSpawns() {
  clearTimeout(initialZone);
  $('flat-hunt').replaceChildren();
  document.querySelectorAll('.spawn-entity').forEach((e) => e.remove());
  state.found.clear();
  if (state.zoneTimer) clearInterval(state.zoneTimer);
  state.zoneTimer = null;
}

function renderSpawns() {
  clearSpawns();
  if (flat) {
    const spots = [[23,27],[72,40],[35,63],[77,74]];
    state.spawns.forEach((spawn,i) => {
      const ball = document.createElement('button');
      ball.setAttribute('aria-label','Catch Ari Ball ' + (i+1));
      ball.style.left = spots[i][0] + '%'; ball.style.top = spots[i][1] + '%';
      const img = new Image(); img.alt = ''; img.src = ARI_SPHERE_ASSET; ball.append(img);
      ball.onclick = () => tryCatch(spawn,ball);
      $('flat-hunt').append(ball);
    });
    return;
  }
  const style = sphereStyle();
  for (const s of state.spawns) {
    const visualRadius = style.radius ?? (state.xr ? TENNIS_BALL_RADIUS_M : FALLBACK_BALL_RADIUS_M);
    const hitRadius = Math.max(visualRadius, style.hitRadius ?? MIN_TAP_TARGET_RADIUS_M);
    const wrap = document.createElement('a-entity');
    wrap.classList.add('spawn-entity');
    wrap.setAttribute('position', `${s.x} ${s.y} ${s.z}`);
    wrap.setAttribute('visible', state.xr ? 'true' : 'false');
    wrap.dataset.spawnId = s.id;
    wrap.dataset.zone = String(s.zone);

    const glow = document.createElement('a-sphere');
    glow.setAttribute('radius', visualRadius * 1.2);
    glow.setAttribute('material', 'color: #7fd8ff; opacity: 0.022; transparent: true; depthWrite: false');
    wrap.appendChild(glow);

    const ball = document.createElement('a-image');
    ball.classList.add('ari-sphere-visual', 'catchable');
    ball.setAttribute('src', ARI_SPHERE_ASSET);
    ball.setAttribute('width', visualRadius * 2);
    ball.setAttribute('height', visualRadius * 2);
    ball.setAttribute('transparent', 'true');
    ball.setAttribute('look-at', '#cam');
    ball.setAttribute('animation', 'property: position; dir: alternate; dur: 5600; easing: easeInOutSine; loop: true; to: 0 0.002 0');
    ball.addEventListener('click', (e) => { if(state.xr){e.stopPropagation();tryCatch(s,wrap);} });
    wrap.appendChild(ball);

    const hit = document.createElement('a-sphere');
    hit.classList.add('ari-sphere-hit-target', 'catchable');
    hit.setAttribute('radius', hitRadius);
    hit.setAttribute('material', 'opacity: 0.001; transparent: true; depthWrite: false; color: #ffffff');
    hit.addEventListener('click', (e) => { if(state.xr){e.stopPropagation();tryCatch(s,wrap);} });
    wrap.appendChild(hit);

    els.scene.appendChild(wrap);
  }
  if (!state.xr) beginZoneReveal();
}

function beginZoneReveal() {
  setAllFallbackSpawnsVisible(false);
  toast('Four Ari Balls are hidden nearby…');
  state.zoneTimer = setInterval(revealNextZone, 1900);
  initialZone = setTimeout(() => {
    state.huntSeeded = true;
    revealNextZone();
  }, 900);
}

function revealNextZone() {
  if (!state.running || state.xr || !state.spawns.length) return;
  const remaining = state.spawns.filter((s) => !state.found.has(s.id));
  if (!remaining.length) {clearInterval(state.zoneTimer);return;}
  setAllFallbackSpawnsVisible(false);
  for (let offset = 0; offset < Math.min(MAX_VISIBLE_FALLBACK_BALLS, remaining.length); offset++) {
    const spawn = remaining[(state.visibleZoneIndex + offset) % remaining.length];
    setSpawnVisible(spawn.id, true);
  }
  state.visibleZoneIndex = (state.visibleZoneIndex + 1) % remaining.length;
}

function setAllFallbackSpawnsVisible(visible) {
  document.querySelectorAll('.spawn-entity').forEach((entity) => entity.setAttribute('visible', visible ? 'true' : 'false'));
}

function setSpawnVisible(spawnId, visible) {
  const entity = document.querySelector(`.spawn-entity[data-spawn-id="${spawnId}"]`);
  if (entity) entity.setAttribute('visible', visible ? 'true' : 'false');
}

function tryCatch(spawn, entity) {
  if (state.found.has(spawn.id) || !document.getElementById('stuffies-panel').classList.contains('hidden') || !els.gallery.classList.contains('hidden') || !els.reveal.classList.contains('hidden')) return;
  if(revealPending||stuffyTapPending()||galleryPending)return;
  revealPending=true;pauseStuffiesHunt();
  state.found.add(spawn.id);
  entity.setAttribute('animation__catch', 'property: scale; to: 0.01 0.01 0.01; dur: 280; easing: easeInBack');
  setTimeout(() => entity.remove(), 300);
  flashScreen();
  const wasNew = recordFind(spawn.card);
  revealTimer = setTimeout(() => {revealPending=false;showReveal(spawn.card, wasNew);}, 300);
}
function recordFind(card) {
  const bucket = card.physical ? finds : state.collection;
  const fresh = !bucket.has(card.id);
  bucket.add(card.id);
  saveCollection(card.physical ? FINDS : COLLECTION_KEY, bucket);
  updateCollectionCount();
  return fresh;
}

function flashScreen() {
  if (!els.flash) return;
  els.flash.classList.remove('hidden', 'flash-go');
  void els.flash.offsetWidth;
  els.flash.classList.add('flash-go');
  setTimeout(() => els.flash.classList.add('hidden'), 360);
}

let revealedModel=null, showingModel=false;
const modelHost=document.getElementById('reveal-model'),modelToggle=document.getElementById('reveal-model-toggle'),modelHint=document.getElementById('reveal-model-hint');
const originalToggle = $('reveal-original');
function setModelVisible(show){
  closeModelPreview();showingModel=false;modelHost.classList.add('hidden');modelHint.classList.add('hidden');els.revealImg.classList.remove('hidden');modelToggle.textContent='View 3D friend';
  if(!show||!revealedModel)return;
  if(!rendererLibrary()) {
    const expected=revealedModel;
    modelToggle.textContent='Loading 3D…';
    loadLibrary().catch(()=>false).then(ok=>{
      if(revealedModel!==expected)return;
      if(ok)setModelVisible(true);
      else {modelToggle.textContent='Retry 3D';toast('3D unavailable. Your card is saved.');}
    });
    return;
  }
  try{modelHost.classList.remove('hidden');openModelPreview(revealedModel,modelHost);showingModel=true;els.revealImg.classList.add('hidden');modelHint.classList.remove('hidden');modelToggle.textContent='View collectible card';}
  catch(e){modelHost.classList.add('hidden');toast('3D unavailable — your card is safe');}
}
modelToggle.addEventListener('click',()=>setModelVisible(!showingModel));
function showReveal(card, wasNew, viewing=false) {
  viewingBinder = viewing;
  const ariCard = !card.physical && !String(card.id).startsWith('stuffy-');
  const pane = els.gallery.querySelector('.panel-card');
  binderReturn = viewing ? { scroll: pane.scrollTop, ariId: ariCard ? String(card.id) : null } : null;
  pauseStuffiesHunt();closeGallery(false);
  els.revealClose.textContent = viewing ? 'Back to binder' : state.running ? 'Keep hunting' : 'Back home';
  if (!viewing && state.running && state.found.size===state.spawns.length) {
    els.revealClose.textContent='Hide four more Ari Balls';
  }
  $('card-info').textContent = (card.physical
    ? [card.setName, surface(card).label, card.rarity, card.hp && card.hp+' HP', card.confidence]
    : [card.species, card.region, card.type, card.rarity, card.hp && card.hp+' HP', card.stage && String(card.stage)])
    .filter(Boolean).join(' · ');
  const flavor = $('card-flavor');
  flavor.textContent = ariCard && typeof card.flavor === 'string' ? card.flavor : '';
  flavor.hidden = !flavor.textContent;
  const original = card.gold?.src || (ariCard && typeof card.originalSrc === 'string' && card.originalSrc && card.originalSrc !== card.src ? card.originalSrc : '');
  originalToggle.hidden = !original;
  const showArtwork = (isOriginal = false) => {
    if (card.gold) {
      const edition = isOriginal ? card.gold : card;
      $('card-info').textContent = [edition.type,edition.rarity,edition.hp+' HP',edition.stage].join(' · ');
      flavor.textContent = edition.flavor;
    }
    const showingOriginal = card.gold ? !isOriginal : isOriginal;
    els.revealImg.alt = card.name + (showingOriginal ? ', original card' : ' card');
    originalToggle.textContent = showingOriginal ? 'Show gold card' : 'Show original card';
    originalToggle.setAttribute('aria-pressed', String(isOriginal));
    els.revealImg.onerror = () => {
      els.revealImg.onerror = null;
      if (card.physical && card.originalPhoto) els.revealImg.src = card.originalPhoto;
      else if (original && !isOriginal) showArtwork(true);
      else if (isOriginal) {
        originalToggle.textContent = 'Alternate artwork unavailable';
        originalToggle.setAttribute('aria-pressed', 'false');
        els.revealImg.alt = card.name + ', artwork unavailable';
        if (els.revealImg.src !== new URL(card.src, document.baseURI).href) els.revealImg.src = card.src;
      }
    };
    els.revealImg.src = isOriginal ? original : card.src;
  };
  originalToggle.onclick = () => showArtwork(originalToggle.getAttribute('aria-pressed') !== 'true');
  els.revealImg.referrerPolicy='no-referrer';
  showArtwork();
  els.revealTitle.textContent = card.name;
  const kicker = els.reveal.querySelector('.reveal-kicker');
  const ownership = ariCard && state.collection.has(card.id);
  kicker.textContent = (card.physical
    ? (viewing ? 'My Cards' : wasNew ? 'New find' : 'Found again')
    : (viewing ? (ariCard ? (ownership ? 'Caught' : 'Not yet caught') : 'Your collection') : wasNew ? 'New card caught' : 'Duplicate card'))
    + ' · ' + (card.number || card.id);
  kicker.classList.toggle('ari-caught', Boolean(viewing && ownership));
  els.reveal.classList.toggle('ari-detail', viewing && ariCard);
  els.reveal.classList.remove('hidden');
  els.reveal.querySelector('.reveal-card-wrap').scrollTop = 0;
  els.revealClose.focus({ preventScroll: true });
  revealedModel=modelKey(card);modelToggle.classList.toggle('hidden',!revealedModel);setModelVisible(Boolean(revealedModel));
  if(!viewing)toast(`${wasNew ? 'Added' : 'Duplicate'} ${card.name}! 🎴`);
}
function hideReveal() {
  setModelVisible(false);
  revealedModel=null;
  els.reveal.classList.add('hidden');
  if(viewingBinder) {
    viewingBinder = false;
    void openGallery(undefined, binderReturn);
  }
  else if(state.running && state.found.size===state.spawns.length) {generateSpawns(); renderSpawns();}
}
let toastTimer;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 1800);
}

async function openGallery(e, restore) {
  e?.preventDefault?.();
  e?.stopPropagation?.();
  if(revealPending||stuffyTapPending()||galleryPending)return;
  if(!restore) galleryOrigin = e?.currentTarget || document.activeElement;
  galleryPending=true;pauseStuffiesHunt();
  try {
    await ensureDataLoaded();
    for(const id of loadCollection()) state.collection.add(id);
    await renderGallery();
    els.gallery?.classList.remove('hidden');
    const pane = els.gallery.querySelector('.panel-card');
    pane.scrollTop = restore?.scroll || 0;
    const tile = restore?.ariId && [...pane.querySelectorAll('[data-ari-id]')].find(button => button.dataset.ariId === restore.ariId);
    (tile || els.galleryClose).focus({ preventScroll: true });
  } catch (err) {
    toast('Binder failed to load');
    console.error(err);
  } finally {galleryPending=false;}
}
let findsOnly = false, cardQuery = '';
let ariQuery = '', ariOwnership = 'all', ariType = '', refreshAriShelf;
let toys;
function closeGallery(restoreFocus = true) {
  toys?.abort();
  if(els.gallery.classList.contains('hidden'))return;
  els.gallery.classList.add('hidden');
  if(restoreFocus && galleryOrigin?.isConnected)galleryOrigin.focus({ preventScroll: true });
}
async function renderGallery() {
  toys?.abort();
  if (!els.galleryGrid) return;
  const generation = ++galleryGeneration;
  els.gallery.dataset.shelf = shelf;
  refreshAriShelf = undefined;
  els.galleryGrid.replaceChildren();
  els.galleryProgress.textContent = '';
  for(const b of $('binder-tabs').children) b.setAttribute('aria-pressed',String(b.dataset.shelf === shelf));
  if (shelf === 'stuffies') {
    const controller=toys=new AbortController();
    await renderStuffiesBinder(els.galleryGrid);
    if(!controller.signal.aborted)mountToys(els.galleryGrid,controller.signal).catch(e=>console.warn('3D shelf unavailable',e));
    return;
  }
  if (shelf === 'physical') {
    const found = physical.filter(c => finds.has(c.id));
    els.galleryProgress.textContent = physical.length ? physical.length + ' cards · ' + found.length + ' found in hunts or scans' : 'Pair a device or import your vault to see your cards.';
    const controls = document.createElement('div');
    controls.className = 'collection-tools';
    const search = document.createElement('input');
    search.type = 'search'; search.placeholder = 'Search cards, sets or numbers';
    search.setAttribute('aria-label',search.placeholder);
    search.value = cardQuery;
    const toggle = document.createElement('button');
    const vault = document.createElement('button');
    vault.className = 'vault-link'; vault.textContent = 'Collector Vault →';
    vault.onclick = () => openTool('physical-collection');
    const grid = document.createElement('div'); grid.className='binder-grid physical-grid';
    function drawCards() {
      toggle.textContent = findsOnly ? 'Show all cards' : 'Found only';
      toggle.setAttribute('aria-pressed',String(findsOnly));
      const query = cardQuery.trim().toLowerCase();
      const cards = (findsOnly ? found : physical).filter(c =>
        !query || [c.name,c.setName,c.number,c.id].join(' ').toLowerCase().includes(query));
      grid.replaceChildren();
      if (!cards.length && physical.length) grid.textContent = query ? 'No matches' : 'Hunt or scan to find cards.';
      for (const card of cards) {
        const button=document.createElement('button');
        button.className='gallery-item binder-slot owned';
        const image=new Image(); image.loading='lazy'; image.decoding='async';
        image.alt=card.name; image.referrerPolicy='no-referrer';
        image.onerror=()=>{ image.onerror=null; if(card.originalPhoto) image.src=card.originalPhoto; };
        image.src=card.src;
        const label=document.createElement('strong'); label.textContent=card.name;
        const status=document.createElement('span');
        status.textContent=(finds.has(card.id) ? '✓ Found · ' : '') + (surface(card).kind ? surface(card).label : card.number || card.id);
        button.append(image,label,status); button.onclick=()=>showReveal(card,false,true); grid.append(button);
      }
    }
    search.oninput=()=>{cardQuery=search.value;drawCards();};
    toggle.onclick=()=>{findsOnly=!findsOnly;drawCards();};
    const containers=document.createElement('div');containers.className='containers';
    for(const [id,label] of Object.entries({TL:'Top Loaders',MH:'Mini Hits',ZIP:'Black Zipper',GR:'Greninja',BOX:'Bulk Box'})){
      const btn=document.createElement('button');btn.textContent=label;
      btn.onclick=()=>openTool('physical-collection',id);containers.append(btn);
    }
    controls.append(containers,search,toggle,vault);
    els.galleryGrid.append(controls,grid);
    drawCards();
    return;
  }
  // Reconcile prior real-stuffy catches into the existing numbered binder.
  try {const linked=await claimedStuffyCards();let changed=false;for(const c of linked)if(!state.collection.has(c.arimonCardId)){state.collection.add(c.arimonCardId);changed=true;}if(changed){saveCollection();updateCollectionCount();}}catch(e){console.warn('Stuffy card reconciliation unavailable',e);}
  if(generation!==galleryGeneration||shelf!=='ari')return;
  renderAriBinder();
}

function binderElement(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function renderAriBinder() {
  const cards = [...state.cards].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const tools = binderElement('div', '', 'ari-tools');
  const searchLabel = binderElement('label', '', 'ari-search');
  const search = binderElement('input');
  search.type = 'search';
  search.placeholder = 'Name, region, number or type';
  search.value = ariQuery;
  searchLabel.append(binderElement('span', 'Search AriMon'), search);

  const ownershipLabel = binderElement('label', '', 'ari-filter');
  const ownership = binderElement('select');
  for(const [value, text] of [['all','All cards'],['caught','Caught'],['unowned','Not yet caught']]){
    const option = binderElement('option',text);
    option.value = value;
    ownership.append(option);
  }
  ownership.value = ariOwnership;
  ownershipLabel.append(binderElement('span', 'Ownership'), ownership);

  const typeLabel = binderElement('label', '', 'ari-filter');
  const types = binderElement('select');
  const allTypes = binderElement('option', 'All types');
  allTypes.value = '';
  types.append(allTypes);
  const uniqueTypes = [...new Set(cards.flatMap(card => card.type ? [String(card.type)] : []))].sort();
  for(const type of uniqueTypes){
    const option = binderElement('option', type);
    option.value = type;
    types.append(option);
  }
  types.value = uniqueTypes.includes(ariType) ? ariType : '';
  typeLabel.append(binderElement('span', 'Type'), types);
  tools.append(searchLabel, ownershipLabel, typeLabel);

  const result = binderElement('p', '', 'ari-results');
  result.setAttribute('role', 'status');
  const grid = binderElement('div', '', 'ari-grid');
  const shelfNode = binderElement('section', '', 'ari-shelf');
  shelfNode.setAttribute('aria-label', 'AriMon cards');
  shelfNode.append(tools, result, grid);
  els.galleryGrid.append(shelfNode);
  const stats = els.galleryProgress;
  const count = binderElement('strong');
  const detail = binderElement('div', '', 'ari-progress-detail');
  detail.append(count, binderElement('span', cards.length + (cards.length === 1 ? ' illustrated card' : ' illustrated cards')));
  const progress = binderElement('progress');
  progress.max = state.totalCards;
  progress.setAttribute('aria-label', 'AriMon caught');
  stats.replaceChildren(detail, progress);
  const slots = new Map(cards.map(card => [card.id, renderAriCard(card)]));
  grid.append(...[...slots.values()].map(item => item.button));
  const empty = binderElement('p', 'No cards match these filters.', 'ari-empty');
  grid.append(empty);

  function draw() {
    const query = ariQuery.trim().toLocaleLowerCase();
    let matching = 0;
    let caughtCount = 0;
    for(const card of cards){
      const caught = state.collection.has(card.id);
      if(caught)caughtCount++;
      const matchesOwnership = ownership.value === 'all' || caught === (ownership.value === 'caught');
      const matchesType = !types.value || String(card.type) === types.value;
      const matchesQuery = !query || [card.name, card.number, card.id, card.type, card.rarity, card.stage, card.species, card.region, card.id==='001'?'Sinnoh':''].join(' ').toLocaleLowerCase().includes(query);
      const show = matchesOwnership && matchesType && matchesQuery;
      const item = slots.get(card.id);
      item.button.hidden = !show;
      item.button.classList.toggle('ari-owned', caught);
      item.status.textContent = caught ? '✓ Caught' : 'Not yet caught';
      if(show)matching++;
    }
    count.textContent = caughtCount + ' of ' + state.totalCards + ' caught';
    progress.value = caughtCount;
    result.textContent = matching + (matching === 1 ? ' card shown' : ' cards shown');
    empty.hidden = matching > 0;
  }
  search.addEventListener('input', () => { ariQuery = search.value; draw(); });
  ownership.addEventListener('change', () => { ariOwnership = ownership.value; draw(); });
  types.addEventListener('change', () => { ariType = types.value; draw(); });
  refreshAriShelf = draw;
  draw();
}

function renderAriCard(card) {
  const button = binderElement('button', '', 'ari-card');
  button.type = 'button';
  button.dataset.ariId = card.id;
  const artwork = binderElement('div', '', 'ari-card-art');
  const image = new Image();
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.onerror = () => {
    const alternate = card.gold?.src || card.originalSrc;
    if(alternate && image.getAttribute('src') !== alternate) image.src = alternate;
    else artwork.replaceChildren(binderElement('span', 'Artwork unavailable', 'ari-missing-art'));
  };
  image.src = card.src;
  artwork.append(image);
  const caption = binderElement('div', '', 'ari-card-caption');
  const name = binderElement('strong', card.name || 'AriMon');
  const number = binderElement('span', card.number || card.id, 'ari-card-number');
  const status = binderElement('span', '', 'ari-card-status');
  caption.append(name, number, status);
  button.append(artwork, caption);
  button.addEventListener('click', () => showReveal(card, false, true));
  return { button, status };
}

function catchNearestScreenBall(clientX, clientY) {
  if (!canHunt() || stuffyTapPending()) return false;
  if (flat) return false;
  const camera = els.cam.getObject3D('camera');
  const canvas = els.scene.canvas;
  if (!camera || !canvas) return false;
  const rect = canvas.getBoundingClientRect();
  let best = null;
  let bestDist = Infinity;
  document.querySelectorAll('.spawn-entity').forEach((entity) => {
    if (entity.getAttribute('visible') === false || entity.getAttribute('visible') === 'false') return;
    const id = entity.dataset.spawnId;
    if (!id || state.found.has(id)) return;
    const world = new THREE.Vector3();
    entity.object3D.getWorldPosition(world);
    if(world.clone().applyMatrix4(camera.matrixWorldInverse).z>=0)return;
    const projected = world.clone().project(camera);
    if (projected.z < -1 || projected.z > 1) return;
    const sx = rect.left + ((projected.x + 1) / 2) * rect.width;
    const sy = rect.top + ((-projected.y + 1) / 2) * rect.height;
    const dist = Math.hypot(clientX - sx, clientY - sy);
    // Only accept the visible sprite plus a small touch allowance.
    const sprite=entity.querySelector('.ari-sphere-visual');
    const radius=Number(sprite?.getAttribute('width'))/2;
    const edge=world.clone().add(new THREE.Vector3(1,0,0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(Number.isFinite(radius)?radius:0)).project(camera);
    const visualPx=Math.abs(edge.x-projected.x)*rect.width/2;
    if(sx<rect.left-visualPx||sx>rect.right+visualPx||sy<rect.top-visualPx||sy>rect.bottom+visualPx)return;
    if(dist<=Math.max(MIN_BALL_TAP_RADIUS_PX,visualPx+10)&&dist<bestDist){bestDist=dist;best=entity;}
  });
  if (!best) return false;
  const spawn = state.spawns.find((s) => s.id === best.dataset.spawnId);
  if (!spawn) return false;
  tryCatch(spawn, best);
  return true;
}

function canHunt(){return state.running&&!revealPending&&!galleryPending&&els.reveal.classList.contains('hidden')&&els.gallery.classList.contains('hidden')&&document.getElementById('stuffies-panel').classList.contains('hidden');}
function installScreenTapFallback() {
  window.addEventListener('pointerup', (e) => {
    if (!state.running) return;
    if (e.target.closest?.('.hud, .reveal, .overlay, .panel, .stuffies-hunt, #live-card, #flat-hunt button')) return;
    if (!canHunt() || stuffyTapPending()) return;
    if (catchNearestScreenBall(e.clientX, e.clientY)) e.preventDefault();
    else void tryStuffyTap(e.clientX,e.clientY);
  }, { passive: false });
}

let engine;
function script(src) {
  return new Promise((resolve,reject)=>{
    const el=document.createElement('script');
    pin(el,src);
    el.onload=resolve;
    el.onerror=reject;
    document.head.append(el);
  });
}
function prepareEngine() {
  if (!engine) engine = (async()=>{
    if (!window.AFRAME) await script('https://aframe.io/releases/1.5.0/aframe.min.js');
    if (!AFRAME.components['look-at']) await script('https://unpkg.com/aframe-look-at-component@1.0.0/dist/aframe-look-at-component.min.js');
    if (!els.scene) {
      document.body.append($('scene-template').content.cloneNode(true));
      els.scene=$('scene'); els.cam=$('cam');
    }
    if (!els.scene.hasLoaded) await new Promise(resolve=>els.scene.addEventListener('loaded',resolve,{once:true}));
    els.scene.pause();
    return true;
  })().catch(()=>{engine=null;return false;});
  return engine;
}

let stopCards=()=>{};
function trackCards(){
  stopCards();
  if(!state.running || !els.video.srcObject)return;
  stopCards=watchCards(els.video,physical,state.cards,
    ()=>canHunt()&&!stuffyTapPending()&&!document.querySelector('.card-scanner-overlay'),
    (card,digital)=>{
      const target=digital||card;
      const fresh=recordFind(target);
      flashScreen();showReveal(target,fresh);
    });
}
async function start() {
  if(state.running || els.start.disabled) return;
  els.gate.inert=true;
  $('end-hunt').disabled=false;
  const current=++session;
  els.start.disabled=true;
  els.mode.textContent='Preparing your hunt…';
  const permission=approved();
  try { await Promise.all([ensureDataLoaded(), refreshCards()]); }
  catch { endHunt();toast('Could not start. Please retry.');return; }
  const allowed=await Promise.race([permission,new Promise(r=>setTimeout(()=>r(false),4500))]);
  if(current!==session)return;
  if(allowed){
    await refreshCards();
    if(current!==session)return;
  navigator.mediaDevices?.getUserMedia?.({video:{facingMode:{ideal:'environment'}},audio:false})
    .then(stream=>{
      if(current!==session || document.hidden) { stream.getTracks().forEach(t=>t.stop()); return; }
      els.video.srcObject=stream;els.video.classList.remove('hidden');
      if(state.running){trackCards();void startStuffiesHunt(els.video);}
    }).catch(()=>{if(current===session)toast('No camera · You can still catch Ari Balls');});
  }
  const ready=allowed && await Promise.race([prepareEngine(),new Promise(resolve=>setTimeout(()=>resolve(false),5500))]);
  if(current!==session)return;
  flat=!ready;
  state.running=true;
  els.gate.classList.add('hidden');
  els.mode.textContent='';
  els.hud.classList.remove('hidden');
  if(flat) $('flat-hunt').classList.remove('hidden');
  else {
    els.scene.classList.remove('hidden'); els.scene.play(); els.scene.resize?.();
    els.reticle.classList.remove('hidden');
  }
  generateSpawns();renderSpawns();
  if(els.video.srcObject){trackCards();void startStuffiesHunt(els.video);}
  else if(!allowed)toast(hasDevice()?'Tap mode · Verify pairing in Settings':'Tap mode · Pair in Settings for camera play');
  else if(!navigator.mediaDevices?.getUserMedia)toast('Camera unavailable · Tap an Ari Ball');
}
function endHunt() {
  session++;state.running=false;
  clearTimeout(revealTimer);revealPending=false;
  stopCards();stopScan();clearSpawns();
  els.video.srcObject?.getTracks().forEach(t=>t.stop());els.video.srcObject=null;
  els.scene?.pause?.();
  for(const el of [els.hud,els.scene,els.video,els.reticle,$('flat-hunt'),$('stuffies-hunt')])el?.classList.add('hidden');
  els.gate.classList.remove('hidden');els.start.disabled=false;els.gate.inert=false;els.mode.textContent='';
  updateCollectionCount();
}
$('end-hunt').onclick=endHunt;
window.addEventListener('pagehide',()=>{
  if(state.running || els.start.disabled)endHunt();
  document.querySelector('.card-scanner-overlay')?.dispatchEvent(new Event('scanner-close'));
  document.querySelector('.device-overlay')?.dispatchEvent(new Event('device-close'));
});
els.start.addEventListener('click', start);
els.regen.addEventListener('click', () => { generateSpawns(); renderSpawns(); toast('Four Ari Balls hidden in the room'); });
els.revealClose?.addEventListener('click', hideReveal);
els.reveal?.addEventListener('click', (e) => { if (e.target === els.reveal) hideReveal(); });
els.galleryOpen?.addEventListener('click', openGallery);
els.galleryOpen?.addEventListener('touchend', openGallery, { passive: false });
els.galleryClose?.addEventListener('click', closeGallery);
els.galleryClose?.addEventListener('touchend', (e) => { e.preventDefault(); closeGallery(); }, { passive: false });
els.gallery?.addEventListener('click', (e) => { if (e.target === els.gallery) closeGallery(); });
document.addEventListener('keydown', event => {
  if(document.querySelector('dialog[open], .device-overlay, .card-scanner-overlay, #stuffies-panel:not(.hidden)'))return;
  const revealOpen = !els.reveal.classList.contains('hidden');
  const panel = revealOpen ? els.reveal : !els.gallery.classList.contains('hidden') ? els.gallery : null;
  if(!panel)return;
  if(event.key==='Escape'){
    event.preventDefault();
    if(revealOpen)hideReveal();
    else closeGallery();
  }else if(event.key==='Tab'){
    const controls = [...panel.querySelectorAll('button, input, select, [tabindex="0"]')].filter(control =>
      !control.disabled && !control.closest('.hidden, [hidden]'));
    const first = controls[0], last = controls.at(-1);
    if(!first)return;
    if(!panel.contains(document.activeElement) || (event.shiftKey ? document.activeElement===first : document.activeElement===last)){
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
});
installScreenTapFallback();
initStuffies({ closeGallery, approved, canHunt, getCards: () => state.cards, cameraStream: () => els.video.srcObject, resume: () => {if(state.running)void startStuffiesHunt(els.video);}, startHunt: () => {if(!state.running&&!els.start.disabled)void start();}, onLiveClaim: (card,wasNew) => {if(card.arimonCardId){const isNewCard=!state.collection.has(card.arimonCardId);state.collection.add(card.arimonCardId);try{saveCollection();updateCollectionCount();}catch(e){console.warn('Linked binder save unavailable',e);}wasNew=isNewCard;}flashScreen();showReveal(card,wasNew);void startStuffiesHunt(els.video);}, onViewCard: card => showReveal(card,false,true) });

async function refreshCards() {
  try {
    const rows=await readPhysical();
    const changed=physical.length!==rows.length || rows.some((c,i)=>physical[i]?.scanDescriptor!==c.scanDescriptor);
    physical=rows;
    if(changed && state.running)trackCards();
  }
  catch { $('mode').textContent='Open the vault to check local storage.'; }
  for(const id of loadCollection(FINDS))finds.add(id);
  for(const id of loadCollection())state.collection.add(id);
  updateCollectionCount();
  void claimedStuffyCards().then(cards=>{
    $('toy-summary').textContent=cards.length ? cards.length+' linked catches' : 'My real-life friends';
  }).catch(()=>{});
  if (!els.gallery.classList.contains('hidden') && shelf==='physical') await renderGallery();
  else if (!els.gallery.classList.contains('hidden') && shelf==='ari') refreshAriShelf?.();
}
async function syncProfile(resolve) {
  if ($('workspace').open) return;
  if (!hasDevice()) { $('sync-status').textContent='Saved here · Pair a device'; return; }
  $('sync-status').textContent='Syncing…';
  const result=await syncNow({resolve});
  syncState=result.status;
  if(['unpaired','error','offline'].includes(syncState))lockSensors();
  $('sync-status').textContent=({
    conflict:'Two vault versions · Review',
    offline:'Saved here · Offline',
    error:'Sync unavailable · Check devices',
    pending:'Changes pending · Retry',
    synced:'Synced · ' + new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}),
    unpaired:'Saved here · Pair a device'
  })[syncState];
  if(syncState==='pending') scheduleSync();
}
function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer=setTimeout(()=>void syncProfile(),500);
}
$('sync-status').onclick=()=>{
  if(!hasDevice() || syncState==='error') return openDevices();
  if(syncState==='conflict')return $('conflict').showModal();
  return syncProfile();
};
for(const b of $('conflict').querySelectorAll('button'))b.onclick=()=>{
  $('conflict').close();
  if(b.value)void syncProfile(b.value);
};
$('devices').onclick=openDevices;
window.addEventListener('arimon-synced',refreshCards);
window.addEventListener('arimon-paired',scheduleSync);
function lockSensors(){
  if(state.running && (!flat || els.video.srcObject))endHunt();
  document.querySelector('.card-scanner-overlay')?.dispatchEvent(new Event('scanner-close'));
  window.dispatchEvent(new Event('arimon-lock-sensors'));
}
window.addEventListener('arimon-unpaired',()=>{lockSensors();scheduleSync();});
window.addEventListener('storage',e=>{if(!e.key||e.key==='arimon-device-token-v1')lockSensors();});
window.addEventListener('online',scheduleSync);
window.addEventListener('pageshow',()=>{void refreshCards();scheduleSync();});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) {void refreshCards();scheduleSync();}
  else if(els.video.srcObject)endHunt();
});
setInterval(()=>{if(!document.hidden && hasDevice())void syncProfile();},60000);
function openTool(name,space) {
  if(state.running)endHunt();
  $('workspace-title').textContent=name==='admin'?'Setup':'Collector Vault';
  $('tool').src=name+'.html'+(space?'?space='+space:'');
  $('workspace').showModal();
}
$('tool').onload=()=>{
  const doc=$('tool').contentDocument;
  doc?.querySelectorAll('a[href="index.html"]').forEach(link=>{
    link.onclick=e=>{e.preventDefault();$('workspace').close();};
  });
};
$('workspace').onclose=async()=>{
  $('tool').removeAttribute('src');
  dataReady=null;
  await ensureDataLoaded();
  await refreshCards();
  scheduleSync();
};
$('workspace-back').onclick=()=>$('workspace').close();
$('vault-open').onclick=()=>openTool('physical-collection');
$('admin-open').onclick=()=>openTool('admin');
for(const b of document.querySelectorAll('#shelves [data-shelf], #binder-tabs [data-shelf]')) b.onclick=async()=>{
  shelf=b.dataset.shelf;
  if(shelf==='physical'){ findsOnly=false;cardQuery='';await refreshCards(); }
  if(els.gallery.classList.contains('hidden'))await openGallery();
  else await renderGallery();
  els.gallery.querySelector('.panel-card').scrollTop=0;
};
$('scan').onclick=async()=>{
  if(!physical.length)await refreshCards();
  if(!physical.length) {
    $('mode').textContent='Pair this device or import cards in Collector Vault first.';
    return;
  }
  if(state.running)endHunt();
  await openCardScanner(physical,card=>{
    closeGallery();
    const fresh=recordFind(card);
    flashScreen();showReveal(card,fresh);
  });
};
try { $('mixed').checked=localStorage.getItem('arimon.mixed')!=='off'; } catch {}
$('mixed').onchange=()=>{
  try {localStorage.setItem('arimon.mixed',$('mixed').checked?'on':'off');} catch {}
};
if(hasInvitation()){void openDevices();void ensureDataLoaded().then(refreshCards);}
else if(hasDevice())void start();
else void ensureDataLoaded().then(refreshCards);
