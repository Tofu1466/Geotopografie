import {ChevronDown, ChevronRight, Crosshair} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {ALL_GEO_ITEMS} from '../data/allItems';
import {CATEGORY_LABELS, TOPIC_GROUPS} from '../data/topics';
import {FeatureCategory, TopicGroup, TopicId} from '../types/geography';

interface TopicSidebarProps {
  selectedTopics: Set<TopicId>;
  onToggleTopic: (topicId: TopicId) => void;
  onToggleGroup: (group: TopicGroup) => void;
  onSelectPreset: (topicIds: TopicId[]) => void;
  selectedCategories: Set<FeatureCategory>;
  onToggleCategory: (category: FeatureCategory) => void;
  onSelectAllCategories: () => void;
  onFocusGroup: (group: TopicGroup) => void;
  activeItemCount: number;
  isOpen: boolean;
  onCloseMobile: () => void;
}

function IndeterminateCheckbox({
  checked,
  indeterminate,
  onChange,
  id,
  ariaLabel,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
  id: string;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      id={id}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={ariaLabel}
      className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer shrink-0 accent-sky-700"
    />
  );
}

const ALL_CATEGORIES: FeatureCategory[] = [
  'stadt',
  'fluss',
  'land',
  'bundesland',
  'gebirge',
  'gewaesser',
  'insel',
  'region',
];

export function TopicSidebar({
  selectedTopics,
  onToggleTopic,
  onToggleGroup,
  onSelectPreset,
  selectedCategories,
  onToggleCategory,
  onSelectAllCategories,
  onFocusGroup,
  activeItemCount,
  isOpen,
  onCloseMobile,
}: TopicSidebarProps) {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(['deutschland', 'asien', 'asien_afrika', 'amerika']),
  );

  const toggleExpand = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const countForTopic = (topicId: TopicId) =>
    ALL_GEO_ITEMS.filter((i) => i.topicId === topicId).length;

  const countForGroup = (group: TopicGroup) =>
    group.topics.reduce((sum, t) => sum + countForTopic(t.id), 0);

  const allSelected = TOPIC_GROUPS.every((g) =>
    g.topics.every((t) => selectedTopics.has(t.id)),
  );

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/25 z-30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 top-[90px] md:top-14 lg:top-0 z-40 w-80 max-w-[calc(100vw-2rem)] xl:w-[340px] shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        aria-label="Themen- und Kategorieauswahl"
      >
        {/* Summary Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Themenauswahl
            </h2>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              {activeItemCount} Begriffe im aktuellen Pool
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onSelectPreset(
                  allSelected
                    ? []
                    : TOPIC_GROUPS.flatMap((g) => g.topics.map((t) => t.id)),
                )
              }
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {allSelected ? 'Keine' : 'Alle'}
            </button>
          </div>
        </div>

        {/* Quick Topic Presets */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() =>
              onSelectPreset(['deutschland', 'deutschland_laender'])
            }
            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nur Deutschland
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset(['europa'])}
            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nur Europa
          </button>
          <button
            type="button"
            onClick={() =>
              onSelectPreset([
                'asien_russland',
                'asien_ost_suedost',
                'asien_sued',
              ])
            }
            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nur Asien
          </button>
        </div>

        {/* Scrollable PDF Topic Checkboxes */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {TOPIC_GROUPS.map((group) => {
            const hasSubtopics = group.topics.length > 1;
            const isExpanded = expandedGroups.has(group.id);
            const selectedCountInGroup = group.topics.filter((t) =>
              selectedTopics.has(t.id),
            ).length;
            const groupChecked = selectedCountInGroup === group.topics.length;
            const groupIndeterminate =
              selectedCountInGroup > 0 &&
              selectedCountInGroup < group.topics.length;
            const totalInGroup = countForGroup(group);

            return (
              <div
                key={group.id}
                className="rounded-lg border border-transparent hover:border-slate-200/80 transition-colors"
              >
                <div className="flex items-center gap-2 px-2 py-2">
                  {hasSubtopics ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(group.id)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
                      aria-label={`${group.title} aufklappen`}
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-4.5 shrink-0" />
                  )}

                  <IndeterminateCheckbox
                    id={`group-${group.id}`}
                    checked={groupChecked}
                    indeterminate={groupIndeterminate}
                    onChange={() => onToggleGroup(group)}
                    ariaLabel={`${group.roman}. ${group.title} aktivieren oder deaktivieren`}
                  />

                  <label
                    htmlFor={`group-${group.id}`}
                    className="flex-1 min-w-0 flex items-baseline justify-between gap-2 cursor-pointer select-none"
                  >
                    <span className="text-sm font-medium text-slate-800 truncate">
                      <span className="font-mono text-xs text-slate-400 mr-1.5">
                        {group.roman}.
                      </span>
                      {group.title}
                    </span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                      {totalInGroup}
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={() => onFocusGroup(group)}
                    title={`Karte auf ${group.title} zentrieren`}
                    aria-label={`Karte auf ${group.title} zentrieren`}
                    className="p-1 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded transition-colors shrink-0 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                </div>

                {hasSubtopics && isExpanded && (
                  <div className="pl-8 pr-2 pb-2 space-y-1">
                    {group.topics.map((topic) => {
                      const checked = selectedTopics.has(topic.id);
                      const count = countForTopic(topic.id);
                      return (
                        <label
                          key={topic.id}
                          htmlFor={`topic-${topic.id}`}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer select-none"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              id={`topic-${topic.id}`}
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleTopic(topic.id)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer shrink-0 accent-sky-700"
                            />
                            <span className="text-xs text-slate-700 truncate">
                              {topic.label}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                            {count}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Category Filter Section */}
        <div className="border-t border-slate-200 px-4 py-3 bg-slate-50/60">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700">
              Kategorien filtern
            </span>
            <button
              type="button"
              onClick={onSelectAllCategories}
              className="text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              Alle zurücksetzen
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL_CATEGORIES.map((cat) => {
              const active = selectedCategories.has(cat);
              return (
                <label
                  key={cat}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-xs cursor-pointer transition-colors select-none ${
                    active
                      ? 'bg-white border-sky-200 text-slate-900 font-medium'
                      : 'bg-transparent border-slate-200 text-slate-500 hover:bg-white/70'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => onToggleCategory(cat)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-700 cursor-pointer shrink-0"
                  />
                  <span className="truncate">{CATEGORY_LABELS[cat]}</span>
                </label>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
}
