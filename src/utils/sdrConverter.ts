// Complete Sokkia SDR33 / SDR20 Survey Converter + High-Precision WGS84 <-> UTM math

export interface SurveyPoint {
  id: string;
  n: number; // Northing (Y)
  e: number; // Easting (X)
  z: number; // Elevation
  code: string;
}

export interface UtmCoord {
  easting: number;
  northing: number;
  zone: number;
  hemisphere: 'N' | 'S';
}

// WGS84 ellipsoid constants
const WGS_A = 6378137.0;
const WGS_F = 1 / 298.257223563;
const WGS_E2 = 2 * WGS_F - WGS_F * WGS_F;
const WGS_EP2 = WGS_E2 / (1 - WGS_E2);
const K0 = 0.9996;

export function wgs84ToUtm(latDeg: number, lonDeg: number): UtmCoord {
  const zone = Math.floor((lonDeg + 180) / 6) + 1;
  const lon0 = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;

  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const tanLat = Math.tan(lat);

  const N = WGS_A / Math.sqrt(1 - WGS_E2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = WGS_EP2 * cosLat * cosLat;
  const A = cosLat * (lon - lon0);

  const M =
    WGS_A *
    ((1 - WGS_E2 / 4 - (3 * WGS_E2 * WGS_E2) / 64 - (5 * Math.pow(WGS_E2, 3)) / 256) * lat -
      ((3 * WGS_E2) / 8 + (3 * WGS_E2 * WGS_E2) / 32 + (45 * Math.pow(WGS_E2, 3)) / 1024) * Math.sin(2 * lat) +
      ((15 * WGS_E2 * WGS_E2) / 256 + (45 * Math.pow(WGS_E2, 3)) / 1024) * Math.sin(4 * lat) -
      ((35 * Math.pow(WGS_E2, 3)) / 3072) * Math.sin(6 * lat));

  const easting =
    K0 * N * (A + ((1 - T + C) * Math.pow(A, 3)) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * WGS_EP2) * Math.pow(A, 5)) / 120) +
    500000.0;

  let northing =
    K0 *
    (M +
      N *
        tanLat *
        ((A * A) / 2 +
          ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * WGS_EP2) * Math.pow(A, 6)) / 720));

  const hemisphere: 'N' | 'S' = latDeg >= 0 ? 'N' : 'S';
  if (latDeg < 0) northing += 10000000.0;

  return { easting, northing, zone, hemisphere };
}

export function utmToWgs84(
  easting: number,
  northing: number,
  zone: number,
  hemisphere: 'N' | 'S' = 'N'
): { lat: number; lng: number } {
  const x = easting - 500000.0;
  const y = hemisphere === 'S' ? northing - 10000000.0 : northing;
  const lon0 = (zone - 1) * 6 - 180 + 3;

  const M = y / K0;
  const mu =
    M /
    (WGS_A *
      (1 - WGS_E2 / 4 - (3 * WGS_E2 * WGS_E2) / 64 - (5 * Math.pow(WGS_E2, 3)) / 256));

  const e1 = (1 - Math.sqrt(1 - WGS_E2)) / (1 + Math.sqrt(1 - WGS_E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

  const sinP = Math.sin(phi1);
  const cosP = Math.cos(phi1);
  const tanP = Math.tan(phi1);
  const N1 = WGS_A / Math.sqrt(1 - WGS_E2 * sinP * sinP);
  const T1 = tanP * tanP;
  const C1 = WGS_EP2 * cosP * cosP;
  const R1 = (WGS_A * (1 - WGS_E2)) / Math.pow(1 - WGS_E2 * sinP * sinP, 1.5);
  const D = x / (N1 * K0);

  const latRad =
    phi1 -
    ((N1 * tanP) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * WGS_EP2) * Math.pow(D, 4)) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * WGS_EP2 - 3 * C1 * C1) * Math.pow(D, 6)) / 720);

  const lonRad =
    (D -
      ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * WGS_EP2 + 24 * T1 * T1) * Math.pow(D, 5)) / 120) /
    cosP;

  return {
    lat: (latRad * 180) / Math.PI,
    lng: lon0 + (lonRad * 180) / Math.PI,
  };
}

export function haversineDistanceAndBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): { distanceM: number; bearingDeg: number } {
  const R = 6371008.8;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const bearingDeg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  return { distanceM: R * c, bearingDeg };
}

export type SdrVersion = 'SDR33' | 'SDR20';
export type SdrRecordType = '08KI' | '08TP';
export type SdrAlign = 'left' | 'right';

