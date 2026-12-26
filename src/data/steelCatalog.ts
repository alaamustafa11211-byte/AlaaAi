// Built-in offline engineering catalog for Steel & Metal Quantity Takeoff (حصر ستيل).
// Includes 20 steel/metal shapes, 10 material densities, EN/DIN/BS/ASME standard tables,
// dual calculation modes (by length / by weight), metric & imperial units, and paint surface area.

export type SteelShapeId =
  | 'plate'
  | 'flat'
  | 'square'
  | 'round'
  | 'hex'
  | 'pipe'
  | 'tube'
  | 'angle'
  | 'channel'
  | 'beam'
  | 'tee'
  | 'cpurlin'
  | 'zpurlin'
  | 'hat'
  | 'rebar'
  | 'grating'
  | 'wiremesh'
  | 'flange'
  | 'cone'
  | 'sphere';

export type UnitSystem = 'metric' | 'imperial';
export type LenUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type CalcMode = 'by_length' | 'by_weight';

export interface SteelMaterial {
  id: string;
  nameAr: string;
  densityGcm3: number; // g/cm³ (= t/m³)
}

export const STEEL_MATERIALS: SteelMaterial[] = [
  { id: 'steel', nameAr: 'ستيل / حديد إنشائي', densityGcm3: 7.85 },
  { id: 'ss304', nameAr: 'ستانلس ستيل 304', densityGcm3: 7.93 },
  { id: 'ss316', nameAr: 'ستانلس ستيل 316', densityGcm3: 7.98 },
  { id: 'aluminum', nameAr: 'ألومنيوم', densityGcm3: 2.7 },
  { id: 'brass', nameAr: 'نحاس أصفر', densityGcm3: 8.5 },
  { id: 'copper', nameAr: 'نحاس أحمر', densityGcm3: 8.96 },
  { id: 'castiron', nameAr: 'حديد زهر', densityGcm3: 7.2 },
  { id: 'titanium', nameAr: 'تيتانيوم', densityGcm3: 4.51 },
  { id: 'zinc', nameAr: 'زنك / مجلفن', densityGcm3: 7.14 },
  { id: 'lead', nameAr: 'رصاص', densityGcm3: 11.34 },
];

export interface ShapeFieldDef {
  key: string;
  labelAr: string;
  symbol: string;
  defaultMm: number;
  unitKind: 'dim' | 'len' | 'count';
  quickValues?: number[];
}

export interface SteelShapeDef {
  id: SteelShapeId;
  nameAr: string;
  nameEn: string;
  hasStandards?: 'beam' | 'channel' | 'pipe';
  isLinear: boolean; // true = supports by_length / by_weight linear conversion
  fields: ShapeFieldDef[];
  defaultLenM: number;
}

