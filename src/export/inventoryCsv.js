const neutralize = (value) => {
  const text = String(value ?? '');
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
};
export const CSV_COLUMNS = ['Code', 'Name', 'Category', 'Location', 'Quantity', 'Minimum', 'Unit', 'Status', 'Updated'];
const escapeCell = (value) => `"${neutralize(value).replaceAll('"', '""')}"`;
export function inventoryToCsv(items) {
  return [CSV_COLUMNS, ...items.map((item) => [item.code, item.name, item.category, item.location, item.quantity,
    item.minimumQuantity, item.unit, item.status, item.updatedAt])].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}
