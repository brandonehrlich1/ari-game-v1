import { originalPhotoImport } from './legacy-import.js';
import { hasDevice, rpc } from './device.js';
import { getHostedClaimIds, mergeHostedClaimIds } from './stuffies.js?v=17';

const DB_NAME = 'arimon-collector-vault';
const STORE = 'snapshots';
const STATE_KEY = 'sync-state';
const BACKUP_KEY = 'sync-conflict-backup';
const ARI_KEY = 'arimon.collection.v1';
const PHYSICAL_KEY = 'arimon.finds.v1';
const SPACE_BY_ALIAS = new Map(Object.entries({
  TOP: 'TL', MINI: 'MH', GRENINJA: 'GR', 'BOX-01': 'BOX', LOOSE: 'MCD',
  'BOX-02': 'CODE', 'BOX-03': 'EN', 'BOX-04': 'TR'
}));
const SPACES = new Set(['TL', 'MH', 'ZIP', 'GR', 'BOX', 'MCD', 'CODE', 'EN', 'TR']);
const SCAN_PATHS = new Map([
  ['assets.tcgdex.net', /^\/[\w-]+\/[\w.-]+\/[\w.-]+\/[\w.-]+\/(?:high|low)\.(?:webp|png|jpe?g)$/i],
  ['images.pokemontcg.io', /^\/[\w.-]+\/[\w.-]+(?:_hires)?\.(?:png|jpe?g|webp)$/i],
  ['tcgplayer-cdn.tcgplayer.com', /^\/product\/\d+_in_\d+x\d+\.(?:jpg|png|webp)$/i],
  ['assets.pokemon.com', /^\/static-assets\/content-assets\/cms2\/img\/cards\/web\/[\w-]+\/[\w-]+\.(?:png|jpe?g|webp)$/i]
]);
const CATALOG_PATHS = new Map([
  ['api.tcgdex.net', /^\/v2\/[a-z-]+\/cards\/[\w.-]+$/i],
  ['www.tcgdex.net', /^\/database\/[\w./-]+$/i]
]);
const STRING_FIELDS = [
  'setName', 'set', 'number', 'card_number', 'referenceNumber', 'artist', 'rarity',
  'stage', 'regulationMark', 'variant', 'finish', 'priceDate', 'priceSource', 'currency',
  'confidence', 'status', 'baselineStatus', 'position', 'matchStatus', 'catalogId', 'originalName'
];
const ID = /^[a-z\d][a-z\d._:-]{0,71}$/i;
const HOSTED_ID = /^stuffy-hosted-(?:turtwig|pikachu|charmander|chimchar|mewtwo)$/;
const DEFAULT_STATE = { revision: 0, base: null, conflict: null, sequence: 0 };
let inFlight;

function openVault() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Vault storage is blocked by another tab.'));
  });
}

function storage(db, mode, keys, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const values = {};
    let waiting = keys.length;
    let result;
    let failure;
    for (const key of keys) {
      const request = store.get(key);
      request.onsuccess = () => {
        values[key] = request.result;
        if (--waiting) return;
        try {
          result = action(values, store);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    }
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('Vault storage was interrupted.'));
    tx.onerror = () => reject(tx.error);
  });
}

