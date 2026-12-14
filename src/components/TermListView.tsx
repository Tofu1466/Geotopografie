import {CheckCircle2, MapPin, Search, TriangleAlert, XCircle} from 'lucide-react';
import {useMemo, useState} from 'react';
import {CATEGORY_LABELS, TOPIC_LABEL_MAP} from '../data/topics';
import {GeoItem, GuessResult} from '../types/geography';
import {formatCoords} from '../utils/geoMath';

interface TermListViewProps {
  items: GeoItem[];
  solvedResults: GuessResult[];
  onShowOnMap: (item: GeoItem) => void;
}

export function TermListView({
  items,
  solvedResults,
  onShowOnMap,
}: TermListViewProps) {
  const [query, setQuery] = useState('');

  const resultMap = useMemo(() => {
    const map = new Map<string, GuessResult>();
    for (const r of solvedResults) {
      map.set(r.item.id, r);
    }
    return map;
  }, [solvedResults]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.subtitle && i.subtitle.toLowerCase().includes(q)) ||
        TOPIC_LABEL_MAP[i.topicId].toLowerCase().includes(q) ||
        CATEGORY_LABELS[i.category].toLowerCase().includes(q),
    );
  }, [items, query]);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 p-6 lg:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Topografischer Merkstoff
            </h1>
            <p className="text-sm text-slate-600 mt-1 tabular-nums">
              {filtered.length} aktive Begriffe aus den ausgewählten Themen
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Begriff, Fluss oder Stadt suchen..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Begriff</th>
                  <th className="py-3 px-4">Kategorie</th>
                  <th className="py-3 px-4">Thema (PDF)</th>
                  <th className="py-3 px-4">Koordinaten</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aktion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const res = resultMap.get(item.id);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {item.name}
                        </div>
                        {item.subtitle && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            {item.subtitle}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {CATEGORY_LABELS[item.category]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {TOPIC_LABEL_MAP[item.topicId]}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatCoords(item.coords)}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {!res ? (
                          <span className="text-slate-400">Offen</span>
                        ) : res.status === 'hit' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Treffer
                          </span>
                        ) : res.status === 'close' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                            <TriangleAlert className="w-3.5 h-3.5" />
                            Knapp ({res.distanceKm} km)
                          </span>
                        ) : res.status === 'miss' ? (
                          <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                            <XCircle className="w-3.5 h-3.5" />
                            Verfehlt ({res.distanceKm} km)
                          </span>
                        ) : (
                          <span className="text-sky-700 font-medium">
                            Gelöst
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onShowOnMap(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-sky-700 hover:text-sky-900 hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          Auf Karte
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-4 text-center text-sm text-slate-500"
                    >
                      Keine Begriffe für diese Auswahl gefunden.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
