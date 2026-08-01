import { useEffect, useMemo, useRef, useState } from 'react';
import { inventoryReducer } from './domain/inventoryReducer';
import { getStockStatus, selectInventorySummary, selectInventoryView } from './domain/inventorySelectors';
import { validateInventoryItem } from './domain/inventoryValidation';
import { clearStockroom, loadStockroom, persistStockroom, resetStockroom } from './storage/stockroomStorage';
import { inventoryToCsv } from './export/inventoryCsv';

const now = () => new Date().toISOString();
let sequence = 0;
const id = (prefix) => `${prefix}-${Date.now().toString(36)}-${(sequence += 1).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const emptyItem = () => ({ id: id('item'), code: '', name: '', description: '', category: 'interface', unit: 'unit',
  quantity: 0, minimumQuantity: 0, location: 'Bay A', status: 'active', createdAt: now(), updatedAt: now() });
const formatDate = (value) => {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? 'unknown' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

function Modal({ title, children, onClose, returnFocusTo, focusKey }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [trigger] = useState(() => (typeof returnFocusTo === 'function' || returnFocusTo instanceof HTMLElement ? returnFocusTo : document.activeElement));
  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const handler = (event) => {
      if (event.key === 'Escape') { closeRef.current(); return; }
      if (event.key !== 'Tab' || !ref.current) return;
      const focusable = ref.current.querySelectorAll('button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('keydown', handler);
      const target = typeof trigger === 'function' ? trigger() : trigger;
      if (target instanceof HTMLElement && document.contains(target)) target.focus();
    };
  }, [trigger]);
  useEffect(() => { if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus(); }, [focusKey]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex="-1" ref={ref}>
      <div className="modal-head"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog">×</button></div>
      {children}
    </section>
  </div>;
}

function ItemForm({ initial, items, onSave, onClose }) {
  const [form, setForm] = useState(initial); const [errors, setErrors] = useState({});
  const edit = Boolean(initial.__edit);
  const change = (field, value) => setForm((previous) => ({ ...previous, [field]: field === 'quantity' || field === 'minimumQuantity' ? Number(value) : value }));
  const submit = (event) => {
    event.preventDefault();
    const next = { ...form, quantity: edit ? initial.quantity : 0, updatedAt: now() };
    const validation = validateInventoryItem(next, items, edit ? initial.id : undefined);
    if (Object.keys(validation).length) { setErrors(validation); return; }
    onSave(next, edit);
  };
  return <form onSubmit={submit} className="form-grid" aria-label={edit ? 'Edit item' : 'Create item'}>
    <label>Code<input value={form.code} onChange={(e) => change('code', e.target.value)} autoFocus /></label>
    <label>Name<input value={form.name} onChange={(e) => change('name', e.target.value)} /></label>
    <label>Category<input value={form.category} onChange={(e) => change('category', e.target.value)} /></label>
    <label>Unit<input value={form.unit} onChange={(e) => change('unit', e.target.value)} /></label>
    <label>Location<input value={form.location} onChange={(e) => change('location', e.target.value)} /></label>
    <label>Minimum quantity<input type="number" min="0" step="1" value={form.minimumQuantity} onChange={(e) => change('minimumQuantity', e.target.value)} /></label>
    <label className="wide">Description<textarea rows="3" value={form.description} onChange={(e) => change('description', e.target.value)} /></label>
    {!edit && <p className="form-note wide">New items start at zero. Record an inbound movement after creating the item.</p>}
    {Object.keys(errors).length > 0 && <p className="error wide" role="alert">{Object.values(errors).join(' · ')}</p>}
    <div className="form-actions wide"><button type="submit" className="button button-primary">{edit ? 'Save metadata' : 'Create item'}</button><button type="button" className="button" onClick={onClose}>Cancel</button></div>
  </form>;
}

function MovementForm({ item, onSave, onClose }) {
  const [type, setType] = useState('inbound'); const [quantity, setQuantity] = useState(''); const [reason, setReason] = useState(''); const [error, setError] = useState('');
  const submit = (event) => {
    event.preventDefault(); const amount = Number(quantity);
    if (!Number.isInteger(amount) || (type === 'adjustment' ? amount < 0 : amount <= 0)) { setError(type === 'adjustment' ? 'Enter a non-negative integer.' : 'Enter a positive integer.'); return; }
    if (type === 'outbound' && amount > item.quantity) { setError('Outbound exceeds available stock.'); return; }
    if (!reason.trim()) { setError('A reason is required.'); return; }
    onSave({ type, quantity: amount, reason: reason.trim() });
  };
  return <form onSubmit={submit} className="form-grid" aria-label="Record movement">
    <p className="form-note wide"><strong>{item.name}</strong> · current {item.quantity} {item.unit}</p>
    <label>Movement type<select value={type} onChange={(e) => setType(e.target.value)}><option value="inbound">Inbound</option><option value="outbound">Outbound</option><option value="adjustment">Absolute adjustment</option></select></label>
    <label>{type === 'adjustment' ? 'Resulting quantity' : 'Quantity'}<input type="number" min={type === 'adjustment' ? 0 : 1} step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} autoFocus /></label>
    <label className="wide">Reason<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
    {error && <p className="error wide" role="alert">{error}</p>}
    <div className="form-actions wide"><button className="button button-primary">Record movement</button><button type="button" className="button" onClick={onClose}>Cancel</button></div>
  </form>;
}

function App() {
  const [loaded, setLoaded] = useState(() => loadStockroom());
  const [tab, setTab] = useState('inventory'); const [filters, setFilters] = useState({ itemStatus: 'active', sortBy: 'name', sortDirection: 'asc' });
  const [selectedId, setSelectedId] = useState(null); const [detailView, setDetailView] = useState('detail');
  const [modal, setModal] = useState(null); const [notice, setNotice] = useState('');
  const state = loaded.state;
  const summary = useMemo(() => state && selectInventorySummary(state.items), [state]);
  const visible = useMemo(() => state && selectInventoryView(state.items, filters), [state, filters]);
  const categories = useMemo(() => state ? [...new Set(state.items.map((item) => item.category))].sort() : [], [state]);
  const locations = useMemo(() => state ? [...new Set(state.items.map((item) => item.location))].sort() : [], [state]);
  const selected = state?.items.find((item) => item.id === selectedId);
  const triggerRef = useRef(null);
  const openItem = (item, event) => {
    triggerRef.current = { node: event?.currentTarget ?? null, itemId: item.id, kind: event?.currentTarget?.dataset?.triggerKind ?? 'open' };
    setSelectedId(item.id); setDetailView('detail');
  };
  const resolveTrigger = () => {
    const info = triggerRef.current;
    if (!info) return null;
    if (info.node && document.contains(info.node)) return info.node;
    return document.querySelector(`[data-trigger-item="${info.itemId}"][data-trigger-kind="${info.kind}"]`) || document.querySelector('.table-wrap');
  };
  const closeDetail = () => { setSelectedId(null); setDetailView('detail'); };
  const update = (action) => {
    try { const next = inventoryReducer(state, action); persistStockroom(next); setLoaded({ status: 'loaded', state: next }); setNotice('Saved locally.'); return true; }
    catch (error) { setNotice(error.message); return false; }
  };
  const closeModal = () => setModal(null);
  const saveItem = (item, edit) => {
    const changes = edit ? Object.fromEntries(Object.entries(item).filter(([key]) => !['id', 'status', 'createdAt', 'quantity', '__edit'].includes(key))) : undefined;
    if (update({ type: edit ? 'item/update' : 'item/add', itemId: edit ? item.id : undefined, item: edit ? undefined : item, changes, occurredAt: now() })) {
      if (edit) setDetailView('detail'); else closeModal();
    }
  };
  const recordMovement = (data) => {
    const target = state.items.find((entry) => entry.id === selectedId);
    if (!target) { setNotice('That item no longer exists.'); closeDetail(); return; }
    if (target.status === 'archived') { setNotice('Item is archived and cannot receive stock movements.'); setDetailView('detail'); return; }
    if (update({ type: `stock/${data.type}`, itemId: target.id, quantity: data.quantity, reason: data.reason, movementId: id('movement'), occurredAt: now() })) setDetailView('detail');
  };
  const download = () => {
    if (!visible.length) { setNotice('There are no rows to export.'); return; }
    const url = URL.createObjectURL(new Blob([`\ufeff${inventoryToCsv(visible)}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `stockroom-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.style.display = 'none'; document.body.appendChild(anchor); anchor.click();
    setTimeout(() => { anchor.remove(); URL.revokeObjectURL(url); }, 0);
    setNotice(`${visible.length} rows exported.`);
  };
  const reset = () => {
    if (!window.confirm('Reset the demo? All local Stockroom changes will be lost.')) return;
    try { setLoaded({ status: 'loaded', state: resetStockroom() }); setSelectedId(null); setDetailView('detail'); setModal(null); setNotice('Demo restored.'); }
    catch (error) { setNotice(error.message); }
  };
  const clear = () => {
    if (!window.confirm('Clear all Stockroom data from this browser?')) return;
    try { clearStockroom(); setLoaded({ status: 'cleared', state: null }); setSelectedId(null); setDetailView('detail'); setModal(null); }
    catch (error) { setNotice(error.message); }
  };
  if (!state) return <main className="app-shell recovery"><p className="eyebrow">STOCKROOM / RECOVERY</p><h1>Stockroom of Signals</h1>{loaded.status === 'cleared' ? <><p>No Stockroom data remains in this browser.</p><button className="button button-primary" onClick={() => setLoaded(loadStockroom())}>Load demo seed</button></> : loaded.status === 'error' ? <><p role="alert">Browser storage is unavailable, so the Stockroom cannot save or load data.</p><p>Enable local storage (or leave private mode) and retry.</p><button className="button button-primary" onClick={() => setLoaded(loadStockroom())}>Retry</button></> : <><p role="alert">Local data is {loaded.status === 'corrupt' ? 'corrupted or incomplete' : 'incompatible with this version'}.</p><p>The stored value is preserved. Load the demo seed only to replace it.</p><button className="button button-primary" onClick={() => setLoaded({ status: 'loaded', state: resetStockroom() })}>Load demo seed</button></>}</main>;
  return <main className="app-shell">
    <header className="topbar"><div><p className="eyebrow">FIELD INVENTORY / LOCAL INSTRUMENT</p><h1>Stockroom <span>of Signals</span></h1><p className="boundary">Fictitious demo data · stored in this browser · no server or shared sync</p></div><button className="button button-primary" onClick={() => setModal({ type: 'item', item: emptyItem() })}>＋ New item</button></header>
    <nav className="tabs" aria-label="Stockroom sections"><button className={tab === 'inventory' ? 'active' : ''} onClick={() => setTab('inventory')}>Inventory</button><button className={tab === 'log' ? 'active' : ''} onClick={() => setTab('log')}>Movement log <span>{state.movements.length}</span></button><button className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>Local data</button></nav>
    {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notice">×</button></div>}
    {tab === 'inventory' && <><section className="summary" aria-label="Inventory summary"><div><small>ACTIVE ITEMS</small><strong>{summary.activeItems}</strong></div><div><small>TOTAL UNITS</small><strong>{summary.totalQuantity}</strong></div><div className="signal signal-red"><small>OUT OF STOCK</small><strong>{summary.outOfStock}</strong></div><div className="signal signal-amber"><small>LOW STOCK</small><strong>{summary.lowStock}</strong></div></section>
      <section className="toolbar"><label className="search">Search inventory<input type="search" placeholder="Name or code" value={filters.search || ''} onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></label><label>Category<select value={filters.category || ''} onChange={(e) => setFilters({ ...filters, category: e.target.value })}><option value="">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label>Location<select value={filters.location || ''} onChange={(e) => setFilters({ ...filters, location: e.target.value })}><option value="">All locations</option>{locations.map((value) => <option key={value}>{value}</option>)}</select></label><label>Stock status<select value={filters.stockStatus || ''} onChange={(e) => setFilters({ ...filters, stockStatus: e.target.value })}><option value="">All stock</option><option value="out">Out of stock</option><option value="low">Low</option><option value="healthy">Healthy</option></select></label><label>View<select value={filters.itemStatus} onChange={(e) => setFilters({ ...filters, itemStatus: e.target.value })}><option value="active">Active</option><option value="archived">Archived</option><option value="all">All items</option></select></label><label>Sort<select value={filters.sortBy} onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}><option value="name">Name</option><option value="code">Code</option><option value="quantity">Quantity</option><option value="updatedAt">Updated</option></select></label><button className="button button-small" onClick={() => setFilters((previous) => ({ itemStatus: 'active', sortBy: 'name', sortDirection: 'asc', logItem: previous.logItem, logType: previous.logType }))}>Clear</button><button className="button button-small" onClick={download}>Export CSV</button></section>
      <div className="result-meta"><span>{visible.length} of {state.items.filter((item) => filters.itemStatus === 'all' || item.status === filters.itemStatus).length} items shown</span><button className="sort-toggle" aria-label={`Sort direction: ${filters.sortDirection === 'asc' ? 'ascending' : 'descending'}`} onClick={() => setFilters({ ...filters, sortDirection: filters.sortDirection === 'asc' ? 'desc' : 'asc' })}>Sort {filters.sortDirection === 'asc' ? '↑' : '↓'}</button></div>
      {!visible.length ? <div className="empty"><strong>{state.items.length ? 'No signals match these filters.' : 'Inventory is empty.'}</strong><p>{state.items.length ? 'Use the Clear button in the toolbar above to reset filters.' : 'Go to the Local data tab and reset the demo to reload the seed.'}</p></div> : <div className="table-wrap" tabIndex="0" role="region" aria-label="Inventory table"><table><thead><tr><th>Code</th><th>Item</th><th>Category</th><th>Location</th><th className="numeric">Quantity</th><th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>{visible.map((item) => <tr key={item.id} className={selectedId === item.id ? 'selected' : ''}><td className="code">{item.code}</td><td><button className="item-link" data-trigger-item={item.id} data-trigger-kind="name" onClick={(event) => openItem(item, event)}>{item.name}</button><small>{item.description}</small></td><td>{item.category}</td><td>{item.location}</td><td className="numeric"><strong>{item.quantity}</strong> <small>{item.unit}</small><small className="minimum">min {item.minimumQuantity}</small></td><td><span className={`badge badge-${getStockStatus(item)}`}>{getStockStatus(item)}</span>{item.status === 'archived' && <span className="badge badge-archived">archived</span>}</td><td><button className="row-action" data-trigger-item={item.id} data-trigger-kind="open" onClick={(event) => openItem(item, event)}>Open</button></td></tr>)}</tbody></table></div>}
      {selected && <Modal title={detailView === 'movement' ? `Record stock movement · ${selected.name}` : detailView === 'edit' ? `Edit metadata · ${selected.name}` : selected.name} onClose={closeDetail} returnFocusTo={resolveTrigger} focusKey={`${detailView}:${selected.status}:${selected.updatedAt}`}>
        {detailView === 'movement' ? <MovementForm item={selected} onSave={recordMovement} onClose={() => setDetailView('detail')} />
          : detailView === 'edit' ? <ItemForm initial={{ ...selected, __edit: true }} items={state.items} onSave={saveItem} onClose={() => setDetailView('detail')} />
            : <div className="detail"><p className="eyebrow">{selected.code} / {selected.status}</p><p>{selected.description}</p><dl><div><dt>Quantity</dt><dd>{selected.quantity} {selected.unit}</dd></div><div><dt>Minimum</dt><dd>{selected.minimumQuantity}</dd></div><div><dt>Category</dt><dd>{selected.category}</dd></div><div><dt>Location</dt><dd>{selected.location}</dd></div><div><dt>Updated</dt><dd>{formatDate(selected.updatedAt)}</dd></div></dl><div className="detail-actions">{selected.status === 'active' && <button className="button button-primary" onClick={() => setDetailView('movement')}>Record movement</button>}<button className="button" onClick={() => setDetailView('edit')}>Edit metadata</button><button className="button" onClick={() => update({ type: selected.status === 'active' ? 'item/archive' : 'item/restore', itemId: selected.id, occurredAt: now() })}>{selected.status === 'active' ? 'Archive item' : 'Restore item'}</button><button className="button" onClick={closeDetail}>Close</button></div>{selected.status === 'archived' && <p className="form-note">Archived items remain in history and cannot receive stock movements.</p>}</div>}
      </Modal>}
    </>}
    {tab === 'log' && <section className="log-section"><div className="section-heading"><div><p className="eyebrow">AUDIT TRAIL</p><h2>Movement log</h2></div><label>Item<select value={filters.logItem || ''} onChange={(e) => setFilters({ ...filters, logItem: e.target.value })}><option value="">All items</option>{state.items.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label><label>Type<select value={filters.logType || ''} onChange={(e) => setFilters({ ...filters, logType: e.target.value })}><option value="">All types</option><option value="inbound">Inbound</option><option value="outbound">Outbound</option><option value="adjustment">Adjustment</option></select></label></div>{!state.movements.filter((m) => (!filters.logItem || m.itemId === filters.logItem) && (!filters.logType || m.type === filters.logType)).length ? <div className="empty">No movements match these filters.</div> : <div className="log-list" aria-label="Movement log">{state.movements.slice().reverse().filter((m) => (!filters.logItem || m.itemId === filters.logItem) && (!filters.logType || m.type === filters.logType)).map((movement) => { const item = state.items.find((candidate) => candidate.id === movement.itemId); return <article key={movement.id} className="log-entry"><span className={`badge badge-${movement.type}`}>{movement.type}</span><strong>{item?.name || movement.itemId}</strong><span className={movement.quantityDelta >= 0 ? 'delta-positive' : 'delta-negative'}>{movement.quantityDelta >= 0 ? '+' : ''}{movement.quantityDelta}</span><span className="log-range">{movement.quantityBefore} → {movement.quantityAfter}</span><span className="log-reason">{movement.reason}</span><time>{formatDate(movement.createdAt)}</time></article>; })}</div>}</section>}
    {tab === 'data' && <section className="data-panel"><p className="eyebrow">STORAGE BOUNDARY</p><h2>Local data</h2><p>This instrument keeps fictional inventory in <code>stockroom-of-signals:v1</code> on this browser only. Nothing is sent to a server or shared with another user.</p><p className="form-note">Last updated {formatDate(state.updatedAt)}. Reset restores the exact demo seed; clear removes only Stockroom data.</p><div className="detail-actions"><button className="button" onClick={reset}>Reset demo</button><button className="button button-danger" onClick={clear}>Clear all local data</button></div></section>}
    {modal?.type === 'item' && <Modal title="Create inventory item" onClose={closeModal}><ItemForm initial={modal.item} items={state.items} onSave={saveItem} onClose={closeModal} /></Modal>}
  </main>;
}
export default App;
