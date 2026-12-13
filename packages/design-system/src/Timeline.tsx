export type TimelineItem = {
  label: string;
  at?: string;
  description?: string;
};

export type TimelineProps = {
  items: TimelineItem[];
  emptyMessage?: string;
};

export function Timeline({ items, emptyMessage = 'No history yet.' }: TimelineProps) {
  if (items.length === 0) {
    return <p className="text-slate-500">{emptyMessage}</p>;
  }

  return (
    <ol className="m-0 list-none p-0">
      {items.map((item, index) => (
        <li
          className="relative flex gap-3 pb-4 last:pb-0 before:absolute before:left-1.5 before:top-4 before:bottom-0 before:w-0.5 before:bg-slate-200 last:before:hidden"
          key={`${item.label}-${index}`}
        >
          <span className="mt-1 h-3 w-3 flex-none rounded-full bg-blue-700" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-800">{item.label}</p>
            {item.at && (
              <time className="block text-xs text-slate-500">{formatTimestamp(item.at)}</time>
            )}
            {item.description && (
              <p className="mt-1 text-sm text-slate-500">{item.description}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}
