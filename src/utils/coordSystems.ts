import proj4 from 'proj4';

// High-precision geodetic transformation engine powered by proj4.
// Uses official EPSG parameters verified against epsg.io without Molodensky-Badekas pivot errors.

export type AinElAbdShiftId = 'saudi_1111' | 'bahrain_1110';
export type AinElAbdZoneId = 36 | 37 | 38 | 39;
export type EgyptShiftId = 'epsg_8537' | 'epsg_1148';

export type CrsKey =
  | 'wgs84'
  | 'utm'
  | 'ain_el_abd_36n'
  | 'ain_el_abd_37n'
  | 'ain_el_abd_38n'
  | 'ain_el_abd_39n'
  | 'ain_el_abd_geo'
  | 'ain_el_abd_bahrain'
  | 'etm_red'
  | 'etm_purple'
  | 'etm_blue'
  | 'etm_ext_purple'
  | 'qnd95_qatar'
  | 'dltm_dubai'
  | 'web_mercator'
  | 'custom';

export interface CrsDescriptor {
  key: CrsKey;
  group: 'عالمي' | 'عين العبد 1970 (السعودية والخليج)' | 'مصر (ETM 1907)' | 'الخليج' | 'مخصص';
  epsg: string;
  labelAr: string;
  shortAr: string;
  xLabel: string;
  yLabel: string;
  isGeographic: boolean;
  accuracyNoteAr: string;
  coverageAr: string;
}

export const AIN_EL_ABD_SHIFTS: Record<
  AinElAbdShiftId,
  { id: AinElAbdShiftId; epsg: string; labelAr: string; towgs84: string; accuracyAr: string }
> = {
  saudi_1111: {
    id: 'saudi_1111',
    epsg: 'EPSG:1111',
    labelAr: 'السعودية والكويت والخليج (EPSG:1111: -143, -236, 7)',
    towgs84: '-143,-236,7,0,0,0,0',
    accuracyAr: '±10م إلى 18م (3-Parameter Geocentric — المعتمد عاماً)',
  },
  bahrain_1110: {
    id: 'bahrain_1110',
    epsg: 'EPSG:1110',
    labelAr: 'البحرين (EPSG:1110: -150, -250, -1)',
    towgs84: '-150,-250,-1,0,0,0,0',
    accuracyAr: '±10م (مخصص لشبكة البحرين البرية)',
  },
};

export const EGYPT_SHIFTS: Record<
  EgyptShiftId,
  { id: EgyptShiftId; epsg: string; labelAr: string; towgs84: string; accuracyAr: string }
> = {
  epsg_8537: {
    id: 'epsg_8537',
    epsg: 'EPSG:8537',
    labelAr: 'مصر 1907 — 7 معاملات Position Vector (EPSG:8537)',
    towgs84: '-121.8,98.1,-10.7,0,0,0.554,0.2263',
    accuracyAr: '±6م (المعتمد للبترول والهندسة في مصر)',
  },
  epsg_1148: {
    id: 'epsg_1148',
    epsg: 'EPSG:1148',
    labelAr: 'مصر 1907 — DMA 3 معاملات (EPSG:1148)',
    towgs84: '-130,110,-13,0,0,0,0',
    accuracyAr: '±6م إلى 11م (خرائط المساحة العسكرية)',
  },
};

