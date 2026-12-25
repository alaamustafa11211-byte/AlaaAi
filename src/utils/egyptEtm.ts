// Official Egyptian Transverse Mercator (ETM — Egypt 1907 / Helmert 1906)
// Powered by proj4 with official EPSG:8537 (7-parameter Position Vector, default)
// and EPSG:1148 (3-parameter DMA military shift) — avoids the ~15m Easting error of omitting Rz/Scale.

import proj4 from 'proj4';
import { EGYPT_SHIFTS, EgyptShiftId, WGS84_PROJ4 } from './coordSystems';

export type EtmBeltId = 'red' | 'purple' | 'blue' | 'ext_purple';

export interface EtmBeltConfig {
  id: EtmBeltId;
  epsg: string;
  nameAr: string;
  shortName: string;
  coverageAr: string;
  lat0Deg: number;
  lon0Deg: number;
  falseEasting: number;
  falseNorthing: number;
  scaleFactor: number;
}

export interface EtmCoord {
  easting: number;
  northing: number;
  belt: EtmBeltId;
  beltNameAr: string;
  epsg: string;
  shiftEpsg: string;
}

export const ETM_BELTS: Record<EtmBeltId, EtmBeltConfig> = {
  red: {
    id: 'red',
    epsg: 'EPSG:22992',
    nameAr: 'الحزام الأحمر (Red Belt)',
    shortName: 'الأحمر 31°E',
    coverageAr: 'القاهرة، الدلتا، وادي النيل (29°E - 33°E)',
    lat0Deg: 30.0,
    lon0Deg: 31.0,
    falseEasting: 615000.0,
    falseNorthing: 810000.0,
    scaleFactor: 1.0,
  },
  purple: {
    id: 'purple',
    epsg: 'EPSG:22993',
    nameAr: 'الحزام البنفسجي (Purple Belt)',
    shortName: 'البنفسجي 27°E',
    coverageAr: 'مطروح، الصحراء الغربية (غرب 29°E)',
    lat0Deg: 30.0,
    lon0Deg: 27.0,
    falseEasting: 700000.0,
    falseNorthing: 200000.0,
    scaleFactor: 1.0,
  },
  blue: {
    id: 'blue',
    epsg: 'EPSG:22991',
    nameAr: 'الحزام الأزرق (Blue Belt)',
    shortName: 'الأزرق 35°E',
    coverageAr: 'سيناء، البحر الأحمر، خليج السويس (شرق 33°E)',
    lat0Deg: 30.0,
    lon0Deg: 35.0,
    falseEasting: 300000.0,
    falseNorthing: 1100000.0,
    scaleFactor: 1.0,
  },
  ext_purple: {
    id: 'ext_purple',
    epsg: 'EPSG:22994',
    nameAr: 'البنفسجي الممتد (Extended Purple)',
    shortName: 'بنفسجي ممتد',
    coverageAr: 'جنوب غرب الصحراء الغربية (العوينات)',
    lat0Deg: 30.0,
    lon0Deg: 27.0,
    falseEasting: 700000.0,
    falseNorthing: 1200000.0,
    scaleFactor: 1.0,
  },
};

export function detectEtmBelt(lngDeg: number, latDeg = 30): EtmBeltId {
  if (lngDeg > 33.0) return 'blue';
  if (lngDeg < 29.0) return latDeg < 24.5 ? 'ext_purple' : 'purple';
  return 'red';
}

function buildEtmProj4(belt: EtmBeltConfig, shift: EgyptShiftId): string {
  const towgs = EGYPT_SHIFTS[shift].towgs84;
  return `+proj=tmerc +lat_0=${belt.lat0Deg} +lon_0=${belt.lon0Deg} +k=${belt.scaleFactor} +x_0=${belt.falseEasting} +y_0=${belt.falseNorthing} +a=6378200 +rf=298.3 +towgs84=${towgs} +units=m +no_defs`;
}

/**
 * Converts WGS84 (lat, lng, h) to Egyptian Transverse Mercator (ETM — Egypt 1907).
 * Uses official EPSG:8537 7-parameter Position Vector by default (or EPSG:1148 DMA 3-parameter).
 */
export function wgs84ToEtm(
  latDeg: number,
  lngDeg: number,
  beltId?: EtmBeltId,
  altM = 0,
  shift: EgyptShiftId = 'epsg_8537'
): EtmCoord {
  const belt = ETM_BELTS[beltId ?? detectEtmBelt(lngDeg, latDeg)];
  const proj = buildEtmProj4(belt, shift);
  const res = proj4(WGS84_PROJ4, proj, [lngDeg, latDeg, altM]);

  return {
    easting: res[0],
    northing: res[1],
    belt: belt.id,
    beltNameAr: belt.nameAr,
    epsg: belt.epsg,
    shiftEpsg: EGYPT_SHIFTS[shift].epsg,
  };
}

/**
 * Converts Egyptian Transverse Mercator (ETM — Egypt 1907) back to WGS84 (lat, lng).
 */
export function etmToWgs84(
  easting: number,
  northing: number,
  beltId: EtmBeltId = 'red',
  altM = 0,
  shift: EgyptShiftId = 'epsg_8537'
): { lat: number; lng: number } {
  const belt = ETM_BELTS[beltId];
  const proj = buildEtmProj4(belt, shift);
  const res = proj4(proj, WGS84_PROJ4, [easting, northing, altM]);
  return { lat: res[1], lng: res[0] };
}
