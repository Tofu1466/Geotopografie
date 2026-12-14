import {geoArea, geoCircle, geoContains, geoDistance} from 'd3-geo';
import type {Feature, Geometry, Polygon} from 'geojson';
import {GeoItem, GuessResult} from '../types/geography';

const EARTH_RADIUS_KM = 6371;
const KM_PER_DEG_LAT = 111.32;

export function haversineKm(
  a: [number, number],
  b: [number, number],
): number {
  const rad = geoDistance(a, b);
  return Number.isFinite(rad) ? rad * EARTH_RADIUS_KM : 0;
}

export function distanceToPolylineKm(
  point: [number, number],
  path: [number, number][],
): {distanceKm: number; closestPoint: [number, number]} {
  if (path.length === 0) {
    return {distanceKm: Infinity, closestPoint: point};
  }
  if (path.length === 1) {
    return {distanceKm: haversineKm(point, path[0]), closestPoint: path[0]};
  }

  let minDistance = Infinity;
  let bestPoint: [number, number] = path[0];
  const cosLat = Math.max(0.2, Math.cos((point[1] * Math.PI) / 180));

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];

    const ax = a[0] * cosLat;
    const ay = a[1];
    const bx = b[0] * cosLat;
    const by = b[1];
    const px = point[0] * cosLat;
    const py = point[1];

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    }

    const candidate: [number, number] = [
      a[0] + t * (b[0] - a[0]),
      a[1] + t * (b[1] - a[1]),
    ];
    const d = haversineKm(point, candidate);
    if (d < minDistance) {
      minDistance = d;
      bestPoint = candidate;
    }
  }

  return {distanceKm: minDistance, closestPoint: bestPoint};
}

/**
 * Generates a D3-compatible spherical polygon (clockwise exterior ring)
 * for encircling basins, lakes, seas, deserts, islands, and regions.
 */
export function getAreaPolygon(item: GeoItem): Feature<Polygon> | null {
  // Countries & federal states already have exact/state polygons; rivers/ridges have paths
  if (item.countryIds && item.countryIds.length > 0) return null;
  if (item.stateCode) return null;
  if (item.path && item.path.length > 1) return null;

  const isAreaCategory =
    item.category === 'gewaesser' ||
    item.category === 'region' ||
    item.category === 'insel' ||
    Boolean(item.area);

  if (!isAreaCategory) return null;

  const rxKm = item.area?.rxKm ?? Math.min(item.toleranceKm * 0.85, 1600);
  const ryKm = item.area?.ryKm ?? Math.min(item.toleranceKm * 0.85, 1600);
  const angleDeg = item.area?.angle ?? 0;

  // Use native spherical geoCircle when circular or near the poles
  if (
    Math.abs(rxKm - ryKm) < 5 ||
    Math.abs(item.coords[1]) > 74
  ) {
    const avgRadiusKm = (rxKm + ryKm) / 2;
    const radiusDeg = Math.min(
      55,
      Math.max(0.25, (avgRadiusKm / EARTH_RADIUS_KM) * (180 / Math.PI)),
    );
    const circleGeom = geoCircle()
      .center(item.coords)
      .radius(radiusDeg)
      .precision(6)();
    return {
      type: 'Feature',
      properties: {},
      geometry: circleGeom,
    };
  }

  // Elliptical region in local km coordinates
  const [lon0, lat0] = item.coords;
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const cosLat = Math.max(0.22, Math.cos((lat0 * Math.PI) / 180));
  const steps = 48;
  const ring: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    // Clockwise sweep on lon/lat plane
    const theta = -(i / steps) * Math.PI * 2;
    const lx = rxKm * Math.cos(theta);
    const ly = ryKm * Math.sin(theta);

    const dxKm = lx * cosA - ly * sinA;
    const dyKm = lx * sinA + ly * cosA;

    const lat = Math.max(-84, Math.min(84, lat0 + dyKm / KM_PER_DEG_LAT));
    const lon = Math.max(
      -179.5,
      Math.min(179.5, lon0 + dxKm / (KM_PER_DEG_LAT * cosLat)),
    );
    ring.push([lon, lat]);
  }

  const poly: Feature<Polygon> = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
  };

  if (geoArea(poly) > Math.PI * 2) {
    poly.geometry.coordinates[0] = [...ring].reverse();
  }

  return poly;
}

export function evaluateGuess(
  clickedCoords: [number, number],
  item: GeoItem,
  countryFeatures: Feature<Geometry, {name?: string}>[],
  stateFeatures: Feature<Geometry, {code: string; name: string}>[],
): {result: GuessResult; anchorPoint: [number, number]} {
  // 1. Check country polygon match
  if (item.countryIds && item.countryIds.length > 0) {
    const matchingCountries = countryFeatures.filter((f) =>
      item.countryIds!.includes(String(f.id ?? '')),
    );
    for (const feature of matchingCountries) {
      if (geoContains(feature, clickedCoords)) {
        return {
          result: {
            item,
            clickedCoords,
            distanceKm: 0,
            status: 'hit',
            insidePolygon: true,
          },
          anchorPoint: clickedCoords,
        };
      }
    }
  }

  // 2. Check German state polygon match
  if (item.stateCode) {
    const stateFeature = stateFeatures.find(
      (f) => f.properties.code === item.stateCode,
    );
    if (stateFeature && geoContains(stateFeature, clickedCoords)) {
      return {
        result: {
          item,
          clickedCoords,
          distanceKm: 0,
          status: 'hit',
          insidePolygon: true,
        },
        anchorPoint: clickedCoords,
      };
    }
  }

  // 3. Check encircled area polygon (basins, lakes, seas, regions, islands)
  const areaPoly = getAreaPolygon(item);
  if (areaPoly) {
    if (geoContains(areaPoly, clickedCoords)) {
      return {
        result: {
          item,
          clickedCoords,
          distanceKm: 0,
          status: 'hit',
          insidePolygon: true,
        },
        anchorPoint: item.coords,
      };
    }

    const ring = areaPoly.geometry.coordinates[0] as [number, number][];
    const edge = distanceToPolylineKm(clickedCoords, ring);
    const roundedKm = Math.round(edge.distanceKm);
    let status: GuessResult['status'] = 'miss';
    if (edge.distanceKm <= item.toleranceKm * 0.45) {
      status = 'hit';
    } else if (edge.distanceKm <= item.toleranceKm * 1.4) {
      status = 'close';
    }
    return {
      result: {
        item,
        clickedCoords,
        distanceKm: roundedKm,
        status,
      },
      anchorPoint: edge.closestPoint,
    };
  }

  // 4. Check polyline (river / canal / mountain ridge / equator) or point
  let distanceKm: number;
  let anchorPoint: [number, number] = item.coords;

  if (item.path && item.path.length > 1) {
    const poly = distanceToPolylineKm(clickedCoords, item.path);
    distanceKm = poly.distanceKm;
    anchorPoint = poly.closestPoint;
  } else {
    distanceKm = haversineKm(clickedCoords, item.coords);
  }

  const roundedKm = Math.round(distanceKm);
  let status: GuessResult['status'] = 'miss';
  if (distanceKm <= item.toleranceKm) {
    status = 'hit';
  } else if (distanceKm <= item.toleranceKm * 2.2) {
    status = 'close';
  }

  return {
    result: {
      item,
      clickedCoords,
      distanceKm: roundedKm,
      status,
    },
    anchorPoint,
  };
}

export function formatCoords(coords: [number, number]): string {
  const [lon, lat] = coords;
  const latStr = `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'O' : 'W'}`;
  return `${latStr} · ${lonStr}`;
}
