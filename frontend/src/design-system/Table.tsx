import { useMemo, useState, type ReactNode } from 'react';

export type SortDirection = 'asc' | 'desc';

export type TableColumn<T> = {
  key: string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => ReactNode;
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
        if (comparison === 0) return a.index - b.index;
        return sort.direction === 'asc' ? comparison : -comparison;
      })
      .map((entry) => entry.row);
  }, [rows, columns, sort]);

  const toggleSort = (column: TableColumn<T>) => {
    if (!column.sortable) return;
    setSort((current) => {
      if (current?.key !== column.key) return { key: column.key, direction: 'asc' };
      return { key: column.key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
    });
  };

  return (
    <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[560px] border-collapse text-sm sm:min-w-0">
        {caption && <caption className="pb-2 text-left text-xs text-slate-500">{caption}</caption>}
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
                  className="border-b border-teal-100 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-semibold text-inherit hover:text-[#134E4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                      onClick={() => toggleSort(column)}
                      data-sorted={active ? sort.direction : undefined}
                    >
                      {column.header}
                      <span aria-hidden="true" className="text-[0.7rem] text-slate-400">
                        {active ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}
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
              <td className="px-3 py-8 text-center text-slate-500" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-teal-50/40">
                {columns.map((column) => (
                  <td key={column.key} className="border-b border-slate-100 px-3 py-3 align-top text-[#1F2937]">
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