export const STEEL_SHAPES: SteelShapeDef[] = [
  {
    id: 'plate',
    nameAr: 'لوح / بليت',
    nameEn: 'Plate',
    isLinear: false,
    defaultLenM: 2.4,
    fields: [
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 10, unitKind: 'dim', quickValues: [2, 3, 4, 5, 6, 8, 10, 12, 16, 20] },
      { key: 'w', labelAr: 'العرض', symbol: 'W', defaultMm: 1200, unitKind: 'len' },
      { key: 'l', labelAr: 'الطول', symbol: 'L', defaultMm: 2400, unitKind: 'len' },
    ],
  },
  {
    id: 'flat',
    nameAr: 'خوصة',
    nameEn: 'Flat',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'w', labelAr: 'العرض', symbol: 'b', defaultMm: 50, unitKind: 'dim', quickValues: [25, 30, 40, 50, 60, 80, 100] },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 6, unitKind: 'dim', quickValues: [3, 4, 5, 6, 8, 10, 12] },
    ],
  },
  {
    id: 'square',
    nameAr: 'مربع مصمت',
    nameEn: 'Square',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'a', labelAr: 'طول الضلع', symbol: 'a', defaultMm: 30, unitKind: 'dim', quickValues: [12, 16, 20, 25, 30, 40, 50] },
    ],
  },
  {
    id: 'round',
    nameAr: 'مدوّر مصمت',
    nameEn: 'Round',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'd', labelAr: 'القطر', symbol: 'ØD', defaultMm: 50, unitKind: 'dim', quickValues: [10, 12, 16, 20, 25, 32, 40, 50, 60] },
    ],
  },
  {
    id: 'hex',
    nameAr: 'سداسي',
    nameEn: 'Hexagon',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 's', labelAr: 'المسافة بين الوجهين', symbol: 'S', defaultMm: 40, unitKind: 'dim', quickValues: [17, 19, 22, 24, 30, 36, 40, 50] },
    ],
  },
  {
    id: 'pipe',
    nameAr: 'ماسورة',
    nameEn: 'Pipe / CHS',
    hasStandards: 'pipe',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'd', labelAr: 'القطر الخارجي', symbol: 'D', defaultMm: 88.9, unitKind: 'dim' },
      { key: 't', labelAr: 'سُمك الجدار', symbol: 't', defaultMm: 5.49, unitKind: 'dim' },
    ],
  },
  {
    id: 'tube',
    nameAr: 'علبة / تيب',
    nameEn: 'Tube / RHS',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 100, unitKind: 'dim', quickValues: [40, 50, 60, 80, 100, 120, 150] },
      { key: 'b', labelAr: 'العرض', symbol: 'b', defaultMm: 50, unitKind: 'dim', quickValues: [20, 30, 40, 50, 60, 80, 100] },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 4, unitKind: 'dim', quickValues: [1.5, 2, 2.5, 3, 4, 5, 6] },
    ],
  },
  {
    id: 'angle',
    nameAr: 'زاوية L',
    nameEn: 'Angle',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'a', labelAr: 'الضلع الأول', symbol: 'A', defaultMm: 75, unitKind: 'dim', quickValues: [40, 50, 60, 75, 80, 100] },
      { key: 'b', labelAr: 'الضلع الثاني', symbol: 'B', defaultMm: 75, unitKind: 'dim', quickValues: [40, 50, 60, 75, 80, 100] },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 6, unitKind: 'dim', quickValues: [3, 4, 5, 6, 8, 10] },
    ],
  },
  {
    id: 'channel',
    nameAr: 'مجرى U/C',
    nameEn: 'Channel',
    hasStandards: 'channel',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 120, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض الشفة', symbol: 'b', defaultMm: 55, unitKind: 'dim' },
      { key: 'tw', labelAr: 'سُمك العصب', symbol: 'tw', defaultMm: 7, unitKind: 'dim' },
      { key: 'tf', labelAr: 'سُمك الشفة', symbol: 'tf', defaultMm: 9, unitKind: 'dim' },
    ],
  },
  {
    id: 'beam',
    nameAr: 'كمرة I / H',
    nameEn: 'I / H Beam',
    hasStandards: 'beam',
    isLinear: true,
    defaultLenM: 12,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 100, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض الشفة', symbol: 'b', defaultMm: 100, unitKind: 'dim' },
      { key: 'tw', labelAr: 'سُمك العصب', symbol: 'tw', defaultMm: 6, unitKind: 'dim' },
      { key: 'tf', labelAr: 'سُمك الشفة', symbol: 'tf', defaultMm: 10, unitKind: 'dim' },
    ],
  },
  {
    id: 'tee',
    nameAr: 'قطاع T',
    nameEn: 'Tee',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 80, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض الشفة', symbol: 'b', defaultMm: 80, unitKind: 'dim' },
      { key: 'tw', labelAr: 'سُمك العصب', symbol: 'tw', defaultMm: 8, unitKind: 'dim' },
      { key: 'tf', labelAr: 'سُمك الشفة', symbol: 'tf', defaultMm: 8, unitKind: 'dim' },
    ],
  },
  {
    id: 'cpurlin',
    nameAr: 'مداد C',
    nameEn: 'C Purlin',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 150, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض الشفة', symbol: 'b', defaultMm: 65, unitKind: 'dim' },
      { key: 'c', labelAr: 'الشفّة المطوية (Lip)', symbol: 'c', defaultMm: 20, unitKind: 'dim' },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 2, unitKind: 'dim', quickValues: [1.5, 2, 2.5, 3] },
    ],
  },
  {
    id: 'zpurlin',
    nameAr: 'مداد Z',
    nameEn: 'Z Purlin',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 200, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض الشفة', symbol: 'b', defaultMm: 70, unitKind: 'dim' },
      { key: 'c', labelAr: 'الشفّة المطوية (Lip)', symbol: 'c', defaultMm: 20, unitKind: 'dim' },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 2, unitKind: 'dim', quickValues: [1.5, 2, 2.5, 3] },
    ],
  },
  {
    id: 'hat',
    nameAr: 'قطاع HAT',
    nameEn: 'Hat Profile',
    isLinear: true,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'الارتفاع', symbol: 'h', defaultMm: 40, unitKind: 'dim' },
      { key: 'b', labelAr: 'عرض القمة', symbol: 'b', defaultMm: 50, unitKind: 'dim' },
      { key: 'c', labelAr: 'عرض الجناح', symbol: 'c', defaultMm: 25, unitKind: 'dim' },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 1.5, unitKind: 'dim', quickValues: [0.8, 1, 1.2, 1.5, 2] },
    ],
  },
  {
    id: 'rebar',
    nameAr: 'سيخ تسليح',
    nameEn: 'Rebar',
    isLinear: true,
    defaultLenM: 12,
    fields: [
      { key: 'd', labelAr: 'قطر السيخ', symbol: 'Ø', defaultMm: 16, unitKind: 'dim', quickValues: [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32] },
    ],
  },
  {
    id: 'grating',
    nameAr: 'شبك جريتينج',
    nameEn: 'Grating',
    isLinear: false,
    defaultLenM: 6,
    fields: [
      { key: 'h', labelAr: 'ارتفاع الحامل', symbol: 'h', defaultMm: 30, unitKind: 'dim', quickValues: [20, 25, 30, 32, 35, 38, 40] },
      { key: 't', labelAr: 'سُمك الحامل', symbol: 't', defaultMm: 3, unitKind: 'dim', quickValues: [2, 3, 4, 5] },
      { key: 'x', labelAr: 'خطوة الحوامل', symbol: 'x', defaultMm: 30, unitKind: 'dim' },
      { key: 'y', labelAr: 'خطوة العرضيات', symbol: 'y', defaultMm: 100, unitKind: 'dim' },
      { key: 's', labelAr: 'قطر/عرض العرضي', symbol: 'S', defaultMm: 6, unitKind: 'dim' },
      { key: 'w', labelAr: 'عرض اللوح', symbol: 'W', defaultMm: 1000, unitKind: 'len' },
      { key: 'l', labelAr: 'طول اللوح', symbol: 'L', defaultMm: 6000, unitKind: 'len' },
    ],
  },
  {
    id: 'wiremesh',
    nameAr: 'شبك سلك',
    nameEn: 'Wire Mesh',
    isLinear: false,
    defaultLenM: 2.4,
    fields: [
      { key: 'd', labelAr: 'قطر السلك', symbol: 'Ø', defaultMm: 6, unitKind: 'dim', quickValues: [3, 4, 5, 6, 8, 10] },
      { key: 'x', labelAr: 'مسافة طولية', symbol: 'x', defaultMm: 150, unitKind: 'dim' },
      { key: 'y', labelAr: 'مسافة عرضية', symbol: 'y', defaultMm: 150, unitKind: 'dim' },
      { key: 'w', labelAr: 'عرض اللوح', symbol: 'W', defaultMm: 1200, unitKind: 'len' },
      { key: 'l', labelAr: 'طول اللوح', symbol: 'L', defaultMm: 2400, unitKind: 'len' },
    ],
  },
  {
    id: 'flange',
    nameAr: 'فلانشة',
    nameEn: 'Flange',
    isLinear: false,
    defaultLenM: 1,
    fields: [
      { key: 'od', labelAr: 'القطر الخارجي', symbol: 'D', defaultMm: 200, unitKind: 'dim' },
      { key: 'id', labelAr: 'القطر الداخلي', symbol: 'd', defaultMm: 89, unitKind: 'dim' },
      { key: 't', labelAr: 'السُمك', symbol: 't', defaultMm: 18, unitKind: 'dim' },
      { key: 'holes', labelAr: 'عدد المسامير', symbol: 'n', defaultMm: 8, unitKind: 'count' },
      { key: 'hd', labelAr: 'قطر الفتحة', symbol: 'Øh', defaultMm: 18, unitKind: 'dim' },
    ],
  },
  {
    id: 'cone',
    nameAr: 'مخروط صاج',
    nameEn: 'Cone',
    isLinear: false,
    defaultLenM: 1,
    fields: [
      { key: 'd1', labelAr: 'القطر الكبير', symbol: 'D1', defaultMm: 600, unitKind: 'dim' },
      { key: 'd2', labelAr: 'القطر الصغير', symbol: 'D2', defaultMm: 250, unitKind: 'dim' },
      { key: 'h', labelAr: 'الارتفاع', symbol: 'H', defaultMm: 500, unitKind: 'dim' },
      { key: 't', labelAr: 'سُمك الصاج', symbol: 't', defaultMm: 4, unitKind: 'dim' },
    ],
  },
  {
    id: 'sphere',
    nameAr: 'كرة معدنية',
    nameEn: 'Sphere',
    isLinear: false,
    defaultLenM: 1,
    fields: [
      { key: 'd', labelAr: 'القطر الخارجي', symbol: 'ØD', defaultMm: 150, unitKind: 'dim' },
      { key: 't', labelAr: 'سُمك الجدار (0 = مصمت)', symbol: 't', defaultMm: 0, unitKind: 'dim' },
    ],
  },
];

