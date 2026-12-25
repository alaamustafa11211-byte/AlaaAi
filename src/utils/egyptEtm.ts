// Official Egyptian Transverse Mercator (ETM — Egypt 1907 / Helmert 1906)
// Covers Red Belt (EPSG:22992), Purple Belt (EPSG:22993), Blue Belt (EPSG:22991),
// and Extended Purple Belt (EPSG:22994) with WGS84 <-> Egypt 1907 Datum Shift.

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
}

// Helmert 1906 ellipsoid (Egypt 1907 datum)
const HELMERT_A = 6378200.0;
const HELMERT_F = 1 / 298.3;
const HELMERT_E2 = 2 * HELMERT_F - HELMERT_F * HELMERT_F;
const HELMERT_EP2 = HELMERT_E2 / (1 - HELMERT_E2);

// WGS84 ellipsoid
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F;

// Standard Egypt 1907 -> WGS84 geocentric translation (metres)
// Matches official EPSG 3-parameter national solution (Egypt 1907 to WGS 84)
const SHIFT_DX = -121.8;
const SHIFT_DY = 98.1;
const SHIFT_DZ = -10.7;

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

function geodeticToEcef(
  latDeg: number,
  lonDeg: number,
  h: number,
  a: number,
  e2: number
): [number, number, number] {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const sinP = Math.sin(lat);
  const cosP = Math.cos(lat);
  const N = a / Math.sqrt(1 - e2 * sinP * sinP);
  return [
    (N + h) * cosP * Math.cos(lon),
    (N + h) * cosP * Math.sin(lon),
    (N * (1 - e2) + h) * sinP,
  ];
}

function ecefToGeodetic(
  x: number,
  y: number,
  z: number,
  a: number,
  e2: number
): { lat: number; lng: number; h: number } {
  const p = Math.sqrt(x * x + y * y);
  const lon = Math.atan2(y, x);
  let lat = Math.atan2(z, p * (1 - e2));
  let h = 0;

  for (let i = 0; i < 8; i++) {
    const sinP = Math.sin(lat);
    const N = a / Math.sqrt(1 - e2 * sinP * sinP);
    h = p / Math.cos(lat) - N;
    const nextLat = Math.atan2(z, p * (1 - (e2 * N) / (N + h)));
    if (Math.abs(nextLat - lat) < 1e-13) {
      lat = nextLat;
      break;
    }
    lat = nextLat;
  }

  return {
    lat: (lat * 180) / Math.PI,
    lng: (lon * 180) / Math.PI,
    h,
  };
}

function meridianArc(latRad: number, a: number, e2: number): number {
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  return (
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * latRad -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * latRad) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * latRad) -
      ((35 * e6) / 3072) * Math.sin(6 * latRad))
  );
}

/**
 * Converts WGS84 (lat, lng, h) to Egyptian Transverse Mercator (ETM — Egypt 1907).
 * Auto-selects the official belt (Red/Purple/Blue) if beltId is omitted.
 */
export function wgs84ToEtm(
  latDeg: number,
  lngDeg: number,
  beltId?: EtmBeltId,
  altM = 0
): EtmCoord {
  const belt = ETM_BELTS[beltId ?? detectEtmBelt(lngDeg, latDeg)];

  // 1) WGS84 geodetic -> ECEF -> shift to Egypt 1907 (Helmert 1906)
  const [wx, wy, wz] = geodeticToEcef(latDeg, lngDeg, altM, WGS84_A, WGS84_E2);
  const hx = wx - SHIFT_DX;
  const hy = wy - SHIFT_DY;
  const hz = wz - SHIFT_DZ;
  const eg = ecefToGeodetic(hx, hy, hz, HELMERT_A, HELMERT_E2);

  // 2) Transverse Mercator projection on Helmert 1906
  const lat = (eg.lat * Math.PI) / 180;
  const lon = (eg.lng * Math.PI) / 180;
  const lat0 = (belt.lat0Deg * Math.PI) / 180;
  const lon0 = (belt.lon0Deg * Math.PI) / 180;

  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const tanLat = Math.tan(lat);

  const N = HELMERT_A / Math.sqrt(1 - HELMERT_E2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = HELMERT_EP2 * cosLat * cosLat;
  const A = cosLat * (lon - lon0);

  const M = meridianArc(lat, HELMERT_A, HELMERT_E2);
  const M0 = meridianArc(lat0, HELMERT_A, HELMERT_E2);
  const k0 = belt.scaleFactor;

  const easting =
    belt.falseEasting +
    k0 *
      N *
      (A +
        ((1 - T + C) * Math.pow(A, 3)) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * HELMERT_EP2) * Math.pow(A, 5)) / 120);

  const northing =
    belt.falseNorthing +
    k0 *
      (M -
        M0 +
        N *
          tanLat *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * HELMERT_EP2) * Math.pow(A, 6)) / 720));

  return {
    easting,
    northing,
    belt: belt.id,
    beltNameAr: belt.nameAr,
    epsg: belt.epsg,
  };
}

/**
 * Converts Egyptian Transverse Mercator (ETM — Egypt 1907) back to WGS84 (lat, lng).
 */
export function etmToWgs84(
  easting: number,
  northing: number,
  beltId: EtmBeltId = 'red',
  altM = 0
): { lat: number; lng: number } {
  const belt = ETM_BELTS[beltId];
  const k0 = belt.scaleFactor;
  const lat0 = (belt.lat0Deg * Math.PI) / 180;
  const lon0 = (belt.lon0Deg * Math.PI) / 180;

  const x = easting - belt.falseEasting;
  const y = northing - belt.falseNorthing;
  const M0 = meridianArc(lat0, HELMERT_A, HELMERT_E2);
  const M = M0 + y / k0;

  const e4 = HELMERT_E2 * HELMERT_E2;
  const e6 = e4 * HELMERT_E2;
  const mu = M / (HELMERT_A * (1 - HELMERT_E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));
  const e1 = (1 - Math.sqrt(1 - HELMERT_E2)) / (1 + Math.sqrt(1 - HELMERT_E2));

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

  const sinP = Math.sin(phi1);
  const cosP = Math.cos(phi1);
  const tanP = Math.tan(phi1);

  const N1 = HELMERT_A / Math.sqrt(1 - HELMERT_E2 * sinP * sinP);
  const R1 = (HELMERT_A * (1 - HELMERT_E2)) / Math.pow(1 - HELMERT_E2 * sinP * sinP, 1.5);
  const T1 = tanP * tanP;
  const C1 = HELMERT_EP2 * cosP * cosP;
  const D = x / (N1 * k0);

  const latRad =
    phi1 -
    ((N1 * tanP) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * HELMERT_EP2) * Math.pow(D, 4)) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * HELMERT_EP2 - 3 * C1 * C1) * Math.pow(D, 6)) / 720);

  const lonRad =
    lon0 +
    (D -
      ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * HELMERT_EP2 + 24 * T1 * T1) * Math.pow(D, 5)) / 120) /
      cosP;

  // Convert Egypt 1907 (Helmert 1906) -> ECEF -> shift to WGS84
  const [hx, hy, hz] = geodeticToEcef(
    (latRad * 180) / Math.PI,
    (lonRad * 180) / Math.PI,
    altM,
    HELMERT_A,
    HELMERT_E2
  );
  const wgs = ecefToGeodetic(hx + SHIFT_DX, hy + SHIFT_DY, hz + SHIFT_DZ, WGS84_A, WGS84_E2);

  return { lat: wgs.lat, lng: wgs.lng };
}
