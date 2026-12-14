import type {Feature, Geometry} from 'geojson';
import {CheckCircle2, RotateCcw, TriangleAlert, XCircle} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {ExploreDrawer} from './components/ExploreDrawer';
import {InteractiveMap} from './components/InteractiveMap';
import {TermListView} from './components/TermListView';
import {TopBar} from './components/TopBar';
import {TopicSidebar} from './components/TopicSidebar';
import {ALL_GEO_ITEMS} from './data/allItems';
import type {BundeslandProperties} from './data/germanyStates';
import {ALL_TOPIC_IDS, TOPIC_GROUPS} from './data/topics';
import {
  AppMode,
  FeatureCategory,
  GeoItem,
  GuessResult,
  MapLayers,
  TopicGroup,
  TopicId,
} from './types/geography';
import {evaluateGuess} from './utils/geoMath';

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

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function App() {
  const [mode, setMode] = useState<AppMode>('quiz');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [selectedTopics, setSelectedTopics] = useState<Set<TopicId>>(
    () => new Set(ALL_TOPIC_IDS),
  );
  const [selectedCategories, setSelectedCategories] = useState<
    Set<FeatureCategory>
  >(() => new Set(ALL_CATEGORIES));

  const [layers, setLayers] = useState<MapLayers>({
    rivers: true,
    borders: true,
    mountains: true,
    foundLabels: true,
    germanyStates: false,
  });

  const activeItems = useMemo(
    () =>
      ALL_GEO_ITEMS.filter(
        (item) =>
          selectedTopics.has(item.topicId) &&
          selectedCategories.has(item.category),
      ),
    [selectedTopics, selectedCategories],
  );

  const [queue, setQueue] = useState<GeoItem[]>(() => shuffleArray(ALL_GEO_ITEMS));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentResult, setCurrentResult] = useState<GuessResult | null>(null);
  const [currentAnchorPoint, setCurrentAnchorPoint] = useState<
    [number, number] | null
  >(null);
  const [solvedResults, setSolvedResults] = useState<GuessResult[]>([]);
  const [streak, setStreak] = useState(0);
  const [roundComplete, setRoundComplete] = useState(false);

  const [selectedExploreItem, setSelectedExploreItem] =
    useState<GeoItem | null>(null);
  const [focusRequest, setFocusRequest] = useState<{
    center: [number, number];
    zoom: number;
    nonce: number;
  } | null>(null);

  const triggerFocus = useCallback(
    (center: [number, number], zoom: number) => {
      setFocusRequest((prev) => ({
        center,
        zoom,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
    },
    [],
  );

  const startRound = useCallback((items: GeoItem[]) => {
    setQueue(shuffleArray(items));
    setCurrentIndex(0);
    setCurrentResult(null);
    setCurrentAnchorPoint(null);
    setSolvedResults([]);
    setStreak(0);
    setRoundComplete(false);
  }, []);

  // Re-sync quiz queue when active topics or categories change
  const syncQueueWithPool = useCallback(
    (nextTopics: Set<TopicId>, nextCategories: Set<FeatureCategory>) => {
      const nextPool = ALL_GEO_ITEMS.filter(
        (item) =>
          nextTopics.has(item.topicId) && nextCategories.has(item.category),
      );
      startRound(nextPool);
    },
    [startRound],
  );

  const focusForTopics = useCallback(
    (topics: Set<TopicId>) => {
      if (topics.size === 0 || topics.has('erde')) {
        triggerFocus([10, 15], 1);
        return;
      }
      const matchingGroups = TOPIC_GROUPS.filter((g) =>
        g.topics.some((t) => topics.has(t.id)),
      );
      if (matchingGroups.length === 1) {
        triggerFocus(
          matchingGroups[0].focus.center,
          matchingGroups[0].focus.zoom,
        );
      } else {
        triggerFocus([10, 15], 1);
      }
    },
    [triggerFocus],
  );

  const handleToggleTopic = (topicId: TopicId) => {
    const next = new Set(selectedTopics);
    if (next.has(topicId)) {
      next.delete(topicId);
    } else {
      next.add(topicId);
    }
    setSelectedTopics(next);
    syncQueueWithPool(next, selectedCategories);
  };

  const handleToggleGroup = (group: TopicGroup) => {
    const next = new Set(selectedTopics);
    const allInGroupSelected = group.topics.every((t) => next.has(t.id));
    for (const t of group.topics) {
      if (allInGroupSelected) {
        next.delete(t.id);
      } else {
        next.add(t.id);
      }
    }
    setSelectedTopics(next);
    syncQueueWithPool(next, selectedCategories);
  };

  const handleSelectPreset = (topicIds: TopicId[]) => {
    const next = new Set(topicIds);
    setSelectedTopics(next);
    syncQueueWithPool(next, selectedCategories);
    focusForTopics(next);
  };

  const handleToggleCategory = (cat: FeatureCategory) => {
    const next = new Set(selectedCategories);
    if (next.has(cat)) {
      next.delete(cat);
    } else {
      next.add(cat);
    }
    setSelectedCategories(next);
    syncQueueWithPool(selectedTopics, next);
  };

  const handleSelectAllCategories = () => {
    const next = new Set(ALL_CATEGORIES);
    setSelectedCategories(next);
    syncQueueWithPool(selectedTopics, next);
  };

  const handleFocusGroup = (group: TopicGroup) => {
    triggerFocus(group.focus.center, group.focus.zoom);
    setSidebarOpen(false);
  };

  const handleToggleLayer = (layer: keyof MapLayers) => {
    setLayers((prev) => ({...prev, [layer]: !prev[layer]}));
  };

  const currentTarget =
    !roundComplete && currentIndex < queue.length ? queue[currentIndex] : null;

  const handleMapGuess = useCallback(
    (
      clickedCoords: [number, number],
      countryFeatures: Feature<Geometry, {name?: string}>[],
      stateFeatures: Feature<Geometry, BundeslandProperties>[],
    ) => {
      if (!currentTarget || currentResult) return;
      const {result, anchorPoint} = evaluateGuess(
        clickedCoords,
        currentTarget,
        countryFeatures,
        stateFeatures,
      );
      setCurrentResult(result);
      setCurrentAnchorPoint(anchorPoint);
      setSolvedResults((prev) => [
        ...prev.filter((r) => r.item.id !== result.item.id),
        result,
      ]);
      if (result.status === 'hit') {
        setStreak((s) => s + 1);
      } else {
        setStreak(0);
      }
    },
    [currentResult, currentTarget],
  );

  const handleRevealSolution = useCallback(() => {
    if (!currentTarget || currentResult) return;
    const revealed: GuessResult = {
      item: currentTarget,
      clickedCoords: currentTarget.coords,
      distanceKm: 0,
      status: 'revealed',
    };
    setCurrentResult(revealed);
    setCurrentAnchorPoint(currentTarget.coords);
    setSolvedResults((prev) => [
      ...prev.filter((r) => r.item.id !== revealed.item.id),
      revealed,
    ]);
    setStreak(0);
  }, [currentResult, currentTarget]);

  const handleNextQuestion = useCallback(() => {
    if (currentIndex + 1 >= queue.length) {
      setRoundComplete(true);
      setCurrentResult(null);
      setCurrentAnchorPoint(null);
    } else {
      setCurrentIndex((i) => i + 1);
      setCurrentResult(null);
      setCurrentAnchorPoint(null);
    }
  }, [currentIndex, queue.length]);

  const handleSkipQuestion = useCallback(() => {
    if (!currentTarget || currentResult) return;
    // Move skipped item to end of queue if more than 1 left
    if (queue.length - currentIndex > 1) {
      setQueue((prev) => {
        const rest = prev.slice(currentIndex + 1);
        return [...prev.slice(0, currentIndex), ...rest, currentTarget];
      });
    } else {
      handleRevealSolution();
    }
  }, [currentIndex, currentResult, currentTarget, handleRevealSolution, queue.length]);

  // Keyboard shortcut: Enter / Space advances after a guess
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        mode === 'quiz' &&
        currentResult &&
        (e.key === 'Enter' || e.key === ' ') &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, currentResult, handleNextQuestion]);

  const handleExploreSelect = useCallback(
    (item: GeoItem, shouldFocus = false) => {
      setSelectedExploreItem(item);
      if (!shouldFocus) return;
      const isGermanyItem =
        item.topicId === 'deutschland' ||
        item.topicId === 'deutschland_laender';
      const zoom =
        isGermanyItem
          ? 10.5
          : item.topicId === 'europa'
            ? 4.2
            : item.category === 'stadt'
              ? 4.5
              : 2.6;
      triggerFocus(item.coords, zoom);
    },
    [triggerFocus],
  );

  const handleShowOnMapFromList = (item: GeoItem) => {
    setMode('explore');
    handleExploreSelect(item, true);
  };

  const hitsCount = useMemo(
    () => solvedResults.filter((r) => r.status === 'hit').length,
    [solvedResults],
  );
  const closeCount = useMemo(
    () => solvedResults.filter((r) => r.status === 'close').length,
    [solvedResults],
  );
  const missCount = useMemo(
    () =>
      solvedResults.filter(
        (r) => r.status === 'miss' || r.status === 'revealed',
      ).length,
    [solvedResults],
  );

  const missedItems = useMemo(
    () =>
      solvedResults
        .filter((r) => r.status !== 'hit')
        .map((r) => r.item),
    [solvedResults],
  );

  return (
    <div className="h-dvh w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopBar
        mode={mode}
        onModeChange={setMode}
        onNewRound={() => {
          setMode('quiz');
          startRound(activeItems);
        }}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        sidebarOpen={sidebarOpen}
      />

      <div className="flex-1 min-h-0 flex relative">
        <TopicSidebar
          selectedTopics={selectedTopics}
          onToggleTopic={handleToggleTopic}
          onToggleGroup={handleToggleGroup}
          onSelectPreset={handleSelectPreset}
          selectedCategories={selectedCategories}
          onToggleCategory={handleToggleCategory}
          onSelectAllCategories={handleSelectAllCategories}
          onFocusGroup={handleFocusGroup}
          activeItemCount={activeItems.length}
          isOpen={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
        />

        {mode === 'list' ? (
          <TermListView
            items={activeItems}
            solvedResults={solvedResults}
            onShowOnMap={handleShowOnMapFromList}
          />
        ) : (
          <div className="flex-1 min-w-0 h-full flex relative">
            <InteractiveMap
              mode={mode}
              activeItems={activeItems}
              currentTarget={currentTarget}
              currentResult={currentResult}
              currentAnchorPoint={currentAnchorPoint}
              solvedResults={solvedResults}
              selectedExploreItem={selectedExploreItem}
              layers={layers}
              onToggleLayer={handleToggleLayer}
              onMapGuess={handleMapGuess}
              onNextQuestion={handleNextQuestion}
              onRevealSolution={handleRevealSolution}
              onSkipQuestion={handleSkipQuestion}
              onExploreSelect={handleExploreSelect}
              focusRequest={focusRequest}
              onFocusActiveTopics={() => focusForTopics(selectedTopics)}
              quizProgress={{
                currentIndex,
                total: queue.length,
                hits: hitsCount,
                streak,
              }}
            />

            {mode === 'explore' && (
              <ExploreDrawer
                items={activeItems}
                selectedItem={selectedExploreItem}
                onSelect={handleExploreSelect}
              />
            )}

            {/* Round Complete Summary Overlay */}
            {mode === 'quiz' && roundComplete && queue.length > 0 && (
              <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 z-30">
                <div className="bg-white border border-slate-200 rounded-xl shadow-lg max-w-md w-full p-6">
                  <div className="text-xs text-slate-500">
                    Ergebnis der Runde
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                    Runde abgeschlossen
                  </h2>
                  <p className="text-sm text-slate-600 mt-1 tabular-nums">
                    {solvedResults.length} Begriffe geprüft · Trefferquote{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {solvedResults.length > 0
                        ? Math.round((hitsCount / solvedResults.length) * 100)
                        : 0}
                      %
                    </span>
                  </p>

                  <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-slate-100">
                    <div>
                      <div className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Treffer
                      </div>
                      <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {hitsCount}
                      </div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
                        <TriangleAlert className="w-3.5 h-3.5" />
                        Knapp
                      </div>
                      <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {closeCount}
                      </div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 text-xs text-red-700 font-medium">
                        <XCircle className="w-3.5 h-3.5" />
                        Offen
                      </div>
                      <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {missCount}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
                    {missedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => startRound(missedItems)}
                        className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        Fehler wiederholen ({missedItems.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startRound(activeItems)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Neue Runde starten
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
