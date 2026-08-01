import { describe, expect, it } from 'vitest';
import { clearStockroom, loadStockroom, persistStockroom, resetStockroom, validateStockroomState, STOCKROOM_KEY_PREFIX, STOCKROOM_STORAGE_KEY } from './stockroomStorage';
const storage = () => {
  const data = {};
  return {
    get length() { return Object.keys(data).length; },
    key: (index) => Object.keys(data)[index] ?? null,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => { data[key] = String(value); },
    removeItem: (key) => delete data[key],
  };
};
describe('versioned local storage', () => {
  it('initializes once, preserves refreshes, and resets exact seed shape', () => {
    const store = storage(); const first = loadStockroom(store); expect(first.status).toBe('initialized');
    const second = loadStockroom(store); expect(second.status).toBe('loaded');
    persistStockroom({ ...second.state, updatedAt: '2026-02-01' }, store);
    expect(loadStockroom(store).state.updatedAt).toBe('2026-02-01');
    expect(resetStockroom(store).items).toHaveLength(20);
  });
  it('surfaces corrupt/incompatible data and clears only its own key', () => {
    const corrupt = storage(); corrupt.setItem(STOCKROOM_STORAGE_KEY, '{bad'); expect(loadStockroom(corrupt).status).toBe('corrupt'); expect(corrupt.getItem(STOCKROOM_STORAGE_KEY)).toBe('{bad');
    const incompatible = storage(); incompatible.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify({ schemaVersion: 99 })); expect(loadStockroom(incompatible).status).toBe('incompatible');
    const clean = storage(); clean.setItem('unrelated', 'keep'); loadStockroom(clean); clearStockroom(clean); expect(clean.getItem('unrelated')).toBe('keep'); expect(clean.getItem(STOCKROOM_STORAGE_KEY)).toBeNull();
  });
  it('clears every Stockroom-owned key and leaves unrelated keys untouched', () => {
    const store = storage();
    store.setItem('unrelated', 'keep'); store.setItem('other-app:v1', 'keep');
    store.setItem(`${STOCKROOM_KEY_PREFIX}:v0`, 'legacy'); store.setItem(`${STOCKROOM_KEY_PREFIX}:draft`, 'x');
    loadStockroom(store);
    clearStockroom(store);
    expect(store.getItem(STOCKROOM_STORAGE_KEY)).toBeNull();
    expect(store.getItem(`${STOCKROOM_KEY_PREFIX}:v0`)).toBeNull();
    expect(store.getItem(`${STOCKROOM_KEY_PREFIX}:draft`)).toBeNull();
    expect(store.getItem('unrelated')).toBe('keep');
    expect(store.getItem('other-app:v1')).toBe('keep');
  });

  it('rejects malformed persisted data instead of loading it', () => {
    const base = loadStockroom(storage()).state;
    const broken = [
      { ...base, items: base.items.map((item, index) => (index ? item : { ...item, updatedAt: 'not-a-date' })) },
      { ...base, items: base.items.map((item, index) => (index ? item : { ...item, createdAt: undefined })) },
      { ...base, movements: base.movements.map((m, index) => (index ? m : { ...m, createdAt: 'nope' })) },
      { ...base, movements: base.movements.map((m, index) => (index ? m : { ...m, reason: '  ' })) },
      { ...base, movements: base.movements.map((m, index) => (index ? m : { ...m, quantityAfter: m.quantityAfter + 1 })) },
      { ...base, items: [...base.items, { ...base.items[0], id: 'dup-code', code: base.items[0].code.toLowerCase() }] },
    ];
    broken.forEach((state) => expect(validateStockroomState(state)).toBe(false));
    expect(validateStockroomState(base)).toBe(true);
    const store = storage();
    store.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify(broken[0]));
    expect(loadStockroom(store).status).toBe('corrupt');
    expect(store.getItem(STOCKROOM_STORAGE_KEY)).toBe(JSON.stringify(broken[0]));
    expect(() => persistStockroom(broken[2], store)).toThrow(/invalid/i);
  });

  it('reports readable errors when writes fail', () => {
    const full = { length: 0, key: () => null, getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    const valid = loadStockroom(storage()).state;
    expect(() => persistStockroom(valid, full)).toThrow(/storage is unavailable/i);
    expect(() => resetStockroom(full)).toThrow(/storage is unavailable/i);
    expect(() => clearStockroom({ length: 0, key: () => null, removeItem: () => { throw new Error('denied'); } })).toThrow(/storage is unavailable/i);
  });

  it('reports an explicit error status when storage access throws', () => {
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => {} };
    expect(loadStockroom(throwing).status).toBe('error');
    const fullQuota = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    expect(loadStockroom(fullQuota).status).toBe('error');
  });
});