function allowedUrl(value, paths) {
  if (typeof value !== 'string' || value.length > 280) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return undefined;
    return paths.get(url.hostname)?.test(url.pathname) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function publicText(value, max = 160) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (text.length > max || /[\u0000-\u001f\u007f\\]/.test(text)) return undefined;
  if (/(?:https?:|data:|blob:|file:|www\.|\/(?:Users|Volumes|home|private|tmp)\/|(?:^|[\s"'(])(?:[~.]\/|\/|[a-z]:[\\/]))/i.test(text)) return undefined;
  if (/(?:^|\s)[\w.-]+(?:\/[\w.-]+)+\.(?:avi|csv|heic|jpe?g|json|mov|mp4|pdf|png|txt|webp|xlsx|zip)\b/i.test(text)) return undefined;
  if (/\b[a-z\d]{3,5}-[a-z\d]{3,5}-[a-z\d]{3,5}(?:-[a-z\d]{3,5})?\b/i.test(text)) return undefined;
  return text;
}

function strings(value, limit, max) {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, limit).map(text => publicText(text, max)).filter(Boolean);
}

function descriptor(value) {
  if (typeof value === 'string') return /^[A-Za-z0-9+/]{1024}$/.test(value) ? value : undefined;
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    const bytes = Array.from(value);
    if (bytes.length === 768 && bytes.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
      return btoa(String.fromCharCode(...bytes));
    }
  }
  return undefined;
}

function moves(value) {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, 12).flatMap(move => {
    if (!move || typeof move !== 'object') return [];
    const name = publicText(move.name, 120);
    if (!name) return [];
    const result = { name };
    const cost = strings(move.cost, 12, 30);
    const effect = publicText(move.effect, 800);
    const damage = Number.isFinite(move.damage) ? move.damage : publicText(move.damage, 20);
    const type = publicText(move.type, 60);
    if (cost) result.cost = cost;
    if (effect !== undefined) result.effect = effect;
    if (damage !== undefined) result.damage = damage;
    if (type !== undefined) result.type = type;
    return [result];
  });
}

function publicCard(record) {
  if (!record || typeof record.id !== 'string' || !ID.test(record.id) || publicText(record.id, 72) === undefined) return null;
  const space = SPACE_BY_ALIAS.get(record.space) || record.space;
  if (!SPACES.has(space)) return null;
  if (space === 'CODE' && !/^(?:CARD|CODE)-\d+$/i.test(record.id)) return null;
  const row = { id: record.id, space, name: space === 'CODE' ? 'Redemption code' : publicText(record.name, 120) ?? '' };
  // Camera filenames here are evidence references, with no directory component.
  if (typeof record.source === 'string' && record.source.length <= 320 &&
      record.source.split(';').every(value => !value.trim() || /^IMG_[\w-]+\.(?:jpeg|jpg|mov|webp|heic|png|mp4)$/i.test(value.trim()))) {
    row.source = record.source;
  }
  if (typeof record.observation_id === 'string' && /^(?:(?:OBS|L\d+)-[A-Z\d-]+)?$/i.test(record.observation_id)) row.observation_id = record.observation_id;
  if (space === 'CODE') return { ...row, status: 'category_only' };
  const notes = publicText(record.notes, 1600);
  if (notes !== undefined) row.notes = notes;
  for (const field of STRING_FIELDS) {
    const valid = publicText(record[field], field === 'position' ? 220 : 160);
    if (valid !== undefined) row[field] = valid;
  }
  const scans = [
    !/photo|crop|physical/i.test(record.imageKind || '') && allowedUrl(record.scan, SCAN_PATHS),
    allowedUrl(record.catalogImage, SCAN_PATHS)
  ];
  const scan = scans.find(Boolean);
  if (scan) {
    row.scan = scan;
    row.imageKind = 'Catalog scan';
  } else {
    delete row.imageKind;
  }
  const catalogUrl = allowedUrl(record.catalogUrl, CATALOG_PATHS);
  if (catalogUrl) row.catalogUrl = catalogUrl;
  const fingerprint = descriptor(record.scanDescriptor);
  if (fingerprint) row.scanDescriptor = fingerprint;
  for (const field of ['price', 'artWidth']) {
    if (Number.isFinite(record[field]) && record[field] >= 0) row[field] = record[field];
  }
  if (Number.isFinite(record.hp) || /^\d{1,4}$/.test(record.hp || '')) row.hp = record.hp;
  if (record.layout && typeof record.layout === 'object') {
    const face = Number(record.layout.face);
    const pocket = Number(record.layout.pocket);
    if (Number.isInteger(face) && face > 0 && face <= 250 && Number.isInteger(pocket) && pocket > 0 && pocket <= 9) {
      row.layout = { face, pocket };
      const time = record.layout.time;
      if ((typeof time === 'number' || typeof time === 'string') && time !== '' && Number.isFinite(Number(time)) && Number(time) >= 0) row.layout.time = Number(time);
      const capturedAt = record.layout.capturedAt;
      if (typeof capturedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(capturedAt)) row.layout.capturedAt = capturedAt;
    }
  }
  const types = strings(record.types, 20, 40);
  const alternatives = strings(record.alternatives, 15, 220);
  if (types) row.types = types;
  if (alternatives) row.alternatives = alternatives;
  for (const field of ['attacks', 'abilities']) {
    const list = moves(record[field]);
    if (list) row[field] = list;
  }
  if (record.variants && typeof record.variants === 'object') {
    row.variants = Object.fromEntries(['firstEdition', 'holo', 'normal', 'reverse', 'wPromo']
      .filter(field => typeof record.variants[field] === 'boolean').map(field => [field, record.variants[field]]));
  }
  return row;
}

function publicCards(cards) {
  if (!Array.isArray(cards)) return null;
  const ids = new Set();
  return cards.flatMap(record => {
    const row = publicCard(record);
    if (!row || ids.has(row.id)) return [];
    ids.add(row.id);
    return [row];
  });
}

function visibleCards(current) {
  return current?.starter ? null : publicCards(current?.cards);
}

function same(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

function mergeRemoteCards(remote, current) {
  const local = new Map((current?.starter ? [] : current?.cards || []).map(row => [row.id, row]));
  const merged = remote.map(row => {
    const prior = local.get(row.id);
    if (!prior) return row;
    local.delete(row.id);
    const result = { ...prior };
    const before = publicCard(prior);
    for (const key of Object.keys(before || {})) {
      if (!Object.hasOwn(row, key) && key !== 'scan' && key !== 'imageKind') delete result[key];
    }
    if (prior.catalogImage && allowedUrl(prior.catalogImage, SCAN_PATHS)) delete result.catalogImage;
    const privateScan = typeof prior.scan === 'string' && (!allowedUrl(prior.scan, SCAN_PATHS) || /photo|crop|physical/i.test(prior.imageKind || ''));
    if (privateScan && row.scan && prior.scan !== row.scan) {
      if (!result.originalPhoto) result.originalPhoto = prior.scan;
      else if (!result.imageUrl) result.imageUrl = prior.scan;
      else if (!result.image_url) result.image_url = prior.scan;
      else result.localScan = prior.scan;
    } else if (!privateScan && !row.scan) {
      delete result.scan;
      delete result.imageKind;
    }
    return Object.assign(result, row);
  });
  return [...merged, ...[...local.values()].filter(row => !publicCard(row))];
}

function withMissingCards(primary, secondary) {
  const ids = new Set(primary.map(row => row.id));
  return [...primary, ...(secondary || []).filter(row => !ids.has(row.id))];
}

// A new device has no common edit baseline. Fill missing fields in either copy;
// overlapping disagreements require a choice instead of overwriting either copy.
function initializeCards(local, remote) {
  const localById = new Map(local.map(row => [row.id, row]));
  let conflict = false;
  const merged = remote.map(row => {
    const localRow = localById.get(row.id);
    if (!localRow) return row;
    for (const key of Object.keys(localRow)) {
      if (Object.hasOwn(row, key) && row[key] !== '' && localRow[key] !== '' && !same(row[key], localRow[key])) conflict = true;
    }
    const filled = Object.fromEntries(Object.entries(localRow).filter(([field, value]) =>
      !Object.hasOwn(row, field) || (row[field] === '' && value !== '')));
    return publicCard({ ...row, ...filled });
  });
  return { cards: withMissingCards(merged, local), conflict };
}

function stringsFromStorage(key, pattern) {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return pattern ? ids(value, pattern) : Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function ids(value, pattern) {
  return Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string' && pattern.test(id) && publicText(id, 72) !== undefined))] : [];
}

const ARI_ID = /^\d{1,3}$/;
function mergeStorage(key, incoming) {
  const before = stringsFromStorage(key);
  const merged = [...new Set([...before, ...incoming])];
  if (incoming.every(id => before.includes(id))) return false;
  localStorage.setItem(key, JSON.stringify(merged));
  return true;
}

async function catches() {
  return {
    ari: stringsFromStorage(ARI_KEY, ARI_ID),
    physical: stringsFromStorage(PHYSICAL_KEY, ID),
    stuffies: ids(await getHostedClaimIds(), HOSTED_ID)
  };
}

async function mergeCatches(incoming) {
  if (!incoming || typeof incoming !== 'object') return false;
  const ari = mergeStorage(ARI_KEY, ids(incoming.ari, ARI_ID));
  const physical = mergeStorage(PHYSICAL_KEY, ids(incoming.physical, ID));
  const stuffies = await mergeHostedClaimIds(ids(incoming.stuffies, HOSTED_ID));
  return ari || physical || stuffies;
}

function validateResponse(response) {
  if (!response || !Number.isSafeInteger(response.revision) || response.revision < 0 ||
      !(response.cards === null || Array.isArray(response.cards)) || typeof response.conflict !== 'boolean') {
    throw new Error('The vault service returned an invalid sync response.');
  }
  return { ...response, cards: publicCards(response.cards) };
}

function snapshot(cards, current) {
  return { ...current, schema_version: 'collector-vault-2', starter: false, cards: mergeRemoteCards(cards, current) };
}

function backup(store, current, revision, remote) {
  store.put({ savedAt: new Date().toISOString(), revision, local: current || null, remote }, BACKUP_KEY);
}

async function syncRequest(db, resolve) {
  const sent = await storage(db, 'readonly', ['current', STATE_KEY], values => ({
    original: values.current?.cards, cards: visibleCards(values.current), state: values[STATE_KEY] || DEFAULT_STATE
  }));
  const state = sent.state;
  const upgrade = !resolve && await originalPhotoImport(sent.original);
  const blocked = state.conflict && !resolve;
  const explicitLocal = Boolean(state.conflict && resolve === 'local');
  const explicitRemote = Boolean(state.conflict && resolve === 'remote');
  const unknownBase = !state.base && !state.initialized;
  // An initial pull establishes the remote revision before uploading anything.
  const candidate = !upgrade && sent.cards && !blocked && !explicitRemote && (!unknownBase || explicitLocal)
    ? withMissingCards(sent.cards, explicitLocal ? state.conflict.cards : state.base) : null;
  const outgoing = candidate?.length && (explicitLocal || !same(candidate, state.base)) ? candidate : null;
  const response = validateResponse(await rpc('sync', {
    revision: upgrade ? -1 : explicitLocal ? state.conflict.revision : state.revision,
    cards: outgoing,
    catches: await catches()
  }));
  const result = await storage(db, 'readwrite', ['current', STATE_KEY], (values, store) => {
    const current = values.current;
    const saved = values[STATE_KEY] || DEFAULT_STATE;
    if (saved.sequence !== state.sequence) return { status: 'pending', revision: saved.revision };
    if (response.revision < state.revision) throw new Error('The vault service returned an older revision.');
    const local = visibleCards(current);
    const localChanged = !same(local, sent.cards);
    let remote = response.cards;
    let base = state.base;
    let conflict = state.conflict;
    let next = null;
    let status = 'synced';
    const sharedIds = new Set(remote?.map(row=>row.id));
    if (upgrade && !localChanged && !response.conflict && remote?.some(row=>row.scan)
        && sent.original.every(row=>sharedIds.has(row.id))) {
      backup(store, current, response.revision, remote);
      next = base = remote;
      conflict = null;
    } else if (response.conflict) {
      if (!blocked || !conflict || response.revision !== conflict.revision) backup(store, current, response.revision, remote);
      conflict = { revision: response.revision, cards: remote };
      status = 'conflict';
    } else if (blocked) {
      if (remote && response.revision > conflict.revision) conflict = { revision: response.revision, cards: remote };
      status = 'conflict';
    } else if (explicitRemote) {
      remote ||= conflict.cards;
      if (!remote || localChanged) {
        backup(store, current, response.revision, remote);
        conflict = { revision: response.revision, cards: remote };
        status = 'conflict';
      } else {
        backup(store, current, response.revision, remote);
        next = base = remote;
        conflict = null;
      }
    } else if (outgoing) {
      base = remote || outgoing;
      conflict = null;
      if (!localChanged) next = base;
      else status = 'pending';
    } else if (remote) {
      if (localChanged || (!unknownBase && local && !same(local, base))) {
        backup(store, current, response.revision, remote);
        conflict = { revision: response.revision, cards: remote };
        status = 'conflict';
      } else if (unknownBase && local) {
        const initial = initializeCards(local, remote);
        if (initial.conflict) {
          backup(store, current, response.revision, remote);
          conflict = { revision: response.revision, cards: remote };
          status = 'conflict';
        } else {
          next = initial.cards;
          if (!same(next, remote)) status = 'pending';
        }
        base = remote;
      } else {
        next = base = remote;
      }
    } else if (unknownBase && local?.length) {
      status = 'pending';
    }
    const changed = Boolean(next && !same(local, next));
    if (changed) store.put(snapshot(next, current), 'current');
    store.put({
      revision: conflict ? state.revision : response.revision,
      initialized: true, base, conflict, sequence: state.sequence + 1
    }, STATE_KEY);
    return { status, revision: conflict?.revision ?? response.revision, changed };
  });
  try {
    return { ...result, changed: await mergeCatches(response.catches) || Boolean(result.changed) };
  } catch (error) {
    return {
      ...result, status: result.status === 'conflict' ? 'conflict' : 'error',
      message: error?.message || 'Synced catches could not be saved in this browser.'
    };
  }
}

async function sync(resolve) {
  if (!hasDevice()) return { status: 'unpaired', changed: false };
  let db;
  let outcome;
  try {
    db = await openVault();
    outcome = await syncRequest(db, resolve);
    if (outcome.status === 'pending' && !resolve) {
      const following = await syncRequest(db);
      outcome = { ...following, changed: outcome.changed || following.changed };
    }
    return outcome;
  } catch (error) {
    const unavailable = error instanceof TypeError || error?.name === 'AbortError' || error?.name === 'TimeoutError' || navigator.onLine === false;
    return { status: unavailable ? 'offline' : 'error', changed: Boolean(outcome?.changed), message: error?.message || 'Sync unavailable.' };
  } finally {
    db?.close();
    if (outcome?.changed) window.dispatchEvent(new CustomEvent('arimon-synced', { detail: outcome }));
  }
}

/**
 * Sync the paired Ari profile. Returns {status, changed, revision?, message?}.
 * Status is unpaired, synced, pending, conflict, offline, or error. Pending
 * indicates edits that arrived during sync and can be retried. Resolve an
 * existing card conflict explicitly with {resolve: 'local'} or {resolve: 'remote'}.
 * Catch IDs always merge and a conflict retains a private local backup.
 */
export function syncNow({ resolve } = {}) {
  if (inFlight) return inFlight;
  const run = () => sync(resolve === 'local' || resolve === 'remote' ? resolve : undefined);
  inFlight = Promise.resolve().then(() => navigator.locks
    ? navigator.locks.request('arimon-profile-sync', run) : run()).finally(() => { inFlight = null; });
  return inFlight;
}

export async function getSyncConflictBackup() {
  const db = await openVault();
  try {
    return await storage(db, 'readonly', [BACKUP_KEY], values => values[BACKUP_KEY] || null);
  } finally {
    db.close();
  }
}