export const STEEL_SHAPE_MAP: Record<SteelShapeId, SteelShapeDef> = Object.fromEntries(
  STEEL_SHAPES.map((s) => [s.id, s])
) as Record<SteelShapeId, SteelShapeDef>;

// Standard engineering tables (real published kg/m & dimensions in mm)
export interface BeamStandardRow {
  name: string;
  h: number;
  b: number;
  tw: number;
  tf: number;
  kgPerM: number;
}

export interface PipeStandardRow {
  name: string;
  nps: string;
  d: number;
  t: number;
  sch: string;
  kgPerM: number;
}

export const BEAM_STANDARDS: Array<{ id: string; label: string; standard: string; rows: BeamStandardRow[] }> = [
  {
    id: 'IPE',
    label: 'IPE',
    standard: 'EN 10365',
    rows: [
      { name: 'IPE 80', h: 80, b: 46, tw: 3.8, tf: 5.2, kgPerM: 6.0 },
      { name: 'IPE 100', h: 100, b: 55, tw: 4.1, tf: 5.7, kgPerM: 8.1 },
      { name: 'IPE 120', h: 120, b: 64, tw: 4.4, tf: 6.3, kgPerM: 10.4 },
      { name: 'IPE 140', h: 140, b: 73, tw: 4.7, tf: 6.9, kgPerM: 12.9 },
      { name: 'IPE 160', h: 160, b: 82, tw: 5.0, tf: 7.4, kgPerM: 15.8 },
      { name: 'IPE 180', h: 180, b: 91, tw: 5.3, tf: 8.0, kgPerM: 18.8 },
      { name: 'IPE 200', h: 200, b: 100, tw: 5.6, tf: 8.5, kgPerM: 22.4 },
      { name: 'IPE 220', h: 220, b: 110, tw: 5.9, tf: 9.2, kgPerM: 26.2 },
      { name: 'IPE 240', h: 240, b: 120, tw: 6.2, tf: 9.8, kgPerM: 30.7 },
      { name: 'IPE 270', h: 270, b: 135, tw: 6.6, tf: 10.2, kgPerM: 36.1 },
      { name: 'IPE 300', h: 300, b: 150, tw: 7.1, tf: 10.7, kgPerM: 42.2 },
      { name: 'IPE 330', h: 330, b: 160, tw: 7.5, tf: 11.5, kgPerM: 49.1 },
      { name: 'IPE 360', h: 360, b: 170, tw: 8.0, tf: 12.7, kgPerM: 57.1 },
      { name: 'IPE 400', h: 400, b: 180, tw: 8.6, tf: 13.5, kgPerM: 66.3 },
      { name: 'IPE 450', h: 450, b: 190, tw: 9.4, tf: 14.6, kgPerM: 77.6 },
      { name: 'IPE 500', h: 500, b: 200, tw: 10.2, tf: 16.0, kgPerM: 90.7 },
      { name: 'IPE 550', h: 550, b: 210, tw: 11.1, tf: 17.2, kgPerM: 106.0 },
      { name: 'IPE 600', h: 600, b: 220, tw: 12.0, tf: 19.0, kgPerM: 122.0 },
    ],
  },
  {
    id: 'HEA',
    label: 'HEA',
    standard: 'EN 10365',
    rows: [
      { name: 'HEA 100', h: 96, b: 100, tw: 5.0, tf: 8.0, kgPerM: 16.7 },
      { name: 'HEA 120', h: 114, b: 120, tw: 5.0, tf: 8.0, kgPerM: 19.9 },
      { name: 'HEA 140', h: 133, b: 140, tw: 5.5, tf: 8.5, kgPerM: 24.7 },
      { name: 'HEA 160', h: 152, b: 160, tw: 6.0, tf: 9.0, kgPerM: 30.4 },
      { name: 'HEA 180', h: 171, b: 180, tw: 6.0, tf: 9.5, kgPerM: 35.5 },
      { name: 'HEA 200', h: 190, b: 200, tw: 6.5, tf: 10.0, kgPerM: 42.3 },
      { name: 'HEA 220', h: 210, b: 220, tw: 7.0, tf: 11.0, kgPerM: 50.5 },
      { name: 'HEA 240', h: 230, b: 240, tw: 7.5, tf: 12.0, kgPerM: 60.3 },
      { name: 'HEA 260', h: 250, b: 260, tw: 7.5, tf: 12.5, kgPerM: 68.2 },
      { name: 'HEA 280', h: 270, b: 280, tw: 8.0, tf: 13.0, kgPerM: 76.4 },
      { name: 'HEA 300', h: 290, b: 300, tw: 8.5, tf: 14.0, kgPerM: 88.3 },
      { name: 'HEA 360', h: 350, b: 300, tw: 10.0, tf: 17.5, kgPerM: 112.0 },
      { name: 'HEA 400', h: 390, b: 300, tw: 11.0, tf: 19.0, kgPerM: 125.0 },
    ],
  },
  {
    id: 'HEB',
    label: 'HEB',
    standard: 'EN 10365',
    rows: [
      { name: 'HEB 100', h: 100, b: 100, tw: 6.0, tf: 10.0, kgPerM: 20.4 },
      { name: 'HEB 120', h: 120, b: 120, tw: 6.5, tf: 11.0, kgPerM: 26.7 },
      { name: 'HEB 140', h: 140, b: 140, tw: 7.0, tf: 12.0, kgPerM: 33.7 },
      { name: 'HEB 160', h: 160, b: 160, tw: 8.0, tf: 13.0, kgPerM: 42.6 },
      { name: 'HEB 180', h: 180, b: 180, tw: 8.5, tf: 14.0, kgPerM: 51.2 },
      { name: 'HEB 200', h: 200, b: 200, tw: 9.0, tf: 15.0, kgPerM: 61.3 },
      { name: 'HEB 220', h: 220, b: 220, tw: 9.5, tf: 16.0, kgPerM: 71.5 },
      { name: 'HEB 240', h: 240, b: 240, tw: 10.0, tf: 17.0, kgPerM: 83.2 },
      { name: 'HEB 260', h: 260, b: 260, tw: 10.0, tf: 17.5, kgPerM: 93.0 },
      { name: 'HEB 280', h: 280, b: 280, tw: 10.5, tf: 18.0, kgPerM: 103.0 },
      { name: 'HEB 300', h: 300, b: 300, tw: 11.0, tf: 19.0, kgPerM: 117.0 },
      { name: 'HEB 360', h: 360, b: 300, tw: 12.5, tf: 22.5, kgPerM: 142.0 },
      { name: 'HEB 400', h: 400, b: 300, tw: 13.5, tf: 24.0, kgPerM: 155.0 },
    ],
  },
  {
    id: 'HEM',
    label: 'HEM',
    standard: 'EN 10365',
    rows: [
      { name: 'HEM 100', h: 120, b: 106, tw: 12.0, tf: 20.0, kgPerM: 41.8 },
      { name: 'HEM 140', h: 160, b: 146, tw: 13.0, tf: 22.0, kgPerM: 63.2 },
      { name: 'HEM 160', h: 180, b: 166, tw: 14.0, tf: 23.0, kgPerM: 76.2 },
      { name: 'HEM 200', h: 220, b: 206, tw: 15.0, tf: 25.0, kgPerM: 103.0 },
      { name: 'HEM 240', h: 270, b: 248, tw: 18.0, tf: 32.0, kgPerM: 157.0 },
      { name: 'HEM 300', h: 340, b: 310, tw: 21.0, tf: 39.0, kgPerM: 238.0 },
    ],
  },
  {
    id: 'IPN',
    label: 'IPN',
    standard: 'DIN 1025-1',
    rows: [
      { name: 'IPN 80', h: 80, b: 42, tw: 3.9, tf: 5.9, kgPerM: 5.94 },
      { name: 'IPN 100', h: 100, b: 50, tw: 4.5, tf: 6.8, kgPerM: 8.34 },
      { name: 'IPN 120', h: 120, b: 58, tw: 5.1, tf: 7.7, kgPerM: 11.1 },
      { name: 'IPN 140', h: 140, b: 66, tw: 5.7, tf: 8.6, kgPerM: 14.3 },
      { name: 'IPN 160', h: 160, b: 74, tw: 6.3, tf: 9.5, kgPerM: 17.9 },
      { name: 'IPN 180', h: 180, b: 82, tw: 6.9, tf: 10.4, kgPerM: 21.9 },
      { name: 'IPN 200', h: 200, b: 90, tw: 7.5, tf: 11.3, kgPerM: 26.2 },
      { name: 'IPN 240', h: 240, b: 106, tw: 8.7, tf: 13.1, kgPerM: 36.2 },
      { name: 'IPN 300', h: 300, b: 125, tw: 10.8, tf: 16.2, kgPerM: 54.2 },
    ],
  },
];

