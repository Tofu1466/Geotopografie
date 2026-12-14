import {geoGraticule10, geoNaturalEarth1, geoPath} from 'd3-geo';
import type {Feature, FeatureCollection, Geometry} from 'geojson';
import {
  CheckCircle2,
  Compass,
  Eye,
  Layers,
  LocateFixed,
  Minus,
  Plus,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {feature} from 'topojson-client';
import type {Topology} from 'topojson-specification';
import countries50m from 'world-atlas/countries-50m.json';
import {
  GERMANY_STATES_COLLECTION,
  type BundeslandProperties,
} from '../data/germanyStates';
import {CATEGORY_LABELS, TOPIC_LABEL_MAP} from '../data/topics';
import {AppMode, GeoItem, GuessResult, MapLayers} from '../types/geography';
import {formatCoords, getAreaPolygon} from '../utils/geoMath';

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 640;
const MIN_ZOOM = 1;
const MAX_ZOOM = 80;

interface Transform {
  x: number;
  y: number;
  k: number;
}

interface InteractiveMapProps {
  mode: AppMode;
  activeItems: GeoItem[];
  currentTarget: GeoItem | null;
  currentResult: GuessResult | null;
  currentAnchorPoint: [number, number] | null;
  solvedResults: GuessResult[];
  selectedExploreItem: GeoItem | null;
  layers: MapLayers;
  onToggleLayer: (layer: keyof MapLayers) => void;
  onMapGuess: (
    coords: [number, number],
    countryFeatures: Feature<Geometry, {name?: string}>[],
    stateFeatures: Feature<Geometry, BundeslandProperties>[],
  ) => void;
  onNextQuestion: () => void;
  onRevealSolution: () => void;
  onSkipQuestion: () => void;
  onExploreSelect: (item: GeoItem, shouldFocus?: boolean) => void;
  focusRequest: {center: [number, number]; zoom: number; nonce: number} | null;
  onFocusActiveTopics: () => void;
  quizProgress: {
    currentIndex: number;
    total: number;
    hits: number;
    streak: number;
  };
}

export function InteractiveMap({
  mode,
  activeItems,
  currentTarget,
  currentResult,
  currentAnchorPoint,
  solvedResults,
  selectedExploreItem,
  layers,
  onToggleLayer,
  onMapGuess,
  onNextQuestion,
  onRevealSolution,
  onSkipQuestion,
  onExploreSelect,
  focusRequest,
  onFocusActiveTopics,
  quizProgress,
}: InteractiveMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const mapGroupRef = useRef<SVGGElement | null>(null);

  const [transform, setTransform] = useState<Transform>({x: 0, y: 0, k: 1});
  const transformRef = useRef<Transform>(transform);
  transformRef.current = transform;

  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const [hoveredStateCode, setHoveredStateCode] = useState<string | null>(null);
  const [cursorCoords, setCursorCoords] = useState<[number, number] | null>(
    null,
  );
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);

  const activePointersRef = useRef<Map<number, {x: number; y: number}>>(
    new Map(),
  );

  const dragStateRef = useRef<{
    isDragging: boolean;
    startX: number;
    startY: number;
    startTransform: Transform;
    moved: boolean;
    wasMultiTouch: boolean;
  }>({
    isDragging: false,
    startX: 0,
    startY: 0,
    startTransform: {x: 0, y: 0, k: 1},
    moved: false,
    wasMultiTouch: false,
  });

  const pinchStateRef = useRef<{
    startDist: number;
    startTransform: Transform;
    startMapMid: [number, number];
  } | null>(null);

  const animFrameRef = useRef<number | null>(null);

  // Build base projection & paths once
  const {projection, pathGen, graticulePath, equatorPath, countryFeatures} =
    useMemo(() => {
      const proj = geoNaturalEarth1().fitExtent(
        [
          [20, 20],
          [MAP_WIDTH - 20, MAP_HEIGHT - 20],
        ],
        {type: 'Sphere'},
      );
      const gen = geoPath(proj);
      const grat = gen(geoGraticule10()) || '';
      const eq =
        gen({
          type: 'LineString',
          coordinates: [
            [-180, 0],
            [-90, 0],
            [0, 0],
            [90, 0],
            [180, 0],
          ],
        }) || '';

      const topo = countries50m as unknown as Topology;
      const countriesGeo = feature(
        topo,
        topo.objects.countries as never,
      ) as unknown as FeatureCollection<Geometry, {name?: string}>;

      return {
        projection: proj,
        pathGen: gen,
        graticulePath: grat,
        equatorPath: eq,
        countryFeatures: countriesGeo.features,
      };
    }, []);

  // Precompute SVG paths for countries
  const countryPaths = useMemo(
    () =>
      countryFeatures.map((f, idx) => ({
        key: `${f.id ?? 'unk'}-${idx}`,
        id: String(f.id ?? ''),
        name: f.properties?.name ?? '',
        d: pathGen(f) || '',
      })),
    [countryFeatures, pathGen],
  );

  // Precompute SVG paths for German states
  const germanyStatePaths = useMemo(
    () =>
      GERMANY_STATES_COLLECTION.features.map((f) => ({
        code: f.properties.code,
        name: f.properties.name,
        d: pathGen(f) || '',
      })),
    [pathGen],
  );

  // Precompute paths for rivers, mountain ranges, trenches, equator in active items
  const featurePathMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of activeItems) {
      if (item.path && item.path.length > 1) {
        const d =
          pathGen({
            type: 'LineString',
            coordinates: item.path,
          }) || '';
        map.set(item.id, d);
      }
    }
    return map;
  }, [activeItems, pathGen]);

  // Precompute encircled area paths for basins, lakes, seas, deserts, islands, and regions
  const areaPathMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of activeItems) {
      const poly = getAreaPolygon(item);
      if (poly) {
        const d = pathGen(poly) || '';
        if (d) map.set(item.id, d);
      }
    }
    return map;
  }, [activeItems, pathGen]);

  const clampTransform = useCallback((t: Transform): Transform => {
    const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, t.k));
    const minX = MAP_WIDTH * (1 - k) - 180 * k;
    const maxX = 180 * k;
    const minY = MAP_HEIGHT * (1 - k) - 120 * k;
    const maxY = 120 * k;
    return {
      k,
      x: k <= 1.01 ? 0 : Math.max(minX, Math.min(maxX, t.x)),
      y: k <= 1.01 ? 0 : Math.max(minY, Math.min(maxY, t.y)),
    };
  }, []);

  const animateTo = useCallback(
    (center: [number, number], targetZoom: number) => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      const projected = projection(center);
      if (!projected) return;
      const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
      const target = clampTransform({
        k,
        x: k === 1 ? 0 : MAP_WIDTH / 2 - projected[0] * k,
        y: k === 1 ? 0 : MAP_HEIGHT / 2 - projected[1] * k,
      });

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        setTransform(target);
        return;
      }

      const start = transform;
      const duration = 340;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const ease = 1 - Math.pow(1 - t, 3);
        setTransform({
          x: start.x + (target.x - start.x) * ease,
          y: start.y + (target.y - start.y) * ease,
          k: start.k + (target.k - start.k) * ease,
        });
        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    [clampTransform, projection, transform],
  );

  useEffect(() => {
    if (focusRequest) {
      animateTo(focusRequest.center, focusRequest.zoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const screenToMapCoords = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const svg = svgRef.current;
      const g = mapGroupRef.current;
      if (!svg || !g) return null;
      const ctm = g.getScreenCTM();
      if (!ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const local = pt.matrixTransform(ctm.inverse());
      return [local.x, local.y];
    },
    [],
  );

  const screenToSvgBase = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const local = pt.matrixTransform(ctm.inverse());
      return [local.x, local.y];
    },
    [],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const basePt = screenToSvgBase(e.clientX, e.clientY);
      if (!basePt) return;

      const factor = e.ctrlKey
        ? Math.exp(-e.deltaY * 0.012)
        : e.deltaY < 0
          ? 1.24
          : 1 / 1.24;

      setTransform((prev) => {
        const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
        const actualFactor = nextK / prev.k;
        const nextX = basePt[0] - (basePt[0] - prev.x) * actualFactor;
        const nextY = basePt[1] - (basePt[1] - prev.y) * actualFactor;
        return clampTransform({x: nextX, y: nextY, k: nextK});
      });
    };

    svg.addEventListener('wheel', onWheel, {passive: false});
    return () => svg.removeEventListener('wheel', onWheel);
  }, [clampTransform, screenToSvgBase]);

  const initPinchFromActivePointers = useCallback(() => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const [p1, p2] = pts;
    const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const midClientX = (p1.x + p2.x) / 2;
    const midClientY = (p1.y + p2.y) / 2;
    const midSvg = screenToSvgBase(midClientX, midClientY);
    if (!midSvg) return;

    const currentT = transformRef.current;
    const startMapMid: [number, number] = [
      (midSvg[0] - currentT.x) / currentT.k,
      (midSvg[1] - currentT.y) / currentT.k,
    ];
    pinchStateRef.current = {
      startDist: dist,
      startTransform: currentT,
      startMapMid,
    };
  }, [screenToSvgBase]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }

    activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }

    if (activePointersRef.current.size >= 2) {
      dragStateRef.current.wasMultiTouch = true;
      dragStateRef.current.isDragging = false;
      initPinchFromActivePointers();
    } else {
      pinchStateRef.current = null;
      dragStateRef.current = {
        isDragging: true,
        startX: e.clientX,
        startY: e.clientY,
        startTransform: transformRef.current,
        moved: false,
        wasMultiTouch: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    }

    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const [p1, p2] = pts;
      if (!pinchStateRef.current) {
        initPinchFromActivePointers();
        return;
      }
      const pinch = pinchStateRef.current;
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midClientX = (p1.x + p2.x) / 2;
      const midClientY = (p1.y + p2.y) / 2;
      const midSvg = screenToSvgBase(midClientX, midClientY);
      if (!midSvg) return;

      const nextK = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinch.startTransform.k * (dist / pinch.startDist)),
      );
      const nextX = midSvg[0] - pinch.startMapMid[0] * nextK;
      const nextY = midSvg[1] - pinch.startMapMid[1] * nextK;

      setTransform(clampTransform({x: nextX, y: nextY, k: nextK}));
      return;
    }

    const mapPt = screenToMapCoords(e.clientX, e.clientY);
    if (mapPt && projection.invert) {
      const inverted = projection.invert(mapPt);
      if (
        inverted &&
        Number.isFinite(inverted[0]) &&
        Number.isFinite(inverted[1])
      ) {
        setCursorCoords([inverted[0], inverted[1]]);
      } else {
        setCursorCoords(null);
      }
    }

    const drag = dragStateRef.current;
    if (!drag.isDragging) return;

    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) > 5) {
      drag.moved = true;
    }

    if (drag.moved && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = MAP_WIDTH / Math.max(1, rect.width);
      const scaleY = MAP_HEIGHT / Math.max(1, rect.height);
      const svgScale = Math.max(scaleX, scaleY);
      setTransform(
        clampTransform({
          k: drag.startTransform.k,
          x: drag.startTransform.x + dxPx * svgScale,
          y: drag.startTransform.y + dyPx * svgScale,
        }),
      );
    }
  };

  const endPointer = (
    e: React.PointerEvent<SVGSVGElement>,
    cancelled: boolean,
  ) => {
    const hadPointer = activePointersRef.current.has(e.pointerId);
    activePointersRef.current.delete(e.pointerId);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    // If one finger remains after a two-finger pinch, transition smoothly without jumping or clicking
    if (activePointersRef.current.size === 1) {
      const [remaining] = Array.from(activePointersRef.current.values());
      pinchStateRef.current = null;
      dragStateRef.current = {
        isDragging: true,
        startX: remaining.x,
        startY: remaining.y,
        startTransform: transformRef.current,
        moved: true,
        wasMultiTouch: true,
      };
      return;
    }

    if (activePointersRef.current.size >= 2) {
      initPinchFromActivePointers();
      return;
    }

    pinchStateRef.current = null;
    const drag = dragStateRef.current;
    dragStateRef.current.isDragging = false;

    if (
      !cancelled &&
      hadPointer &&
      !drag.moved &&
      !drag.wasMultiTouch &&
      (e.pointerType !== 'mouse' || e.button === 0)
    ) {
      const mapPt = screenToMapCoords(e.clientX, e.clientY);
      if (!mapPt || !projection.invert) return;
      const lonLat = projection.invert(mapPt);
      if (
        !lonLat ||
        !Number.isFinite(lonLat[0]) ||
        !Number.isFinite(lonLat[1])
      ) {
        return;
      }
      if (mode === 'quiz' && currentTarget && !currentResult) {
        onMapGuess(
          [lonLat[0], lonLat[1]],
          countryFeatures,
          GERMANY_STATES_COLLECTION.features,
        );
      } else if (mode === 'explore') {
        const clickSvg = screenToSvgBase(e.clientX, e.clientY);
        if (!clickSvg) return;
        const t = transformRef.current;
        const rect = svgRef.current?.getBoundingClientRect();
        const svgPerCssPx = rect
          ? Math.max(
              MAP_WIDTH / Math.max(1, rect.width),
              MAP_HEIGHT / Math.max(1, rect.height),
            )
          : 1;
        const hitRadiusCssPx = e.pointerType === 'mouse' ? 22 : 34;
        let bestItem: GeoItem | null = null;
        let bestDist = hitRadiusCssPx * svgPerCssPx;
        for (const item of activeItems) {
          const p = projection(item.coords);
          if (!p) continue;
          const sx = p[0] * t.k + t.x;
          const sy = p[1] * t.k + t.y;
          const d = Math.hypot(clickSvg[0] - sx, clickSvg[1] - sy);
          if (d < bestDist) {
            bestDist = d;
            bestItem = item;
          }
        }
        if (bestItem) {
          onExploreSelect(bestItem, false);
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) =>
    endPointer(e, false);

  const handlePointerCancel = (e: React.PointerEvent<SVGSVGElement>) =>
    endPointer(e, true);

  const zoomBy = (factor: number) => {
    setTransform((prev) => {
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const actual = nextK / prev.k;
      const cx = MAP_WIDTH / 2;
      const cy = MAP_HEIGHT / 2;
      return clampTransform({
        k: nextK,
        x: cx - (cx - prev.x) * actual,
        y: cy - (cy - prev.y) * actual,
      });
    });
  };

  const activeQuizResult = mode === 'quiz' ? currentResult : null;
  const activeQuizAnchor = mode === 'quiz' ? currentAnchorPoint : null;

  // Determine active focus item to highlight on the map (either revealed quiz result or explore item)
  const highlightedItem: GeoItem | null =
    mode === 'quiz'
      ? activeQuizResult
        ? activeQuizResult.item
        : null
      : selectedExploreItem;

  const invScale = 1 / Math.pow(transform.k, 0.85);
  const strokeThin = 0.7 * invScale;
  const strokeMed = 1.6 * invScale;
  const strokeRiver = 2.1 * invScale;
  const strokeTrace = 3.4 * invScale;

  const toScreen = useCallback(
    (coords: [number, number]): [number, number] | null => {
      const p = projection(coords);
      if (!p) return null;
      return [p[0] * transform.k + transform.x, p[1] * transform.k + transform.y];
    },
    [projection, transform.k, transform.x, transform.y],
  );

  const showGermanyStates =
    layers.germanyStates ||
    transform.k >= 4.2 ||
    activeItems.some((i) => i.topicId === 'deutschland_laender');

  // Geodesic line connecting user click and target anchor
  const connectorPath = useMemo(() => {
    if (
      !activeQuizResult ||
      !activeQuizAnchor ||
      activeQuizResult.status === 'revealed'
    ) {
      return '';
    }
    if (activeQuizResult.insidePolygon || activeQuizResult.distanceKm < 15) {
      return '';
    }
    return (
      pathGen({
        type: 'LineString',
        coordinates: [activeQuizResult.clickedCoords, activeQuizAnchor],
      }) || ''
    );
  }, [activeQuizResult, activeQuizAnchor, pathGen]);

  const activeRivers = useMemo(
    () => activeItems.filter((i) => i.category === 'fluss'),
    [activeItems],
  );

  const activeMountainRanges = useMemo(
    () =>
      activeItems.filter(
        (i) => i.category === 'gebirge' && i.path && i.path.length > 1,
      ),
    [activeItems],
  );

  const activeMountainPeaks = useMemo(
    () =>
      activeItems.filter(
        (i) => i.category === 'gebirge' && (!i.path || i.path.length <= 1),
      ),
    [activeItems],
  );

  const statusColor = (status: GuessResult['status']) => {
    switch (status) {
      case 'hit':
        return '#059669';
      case 'close':
        return '#D97706';
      case 'miss':
        return '#DC2626';
      case 'revealed':
        return '#0284C7';
    }
  };

  const highlightCountryIds = useMemo(
    () => new Set(highlightedItem?.countryIds ?? []),
    [highlightedItem],
  );

  const highlightColor = activeQuizResult
    ? statusColor(activeQuizResult.status)
    : '#0284C7';

  return (
    <div className="relative flex-1 h-full overflow-hidden bg-[#E5EFF7] select-none">
      {/* Main SVG Map Stage */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={() => {
          setCursorCoords(null);
          setHoveredCountryId(null);
          setHoveredStateCode(null);
        }}
        className={`w-full h-full touch-none ${
          mode === 'quiz' && currentTarget && !currentResult
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        }`}
        role="img"
        aria-label="Interaktive topografische Stummkarte"
      >
        <defs>
          <radialGradient id="ocean-vignette" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="#ECF4FA" />
            <stop offset="100%" stopColor="#DCEAF5" />
          </radialGradient>
        </defs>

        <g
          ref={mapGroupRef}
          transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}
        >
          {/* Ocean Sphere */}
          <rect
            x={-MAP_WIDTH}
            y={-MAP_HEIGHT}
            width={MAP_WIDTH * 3}
            height={MAP_HEIGHT * 3}
            fill="url(#ocean-vignette)"
          />

          {/* Graticule Grid & Equator */}
          <path
            d={graticulePath}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth={0.55 * invScale}
            strokeOpacity={0.6}
          />
          <path
            d={equatorPath}
            fill="none"
            stroke="#94A3B8"
            strokeWidth={0.85 * invScale}
            strokeDasharray={`${4 * invScale} ${3 * invScale}`}
            strokeOpacity={0.75}
          />

          {/* Country Polygons */}
          <g>
            {countryPaths.map((country) => {
              const isHighlighted = highlightCountryIds.has(country.id);
              const isHovered = hoveredCountryId === country.id;
              return (
                <path
                  key={country.key}
                  d={country.d}
                  onPointerEnter={() => setHoveredCountryId(country.id)}
                  onPointerLeave={() =>
                    setHoveredCountryId((prev) =>
                      prev === country.id ? null : prev,
                    )
                  }
                  fill={
                    isHighlighted
                      ? `${highlightColor}29`
                      : isHovered
                        ? '#E8E3D8'
                        : '#F3F1EC'
                  }
                  stroke={
                    isHighlighted
                      ? highlightColor
                      : layers.borders
                        ? isHovered
                          ? '#475569'
                          : '#94A3B8'
                        : '#F3F1EC'
                  }
                  strokeWidth={
                    isHighlighted
                      ? 2.1 * invScale
                      : isHovered
                        ? 1.15 * invScale
                        : strokeThin
                  }
                  strokeLinejoin="round"
                />
              );
            })}
          </g>

          {/* German Federal States (Bundesländer) Outlines */}
          {showGermanyStates && (
            <g>
              {germanyStatePaths.map((state) => {
                const isTargetState =
                  highlightedItem?.stateCode === state.code;
                const isHovered = hoveredStateCode === state.code;
                return (
                  <path
                    key={state.code}
                    d={state.d}
                    onPointerEnter={() => setHoveredStateCode(state.code)}
                    onPointerLeave={() =>
                      setHoveredStateCode((prev) =>
                        prev === state.code ? null : prev,
                      )
                    }
                    fill={
                      isTargetState
                        ? `${highlightColor}33`
                        : isHovered
                          ? '#0284C714'
                          : 'transparent'
                    }
                    stroke={isTargetState ? highlightColor : '#475569'}
                    strokeWidth={
                      isTargetState
                        ? 2.2 * invScale
                        : isHovered
                          ? 1.35 * invScale
                          : 0.75 * invScale
                    }
                    strokeDasharray={
                      isTargetState
                        ? undefined
                        : `${2.5 * invScale} ${1.8 * invScale}`
                    }
                    strokeLinejoin="round"
                  />
                );
              })}
            </g>
          )}

          {/* Mountain Ridges & Unlabeled Peaks */}
          {layers.mountains && (
            <g pointerEvents="none">
              {activeMountainRanges.map((m) => {
                const d = featurePathMap.get(m.id);
                if (!d) return null;
                return (
                  <path
                    key={`mr-${m.id}`}
                    d={d}
                    fill="none"
                    stroke="#A16207"
                    strokeOpacity={0.32}
                    strokeWidth={4.2 * invScale}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={`${1.5 * invScale} ${3.5 * invScale}`}
                  />
                );
              })}
              {activeMountainPeaks.map((peak) => {
                const pt = projection(peak.coords);
                if (!pt) return null;
                const s = 4 * invScale;
                return (
                  <polygon
                    key={`pk-${peak.id}`}
                    points={`${pt[0]},${pt[1] - s} ${pt[0] - s * 0.85},${pt[1] + s * 0.7} ${pt[0] + s * 0.85},${pt[1] + s * 0.7}`}
                    fill="#92400E"
                    fillOpacity={0.45}
                  />
                );
              })}
            </g>
          )}

          {/* Unlabeled Traced Rivers Layer */}
          {layers.rivers && (
            <g pointerEvents="none">
              {activeRivers.map((river) => {
                const d = featurePathMap.get(river.id);
                if (!d) return null;
                const isSolvedRiver = solvedResults.some(
                  (r) => r.item.id === river.id,
                );
                return (
                  <path
                    key={`rv-${river.id}`}
                    d={d}
                    fill="none"
                    stroke={isSolvedRiver ? '#0284C7' : '#38BDF8'}
                    strokeOpacity={isSolvedRiver ? 0.9 : 0.72}
                    strokeWidth={strokeRiver}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </g>
          )}

          {/* Previously Solved Area Outlines (in map space) */}
          {layers.foundLabels &&
            solvedResults.map((res) => {
              if (highlightedItem?.id === res.item.id) return null;
              const areaD = areaPathMap.get(res.item.id);
              if (!areaD) return null;
              const c = statusColor(res.status);
              return (
                <path
                  key={`solved-area-${res.item.id}`}
                  d={areaD}
                  fill={c}
                  fillOpacity={0.07}
                  stroke={c}
                  strokeOpacity={0.45}
                  strokeWidth={1.1 * invScale}
                  strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              );
            })}

          {/* Highlighted / Animated Traced Path (River, Ridge, Trench, Equator) */}
          {highlightedItem && highlightedItem.path && (
            <g pointerEvents="none">
              <path
                d={
                  pathGen({
                    type: 'LineString',
                    coordinates: highlightedItem.path,
                  }) || ''
                }
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={strokeTrace * 1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity={0.92}
              />
              <path
                key={`trace-${highlightedItem.id}-${activeQuizResult?.status ?? 'exp'}`}
                d={
                  pathGen({
                    type: 'LineString',
                    coordinates: highlightedItem.path,
                  }) || ''
                }
                pathLength={1000}
                fill="none"
                stroke={highlightColor}
                strokeWidth={strokeTrace}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="river-trace-animate"
              />
              {/* Source & Mouth dots */}
              {(() => {
                const startPt = projection(highlightedItem.path[0]);
                const endPt = projection(
                  highlightedItem.path[highlightedItem.path.length - 1],
                );
                return (
                  <>
                    {startPt && (
                      <circle
                        cx={startPt[0]}
                        cy={startPt[1]}
                        r={3.2 * invScale}
                        fill="#FFFFFF"
                        stroke={highlightColor}
                        strokeWidth={1.6 * invScale}
                      />
                    )}
                    {endPt && (
                      <circle
                        cx={endPt[0]}
                        cy={endPt[1]}
                        r={3.6 * invScale}
                        fill={highlightColor}
                        stroke="#FFFFFF"
                        strokeWidth={1.3 * invScale}
                      />
                    )}
                  </>
                );
              })()}
            </g>
          )}

          {/* Encircled Area Highlight (Basins, Lakes, Seas, Deserts, Regions, Islands) */}
          {highlightedItem &&
            (() => {
              const areaD = areaPathMap.get(highlightedItem.id);
              if (!areaD) return null;
              return (
                <g pointerEvents="none">
                  <path
                    d={areaD}
                    fill={highlightColor}
                    fillOpacity={0.14}
                    stroke="#FFFFFF"
                    strokeWidth={4.2 * invScale}
                    strokeLinejoin="round"
                    strokeOpacity={0.9}
                  />
                  <path
                    key={`area-${highlightedItem.id}-${activeQuizResult?.status ?? 'exp'}`}
                    d={areaD}
                    pathLength={1000}
                    fill="none"
                    stroke={highlightColor}
                    strokeWidth={2.3 * invScale}
                    strokeLinejoin="round"
                    className="area-circle-animate"
                  />
                </g>
              );
            })()}

          {/* Geodesic Connector (in map space) */}
          {activeQuizResult &&
            activeQuizResult.status !== 'revealed' &&
            connectorPath && (
              <path
                d={connectorPath}
                fill="none"
                stroke={statusColor(activeQuizResult.status)}
                strokeWidth={strokeMed}
                strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                pointerEvents="none"
              />
            )}
        </g>

        {/* Unscaled Screen-Space Overlay for Crisp Dots, Pins & Text Labels */}
        <g pointerEvents="none">
          {/* Explore Mode: clickable subtle dots for all active items */}
          {mode === 'explore' &&
            activeItems.map((item) => {
              if (highlightedItem?.id === item.id) return null;
              const sPt = toScreen(item.coords);
              if (!sPt) return null;
              return (
                <circle
                  key={`exp-${item.id}`}
                  cx={sPt[0]}
                  cy={sPt[1]}
                  r={4.2}
                  fill={
                    item.category === 'fluss'
                      ? '#0284C7'
                      : item.category === 'gebirge'
                        ? '#B45309'
                        : '#334155'
                  }
                  fillOpacity={0.78}
                  stroke="#FFFFFF"
                  strokeWidth={1.4}
                />
              );
            })}

          {/* Previously Solved Pins & Labels */}
          {layers.foundLabels &&
            solvedResults.map((res) => {
              if (highlightedItem?.id === res.item.id) return null;
              const sPt = toScreen(res.item.coords);
              if (!sPt) return null;
              const c = statusColor(res.status);
              const isArea = areaPathMap.has(res.item.id);
              return (
                <g key={`solved-${res.item.id}`}>
                  {!isArea && (
                    <circle
                      cx={sPt[0]}
                      cy={sPt[1]}
                      r={3.5}
                      fill={c}
                      stroke="#FFFFFF"
                      strokeWidth={1.2}
                    />
                  )}
                  <text
                    x={isArea ? sPt[0] : sPt[0] + 6}
                    y={isArea ? sPt[1] : sPt[1] + 3.5}
                    textAnchor={isArea ? 'middle' : 'start'}
                    dominantBaseline={isArea ? 'central' : 'auto'}
                    fontSize={11}
                    fontWeight={600}
                    fill="#334155"
                    stroke="#FFFFFF"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {res.item.name}
                  </text>
                </g>
              );
            })}

          {/* User Guess Pin (Quiz Mode) */}
          {activeQuizResult &&
            activeQuizResult.status !== 'revealed' &&
            (() => {
              const userPt = toScreen(activeQuizResult.clickedCoords);
              if (!userPt) return null;
              return (
                <circle
                  cx={userPt[0]}
                  cy={userPt[1]}
                  r={5}
                  fill={statusColor(activeQuizResult.status)}
                  stroke="#FFFFFF"
                  strokeWidth={1.8}
                />
              );
            })()}

          {/* Target Location Marker & Crisp Label (Quiz Reveal or Explore Selection) */}
          {highlightedItem &&
            (() => {
              const hasArea = areaPathMap.has(highlightedItem.id);
              const centerPt = toScreen(highlightedItem.coords);
              const anchorPt = toScreen(
                activeQuizAnchor && activeQuizResult
                  ? activeQuizAnchor
                  : highlightedItem.coords,
              );
              if (!centerPt || !anchorPt) return null;

              if (hasArea) {
                return (
                  <g>
                    {activeQuizResult &&
                      activeQuizResult.status !== 'revealed' &&
                      !activeQuizResult.insidePolygon && (
                        <circle
                          cx={anchorPt[0]}
                          cy={anchorPt[1]}
                          r={4.5}
                          fill={highlightColor}
                          stroke="#FFFFFF"
                          strokeWidth={1.6}
                        />
                      )}
                    <text
                      x={centerPt[0]}
                      y={centerPt[1]}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={13.5}
                      fontWeight={700}
                      fill="#0F172A"
                      stroke="#FFFFFF"
                      strokeWidth={4}
                      strokeLinejoin="round"
                      paintOrder="stroke"
                    >
                      {highlightedItem.name}
                    </text>
                  </g>
                );
              }

              return (
                <g>
                  <circle
                    cx={anchorPt[0]}
                    cy={anchorPt[1]}
                    r={7}
                    fill={highlightColor}
                    fillOpacity={0.25}
                    className="pin-pulse"
                  />
                  <circle
                    cx={anchorPt[0]}
                    cy={anchorPt[1]}
                    r={5.5}
                    fill={highlightColor}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  <text
                    x={anchorPt[0] + 9}
                    y={anchorPt[1] + 4.5}
                    fontSize={13.5}
                    fontWeight={700}
                    fill="#0F172A"
                    stroke="#FFFFFF"
                    strokeWidth={4}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {highlightedItem.name}
                  </text>
                </g>
              );
            })()}
        </g>
      </svg>

      {/* Top-Center Prompt & Feedback Deck */}
      {mode === 'quiz' && (
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 flex flex-col items-center z-20">
          {currentTarget ? (
            <div className="pointer-events-auto w-full max-w-xl bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-sm px-3.5 py-2.5 sm:px-5 sm:py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="truncate">
                    {TOPIC_LABEL_MAP[currentTarget.topicId]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 whitespace-nowrap">
                    {CATEGORY_LABELS[currentTarget.category]}
                  </span>
                </div>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                  Begriff {Math.min(quizProgress.currentIndex + 1, quizProgress.total)} /{' '}
                  {quizProgress.total}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-tight">
                    {currentTarget.name}
                  </h1>
                  {currentResult && currentTarget.subtitle && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      {currentTarget.subtitle}
                    </p>
                  )}
                </div>

                {!currentResult ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onRevealSolution}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Lösung
                    </button>
                    <button
                      type="button"
                      onClick={onSkipQuestion}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Überspringen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onNextQuestion}
                    className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Nächster Begriff →
                  </button>
                )}
              </div>

              {/* Result Feedback Line */}
              {currentResult && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium">
                    {currentResult.status === 'hit' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        Treffer
                      </span>
                    )}
                    {currentResult.status === 'close' && (
                      <span className="inline-flex items-center gap-1.5 text-amber-700">
                        <TriangleAlert className="w-4 h-4 shrink-0" />
                        Knapp daneben
                      </span>
                    )}
                    {currentResult.status === 'miss' && (
                      <span className="inline-flex items-center gap-1.5 text-red-700">
                        <XCircle className="w-4 h-4 shrink-0" />
                        Verfehlt
                      </span>
                    )}
                    {currentResult.status === 'revealed' && (
                      <span className="inline-flex items-center gap-1.5 text-sky-700">
                        <Compass className="w-4 h-4 shrink-0" />
                        Lösung eingeblendet
                      </span>
                    )}
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {currentResult.status === 'revealed'
                        ? formatCoords(currentTarget.coords)
                        : currentResult.insidePolygon
                          ? '0 km · Innerhalb der Grenzen'
                          : `${currentResult.distanceKm} km entfernt`}
                    </span>
                  </div>
                  <span className="text-slate-400 hidden sm:inline">
                    Enter drücken für nächsten Begriff
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="pointer-events-auto bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-sm px-5 py-4 text-center max-w-md">
              <p className="text-sm font-medium text-slate-800">
                Keine Begriffe ausgewählt
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Aktiviere links mindestens ein Thema und eine Kategorie, um die
                Runde zu starten.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Explore Mode Header Banner */}
      {mode === 'explore' && (
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 flex justify-center z-20">
          <div className="pointer-events-auto bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-sm px-3.5 py-2.5 sm:px-5 sm:py-3 max-w-xl w-full flex items-center justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <div className="text-xs text-slate-500">
                Atlas entdecken
                {selectedExploreItem && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{CATEGORY_LABELS[selectedExploreItem.category]}</span>
                  </>
                )}
              </div>
              <div className="font-display text-lg font-semibold text-slate-900 truncate">
                {selectedExploreItem
                  ? selectedExploreItem.name
                  : 'Punkt auf der Karte oder Begriff rechts wählen'}
              </div>
              {selectedExploreItem?.subtitle && (
                <div className="text-xs text-slate-600 truncate">
                  {selectedExploreItem.subtitle}
                </div>
              )}
            </div>
            {selectedExploreItem && (
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-500">
                  {formatCoords(selectedExploreItem.coords)}
                </span>
                <button
                  type="button"
                  onClick={() => onExploreSelect(selectedExploreItem, true)}
                  title="Auf Begriff zentrieren"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  Zentrieren
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top-Right Compact Stats Readout (Quiz Mode) */}
      {mode === 'quiz' && quizProgress.total > 0 && (
        <div className="hidden xl:flex items-center gap-4 bg-white/92 backdrop-blur-sm border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-600 absolute top-4 right-4 z-20 shadow-sm">
          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500">Treffer</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {quizProgress.hits}
            </span>
          </div>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500">Serie</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {quizProgress.streak}
            </span>
          </div>
        </div>
      )}

      {/* Bottom-Left Map Layer Toggles & Zoom Controls */}
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 flex items-end justify-between gap-2 sm:gap-3 pointer-events-none z-20">
        <div className="pointer-events-auto relative">
          {/* Mobile compact Ebenen toggle + popover */}
          {mobileLayersOpen && (
            <div className="sm:hidden absolute bottom-full left-0 mb-2 w-48 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-md p-2.5 flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={layers.rivers}
                  onChange={() => onToggleLayer('rivers')}
                  className="h-4 w-4 rounded accent-sky-700 cursor-pointer"
                />
                <span>Flüsse</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={layers.borders}
                  onChange={() => onToggleLayer('borders')}
                  className="h-4 w-4 rounded accent-sky-700 cursor-pointer"
                />
                <span>Ländergrenzen</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={layers.germanyStates}
                  onChange={() => onToggleLayer('germanyStates')}
                  className="h-4 w-4 rounded accent-sky-700 cursor-pointer"
                />
                <span>Bundesländer</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={layers.mountains}
                  onChange={() => onToggleLayer('mountains')}
                  className="h-4 w-4 rounded accent-sky-700 cursor-pointer"
                />
                <span>Gebirge</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={layers.foundLabels}
                  onChange={() => onToggleLayer('foundLabels')}
                  className="h-4 w-4 rounded accent-sky-700 cursor-pointer"
                />
                <span>Gelöste Namen</span>
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileLayersOpen((o) => !o)}
            aria-expanded={mobileLayersOpen}
            className="sm:hidden bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm px-3 py-2.5 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Ebenen</span>
          </button>

          {/* Desktop/Tablet inline layer checkboxes */}
          <div className="hidden sm:flex bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm px-3 py-2 flex-wrap items-center gap-x-4 gap-y-1.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers.rivers}
                onChange={() => onToggleLayer('rivers')}
                className="h-3.5 w-3.5 rounded accent-sky-700 cursor-pointer"
              />
              <span>Flüsse</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers.borders}
                onChange={() => onToggleLayer('borders')}
                className="h-3.5 w-3.5 rounded accent-sky-700 cursor-pointer"
              />
              <span>Ländergrenzen</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers.germanyStates}
                onChange={() => onToggleLayer('germanyStates')}
                className="h-3.5 w-3.5 rounded accent-sky-700 cursor-pointer"
              />
              <span>Bundesländer</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers.mountains}
                onChange={() => onToggleLayer('mountains')}
                className="h-3.5 w-3.5 rounded accent-sky-700 cursor-pointer"
              />
              <span>Gebirge</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers.foundLabels}
                onChange={() => onToggleLayer('foundLabels')}
                className="h-3.5 w-3.5 rounded accent-sky-700 cursor-pointer"
              />
              <span>Gelöste Namen</span>
            </label>
          </div>
        </div>

        {/* Bottom-Right Coordinate Readout + Zoom Bar */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {cursorCoords && (
            <div className="hidden sm:block bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-600 shadow-sm">
              {formatCoords(cursorCoords)}
            </div>
          )}

          <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg shadow-sm flex items-center divide-x divide-slate-200">
            <button
              type="button"
              onClick={onFocusActiveTopics}
              title="Auf aktive Themen zoomen"
              aria-label="Auf aktive Themen zoomen"
              className="px-2.5 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 rounded-l-lg cursor-pointer"
            >
              <LocateFixed className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Fokus</span>
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1.6)}
              disabled={transform.k >= MAX_ZOOM - 0.05}
              title="Vergrößern"
              aria-label="Karte vergrößern"
              className="p-2.5 sm:p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-default cursor-pointer"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1 / 1.6)}
              disabled={transform.k <= MIN_ZOOM + 0.01}
              title="Verkleinern"
              aria-label="Karte verkleinern"
              className="p-2.5 sm:p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-default cursor-pointer"
            >
              <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => animateTo([10, 15], 1)}
              title="Weltansicht zurücksetzen"
              aria-label="Weltansicht zurücksetzen"
              className="p-2.5 sm:p-2 text-slate-700 hover:bg-slate-50 rounded-r-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
