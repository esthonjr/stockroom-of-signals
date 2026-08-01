export function validateInventoryItem(item, allItems = [], currentId) {
  const errors = {};
  if (!item || typeof item !== 'object') return { item: 'Item is required' };
  const required = ['code', 'name', 'category', 'unit', 'location'];
  required.forEach((field) => {
    if (typeof item[field] !== 'string' || !item[field].trim()) errors[field] = `${field} is required`;
  });
  if (!Number.isInteger(item.quantity) || item.quantity < 0) errors.quantity = 'Quantity must be a non-negative integer';
  if (!Number.isInteger(item.minimumQuantity) || item.minimumQuantity < 0) errors.minimumQuantity = 'Minimum must be a non-negative integer';
  if (!['active', 'archived'].includes(item.status)) errors.status = 'Status must be active or archived';
  if (!errors.code && allItems.some((other) => other.id !== (currentId || item.id)
    && other.code?.trim().toLowerCase() === item.code.trim().toLowerCase())) {
    errors.code = 'Code must be unique (case-insensitive)';
  }
  return errors;
}