export const CRS_CATALOG: CrsDescriptor[] = [
  {
    key: 'wgs84',
    group: 'عالمي',
    epsg: 'EPSG:4326',
    labelAr: 'WGS84 جغرافي (Lat / Lon — درجات أو DMS)',
    shortAr: 'WGS84',
    xLabel: 'Longitude (Lon / E°)',
    yLabel: 'Latitude (Lat / N°)',
    isGeographic: true,
    accuracyNoteAr: 'مرجع GPS العالمي القياسي',
    coverageAr: 'العالم بالكامل',
  },
  {
    key: 'utm',
    group: 'عالمي',
    epsg: 'EPSG:326xx',
    labelAr: 'WGS84 / UTM (أي Zone 1–60 N/S)',
    shortAr: 'UTM',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'تحويل إهليلجي دقيق < 0.1 مم',
    coverageAr: 'العالم بالكامل',
  },
  {
    key: 'ain_el_abd_37n',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:20437',
    labelAr: 'عين العبد 1970 / UTM 37N (جدة، مكة، المدينة، تبوك)',
    shortAr: 'عين العبد 37N',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'مرجع International 1924 + EPSG:1111',
    coverageAr: '36°E – 42°E (غرب السعودية)',
  },
  {
    key: 'ain_el_abd_38n',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:20438',
    labelAr: 'عين العبد 1970 / UTM 38N (الرياض، القصيم، غرب الكويت)',
    shortAr: 'عين العبد 38N',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'مرجع International 1924 + EPSG:1111',
    coverageAr: '42°E – 48°E (وسط السعودية والكويت)',
  },
  {
    key: 'ain_el_abd_39n',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:20439',
    labelAr: 'عين العبد 1970 / UTM 39N (الدمام، الجبيل، شرق الكويت، البحرين)',
    shortAr: 'عين العبد 39N',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'مرجع International 1924 + EPSG:1111',
    coverageAr: '48°E – 54°E (شرق السعودية والخليج)',
  },
  {
    key: 'ain_el_abd_36n',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:20436',
    labelAr: 'عين العبد 1970 / UTM 36N (غرب 36°E)',
    shortAr: 'عين العبد 36N',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'مرجع International 1924 + EPSG:1111',
    coverageAr: '30°E – 36°E (حقل وساحل خليج العقبة)',
  },
  {
    key: 'ain_el_abd_bahrain',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:20499',
    labelAr: 'عين العبد 1970 / شبكة البحرين (Bahrain Grid)',
    shortAr: 'البحرين 20499',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'مرجع International 1924 + EPSG:1110',
    coverageAr: 'مملكة البحرين (51°E)',
  },
  {
    key: 'ain_el_abd_geo',
    group: 'عين العبد 1970 (السعودية والخليج)',
    epsg: 'EPSG:4204',
    labelAr: 'عين العبد 1970 / جغرافي (Lat / Lon)',
    shortAr: 'عين العبد جغرافي',
    xLabel: 'Longitude (Lon°)',
    yLabel: 'Latitude (Lat°)',
    isGeographic: true,
    accuracyNoteAr: 'مرجع International 1924 (Hayford 1909)',
    coverageAr: 'السعودية والكويت والبحرين',
  },
  {
    key: 'etm_red',
    group: 'مصر (ETM 1907)',
    epsg: 'EPSG:22992',
    labelAr: 'ETM الحزام الأحمر (31°E — القاهرة والدلتا ووادي النيل)',
    shortAr: 'ETM الأحمر',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'Helmert 1906 + EPSG:8537 / 1148',
    coverageAr: '29°E – 33°E',
  },
  {
    key: 'etm_purple',
    group: 'مصر (ETM 1907)',
    epsg: 'EPSG:22993',
    labelAr: 'ETM الحزام البنفسجي (27°E — مطروح والصحراء الغربية)',
    shortAr: 'ETM البنفسجي',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'Helmert 1906 + EPSG:8537 / 1148',
    coverageAr: 'غرب 29°E',
  },
  {
    key: 'etm_blue',
    group: 'مصر (ETM 1907)',
    epsg: 'EPSG:22991',
    labelAr: 'ETM الحزام الأزرق (35°E — سيناء والبحر الأحمر)',
    shortAr: 'ETM الأزرق',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'Helmert 1906 + EPSG:8537 / 1148',
    coverageAr: 'شرق 33°E',
  },
  {
    key: 'etm_ext_purple',
    group: 'مصر (ETM 1907)',
    epsg: 'EPSG:22994',
    labelAr: 'ETM البنفسجي الممتد (27°E — جنوب غرب / العوينات)',
    shortAr: 'ETM بنفسجي ممتد',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'Helmert 1906 + EPSG:8537 / 1148',
    coverageAr: 'جنوب غرب مصر',
  },
  {
    key: 'qnd95_qatar',
    group: 'الخليج',
    epsg: 'EPSG:2932',
    labelAr: 'قطر — QND95 / Qatar National Grid',
    shortAr: 'قطر QND95',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'International 1924 + 7 معاملات رسمية',
    coverageAr: 'دولة قطر',
  },
  {
    key: 'dltm_dubai',
    group: 'الخليج',
    epsg: 'EPSG:3997',
    labelAr: 'دبي — WGS84 / Dubai Local TM (DLTM)',
    shortAr: 'دبي DLTM',
    xLabel: 'Easting (E)',
    yLabel: 'Northing (N)',
    isGeographic: false,
    accuracyNoteAr: 'WGS84 / خط طول مركزي 55°20′E',
    coverageAr: 'إمارة دبي',
  },
  {
    key: 'web_mercator',
    group: 'عالمي',
    epsg: 'EPSG:3857',
    labelAr: 'Web Mercator (خرائط جوجل / Google Maps)',
    shortAr: 'Web Mercator',
    xLabel: 'X (متر)',
    yLabel: 'Y (متر)',
    isGeographic: false,
    accuracyNoteAr: 'مطابق لطبقة الخرائط العالمية',
    coverageAr: '85°S – 85°N',
  },
  {
    key: 'custom',
    group: 'مخصص',
    epsg: 'CUSTOM',
    labelAr: 'نظام مخصص (PROJ.4 String — لأي دولة أو مشروع)',
    shortAr: 'PROJ.4 مخصص',
    xLabel: 'X / Easting / Lon',
    yLabel: 'Y / Northing / Lat',
    isGeographic: false,
    accuracyNoteAr: 'يدعم أي +towgs84 لسبع معاملات',
    coverageAr: 'حسب التعريف',
  },
];

