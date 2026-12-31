type Value = string | number | Date | null | undefined;

/** Sorts by one value. Missing values come last in both directions. */
export function sortBy<T>(
  rows: T[],
  valueOf: (row: T) => Value,
  direction: 'asc' | 'desc',
): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  const missing = (value: Value) => value == null || value === '';
  return rows
    .map((row, index) => ({ row, index, value: valueOf(row) }))
    .sort((a, b) => {
      if (missing(a.value) || missing(b.value)) {
        return (
          Number(missing(a.value)) - Number(missing(b.value)) ||
          a.index - b.index
        );
      }
      const order =
        typeof a.value === 'string'
          ? a.value.localeCompare(String(b.value), 'en', { numeric: true })
          : Number(a.value) - Number(b.value);
      return order * sign || a.index - b.index;
    })
    .map(({ row }) => row);
}