export const CHANNEL_STANDARDS: Array<{ id: string; label: string; standard: string; rows: BeamStandardRow[] }> = [
  {
    id: 'UPN',
    label: 'UPN',
    standard: 'DIN 1026-1',
    rows: [
      { name: 'UPN 80', h: 80, b: 45, tw: 6.0, tf: 8.0, kgPerM: 8.64 },
      { name: 'UPN 100', h: 100, b: 50, tw: 6.0, tf: 8.5, kgPerM: 10.6 },
      { name: 'UPN 120', h: 120, b: 55, tw: 7.0, tf: 9.0, kgPerM: 13.4 },
      { name: 'UPN 140', h: 140, b: 60, tw: 7.0, tf: 10.0, kgPerM: 16.0 },
      { name: 'UPN 160', h: 160, b: 65, tw: 7.5, tf: 10.5, kgPerM: 18.8 },
      { name: 'UPN 180', h: 180, b: 70, tw: 8.0, tf: 11.0, kgPerM: 22.0 },
      { name: 'UPN 200', h: 200, b: 75, tw: 8.5, tf: 11.5, kgPerM: 25.3 },
      { name: 'UPN 220', h: 220, b: 80, tw: 9.0, tf: 12.5, kgPerM: 29.4 },
      { name: 'UPN 240', h: 240, b: 85, tw: 9.5, tf: 13.0, kgPerM: 33.2 },
      { name: 'UPN 260', h: 260, b: 90, tw: 10.0, tf: 14.0, kgPerM: 37.9 },
      { name: 'UPN 300', h: 300, b: 100, tw: 10.0, tf: 16.0, kgPerM: 46.2 },
    ],
  },
  {
    id: 'UPE',
    label: 'UPE',
    standard: 'EN 10279',
    rows: [
      { name: 'UPE 80', h: 80, b: 50, tw: 4.0, tf: 7.0, kgPerM: 7.9 },
      { name: 'UPE 100', h: 100, b: 55, tw: 4.5, tf: 7.5, kgPerM: 9.82 },
      { name: 'UPE 120', h: 120, b: 60, tw: 5.0, tf: 8.0, kgPerM: 12.1 },
      { name: 'UPE 140', h: 140, b: 65, tw: 5.0, tf: 9.0, kgPerM: 14.5 },
      { name: 'UPE 160', h: 160, b: 70, tw: 5.5, tf: 9.5, kgPerM: 17.0 },
      { name: 'UPE 180', h: 180, b: 75, tw: 5.5, tf: 10.5, kgPerM: 19.7 },
      { name: 'UPE 200', h: 200, b: 80, tw: 6.0, tf: 11.0, kgPerM: 22.8 },
      { name: 'UPE 240', h: 240, b: 90, tw: 6.5, tf: 12.5, kgPerM: 30.2 },
      { name: 'UPE 300', h: 300, b: 100, tw: 9.5, tf: 15.0, kgPerM: 44.4 },
    ],
  },
  {
    id: 'PFC',
    label: 'PFC',
    standard: 'BS 4-1:2005',
    rows: [
      { name: 'PFC 100×50×10', h: 100, b: 50, tw: 5.0, tf: 8.5, kgPerM: 10.2 },
      { name: 'PFC 125×65×15', h: 125, b: 65, tw: 5.5, tf: 9.5, kgPerM: 14.8 },
      { name: 'PFC 150×75×18', h: 150, b: 75, tw: 5.5, tf: 10.0, kgPerM: 17.9 },
      { name: 'PFC 180×75×20', h: 180, b: 75, tw: 6.0, tf: 10.5, kgPerM: 20.3 },
      { name: 'PFC 200×75×23', h: 200, b: 75, tw: 6.0, tf: 12.5, kgPerM: 23.4 },
      { name: 'PFC 230×75×26', h: 230, b: 75, tw: 6.5, tf: 12.5, kgPerM: 25.7 },
      { name: 'PFC 260×90×35', h: 260, b: 90, tw: 8.0, tf: 14.0, kgPerM: 34.8 },
      { name: 'PFC 300×90×41', h: 300, b: 90, tw: 9.0, tf: 15.5, kgPerM: 41.4 },
    ],
  },
];