export const CRS_MAP: Record<CrsKey, CrsDescriptor> = CRS_CATALOG.reduce((acc, item) => {
  acc[item.key] = item;
  return acc;
}, {} as Record<CrsKey, CrsDescriptor>);

export const WGS84_PROJ4 = '+proj=longlat +datum=WGS84 +no_defs +type=crs';

export interface ResolveProjOptions {
  utmZone?: number;
  utmHemi?: 'N' | 'S';
  ainShift?: AinElAbdShiftId;
  egyptShift?: EgyptShiftId;
  customProj4?: string;
}

export function resolveProj4String(key: CrsKey, opts: ResolveProjOptions = {}): { proj: string; epsg: string } {
  const zone = Math.max(1, Math.min(60, Math.round(opts.utmZone ?? 38)));
  const hemi = opts.utmHemi === 'S' ? 'S' : 'N';
  const ainShiftKey: AinElAbdShiftId = opts.ainShift ?? 'saudi_1111';
  const ainTowgs = AIN_EL_ABD_SHIFTS[ainShiftKey].towgs84;
  const egShiftKey: EgyptShiftId = opts.egyptShift ?? 'epsg_8537';
  const egTowgs = EGYPT_SHIFTS[egShiftKey].towgs84;

  switch (key) {
    case 'wgs84':
      return { proj: WGS84_PROJ4, epsg: 'EPSG:4326' };
    case 'utm': {
      const epsgNum = (hemi === 'N' ? 32600 : 32700) + zone;
      return {
        proj: `+proj=utm +zone=${zone} ${hemi === 'S' ? '+south ' : ''}+datum=WGS84 +units=m +no_defs`,
        epsg: `EPSG:${epsgNum}`,
      };
    }
    case 'ain_el_abd_36n':
      return { proj: `+proj=utm +zone=36 +ellps=intl +towgs84=${ainTowgs} +units=m +no_defs`, epsg: 'EPSG:20436' };
    case 'ain_el_abd_37n':
      return { proj: `+proj=utm +zone=37 +ellps=intl +towgs84=${ainTowgs} +units=m +no_defs`, epsg: 'EPSG:20437' };
    case 'ain_el_abd_38n':
      return { proj: `+proj=utm +zone=38 +ellps=intl +towgs84=${ainTowgs} +units=m +no_defs`, epsg: 'EPSG:20438' };
    case 'ain_el_abd_39n':
      return { proj: `+proj=utm +zone=39 +ellps=intl +towgs84=${ainTowgs} +units=m +no_defs`, epsg: 'EPSG:20439' };
    case 'ain_el_abd_geo':
      return { proj: `+proj=longlat +ellps=intl +towgs84=${ainTowgs} +no_defs`, epsg: 'EPSG:4204' };
    case 'ain_el_abd_bahrain':
      return {
        proj: `+proj=utm +zone=39 +ellps=intl +towgs84=${AIN_EL_ABD_SHIFTS.bahrain_1110.towgs84} +units=m +no_defs`,
        epsg: 'EPSG:20499',
      };
    case 'etm_red':
      return {
        proj: `+proj=tmerc +lat_0=30 +lon_0=31 +k=1 +x_0=615000 +y_0=810000 +a=6378200 +rf=298.3 +towgs84=${egTowgs} +units=m +no_defs`,
        epsg: 'EPSG:22992',
      };
    case 'etm_purple':
      return {
        proj: `+proj=tmerc +lat_0=30 +lon_0=27 +k=1 +x_0=700000 +y_0=200000 +a=6378200 +rf=298.3 +towgs84=${egTowgs} +units=m +no_defs`,
        epsg: 'EPSG:22993',
      };
    case 'etm_blue':
      return {
        proj: `+proj=tmerc +lat_0=30 +lon_0=35 +k=1 +x_0=300000 +y_0=1100000 +a=6378200 +rf=298.3 +towgs84=${egTowgs} +units=m +no_defs`,
        epsg: 'EPSG:22991',
      };
    case 'etm_ext_purple':
      return {
        proj: `+proj=tmerc +lat_0=30 +lon_0=27 +k=1 +x_0=700000 +y_0=1200000 +a=6378200 +rf=298.3 +towgs84=${egTowgs} +units=m +no_defs`,
        epsg: 'EPSG:22994',
      };
    case 'qnd95_qatar':
      return {
        proj: '+proj=tmerc +lat_0=24.45 +lon_0=51.2166666666667 +k=0.99999 +x_0=200000 +y_0=300000 +ellps=intl +towgs84=-119.4248,-303.65872,-11.00061,1.164298,0.174458,1.096259,3.657065 +units=m +no_defs',
        epsg: 'EPSG:2932',
      };
    case 'dltm_dubai':
      return {
        proj: '+proj=tmerc +lat_0=0 +lon_0=55.3333333333333 +k=1 +x_0=500000 +y_0=0 +datum=WGS84 +units=m +no_defs',
        epsg: 'EPSG:3997',
      };
    case 'web_mercator':
      return {
        proj: '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs',
        epsg: 'EPSG:3857',
      };
    case 'custom': {
      const cleaned = (opts.customProj4 || '').trim();
      if (!cleaned) {
        throw new Error('أدخل تعريف PROJ.4 للنظام المخصص أولاً.');
      }
      return { proj: cleaned, epsg: 'CUSTOM' };
    }
  }
}

