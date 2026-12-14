import {GeoItem} from '../types/geography';
import {ITEMS_EUROPE_WORLD} from './itemsEuropeWorld';
import {ITEMS_GERMANY} from './itemsGermany';
import {ITEMS_GLOBAL} from './itemsGlobal';

export const ALL_GEO_ITEMS: GeoItem[] = [
  ...ITEMS_EUROPE_WORLD,
  ...ITEMS_GERMANY,
  ...ITEMS_GLOBAL,
];
