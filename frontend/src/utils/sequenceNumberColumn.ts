import type { GridColDef, GridComparatorFn, GridSortDirection, GridSortModel, GridValidRowModel } from '@mui/x-data-grid';

// 編號 (sequenceNumber) handling for DataGrid lists.
//
// The column used to render `#${n}` from its valueGetter, so the grid sorted strings
// ("#9" > "#10"). Here the cell value is the number itself (strings such as "12" or
// "#12" from older data are parsed), "#" is added only when displaying, and rows
// without a usable number always sort last in either direction.

/** The numeric 編號, or null when missing / not a non-negative integer. */
export const parseSequenceNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value === 'string') {
    const digits = value.trim().replace(/^#\s*/, '');
    return /^\d+$/.test(digits) ? parseSequenceNumber(Number(digits)) : null;
  }
  return null;
};

export const formatSequenceNumber = (value: unknown): string => {
  const sequenceNumber = parseSequenceNumber(value);
  return sequenceNumber === null ? '#N/A' : `#${sequenceNumber}`;
};

/** Numeric comparator for the given direction; missing 編號 stay at the bottom. */
export const getSequenceNumberComparator = (direction: GridSortDirection): GridComparatorFn => (a, b) => {
  const x = parseSequenceNumber(a);
  const y = parseSequenceNumber(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return direction === 'desc' ? y - x : x - y;
};

/** Default sort for approval lists: newest 編號 first. */
export const SEQUENCE_NUMBER_DESC_SORT: GridSortModel = [{ field: 'sequenceNumber', sort: 'desc' }];

/**
 * The 編號 column. `getValue` picks the raw value from a row (defaults to
 * `row.sequenceNumber`); `overrides` can adjust layout props such as flex/minWidth.
 */
export const sequenceNumberColumn = <R extends GridValidRowModel = any>(
  getValue: (row: R) => unknown = (row) => row.sequenceNumber,
  overrides: Partial<GridColDef<R>> = {}
): GridColDef<R> => ({
  field: 'sequenceNumber',
  headerName: '編號',
  flex: 0.8,
  minWidth: 90,
  sortable: true,
  valueGetter: (_value, row) => parseSequenceNumber(getValue(row)),
  valueFormatter: (value) => formatSequenceNumber(value),
  getSortComparator: getSequenceNumberComparator,
  ...overrides
});