export const PIPE_STANDARDS: Array<{ id: string; label: string; standard: string; rows: PipeStandardRow[] }> = [
  {
    id: 'ASME',
    label: 'ASME',
    standard: 'B36.10M',
    rows: [
      { name: '½" SCH 40', nps: '½"', d: 21.3, t: 2.77, sch: 'STD', kgPerM: 1.27 },
      { name: '¾" SCH 40', nps: '¾"', d: 26.7, t: 2.87, sch: 'STD', kgPerM: 1.69 },
      { name: '1" SCH 40', nps: '1"', d: 33.4, t: 3.38, sch: 'STD', kgPerM: 2.5 },
      { name: '1½" SCH 40', nps: '1½"', d: 48.26, t: 3.68, sch: 'STD', kgPerM: 4.05 },
      { name: '1½" SCH 80', nps: '1½"', d: 48.26, t: 5.08, sch: 'XS', kgPerM: 5.41 },
      { name: '2" SCH 40', nps: '2"', d: 60.33, t: 3.91, sch: 'STD', kgPerM: 5.44 },
      { name: '2" SCH 80', nps: '2"', d: 60.33, t: 5.54, sch: 'XS', kgPerM: 7.48 },
      { name: '2½" SCH 40', nps: '2½"', d: 73.03, t: 5.16, sch: 'STD', kgPerM: 8.63 },
      { name: '3" SCH 40', nps: '3"', d: 88.9, t: 5.49, sch: 'STD', kgPerM: 11.29 },
      { name: '3" SCH 80', nps: '3"', d: 88.9, t: 7.62, sch: 'XS', kgPerM: 15.27 },
      { name: '4" SCH 40', nps: '4"', d: 114.3, t: 6.02, sch: 'STD', kgPerM: 16.07 },
      { name: '4" SCH 80', nps: '4"', d: 114.3, t: 8.56, sch: 'XS', kgPerM: 22.32 },
      { name: '6" SCH 40', nps: '6"', d: 168.28, t: 7.11, sch: 'STD', kgPerM: 28.26 },
      { name: '6" SCH 80', nps: '6"', d: 168.28, t: 10.97, sch: 'XS', kgPerM: 42.56 },
      { name: '8" SCH 40', nps: '8"', d: 219.08, t: 8.18, sch: 'STD', kgPerM: 42.55 },
      { name: '10" SCH 40', nps: '10"', d: 273.05, t: 9.27, sch: 'STD', kgPerM: 60.31 },
      { name: '12" SCH 40', nps: '12"', d: 323.85, t: 9.53, sch: 'STD', kgPerM: 73.88 },
    ],
  },
  {
    id: 'EN10219',
    label: 'EN CHS',
    standard: 'EN 10219',
    rows: [
      { name: 'CHS 42.4×3.2', nps: '42.4', d: 42.4, t: 3.2, sch: 'EN', kgPerM: 3.09 },
      { name: 'CHS 48.3×3.2', nps: '48.3', d: 48.3, t: 3.2, sch: 'EN', kgPerM: 3.56 },
      { name: 'CHS 60.3×3.6', nps: '60.3', d: 60.3, t: 3.6, sch: 'EN', kgPerM: 5.03 },
      { name: 'CHS 76.1×4.0', nps: '76.1', d: 76.1, t: 4.0, sch: 'EN', kgPerM: 7.11 },
      { name: 'CHS 88.9×4.0', nps: '88.9', d: 88.9, t: 4.0, sch: 'EN', kgPerM: 8.38 },
      { name: 'CHS 114.3×5.0', nps: '114.3', d: 114.3, t: 5.0, sch: 'EN', kgPerM: 13.5 },
      { name: 'CHS 139.7×5.0', nps: '139.7', d: 139.7, t: 5.0, sch: 'EN', kgPerM: 16.6 },
      { name: 'CHS 168.3×6.3', nps: '168.3', d: 168.3, t: 6.3, sch: 'EN', kgPerM: 25.2 },
      { name: 'CHS 219.1×6.3', nps: '219.1', d: 219.1, t: 6.3, sch: 'EN', kgPerM: 33.1 },
    ],
  },
];

