import { describe, it, expect } from 'vitest';
import {
  SEQUENCE_NUMBER_DESC_SORT,
  formatSequenceNumber,
  getSequenceNumberComparator,
  parseSequenceNumber,
  sequenceNumberColumn
} from './sequenceNumberColumn';

const sortValues = (values: unknown[], direction: 'asc' | 'desc') =>
  [...values].sort(getSequenceNumberComparator(direction));

describe('parseSequenceNumber', () => {
  it('accepts numbers and numeric strings', () => {
    expect(parseSequenceNumber(12)).toBe(12);
    expect(parseSequenceNumber('12')).toBe(12);
    expect(parseSequenceNumber(' 007 ')).toBe(7);
    expect(parseSequenceNumber('#120')).toBe(120);
    expect(parseSequenceNumber(0)).toBe(0);
  });

  it('rejects missing or non-integer values', () => {
    for (const value of [undefined, null, '', 'N/A', '#N/A', '12a', '1.5', 1.5, -3, NaN, Infinity, {}, '99999999999999999999']) {
      expect(parseSequenceNumber(value)).toBeNull();
    }
  });
});

describe('formatSequenceNumber', () => {
  it('prefixes # and shows #N/A when missing', () => {
    expect(formatSequenceNumber(12)).toBe('#12');
    expect(formatSequenceNumber('12')).toBe('#12');
    expect(formatSequenceNumber(undefined)).toBe('#N/A');
  });
});

describe('getSequenceNumberComparator', () => {
  it('sorts numerically, not as text, even when numbers and strings are mixed', () => {
    const values = [9, '10', 100, '2', 11, '#101'];
    expect(sortValues(values, 'desc')).toEqual(['#101', 100, 11, '10', 9, '2']);
    expect(sortValues(values, 'asc')).toEqual(['2', 9, '10', 11, 100, '#101']);
  });

  it('keeps rows without a 編號 at the bottom in both directions', () => {
    const values = [null, 3, undefined, 20, 'N/A'];
    expect(sortValues(values, 'desc').slice(0, 2)).toEqual([20, 3]);
    expect(sortValues(values, 'asc').slice(0, 2)).toEqual([3, 20]);
  });
});

describe('sequenceNumberColumn', () => {
  const callGetter = (column: ReturnType<typeof sequenceNumberColumn>, row: any) =>
    (column.valueGetter as any)(undefined, row, column, undefined);

  it('exposes the number as the cell value and formats it for display', () => {
    const column = sequenceNumberColumn();
    expect(column.field).toBe('sequenceNumber');
    expect(callGetter(column, { sequenceNumber: '42' })).toBe(42);
    expect((column.valueFormatter as any)(42)).toBe('#42');
    expect((column.valueFormatter as any)(null)).toBe('#N/A');
  });

  it('reads nested values and accepts layout overrides', () => {
    const column = sequenceNumberColumn((row: { data: { sequenceNumber?: number } }) => row.data.sequenceNumber, { flex: 1 });
    expect(callGetter(column, { data: { sequenceNumber: 7 } })).toBe(7);
    expect(column.flex).toBe(1);
    expect(column.getSortComparator).toBe(getSequenceNumberComparator);
  });

  it('defaults lists to 編號 descending', () => {
    expect(SEQUENCE_NUMBER_DESC_SORT).toEqual([{ field: 'sequenceNumber', sort: 'desc' }]);
  });
});
