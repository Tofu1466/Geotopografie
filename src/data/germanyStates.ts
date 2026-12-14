import {geoArea} from 'd3-geo';
import type {Feature, FeatureCollection, Polygon} from 'geojson';

export interface BundeslandProperties {
  code: string;
  name: string;
}

function makeStateFeature(
  code: string,
  name: string,
  coords: [number, number][],
): Feature<Polygon, BundeslandProperties> {
  const closed: [number, number][] =
    coords[0][0] === coords[coords.length - 1][0] &&
    coords[0][1] === coords[coords.length - 1][1]
      ? coords
      : [...coords, coords[0]];

  const feature: Feature<Polygon, BundeslandProperties> = {
    type: 'Feature',
    properties: {code, name},
    geometry: {
      type: 'Polygon',
      coordinates: [closed],
    },
  };

  // d3-geo expects clockwise exterior rings on the sphere (area < 2*PI)
  if (geoArea(feature) > Math.PI * 2) {
    feature.geometry.coordinates[0] = [...closed].reverse();
  }

  return feature;
}

export const GERMANY_STATES_COLLECTION: FeatureCollection<
  Polygon,
  BundeslandProperties
> = {
  type: 'FeatureCollection',
  features: [
    makeStateFeature('SH', 'Schleswig-Holstein', [
      [8.4, 54.9],
      [9.5, 54.85],
      [10.8, 54.4],
      [11.2, 54.45],
      [10.9, 53.95],
      [10.7, 53.5],
      [9.9, 53.65],
      [9.4, 53.85],
      [8.8, 53.95],
      [8.6, 54.4],
    ]),
    makeStateFeature('HH', 'Hamburg', [
      [9.72, 53.62],
      [10.12, 53.72],
      [10.32, 53.52],
      [10.1, 53.42],
      [9.75, 53.46],
    ]),
    makeStateFeature('MV', 'Mecklenburg-Vorpommern', [
      [10.85, 53.95],
      [11.5, 54.1],
      [12.3, 54.45],
      [13.4, 54.68],
      [13.8, 54.15],
      [14.3, 53.85],
      [14.42, 53.3],
      [13.6, 53.3],
      [12.9, 53.18],
      [11.8, 53.2],
      [10.7, 53.45],
    ]),
    makeStateFeature('HB', 'Bremen', [
      [8.48, 53.58],
      [8.98, 53.18],
      [8.88, 53.01],
      [8.55, 53.1],
    ]),
    makeStateFeature('NI', 'Niedersachsen', [
      [7.15, 53.65],
      [8.6, 53.85],
      [9.5, 53.85],
      [10.5, 53.45],
      [11.55, 53.05],
      [11.0, 52.45],
      [10.75, 51.9],
      [10.55, 51.55],
      [9.65, 51.35],
      [9.4, 51.7],
      [8.75, 52.15],
      [8.0, 52.2],
      [7.15, 52.35],
      [6.7, 52.65],
      [7.15, 53.25],
    ]),
    makeStateFeature('BE', 'Berlin', [
      [13.1, 52.62],
      [13.55, 52.66],
      [13.75, 52.45],
      [13.55, 52.35],
      [13.12, 52.42],
    ]),
    makeStateFeature('BB', 'Brandenburg', [
      [11.55, 53.1],
      [12.8, 53.2],
      [14.4, 53.3],
      [14.75, 52.6],
      [14.7, 51.6],
      [13.7, 51.4],
      [12.95, 51.7],
      [12.2, 52.1],
      [12.2, 52.75],
    ]),
    makeStateFeature('ST', 'Sachsen-Anhalt', [
      [10.75, 52.45],
      [11.6, 53.0],
      [12.2, 52.75],
      [12.9, 51.8],
      [12.2, 51.2],
      [11.4, 51.1],
      [10.95, 51.5],
      [10.6, 51.85],
    ]),
    makeStateFeature('NW', 'Nordrhein-Westfalen', [
      [6.0, 51.85],
      [6.9, 52.25],
      [8.0, 52.25],
      [8.9, 52.45],
      [9.4, 51.7],
      [8.8, 51.35],
      [8.2, 50.8],
      [7.4, 50.6],
      [6.35, 50.35],
      [6.0, 50.8],
    ]),
    makeStateFeature('HE', 'Hessen', [
      [8.8, 51.35],
      [9.65, 51.35],
      [10.15, 51.0],
      [10.0, 50.45],
      [9.5, 50.1],
      [8.95, 49.55],
      [8.35, 49.85],
      [7.85, 50.1],
      [8.1, 50.75],
    ]),
    makeStateFeature('TH', 'Thüringen', [
      [9.95, 51.45],
      [10.95, 51.55],
      [11.8, 51.2],
      [12.55, 50.9],
      [11.85, 50.35],
      [10.7, 50.25],
      [9.95, 50.6],
      [10.1, 51.05],
    ]),
    makeStateFeature('SN', 'Sachsen', [
      [12.2, 51.55],
      [13.7, 51.45],
      [15.0, 51.3],
      [14.8, 50.85],
      [13.8, 50.68],
      [12.9, 50.4],
      [12.1, 50.2],
      [11.9, 50.55],
      [12.45, 50.95],
      [12.2, 51.2],
    ]),
    makeStateFeature('RP', 'Rheinland-Pfalz', [
      [6.15, 50.35],
      [7.4, 50.6],
      [8.1, 50.75],
      [7.85, 50.1],
      [8.4, 49.85],
      [8.45, 49.15],
      [7.6, 49.05],
      [7.1, 49.45],
      [6.4, 49.5],
      [6.1, 49.95],
    ]),
    makeStateFeature('SL', 'Saarland', [
      [6.36, 49.52],
      [7.1, 49.55],
      [7.35, 49.2],
      [6.7, 49.12],
      [6.38, 49.25],
    ]),
    makeStateFeature('BW', 'Baden-Württemberg', [
      [7.52, 47.6],
      [7.75, 48.6],
      [8.45, 49.15],
      [8.5, 49.65],
      [9.5, 49.75],
      [10.1, 49.35],
      [10.45, 48.65],
      [10.1, 48.0],
      [9.7, 47.55],
      [8.6, 47.65],
    ]),
    makeStateFeature('BY', 'Bayern', [
      [9.05, 50.1],
      [10.0, 50.5],
      [10.7, 50.25],
      [11.85, 50.35],
      [12.25, 50.2],
      [13.0, 49.4],
      [13.84, 48.77],
      [13.1, 47.95],
      [12.9, 47.55],
      [11.6, 47.45],
      [10.2, 47.28],
      [9.7, 47.55],
      [10.1, 48.0],
      [10.45, 48.65],
      [10.1, 49.35],
      [9.5, 49.75],
    ]),
  ],
};
