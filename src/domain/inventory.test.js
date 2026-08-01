import { describe, expect, it } from 'vitest';
import { inventoryReducer } from './inventoryReducer';
import { getStockStatus, selectInventorySummary, selectInventoryView } from './inventorySelectors';
import { validateInventoryItem } from './inventoryValidation';

const item = { id: 'i1', code: 'SIG-1', name: 'Probe', description: '', category: 'signal', unit: 'unit', quantity: 5, minimumQuantity: 2, location: 'Bay A', status: 'active', createdAt: '2026-01-01', updatedAt: '2026-01-01' };
const state = { schemaVersion: 1, items: [item], movements: [], initializedAt: '2026-01-01', updatedAt: '2026-01-01' };
const meta = { itemId: 'i1', movementId: 'm1', reason: 'test', occurredAt: '2026-02-01' };

describe('inventory domain', () => {
  it('records immutable inbound, outbound, and absolute adjustment movements', () => {
    const inbound = inventoryReducer(state, { type: 'stock/inbound', quantity: 2, ...meta });
    expect(inbound.items[0].quantity).toBe(7);
    expect(inbound.movements[0]).toMatchObject({ quantityBefore: 5, quantityAfter: 7, quantityDelta: 2 });
    expect(state.items[0].quantity).toBe(5);
    const outbound = inventoryReducer(state, { type: 'stock/outbound', quantity: 2, ...meta });
    expect(outbound.movements[0].quantityDelta).toBe(-2);
    expect(inventoryReducer(state, { type: 'stock/adjustment', quantity: 0, ...meta }).items[0].quantity).toBe(0);
  });
  it('rejects negative inventory, archived movements, duplicate codes, and quantity edits', () => {
    expect(() => inventoryReducer(state, { type: 'stock/outbound', quantity: 6, ...meta })).toThrow(/negative|insufficient/i);
    const archived = inventoryReducer(state, { type: 'item/archive', itemId: 'i1', occurredAt: '2026-02-01' });
    expect(() => inventoryReducer(archived, { type: 'stock/inbound', quantity: 1, ...meta })).toThrow(/archived/i);
    expect(() => inventoryReducer(state, { type: 'item/add', item: { ...item, id: 'i2', code: 'sig-1' }, occurredAt: '2026-02-01' })).toThrow(/unique/i);
    expect(() => inventoryReducer(state, { type: 'item/update', itemId: 'i1', changes: { quantity: 99 }, occurredAt: '2026-02-01' })).toThrow(/quantity/i);
  });
  it('filters and sorts without mutating source items', () => {
    expect(getStockStatus({ ...item, quantity: 0 })).toBe('out');
    expect(selectInventoryView([item, { ...item, id: 'i2', code: 'A-2', name: 'Adapter', quantity: 1, minimumQuantity: 2 }], { search: 'adapter' })[0].id).toBe('i2');
    const source = [item, { ...item, id: 'i2', code: 'A-2', name: 'Adapter' }];
    expect(selectInventoryView(source, { itemStatus: 'all', sortBy: 'code' }).map((x) => x.code)).toEqual(['A-2', 'SIG-1']);
    expect(source[0].id).toBe('i1');
    expect(selectInventorySummary([item, { ...item, id: 'i2', quantity: 0 }])).toMatchObject({ activeItems: 2, totalQuantity: 5, outOfStock: 1 });
  });
  it('rejects unknown stock actions instead of treating them as adjustments', () => {
    expect(() => inventoryReducer(state, { type: 'stock/bogus', quantity: 0, ...meta })).toThrow(/unknown stock action/i);
    expect(() => inventoryReducer(state, { type: 'stock/transfer', quantity: 3, ...meta })).toThrow(/unknown stock action/i);
  });
  it('rejects duplicate movement ids, missing item payloads, and unknown items', () => {
    const inbound = inventoryReducer(state, { type: 'stock/inbound', quantity: 2, ...meta });
    expect(() => inventoryReducer(inbound, { type: 'stock/inbound', quantity: 1, ...meta })).toThrow(/movement id already exists/i);
    expect(() => inventoryReducer(state, { type: 'item/add', occurredAt: '2026-02-01' })).toThrow(/item is required/i);
    expect(() => inventoryReducer(state, { type: 'stock/inbound', quantity: 1, ...meta, itemId: 'nope' })).toThrow(/item not found/i);
    expect(inventoryReducer(state, { type: 'unrelated/noop' })).toBe(state);
  });
  it('keeps metadata edits immutable for identity, status and quantity', () => {
    const changes = [{ id: 'x' }, { status: 'archived' }, { createdAt: '2020-01-01' }, { quantity: 1 }];
    changes.forEach((change) => {
      expect(() => inventoryReducer(state, { type: 'item/update', itemId: 'i1', changes: change, occurredAt: '2026-02-01' })).toThrow();
    });
    const edited = inventoryReducer(state, { type: 'item/update', itemId: 'i1', changes: { name: 'Probe II', code: '  SIG-1  ' }, occurredAt: '2026-02-01' });
    expect(edited.items[0]).toMatchObject({ name: 'Probe II', code: 'SIG-1', quantity: 5, status: 'active', createdAt: '2026-01-01', updatedAt: '2026-02-01' });
    expect(state.items[0].name).toBe('Probe');
  });
  it('sorts quantities numerically and updated timestamps chronologically', () => {
    const rows = [{ ...item, id: 'a', code: 'A', quantity: 9, updatedAt: '2026-03-02T00:00:00.000Z' },
      { ...item, id: 'b', code: 'B', quantity: 10, updatedAt: '2026-01-02T00:00:00.000Z' },
      { ...item, id: 'c', code: 'C', quantity: 100, updatedAt: '2026-02-02T00:00:00.000Z' }];
    expect(selectInventoryView(rows, { sortBy: 'quantity' }).map((x) => x.quantity)).toEqual([9, 10, 100]);
    expect(selectInventoryView(rows, { sortBy: 'quantity', sortDirection: 'desc' }).map((x) => x.quantity)).toEqual([100, 10, 9]);
    expect(selectInventoryView(rows, { sortBy: 'updatedAt' }).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(selectInventoryView(rows, { search: ' PROBE ' })).toHaveLength(3);
  });
  it('excludes archived items from summary signals and default view', () => {
    const rows = [item, { ...item, id: 'i2', code: 'Z-9', quantity: 0, status: 'archived' }];
    expect(selectInventorySummary(rows)).toMatchObject({ activeItems: 1, totalQuantity: 5, outOfStock: 0, lowStock: 0, healthy: 1 });
    expect(selectInventoryView(rows, {}).map((x) => x.id)).toEqual(['i1']);
    expect(selectInventoryView(rows, { itemStatus: 'archived' }).map((x) => x.id)).toEqual(['i2']);
    expect(getStockStatus({ ...item, quantity: 2, minimumQuantity: 2 })).toBe('low');
  });
  it('validates required fields and case-insensitive codes', () => {
    expect(validateInventoryItem({ ...item, code: '' }, [])).toHaveProperty('code');
    expect(validateInventoryItem({ ...item, id: 'i2', code: 'sig-1' }, [item]).code).toMatch(/unique/i);
  });
});
