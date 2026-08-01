import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import App from './App.jsx';
import { STOCKROOM_STORAGE_KEY } from './storage/stockroomStorage';
import seedInventory from './data/seedInventory.json';
import seedMovements from './data/seedMovements.json';

beforeEach(() => { cleanup(); window.localStorage.clear(); window.confirm = () => true; });

describe('App keyboard and focus behavior', () => {
  it('opens the create dialog, closes on Escape, and returns focus to the trigger', () => {
    render(<App />);
    const trigger = screen.getByRole('button', { name: /new item/i });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('creates an item at quantity zero and rejects duplicate codes case-insensitively', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /new item/i }));
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'sig-001' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Dup' } });
    fireEvent.click(screen.getByRole('button', { name: /create item/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/unique/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'NEW-100' } });
    fireEvent.click(screen.getByRole('button', { name: /create item/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    const created = stored.items.find((entry) => entry.code === 'NEW-100');
    expect(created.quantity).toBe(0);
  });

  it('hides the movement action for archived items and shows the blocked note', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('View'), { target: { value: 'archived' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]);
    expect(screen.queryByRole('button', { name: /record movement/i })).not.toBeInTheDocument();
    expect(screen.getByText(/cannot receive stock movements/i)).toBeInTheDocument();
  });

  it('clear filters restores the full active view and updates the filtered count', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Search inventory'), { target: { value: 'zzz-no-match' } });
    expect(screen.getByText(/no signals match/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText(/no signals match/i)).not.toBeInTheDocument();
    expect(screen.getByText(/of \d+ items shown/)).toBeInTheDocument();
  });

  it('opens the item detail in a modal dialog from click and keyboard, and returns focus to the trigger', () => {
    render(<App />);
    const openButtons = screen.getAllByRole('button', { name: 'Open' });
    [0, Math.floor(openButtons.length / 2), openButtons.length - 1].forEach((index) => {
      const trigger = screen.getAllByRole('button', { name: 'Open' })[index];
      const name = trigger.closest('tr').querySelector('.item-link').textContent;
      fireEvent.click(trigger);
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(within(dialog).getByRole('heading', { name })).toBeInTheDocument();
      expect(dialog.contains(document.activeElement)).toBe(true);
      ['Record movement', 'Edit metadata', 'Archive item', 'Close'].forEach((label) => {
        expect(within(dialog).getByRole('button', { name: label })).toBeInTheDocument();
      });
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(trigger);
    });

    const link = document.querySelector('.item-link');
    link.focus();
    fireEvent.keyDown(link, { key: 'Enter' });
    fireEvent.click(link);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: link.textContent })).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(link);

    const closeTrigger = screen.getAllByRole('button', { name: 'Open' })[0];
    fireEvent.click(closeTrigger);
    fireEvent.mouseDown(document.querySelector('.modal-backdrop'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(closeTrigger);
  });

  it('keeps the item detail dialog open and identified when a movement or edit sub-view is used', () => {
    render(<App />);
    const trigger = screen.getAllByRole('button', { name: 'Open' })[0];
    const name = trigger.closest('tr').querySelector('.item-link').textContent;
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Record movement' }));
    expect(screen.getByRole('dialog')).toContainElement(screen.getByLabelText('Movement type'));
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name })).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Edit metadata' }));
    expect(screen.getByRole('form', { name: 'Edit item' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name })).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive item' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Restore item' })).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore item' }));
    dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement.dataset.triggerItem).toBe(trigger.dataset.triggerItem);
    expect(document.activeElement.dataset.triggerKind).toBe('open');
  });

  it('shows an explicit recovery state for corrupt storage without overwriting it', () => {
    window.localStorage.setItem(STOCKROOM_STORAGE_KEY, '{broken');
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent(/corrupted/i);
    expect(window.localStorage.getItem(STOCKROOM_STORAGE_KEY)).toBe('{broken');
    fireEvent.click(screen.getByRole('button', { name: /load demo seed/i }));
    expect(screen.getByText(/of \d+ items shown/)).toBeInTheDocument();
  });

  it('records a movement, keeps an append-only log, and blocks negative stock', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /record movement/i }));
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'intake' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^record movement$/i }));
    expect(screen.queryByLabelText('Movement type')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    const movement = stored.movements[stored.movements.length - 1];
    expect(movement).toMatchObject({ type: 'inbound', quantityDelta: 3, reason: 'intake' });
    expect(movement.quantityBefore + 3).toBe(movement.quantityAfter);

    fireEvent.click(screen.getByRole('button', { name: /record movement/i }));
    fireEvent.change(screen.getByLabelText('Movement type'), { target: { value: 'outbound' } });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '99999' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'too much' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^record movement$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds available stock/i);
    const after = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    expect(after.movements).toHaveLength(stored.movements.length);
  });

  it('does not change quantity, status or createdAt when metadata is edited', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]);
    const before = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    fireEvent.click(screen.getByRole('button', { name: /edit metadata/i }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Renamed Signal' } });
    fireEvent.click(screen.getByRole('button', { name: /save metadata/i }));
    const stored = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    const renamed = stored.items.find((entry) => entry.name === 'Renamed Signal');
    const original = before.items.find((entry) => entry.id === renamed.id);
    expect(renamed.quantity).toBe(original.quantity);
    expect(renamed.status).toBe(original.status);
    expect(renamed.createdAt).toBe(original.createdAt);
    expect(stored.movements).toEqual(before.movements);
  });

  it('archives and restores an item without mutating the movement log', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]);
    const before = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    fireEvent.click(screen.getByRole('button', { name: /archive item/i }));
    expect(screen.queryByRole('button', { name: /record movement/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /restore item/i }));
    expect(screen.getByRole('button', { name: /record movement/i })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY)).movements).toEqual(before.movements);
  });

  it('clears only Stockroom-owned keys and leaves unrelated storage untouched', () => {
    window.localStorage.setItem('unrelated-app', 'keep');
    window.localStorage.setItem('stockroom-of-signals:v0', 'legacy');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /local data/i }));
    fireEvent.click(screen.getByRole('button', { name: /clear all local data/i }));
    expect(window.localStorage.getItem(STOCKROOM_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem('stockroom-of-signals:v0')).toBeNull();
    expect(window.localStorage.getItem('unrelated-app')).toBe('keep');
    expect(screen.getByRole('button', { name: /load demo seed/i })).toBeInTheDocument();
  });

  it('restores the exact seed state on reset', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /archive item/i }));
    fireEvent.click(screen.getByRole('button', { name: /local data/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset demo/i }));
    const stored = JSON.parse(window.localStorage.getItem(STOCKROOM_STORAGE_KEY));
    expect(stored.items).toEqual(seedInventory);
    expect(stored.movements).toEqual(seedMovements);
  });

  it('treats persisted items with unreadable timestamps as corrupt instead of crashing', () => {
    const broken = { schemaVersion: 1, initializedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      items: seedInventory.map((item, index) => (index ? item : { ...item, updatedAt: 'not-a-date' })), movements: seedMovements };
    window.localStorage.setItem(STOCKROOM_STORAGE_KEY, JSON.stringify(broken));
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent(/corrupted/i);
  });
});
