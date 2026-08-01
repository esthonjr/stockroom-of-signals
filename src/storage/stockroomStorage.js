import seedInventory from '../data/seedInventory.json';
import seedMovements from '../data/seedMovements.json';

export const STOCKROOM_KEY_PREFIX = 'stockroom-of-signals';
export const STOCKROOM_STORAGE_KEY = `${STOCKROOM_KEY_PREFIX}:v1`;
export const STOCKROOM_SCHEMA_VERSION = 1;

const isTimestamp = (value) => typeof value === 'string' && !!value.trim() && !Number.isNaN(new Date(value).getTime());

export function validateStockroomState(state) {
  if (!state || state.schemaVersion !== STOCKROOM_SCHEMA_VERSION || !Array.isArray(state.items) || !Array.isArray(state.movements)
    || typeof state.initializedAt !== 'string' || typeof state.updatedAt !== 'string') return false;
  const ids = new Set(); const codes = new Set();
  for (const item of state.items) {
    if (!item?.id || !item?.code || !item?.name || !item?.category || !item?.unit || !item?.location
      || !Number.isInteger(item.quantity) || item.quantity < 0 || !Number.isInteger(item.minimumQuantity) || item.minimumQuantity < 0
      || !['active', 'archived'].includes(item.status) || ids.has(item.id) || codes.has(item.code.trim().toLowerCase())
      || !isTimestamp(item.createdAt) || !isTimestamp(item.updatedAt)) return false;
    ids.add(item.id); codes.add(item.code.trim().toLowerCase());
  }
  const latest = new Map(); const movementIds = new Set();
  for (const movement of state.movements) {
    if (!movement?.id || !ids.has(movement.itemId) || movementIds.has(movement.id)
      || !['inbound', 'outbound', 'adjustment'].includes(movement.type)
      || ![movement.quantityDelta, movement.quantityBefore, movement.quantityAfter].every(Number.isInteger)
      || movement.quantityBefore < 0 || movement.quantityAfter < 0
      || movement.quantityBefore + movement.quantityDelta !== movement.quantityAfter
      || typeof movement.reason !== 'string' || !movement.reason.trim() || !isTimestamp(movement.createdAt)) return false;
    const previous = latest.get(movement.itemId);
    if (previous && (previous.quantityAfter !== movement.quantityBefore || movement.createdAt < previous.createdAt)) return false;
    latest.set(movement.itemId, movement); movementIds.add(movement.id);
  }
  return state.items.every((item) => !latest.has(item.id) || latest.get(item.id).quantityAfter === item.quantity);
}
const seedState = () => {
  const now = new Date().toISOString();
  return { schemaVersion: STOCKROOM_SCHEMA_VERSION, items: seedInventory.map((item) => ({ ...item })),
    movements: seedMovements.map((movement) => ({ ...movement })), initializedAt: now, updatedAt: now };
};
export function loadStockroom(storage = window.localStorage) {
  let raw;
  try { raw = storage.getItem(STOCKROOM_STORAGE_KEY); }
  catch { return { status: 'error', state: null }; }
  if (raw === null) {
    const state = seedState();
    try { storage.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify(state)); }
    catch { return { status: 'error', state: null }; }
    return { status: 'initialized', state };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion !== STOCKROOM_SCHEMA_VERSION) return { status: 'incompatible', state: null };
    return validateStockroomState(parsed) ? { status: 'loaded', state: parsed } : { status: 'corrupt', state: null };
  } catch { return { status: 'corrupt', state: null }; }
}
export function persistStockroom(state, storage = window.localStorage) {
  if (!validateStockroomState(state)) throw new Error('Cannot persist invalid Stockroom state');
  try { storage.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new Error('Browser storage is unavailable, so this change was not saved.'); }
}
export function resetStockroom(storage = window.localStorage) {
  const state = seedState();
  try { storage.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new Error('Browser storage is unavailable, so the demo could not be restored.'); }
  return state;
}
export function stockroomKeys(storage = window.localStorage) {
  const keys = new Set([STOCKROOM_STORAGE_KEY]);
  try {
    const count = typeof storage.length === 'number' ? storage.length : 0;
    for (let index = 0; index < count; index += 1) {
      const key = storage.key?.(index);
      if (typeof key === 'string' && key.startsWith(`${STOCKROOM_KEY_PREFIX}:`)) keys.add(key);
    }
  } catch { /* enumeration unavailable: fall back to the known key */ }
  return [...keys];
}
export function clearStockroom(storage = window.localStorage) {
  try { stockroomKeys(storage).forEach((key) => storage.removeItem(key)); }
  catch { throw new Error('Browser storage is unavailable, so local data could not be cleared.'); }
}