export interface SdrExportOptions {
  version?: SdrVersion;
  recordType?: SdrRecordType;
  decimals?: 3 | 4;
  coordAlign?: SdrAlign;
  includeScale?: boolean;
  includeInstrument?: boolean;
  autoIndexNumeric?: boolean;
}

export const DEFAULT_SDR_EXPORT_OPTIONS: Required<SdrExportOptions> = {
  version: 'SDR33',
  recordType: '08KI',
  decimals: 3,
  coordAlign: 'left',
  includeScale: true,
  includeInstrument: true,
  autoIndexNumeric: false,
};

/**
 * Strips non-ASCII / Arabic / control characters so Total Stations
 * (Sokkia SET / CX / FX / IM) never reject the exported .sdr file.
 */
export function sanitizeSdrText(raw: string, fallback = 'PT', maxLen = 16): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^[-_.\s]+|[-_.\s]+$/g, '');
  const safe = cleaned || fallback;
  return safe.slice(0, maxLen);
}

const SDR_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatSdrTimestamp(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = SDR_MONTHS[date.getMonth()] || 'Jan';
  const yy = String(date.getFullYear()).slice(-2);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${dd}-${mmm}-${yy} ${hh}:${mm}`;
}

/**
 * Parses Sokkia SDR33/SDR20 files (fixed-width 08KI/08TP/08MC, 02TP, delimited SDR)
 * AND gracefully parses CSV / TXT PNEZD files so users can convert in ANY direction!
 */
export function parseSurveyFile(rawText: string): { points: SurveyPoint[]; detectedFormat: string } {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim().length > 0);

  const points: SurveyPoint[] = [];
  let isSdr = false;
  let detectedSdr20 = false;

  for (const line of lines) {
    if (/^00NMSDR20/i.test(line)) {
      isSdr = true;
      detectedSdr20 = true;
      continue;
    }
    if (/^00NMSDR33/i.test(line)) {
      isSdr = true;
      continue;
    }

    // Classic Sokkia SDR33/SDR20 record codes: 08KI, 08TP, 08MC, 02TP, 08NM
    if (/^(08|02)(KI|TP|MC|NM|KD)/i.test(line)) {
      isSdr = true;

      // 1) Fixed-width SDR33 (4 + 16 ID + 16 N + 16 E + 16 Z + optional 16 Code)
      if (!detectedSdr20 && line.length >= 68) {
        const id = line.slice(4, 20).trim();
        const nStr = line.slice(20, 36).trim();
        const eStr = line.slice(36, 52).trim();
        const zStr = line.slice(52, 68).trim();
        const n = Number(nStr);
        const e = Number(eStr);
        const z = zStr ? Number(zStr) : 0;
        const code = line.slice(68, 84).trim() || line.slice(68).trim() || 'PT';
        if (id && nStr !== '' && eStr !== '' && Number.isFinite(n) && Number.isFinite(e)) {
          points.push({ id, n, e, z: Number.isFinite(z) ? z : 0, code });
          continue;
        }
      }

      // 2) Fixed-width SDR20 (4 + 4 ID + 10 N + 10 E + 10 Z + optional 16 Code)
      if (line.length >= 38 && (detectedSdr20 || line.length < 68)) {
        const id = line.slice(4, 8).trim();
        const nStr = line.slice(8, 18).trim();
        const eStr = line.slice(18, 28).trim();
        const zStr = line.slice(28, 38).trim();
        const n = Number(nStr);
        const e = Number(eStr);
        const z = zStr ? Number(zStr) : 0;
        const code = line.slice(38, 54).trim() || line.slice(38).trim() || 'PT';
        if (id && nStr !== '' && eStr !== '' && Number.isFinite(n) && Number.isFinite(e)) {
          points.push({ id, n, e, z: Number.isFinite(z) ? z : 0, code });
          continue;
        }
      }

      // 3) Whitespace-delimited SDR fallback
      const tail = line.slice(4);
      const tokens = tail.trim().split(/\s+/);
      if (tokens.length >= 4 && !Number.isNaN(Number(tokens[1])) && !Number.isNaN(Number(tokens[2]))) {
        points.push({
          id: tokens[0],
          n: parseFloat(tokens[1]) || 0,
          e: parseFloat(tokens[2]) || 0,
          z: parseFloat(tokens[3]) || 0,
          code: tokens.slice(4).join(' ') || 'PT',
        });
      }
    }
  }

  if (isSdr && points.length > 0) {
    return { points, detectedFormat: detectedSdr20 ? 'Sokkia SDR20' : 'Sokkia SDR33' };
  }

  // Delimited CSV / TXT (P,N,E,Z,Code or P,E,N,Z,Code)
  for (const line of lines) {
    if (/^(name|pt|point|id|station)/i.test(line.trim())) continue;
    const parts = line.split(/[,\t;]+/).map((p) => p.trim());
    if (parts.length < 3) {
      const ws = line.trim().split(/\s+/);
      if (ws.length >= 3) {
        const n = parseFloat(ws[1]);
        const e = parseFloat(ws[2]);
        if (Number.isFinite(n) && Number.isFinite(e)) {
          points.push({
            id: ws[0],
            n,
            e,
            z: Number.isFinite(parseFloat(ws[3])) ? parseFloat(ws[3]) : 0,
            code: ws.slice(4).join(' ') || 'PT',
          });
        }
      }
      continue;
    }
    const n = parseFloat(parts[1]);
    const e = parseFloat(parts[2]);
    if (Number.isFinite(n) && Number.isFinite(e)) {
      points.push({
        id: parts[0],
        n,
        e,
        z: Number.isFinite(parseFloat(parts[3])) ? parseFloat(parts[3]) : 0,
        code: parts.slice(4).join(' ') || 'PT',
      });
    }
  }

  return { points, detectedFormat: points.length > 0 ? 'CSV / TXT (PNEZD)' : 'غير معروف' };
}

function padField(s: string, len: number, align: SdrAlign = 'left'): string {
  const clean = s.slice(0, len);
  const gap = Math.max(0, len - clean.length);
  return align === 'right' ? ' '.repeat(gap) + clean : clean + ' '.repeat(gap);
}

function formatCoordField(val: number, len: number, decimals: 3 | 4, align: SdrAlign): string {
  const safeVal = Number.isFinite(val) ? val : 0;
  let str = safeVal.toFixed(decimals);
  if (str.length > len) {
    // Reduce decimals cleanly if coordinate exceeds narrow SDR20 field width
    for (let d = decimals - 1; d >= 0 && str.length > len; d--) {
      str = safeVal.toFixed(d);
    }
  }
  return padField(str, len, align);
}

/**
 * Exports survey points in strict Lazy Converter / Sokkia SDR33 or SDR20 format.
 * Uses pure printable ASCII and CRLF (\r\n) line endings for total-station compatibility.
 */
export function exportPointsToSdr33(
  points: SurveyPoint[],
  jobName = 'ALAA_SITE',
  options?: SdrExportOptions
): string {
  const opts = { ...DEFAULT_SDR_EXPORT_OPTIONS, ...options };
  const safeJob = sanitizeSdrText(jobName, 'ALAA_SITE', 16).toUpperCase();
  const stamp = formatSdrTimestamp(new Date());
  const versionTag = opts.version === 'SDR20' ? 'SDR20' : 'SDR33';

  const out: string[] = [
    `00NM${versionTag} V04-04.02  0000${stamp} 111111`,
    `10NM${padField(safeJob, 16, 'left')}121111`,
  ];

  if (opts.includeScale) {
    out.push('06NM1.00000000');
  }
  if (opts.includeInstrument) {
    out.push('01NM:SOKKIA SET    000000  0.000');
  }

  points.forEach((p, idx) => {
    const fallbackId = String(idx + 1);
    const rawCode = sanitizeSdrText(p.code || 'PT', 'PT', 16);

    if (opts.version === 'SDR20') {
      const cleanedDigits = p.id.replace(/\D/g, '');
      const idVal =
        opts.autoIndexNumeric || !cleanedDigits
          ? String(idx + 1).slice(-4)
          : cleanedDigits.slice(-4);
      const idField = padField(idVal, 4, 'right');
      const nField = formatCoordField(p.n, 10, opts.decimals, opts.coordAlign);
      const eField = formatCoordField(p.e, 10, opts.decimals, opts.coordAlign);
      const zField = formatCoordField(p.z, 10, opts.decimals, opts.coordAlign);
      const codeField = padField(rawCode, 16, 'left');
      out.push(`${opts.recordType}${idField}${nField}${eField}${zField}${codeField}`);
    } else {
      const idVal = opts.autoIndexNumeric
        ? fallbackId
        : sanitizeSdrText(p.id, fallbackId, 16);
      const idField = padField(idVal, 16, 'left');
      const nField = formatCoordField(p.n, 16, opts.decimals, opts.coordAlign);
      const eField = formatCoordField(p.e, 16, opts.decimals, opts.coordAlign);
      const zField = formatCoordField(p.z, 16, opts.decimals, opts.coordAlign);
      const codeField = padField(rawCode, 16, 'left');
      out.push(`${opts.recordType}${idField}${nField}${eField}${zField}${codeField}`);
    }
  });

  return out.join('\r\n') + '\r\n';
}

export function exportPointsToCsv(points: SurveyPoint[], order: 'PNEZD' | 'PENZD' = 'PNEZD', sep = ','): string {
  const head = order === 'PNEZD' ? ['Pt', 'Northing', 'Easting', 'Elevation', 'Code'] : ['Pt', 'Easting', 'Northing', 'Elevation', 'Code'];
  const rows = points.map((p) =>
    order === 'PNEZD'
      ? [p.id, p.n.toFixed(3), p.e.toFixed(3), p.z.toFixed(3), p.code].join(sep)
      : [p.id, p.e.toFixed(3), p.n.toFixed(3), p.z.toFixed(3), p.code].join(sep)
  );
  return [head.join(sep), ...rows].join('\n');
}

export function exportPointsToDxf(points: SurveyPoint[]): string {
  const out: string[] = [
    '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', '4',
    '0', 'LAYER', '2', 'POINTS', '70', '0', '62', '1', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'PT_ID', '70', '0', '62', '2', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'ELEV', '70', '0', '62', '3', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'CODES', '70', '0', '62', '4', '6', 'CONTINUOUS',
    '0', 'ENDTAB', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
  ];

  for (const p of points) {
    out.push('0', 'POINT', '8', 'POINTS', '10', p.e.toFixed(3), '20', p.n.toFixed(3), '30', p.z.toFixed(3));
    out.push('0', 'TEXT', '8', 'PT_ID', '10', (p.e + 0.35).toFixed(3), '20', (p.n + 0.25).toFixed(3), '30', p.z.toFixed(3), '40', '0.45', '1', p.id);
    out.push('0', 'TEXT', '8', 'ELEV', '10', (p.e + 0.35).toFixed(3), '20', (p.n - 0.35).toFixed(3), '30', p.z.toFixed(3), '40', '0.35', '1', p.z.toFixed(3));
    if (p.code) {
      out.push('0', 'TEXT', '8', 'CODES', '10', (p.e - 0.2).toFixed(3), '20', (p.n - 0.75).toFixed(3), '30', p.z.toFixed(3), '40', '0.3', '1', p.code);
    }
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export function exportPointsToKml(points: SurveyPoint[], zone = 36, hemisphere: 'N' | 'S' = 'N'): string {
  const placemarks = points
    .map((p) => {
      const { lat, lng } = utmToWgs84(p.e, p.n, zone, hemisphere);
      return `    <Placemark>
      <name>${p.id}</name>
      <description>Code: ${p.code} | Z: ${p.z.toFixed(3)} m | E: ${p.e.toFixed(3)} | N: ${p.n.toFixed(3)}</description>
      <Point>
        <coordinates>${lng.toFixed(7)},${lat.toFixed(7)},${p.z.toFixed(3)}</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>العبقري العربي - علاء AI (SDR to KML)</name>
${placemarks}
  </Document>
</kml>`;
}

export function exportPointsToGeoJson(points: SurveyPoint[], zone = 36, hemisphere: 'N' | 'S' = 'N'): string {
  const features = points.map((p) => {
    const { lat, lng } = utmToWgs84(p.e, p.n, zone, hemisphere);
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [Number(lng.toFixed(7)), Number(lat.toFixed(7)), Number(p.z.toFixed(3))] },
      properties: { id: p.id, code: p.code, easting: p.e, northing: p.n, elevation: p.z, utmZone: `${zone}${hemisphere}` },
    };
  });
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

export const SAMPLE_SDR33 = `00NMSDR33 V04-04.02  000024-Dec-26 10:30 111111
10NMALAA_SITE       121111
06NM1.00000000
01NM:SOKKIA SET    000000  0.000
08KIBM-1            3324150.245     335412.110      24.850          BM              
08KIPT-1            3324162.800     335425.430      24.620          CORNER          
08KIPT-2            3324162.550     335444.910      24.510          CORNER          
08KIPT-3            3324148.120     335444.680      24.740          CORNER          
08KIPT-4            3324148.410     335425.200      24.820          CORNER          
08KIRD-1            3324170.000     335430.000      24.150          ROAD            
08KIRD-2            3324170.200     335448.000      24.120          ROAD            
08KIMH-1            3324169.850     335439.250      23.980          MANHOLE         `;