// Unit conversion factors
export function lenToMm(val: number, unit: LenUnit): number {
  if (unit === 'cm') return val * 10;
  if (unit === 'm') return val * 1000;
  if (unit === 'in') return val * 25.4;
  if (unit === 'ft') return val * 304.8;
  return val;
}

export function mmToLen(mm: number, unit: LenUnit): number {
  if (unit === 'cm') return mm / 10;
  if (unit === 'm') return mm / 1000;
  if (unit === 'in') return mm / 25.4;
  if (unit === 'ft') return mm / 304.8;
  return mm;
}

export const KG_TO_LB = 2.2046226218;
export const M_TO_FT = 3.280839895;

export interface SteelCalcResult {
  pieceWeightKg: number;
  totalWeightKg: number;
  totalTon: number;
  kgPerM: number | null;
  pieceLengthM: number;
  totalLengthM: number;
  paintAreaM2: number;
  pieceCost: number;
  totalCost: number;
  breakdown?: string;
}

export function calculateSteelItem(params: {
  shapeId: SteelShapeId;
  dimsMm: Record<string, number>;
  densityGcm3: number;
  mode: CalcMode;
  lengthM: number;
  targetWeightKg: number;
  qty: number;
  pricePerKg: number;
  standardKgPerM?: number | null;
  gratingClosed?: boolean;
  gratingInterlock?: boolean;
}): SteelCalcResult {
  const {
    shapeId,
    dimsMm,
    densityGcm3,
    mode,
    lengthM,
    targetWeightKg,
    qty,
    pricePerKg,
    standardKgPerM,
    gratingClosed,
    gratingInterlock,
  } = params;

  const d = (k: string) => Math.max(0, Number(dimsMm[k]) || 0);
  const rho = Math.max(0.01, Number(densityGcm3) || 7.85); // g/cm³ -> kg/dm³
  const densityRatio = rho / 7.85;
  const count = Math.max(1, Math.floor(Number(qty) || 1));

  // For linear shapes: compute cross-section area in mm² and perimeter in mm
  let areaMm2 = 0;
  let perimMm = 0;
  let pieceVolCm3 = 0;
  let piecePaintM2 = 0;
  let breakdown: string | undefined;

  const shape = STEEL_SHAPE_MAP[shapeId];

  if (shape.isLinear) {
    if (shapeId === 'flat') {
      const w = d('w');
      const t = d('t');
      areaMm2 = w * t;
      perimMm = 2 * (w + t);
    } else if (shapeId === 'square') {
      const a = d('a');
      areaMm2 = a * a;
      perimMm = 4 * a;
    } else if (shapeId === 'round' || shapeId === 'rebar') {
      const dia = d('d');
      areaMm2 = (Math.PI * dia * dia) / 4;
      perimMm = Math.PI * dia;
    } else if (shapeId === 'hex') {
      const s = d('s');
      areaMm2 = (Math.sqrt(3) / 2) * s * s;
      perimMm = (6 * s) / Math.sqrt(3);
    } else if (shapeId === 'pipe') {
      const od = d('d');
      const t = Math.min(d('t'), od / 2);
      const id = Math.max(0, od - 2 * t);
      areaMm2 = (Math.PI / 4) * (od * od - id * id);
      perimMm = Math.PI * od; // outer paint surface
    } else if (shapeId === 'tube') {
      const h = d('h');
      const b = d('b');
      const t = Math.min(d('t'), Math.min(h, b) / 2);
      const ih = Math.max(0, h - 2 * t);
      const ib = Math.max(0, b - 2 * t);
      areaMm2 = h * b - ih * ib;
      perimMm = 2 * (h + b);
    } else if (shapeId === 'angle') {
      const a = d('a');
      const b = d('b');
      const t = Math.min(d('t'), Math.min(a, b));
      areaMm2 = t * (a + b - t);
      perimMm = 2 * (a + b);
    } else if (shapeId === 'channel') {
      const h = d('h');
      const b = d('b');
      const tw = d('tw');
      const tf = d('tf');
      areaMm2 = 2 * b * tf + Math.max(0, h - 2 * tf) * tw;
      perimMm = 2 * h + 4 * b - 2 * tw;
    } else if (shapeId === 'beam') {
      const h = d('h');
      const b = d('b');
      const tw = d('tw');
      const tf = d('tf');
      areaMm2 = 2 * b * tf + Math.max(0, h - 2 * tf) * tw;
      perimMm = 2 * h + 4 * b - 2 * tw;
    } else if (shapeId === 'tee') {
      const h = d('h');
      const b = d('b');
      const tw = d('tw');
      const tf = d('tf');
      areaMm2 = b * tf + Math.max(0, h - tf) * tw;
      perimMm = 2 * (h + b);
    } else if (shapeId === 'cpurlin' || shapeId === 'zpurlin') {
      const h = d('h');
      const b = d('b');
      const c = d('c');
      const t = d('t');
      const devLen = Math.max(0, h + 2 * b + 2 * c - 4 * t);
      areaMm2 = devLen * t;
      perimMm = 2 * devLen;
    } else if (shapeId === 'hat') {
      const h = d('h');
      const b = d('b');
      const c = d('c');
      const t = d('t');
      const devLen = Math.max(0, 2 * c + 2 * h + b - 4 * t);
      areaMm2 = devLen * t;
      perimMm = 2 * devLen;
    }

    // Use published catalog kg/m when a standard profile is selected & matches!
    const computedKgPerM = (areaMm2 / 1000) * rho; // area(mm²) * 1000mm / 1000 (cm³) * rho/1000
    const kgPerM =
      standardKgPerM && standardKgPerM > 0
        ? standardKgPerM * densityRatio
        : computedKgPerM;

    if (mode === 'by_weight') {
      const pieceWt = Math.max(0, Number(targetWeightKg) || 0);
      const pieceLenM = kgPerM > 0 ? pieceWt / kgPerM : 0;
      const totalLenM = pieceLenM * count;
      const totalWt = pieceWt * count;
      const paint = (perimMm / 1000) * totalLenM;
      const pieceCost = pieceWt * Math.max(0, pricePerKg);
      return {
        pieceWeightKg: pieceWt,
        totalWeightKg: totalWt,
        totalTon: totalWt / 1000,
        kgPerM,
        pieceLengthM: pieceLenM,
        totalLengthM: totalLenM,
        paintAreaM2: paint,
        pieceCost,
        totalCost: pieceCost * count,
      };
    }

    const pieceLenM = Math.max(0, Number(lengthM) || 0);
    const totalLenM = pieceLenM * count;
    const pieceWt = kgPerM * pieceLenM;
    const totalWt = pieceWt * count;
    const paint = (perimMm / 1000) * totalLenM;
    const pieceCost = pieceWt * Math.max(0, pricePerKg);
    return {
      pieceWeightKg: pieceWt,
      totalWeightKg: totalWt,
      totalTon: totalWt / 1000,
      kgPerM,
      pieceLengthM: pieceLenM,
      totalLengthM: totalLenM,
      paintAreaM2: paint,
      pieceCost,
      totalCost: pieceCost * count,
    };
  }

  // Non-linear shapes
  if (shapeId === 'plate') {
    const t = d('t');
    const w = d('w');
    const l = d('l');
    pieceVolCm3 = (t * w * l) / 1000;
    piecePaintM2 = (2 * (w * l + w * t + l * t)) / 1_000_000;
  } else if (shapeId === 'grating') {
    const h = d('h');
    const t = d('t');
    const x = Math.max(5, d('x'));
    const y = Math.max(5, d('y'));
    const s = d('s');
    const w = d('w');
    const l = d('l');
    const bearingCount = Math.floor(w / x) + 1;
    const crossCount = Math.max(1, Math.floor(l / y));
    const bearingLenM = (bearingCount * l) / 1000;
    const crossLenM = (crossCount * w) / 1000;
    const bearingVolCm3 = bearingCount * l * h * t / 1000;
    // If interlock, cross bars are flat bars (h/2 × t), else standard twisted square bar S×S
    const crossAreaMm2 = gratingInterlock ? (h * 0.5) * t : s * s;
    const crossVolCm3 = crossCount * w * crossAreaMm2 / 1000;
    const frameVolCm3 = gratingClosed ? (2 * (w + l) * h * t) / 1000 : 0;
    pieceVolCm3 = bearingVolCm3 + crossVolCm3 + frameVolCm3;
    const bearingPaint = bearingCount * (l / 1000) * (2 * (h + t) / 1000);
    const crossPaint = crossCount * (w / 1000) * ((gratingInterlock ? h + 2 * t : 4 * s) / 1000);
    piecePaintM2 = bearingPaint + crossPaint;
    breakdown = `|| حوامل: ${h}×${t} مم × ${(l / 1000).toFixed(2)} م × عدد ${bearingCount} = ${bearingLenM.toFixed(1)} م · ╪ عرضيات: ${s}×${s} مم × ${(w / 1000).toFixed(2)} م × عدد ${crossCount} = ${crossLenM.toFixed(1)} م`;
  } else if (shapeId === 'wiremesh') {
    const dia = d('d');
    const x = Math.max(5, d('x'));
    const y = Math.max(5, d('y'));
    const w = d('w');
    const l = d('l');
    const nX = Math.floor(w / x) + 1;
    const nY = Math.floor(l / y) + 1;
    const totalWireLenM = (nX * l + nY * w) / 1000;
    const wireAreaMm2 = (Math.PI * dia * dia) / 4;
    pieceVolCm3 = totalWireLenM * wireAreaMm2; // mm² * m = cm³
    piecePaintM2 = totalWireLenM * ((Math.PI * dia) / 1000);
    breakdown = `عدد الطوليات: ${nX} · العرضيات: ${nY} · إجمالي طول السلك: ${totalWireLenM.toFixed(1)} م`;
  } else if (shapeId === 'flange') {
    const od = d('od');
    const id = Math.min(d('id'), od);
    const t = d('t');
    const holes = Math.max(0, Math.floor(d('holes')));
    const hd = d('hd');
    const grossArea = (Math.PI / 4) * (od * od - id * id);
    const holesArea = holes * (Math.PI / 4) * hd * hd;
    const netArea = Math.max(0, grossArea - holesArea);
    pieceVolCm3 = (netArea * t) / 1000;
    piecePaintM2 = (2 * netArea + Math.PI * (od + id) * t) / 1_000_000;
  } else if (shapeId === 'cone') {
    const r1 = d('d1') / 2;
    const r2 = d('d2') / 2;
    const h = d('h');
    const t = d('t');
    const slant = Math.hypot(r1 - r2, h);
    const lateralMm2 = Math.PI * (r1 + r2) * slant;
    pieceVolCm3 = (lateralMm2 * t) / 1000;
    piecePaintM2 = (2 * lateralMm2) / 1_000_000;
  } else if (shapeId === 'sphere') {
    const r = d('d') / 2;
    const t = d('t');
    if (t > 0 && t < r) {
      const rIn = r - t;
      pieceVolCm3 = ((4 / 3) * Math.PI * (r * r * r - rIn * rIn * rIn)) / 1000;
    } else {
      pieceVolCm3 = ((4 / 3) * Math.PI * r * r * r) / 1000;
    }
    piecePaintM2 = (4 * Math.PI * r * r) / 1_000_000;
  }

  const pieceWt = (pieceVolCm3 * rho) / 1000;
  const totalWt = pieceWt * count;
  const pieceCost = pieceWt * Math.max(0, pricePerKg);
  return {
    pieceWeightKg: pieceWt,
    totalWeightKg: totalWt,
    totalTon: totalWt / 1000,
    kgPerM: null,
    pieceLengthM: d('l') / 1000,
    totalLengthM: (d('l') / 1000) * count,
    paintAreaM2: piecePaintM2 * count,
    pieceCost,
    totalCost: pieceCost * count,
    breakdown,
  };
}
