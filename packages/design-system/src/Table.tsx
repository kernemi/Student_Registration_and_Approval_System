import { useMemo, useState, type ReactNode } from 'react';

export type SortDirection = 'asc' | 'desc';

export type TableColumn<T> = {
  key: string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => ReactNode;
  /** Value used when sorting; defaults to the row's property at `key`. */
  sortValue?: (row: T) => string | number;
};

export type TableProps<T> = {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  initialSort?: { key: string; direction: SortDirection } | null;
  emptyMessage?: string;
  caption?: string;
};

type SortState = { key: string; direction: SortDirection } | null;

function cellText<T>(row: T, column: TableColumn<T>): string {
  const value = (row as Record<string, unknown>)[column.key];
  return value === null || value === undefined ? '' : String(value);
}

function sortValueOf<T>(row: T, column: TableColumn<T>): string | number {
  if (column.sortValue) return column.sortValue(row);
  const value = (row as Record<string, unknown>)[column.key];
  if (typeof value === 'number') return value;
  return value === null || value === undefined ? '' : String(value);
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  initialSort = null,
  emptyMessage = 'Nothing to show yet.',
  caption,
}: TableProps<T>) {
  const [sort, setSort] = useState<SortState>(initialSort);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((candidate) => candidate.key === sort.key);
    if (!column) return rows;

    return rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const left = sortValueOf(a.row, column);
        const right = sortValueOf(b.row, column);
        let comparison: number;
        if (typeof left === 'number' && typeof right === 'number') {
          comparison = left - right;
        } else {
          comparison = String(left).localeCompare(String(right), undefined, {
            numeric: true,
            sensitivity: 'base',
          });
        }
        if (comparison === 0) return a.index - b.index; // stable
        return sort.direction === 'asc' ? comparison : -comparison;
      })
      .map((entry) => entry.row);
  }, [rows, columns, sort]);

  const toggleSort = (column: TableColumn<T>) => {
    if (!column.sortable) return;
    setSort((current) => {
      if (current?.key !== column.key) return { key: column.key, direction: 'asc' };
      return {
        key: column.key,
        direction: current.direction === 'asc' ? 'desc' : 'asc',
      };
    });
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {caption && (
          <caption className="pb-2 text-left text-xs text-slate-500">{caption}</caption>
        )}
        <thead>
          <tr>
            {columns.map((column) => {
              const active = sort?.key === column.key;
              const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={column.sortable ? ariaSort : undefined}
                  className="border-b border-slate-200 px-3 py-2.5 text-left text-xs uppercase tracking-wide text-slate-500"
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-bold text-inherit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                      onClick={() => toggleSort(column)}
                      data-sorted={active ? sort.direction : undefined}
                    >
                      {column.header}
                      <span aria-hidden="true" className="text-[0.7rem] text-slate-400">
                        {active ? (sort.direction === 'asc' ? '▲' : '▼') : '↕'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td
                className="px-3 py-6 text-center text-slate-500"
                colSpan={columns.length}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td key={column.key} className="border-b border-slate-200 px-3 py-2.5 align-top">
                    {column.render ? column.render(row) : cellText(row, column)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
