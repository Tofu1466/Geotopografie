export type TopicId =
  | 'erde'
  | 'deutschland'
  | 'deutschland_laender'
  | 'europa'
  | 'asien_russland'
  | 'asien_ost_suedost'
  | 'asien_sued'
  | 'orient'
  | 'schwarzafrika'
  | 'lateinamerika'
  | 'angloamerika'
  | 'australien_ozeanien';

export type FeatureCategory =
  | 'land'
  | 'bundesland'
  | 'stadt'
  | 'fluss'
  | 'gebirge'
  | 'gewaesser'
  | 'region'
  | 'insel';

export interface GeoItem {
  id: string;
  name: string;
  subtitle?: string;
  topicId: TopicId;
  category: FeatureCategory;
  /** Primary [longitude, latitude] anchor */
  coords: [number, number];
  /** Ordered polyline [longitude, latitude][] for rivers, canals, mountain ridges, trenches, equator */
  path?: [number, number][];
  /** ISO 3166-1 numeric country IDs from world-atlas/countries-50m.json */
  countryIds?: string[];
  /** German federal state code (e.g. 'BY', 'NW') for Bundesland polygon hit-testing & outlining */
  stateCode?: string;
  /** Optional geodesic ellipse [rxKm (east-west), ryKm (north-south), angleDeg] for encircling basins, lakes, seas, and regions */
  area?: {
    rxKm: number;
    ryKm: number;
    angle?: number;
  };
  /** Hit tolerance in kilometers */
  toleranceKm: number;
}

export interface TopicDefinition {
  id: TopicId;
  label: string;
  shortLabel: string;
  groupId: string;
}

export interface TopicGroup {
  id: string;
  roman: string;
  title: string;
  topics: TopicDefinition[];
  /** Suggested map focus [lon, lat, zoomScale] */
  focus: {
    center: [number, number];
    zoom: number;
  };
}

export type AppMode = 'quiz' | 'explore' | 'list';

export interface MapLayers {
  rivers: boolean;
  borders: boolean;
  mountains: boolean;
  foundLabels: boolean;
  germanyStates: boolean;
}

export interface GuessResult {
  item: GeoItem;
  clickedCoords: [number, number];
  distanceKm: number;
  status: 'hit' | 'close' | 'miss' | 'revealed';
  insidePolygon?: boolean;
}
