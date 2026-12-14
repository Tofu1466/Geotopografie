import {Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {CATEGORY_LABELS} from '../data/topics';
import {GeoItem} from '../types/geography';

interface ExploreDrawerProps {
  items: GeoItem[];
  selectedItem: GeoItem | null;
  onSelect: (item: GeoItem) => void;
}

export function ExploreDrawer({
  items,
  selectedItem,
  onSelect,
}: ExploreDrawerProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.subtitle && i.subtitle.toLowerCase().includes(q)) ||
        CATEGORY_LABELS[i.category].toLowerCase().includes(q),
    );
  }, [items, query]);

  return (
    <aside
      className="w-72 xl:w-80 shrink-0 border-l border-slate-200 bg-white flex flex-col h-full hidden md:flex"
      aria-label="Begriffe im Atlas erkunden"
    >
      <div className="p-3.5 border-b border-slate-200">
        <label htmlFor="explore-search" className="sr-only">
          Begriff suchen
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="explore-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Begriff suchen..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white"
          />
        </div>
        <p className="text-xs text-slate-500 tabular-nums mt-2">
          {filtered.length} von {items.length} Begriffen
        </p>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {filtered.map((item) => {
          const active = selectedItem?.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-50 text-sky-950'
                  : 'hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium truncate">
                  {item.name}
                </span>
                <span className="text-xs text-slate-400 shrink-0">
                  {CATEGORY_LABELS[item.category]}
                </span>
              </div>
              {item.subtitle && (
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {item.subtitle}
                </p>
              )}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            Keine passenden Begriffe gefunden.
          </div>
        )}
      </div>
    </aside>
  );
}