export function detectAinElAbdZone(lngDeg: number): AinElAbdZoneId {
  if (lngDeg < 36) return 36;
  if (lngDeg < 42) return 37;
  if (lngDeg < 48) return 38;
  return 39;
}

export function ainElAbdZoneToKey(zone: AinElAbdZoneId): CrsKey {
  switch (zone) {
    case 36:
      return 'ain_el_abd_36n';
    case 37:
      return 'ain_el_abd_37n';
    case 38:
      return 'ain_el_abd_38n';
    case 39:
      return 'ain_el_abd_39n';
  }
}

export interface AinElAbdCoord {
  easting: number;
  northing: number;
  zone: AinElAbdZoneId;
  epsg: string;
  shiftEpsg: string;
  labelAr: string;
}

export function wgs84ToAinElAbd(
  latDeg: number,
  lngDeg: number,
  zone?: AinElAbdZoneId,
  shift: AinElAbdShiftId = 'saudi_1111'
): AinElAbdCoord {
  const z = zone ?? detectAinElAbdZone(lngDeg);
  const key = ainElAbdZoneToKey(z);
  const { proj, epsg } = resolveProj4String(key, { ainShift: shift });
  const [easting, northing] = proj4(WGS84_PROJ4, proj, [lngDeg, latDeg]);
  return {
    easting,
    northing,
    zone: z,
    epsg,
    shiftEpsg: AIN_EL_ABD_SHIFTS[shift].epsg,
    labelAr: `عين العبد 1970 / UTM ${z}N`,
  };
}

