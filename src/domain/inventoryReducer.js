import { validateInventoryItem } from './inventoryValidation';

const text = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required`);
  return value.trim();
};
const findItem = (state, id) => {
  const item = state.items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Item not found: ${id}`);
  return item;
};
const metadata = (state, action) => {
  text(action.movementId, 'Movement ID');
  text(action.occurredAt, 'Movement timestamp');
  text(action.reason, 'Movement reason');
  if (state.movements.some((movement) => movement.id === action.movementId)) throw new Error('Movement ID already exists');
};
const appendMovement = (state, item, action, type, after) => ({
  ...state,
  items: state.items.map((candidate) => candidate.id === item.id
    ? { ...candidate, quantity: after, updatedAt: action.occurredAt } : candidate),
  movements: [...state.movements, {
    id: action.movementId, itemId: item.id, type, quantityDelta: after - item.quantity,
    quantityBefore: item.quantity, quantityAfter: after, reason: action.reason.trim(), createdAt: action.occurredAt,
  }],
  updatedAt: action.occurredAt,
});

export function inventoryReducer(state, action) {
  if (!action?.type) return state;
  if (action.type.startsWith('stock/')) {
    const item = findItem(state, action.itemId);
    if (item.status === 'archived') throw new Error('Item is archived');
    metadata(state, action);
    if (action.type === 'stock/inbound') {
      if (!Number.isInteger(action.quantity) || action.quantity <= 0) throw new Error('Inbound quantity must be a positive integer');
      return appendMovement(state, item, action, 'inbound', item.quantity + action.quantity);
    }
    if (action.type === 'stock/outbound') {
      if (!Number.isInteger(action.quantity) || action.quantity <= 0) throw new Error('Outbound quantity must be a positive integer');
      if (action.quantity > item.quantity) throw new Error('Insufficient stock: outbound would result in negative inventory');
      return appendMovement(state, item, action, 'outbound', item.quantity - action.quantity);
    }
    if (action.type !== 'stock/adjustment') throw new Error(`Unknown stock action: ${action.type}`);
    if (!Number.isInteger(action.quantity) || action.quantity < 0) throw new Error('Adjustment quantity must be a non-negative integer');
    return appendMovement(state, item, action, 'adjustment', action.quantity);
  }
  if (action.type === 'item/add') {
    text(action.occurredAt, 'Item timestamp');
    if (!action.item || typeof action.item !== 'object') throw new Error('Item is required');
    text(action.item.id, 'Item ID');
    if (state.items.some((item) => item.id === action.item.id)) throw new Error('Item ID already exists');
    const errors = validateInventoryItem(action.item, state.items);
    if (Object.keys(errors).length) throw new Error(Object.values(errors).join('; '));
    return { ...state, items: [...state.items, { ...action.item, code: action.item.code.trim() }], updatedAt: action.occurredAt };
  }
  if (action.type === 'item/update') {
    const item = findItem(state, action.itemId);
    text(action.occurredAt, 'Item timestamp');
    if (!action.changes || 'quantity' in action.changes) throw new Error('Metadata edits cannot change quantity');
    if (['id', 'status', 'createdAt'].some((field) => field in action.changes)) throw new Error('Identity and status are not metadata');
    const candidate = { ...item, ...action.changes };
    const errors = validateInventoryItem(candidate, state.items, item.id);
    if (Object.keys(errors).length) throw new Error(Object.values(errors).join('; '));
    return { ...state, items: state.items.map((entry) => entry.id === item.id
      ? { ...candidate, code: candidate.code.trim(), updatedAt: action.occurredAt } : entry), updatedAt: action.occurredAt };
  }
  if (action.type === 'item/archive' || action.type === 'item/restore') {
    findItem(state, action.itemId); text(action.occurredAt, 'Item timestamp');
    const status = action.type === 'item/archive' ? 'archived' : 'active';
    return { ...state, items: state.items.map((item) => item.id === action.itemId
      ? { ...item, status, updatedAt: action.occurredAt } : item), updatedAt: action.occurredAt };
  }
  return state;
}
