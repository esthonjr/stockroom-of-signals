import { expect, it } from 'vitest';
import { inventoryToCsv } from './inventoryCsv';
it('exports stable escaped columns and neutralizes spreadsheet formulas', () => {
  const csv = inventoryToCsv([{ code: '=SUM(A1)', name: 'A, "quoted"', category: 'x', location: 'line\nbreak', quantity: 1, minimumQuantity: 0, unit: 'unit', status: 'active', updatedAt: 'today' }]);
  expect(csv.split('\r\n')[0]).toBe('"Code","Name","Category","Location","Quantity","Minimum","Unit","Status","Updated"');
  expect(csv).toContain("\"'=SUM(A1)\"");
  expect(csv).toContain('"A, ""quoted"""');
  expect(csv).toContain('"line\nbreak"');
});

it('neutralizes every formula-injection prefix and preserves separators', () => {
  const rows = ['=cmd', '+1', '-2', '@ref', '\tTAB', '\rCR', 'safe'].map((code) => ({
    code, name: 'n', category: 'c', location: 'l', quantity: 0, minimumQuantity: 0, unit: 'u', status: 'active', updatedAt: 't',
  }));
  const lines = inventoryToCsv(rows).split('\r\n').slice(1);
  expect(lines.slice(0, 6).every((line) => line.startsWith('"\''))).toBe(true);
  expect(lines[6].startsWith('"safe"')).toBe(true);
  expect(lines).toHaveLength(7);
  expect(inventoryToCsv([])).toBe('"Code","Name","Category","Location","Quantity","Minimum","Unit","Status","Updated"');
  const nullish = inventoryToCsv([{ code: 'C', name: undefined, category: null, location: 'l', quantity: 0, minimumQuantity: 0, unit: 'u', status: 'active', updatedAt: 't' }]);
  expect(nullish.split('\r\n')[1]).toBe('"C","","","l","0","0","u","active","t"');
});