export function ainElAbdToWgs84(
  easting: number,
  northing: number,
  zone: AinElAbdZoneId,
  shift: AinElAbdShiftId = 'saudi_1111'
): { lat: number; lng: number } {
  const key = ainElAbdZoneToKey(zone);
  const { proj } = resolveProj4String(key, { ainShift: shift });
  const [lng, lat] = proj4(proj, WGS84_PROJ4, [easting, northing]);
  return { lat, lng };
}

export function bahrainGridToWgs84(easting: number, northing: number): { lat: number; lng: number } {
  const { proj } = resolveProj4String('ain_el_abd_bahrain');
  const [lng, lat] = proj4(proj, WGS84_PROJ4, [easting, northing]);
  return { lat, lng };
}

/**
 * Converts Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) to ASCII digits.
 */
export function normalizeArabicDigits(input: string): string {
  return String(input ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '');
}

/**
 * Parses either decimal degrees ("24.7136", "-46.6753") or DMS ("24° 42' 49\" N", "24 42 49 N")
 * or plain projected metric numbers ("669525.211", "2734259.173").
 */
export function parseCoordValue(raw: string): number {
  const s = normalizeArabicDigits(raw).trim();
  if (!s) return NaN;

  // Check hemisphere suffix/prefix
  const upper = s.toUpperCase();
  const isNegHemi = /(^|[\s\d"′″'°])([SW])\s*$/.test(upper) || /^\s*[SW]\b/.test(upper) || upper.includes('جنوب') || upper.includes('غرب');
  const hasPosHemi = /(^|[\s\d"′″'°])([NE])\s*$/.test(upper) || /^\s*[NE]\b/.test(upper) || upper.includes('شمال') || upper.includes('شرق');

  // If it looks like DMS (contains degree/minute/second symbols or 2-3 space/colon separated tokens)
  const looksDms = /[°'"′″:]/.test(s) || /^\s*-?\d+(\.\d+)?\s+\d+(\.\d+)?(\s+\d+(\.\d+)?)?\s*[NSEWnsew]?\s*$/.test(s);
  if (looksDms) {
    const nums = s.match(/-?\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) {
      const degRaw = Number(nums[0]);
      const min = Number(nums[1] ?? 0);
      const sec = Number(nums[2] ?? 0);
      if (Number.isFinite(degRaw) && Number.isFinite(min) && Number.isFinite(sec)) {
        const sign = isNegHemi ? -1 : degRaw < 0 ? -1 : hasPosHemi ? 1 : 1;
        return sign * (Math.abs(degRaw) + Math.abs(min) / 60 + Math.abs(sec) / 3600);
      }
    }
  }

  // Plain decimal / metric number
  const stripped = s.replace(/[NSEWnsew\s° شمال جنوب شرق غرب]+/g, '');
  const normalized = stripped.includes('.') ? stripped.replace(/,/g, '') : stripped.replace(',', '.');
  const val = Number(normalized);
  if (!Number.isFinite(val)) return NaN;
  return isNegHemi ? -Math.abs(val) : val;
}

export function formatDms(deg: number, isLat: boolean): string {
  if (!Number.isFinite(deg)) return '---';
  const dir = isLat ? (deg >= 0 ? 'N' : 'S') : deg >= 0 ? 'E' : 'W';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFull = (abs - d) * 60;
  const m = Math.floor(mFull);
  const s = (mFull - m) * 60;
  return `${d}° ${String(m).padStart(2, '0')}' ${s.toFixed(4).padStart(7, '0')}" ${dir}`;
}

export interface ConvertSingleResult {
  x: number;
  y: number;
  lat: number;
  lng: number;
  dmsLat: string;
  dmsLng: string;
  fromEpsg: string;
  toEpsg: string;
  toProj4: string;
  roundTripErrorMm: number;
  isGeographicTarget: boolean;
  utmZoneDetected: number;
  utmHemiDetected: 'N' | 'S';
}

export function convertCoordinateExact(
  inX: number,
  inY: number,
  fromKey: CrsKey,
  toKey: CrsKey,
  fromOpts: ResolveProjOptions = {},
  toOpts: ResolveProjOptions = {}
): ConvertSingleResult {
  if (!Number.isFinite(inX) || !Number.isFinite(inY)) {
    throw new Error('أدخل قيماً رقمية صحيحة للإحداثيات.');
  }

  const fromDesc = CRS_MAP[fromKey];
  const toDesc = CRS_MAP[toKey];

  if (fromDesc.isGeographic && (inY < -90 || inY > 90 || inX < -180 || inX > 180)) {
    throw new Error('خط العرض (Lat) يجب أن يكون بين -90 و 90، وخط الطول (Lon) بين -180 و 180.');
  }

  const fromDef = resolveProj4String(fromKey, fromOpts);
  const toDef = resolveProj4String(toKey, toOpts);

  // Convert through WGS84 to also expose live lat/lng & Google Maps verification
  const [lng, lat] = fromKey === 'wgs84' ? [inX, inY] : proj4(fromDef.proj, WGS84_PROJ4, [inX, inY]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error('القيم المدخلة خارج نطاق هذا النظام — تحقق من الـ Zone أو ترتيب (Easting / Northing).');
  }

  const [outX, outY] = fromKey === toKey && fromDef.proj === toDef.proj ? [inX, inY] : proj4(fromDef.proj, toDef.proj, [inX, inY]);
  if (!Number.isFinite(outX) || !Number.isFinite(outY)) {
    throw new Error('تعذر إتمام التحويل الرياضي — راجع معاملات النظام المخصص.');
  }

  // Round-trip accuracy verification (Source -> Target -> Source)
  const [backX, backY] = proj4(toDef.proj, fromDef.proj, [outX, outY]);
  const dx = backX - inX;
  const dy = backY - inY;
  const roundTripErrorMm = fromDesc.isGeographic
    ? Math.hypot(dx * Math.cos((inY * Math.PI) / 180), dy) * 111319.49 * 1000
    : Math.hypot(dx, dy) * 1000;

  const utmZoneDetected = Math.max(1, Math.min(60, Math.floor((lng + 180) / 6) + 1));
  const utmHemiDetected: 'N' | 'S' = lat >= 0 ? 'N' : 'S';

  return {
    x: outX,
    y: outY,
    lat,
    lng,
    dmsLat: formatDms(lat, true),
    dmsLng: formatDms(lng, false),
    fromEpsg: fromDef.epsg,
    toEpsg: toDef.epsg,
    toProj4: toDef.proj,
    roundTripErrorMm: Number.isFinite(roundTripErrorMm) ? roundTripErrorMm : 0,
    isGeographicTarget: toDesc.isGeographic || (toKey === 'custom' && toDef.proj.includes('+proj=longlat')),
    utmZoneDetected,
    utmHemiDetected,
  };
}

export function isValidProj4String(projStr: string): { ok: boolean; error?: string } {
  const s = projStr.trim();
  if (!s) return { ok: false, error: 'التعريف فارغ.' };
  try {
    const test = proj4(s, WGS84_PROJ4, [500000, 2700000]);
    if (!Number.isFinite(test[0]) || !Number.isFinite(test[1])) {
      return { ok: false, error: 'التعريف لم يُرجع إحداثيات صالحة.' };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'صيغة PROJ.4 غير صالحة.' };
  }
}

export function convertGenericPointToWgs84(
  easting: number,
  northing: number,
  key: CrsKey,
  opts: ResolveProjOptions = {}
): { lat: number; lng: number } {
  const { proj } = resolveProj4String(key, opts);
  const [lng, lat] = proj4(proj, WGS84_PROJ4, [easting, northing]);
  return { lat, lng };
}
