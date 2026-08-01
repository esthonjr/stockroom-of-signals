export function getStockStatus(item) {
  if (item.quantity === 0) return 'out';
  if (item.quantity <= item.minimumQuantity) return 'low';
  return 'healthy';
}

export function selectInventoryView(items, filters = {}) {
  const { search = '', category = '', location = '', stockStatus = '', itemStatus = 'active',
    sortBy = 'name', sortDirection = 'asc' } = filters;
  const query = search.trim().toLowerCase();
  return items.filter((item) => {
    if (itemStatus !== 'all' && item.status !== itemStatus) return false;
    if (query && !`${item.name} ${item.code}`.toLowerCase().includes(query)) return false;
    if (category && item.category !== category) return false;
    if (location && item.location !== location) return false;
    if (stockStatus && getStockStatus(item) !== stockStatus) return false;
    return true;
  }).slice().sort((a, b) => {
    const av = String(a[sortBy] ?? '').toLowerCase();
    const bv = String(b[sortBy] ?? '').toLowerCase();
    const result = av.localeCompare(bv, undefined, { numeric: true });
    return sortDirection === 'desc' ? -result : result;
  });
}

export function selectInventorySummary(items) {
  const active = items.filter((item) => item.status === 'active');
  const summary = { activeItems: active.length, totalQuantity: 0, outOfStock: 0, lowStock: 0, healthy: 0 };
  active.forEach((item) => {
    summary.totalQuantity += item.quantity;
    summary[`${getStockStatus(item) === 'out' ? 'outOfStock' : getStockStatus(item) === 'low' ? 'lowStock' : 'healthy'}`] += 1;
  });
  return summary;
}
