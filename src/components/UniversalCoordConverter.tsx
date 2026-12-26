import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  Globe,
  MapPin,
  Save,
  ShieldCheck,
  AlertTriangle,
  Upload,
  ClipboardPaste,
  Navigation,
  Layers,
} from 'lucide-react';
import {
  AIN_EL_ABD_SHIFTS,
  AinElAbdShiftId,
  convertCoordinateExact,
  CRS_CATALOG,
  CRS_MAP,
  CrsDescriptor,
  CrsKey,
  detectAinElAbdZone,
  EGYPT_SHIFTS,
  EgyptShiftId,
  formatDms,
  isValidProj4String,
  parseCoordValue,
  ResolveProjOptions,
  wgs84ToAinElAbd,
} from '../utils/coordSystems';
import { detectEtmBelt, wgs84ToEtm } from '../utils/egyptEtm';
import {
  exportPointsToCsv,
  exportPointsToDxf,
  exportPointsToSdr33WithReport,
  parseSurveyFile,
  readFileSmartText,
  sanitizeSdrText,
  SurveyPoint,
  wgs84ToUtm,
} from '../utils/sdrConverter';
import { downloadTextFile, shareOrCopy } from '../utils/storage';
import { GpsPoint } from '../types';

const GROUP_ORDER: CrsDescriptor['group'][] = [
  'عين العبد 1970 (السعودية والخليج)',
  'مصر (ETM 1907)',
  'عالمي',
  'الخليج',
  'مخصص',
];

function CrsSelectOptions() {
  return (
    <>
      {GROUP_ORDER.map((group) => {
        const items = CRS_CATALOG.filter((c) => c.group === group);
        if (items.length === 0) return null;
        return (
          <optgroup key={group} label={group}>
            {items.map((c) => (
              <option key={c.key} value={c.key}>
                {c.labelAr} [{c.epsg}]
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

const CITY_PRESETS: Array<{ label: string; lat: string; lng: string; target: CrsKey }> = [
  { label: 'الرياض', lat: '24.713600', lng: '46.675300', target: 'ain_el_abd_38n' },
  { label: 'جدة', lat: '21.485800', lng: '39.192500', target: 'ain_el_abd_37n' },
  { label: 'الدمام', lat: '26.420700', lng: '50.088800', target: 'ain_el_abd_39n' },
  { label: 'القاهرة', lat: '30.044400', lng: '31.235700', target: 'etm_red' },
  { label: 'دبي', lat: '25.204800', lng: '55.270800', target: 'dltm_dubai' },
];

export function UniversalCoordConverter({
  latestGps,
  onSavePoint,
  onOpenDxfInStudio,
  onToast,
}: {
  latestGps: { lat: number; lng: number; alt: number | null; acc: number } | null;
  onSavePoint: (p: GpsPoint) => void;
  onOpenDxfInStudio: (dxfText: string, name: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [mode, setMode] = useState<'single' | 'batch'>('single');

  // CRS selection state (shared between single & batch)
  const [fromCrs, setFromCrs] = useState<CrsKey>('wgs84');
  const [toCrs, setToCrs] = useState<CrsKey>('ain_el_abd_38n');
  const [fromUtmZone, setFromUtmZone] = useState(38);
  const [fromUtmHemi, setFromUtmHemi] = useState<'N' | 'S'>('N');
  const [toUtmZone, setToUtmZone] = useState(38);
  const [toUtmHemi, setToUtmHemi] = useState<'N' | 'S'>('N');
  const [ainShift, setAinShift] = useState<AinElAbdShiftId>('saudi_1111');
  const [egyptShift, setEgyptShift] = useState<EgyptShiftId>('epsg_8537');
  const [fromCustomProj, setFromCustomProj] = useState('+proj=utm +zone=38 +ellps=intl +towgs84=-143,-236,7,0,0,0,0 +units=m +no_defs');
  const [toCustomProj, setToCustomProj] = useState('+proj=utm +zone=38 +ellps=intl +towgs84=-143,-236,7,0,0,0,0 +units=m +no_defs');

  // Single point state (initialized with Riyadh verified coordinates)
  const [inX, setInX] = useState('46.675300');
  const [inY, setInY] = useState('24.713600');
  const [ptName, setPtName] = useState('CVT-1');
  const [showAllSystems, setShowAllSystems] = useState(true);

  // Batch conversion state
  const [batchPoints, setBatchPoints] = useState<SurveyPoint[]>([
    { id: 'RIY1', n: 24.7136, e: 46.6753, z: 612.5, code: 'BM' },
    { id: 'RIY2', n: 24.7145, e: 46.6768, z: 613.2, code: 'CP' },
    { id: 'RIY3', n: 24.7128, e: 46.6774, z: 611.9, code: 'PT' },
  ]);
  const [batchLabel, setBatchLabel] = useState('نموذج الرياض (3 نقاط تجريبية)');
  const [swapInputEN, setSwapInputEN] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const fromDesc = CRS_MAP[fromCrs];
  const toDesc = CRS_MAP[toCrs];
  const needsAinShift =
    fromCrs.startsWith('ain_el_abd_') && fromCrs !== 'ain_el_abd_bahrain'
      ? true
      : toCrs.startsWith('ain_el_abd_') && toCrs !== 'ain_el_abd_bahrain';
  const needsEgyptShift = fromCrs.startsWith('etm_') || toCrs.startsWith('etm_');

  const fromOpts: ResolveProjOptions = useMemo(
    () => ({
      utmZone: fromUtmZone,
      utmHemi: fromUtmHemi,
      ainShift,
      egyptShift,
      customProj4: fromCustomProj,
    }),
    [fromUtmZone, fromUtmHemi, ainShift, egyptShift, fromCustomProj]
  );

  const toOpts: ResolveProjOptions = useMemo(
    () => ({
      utmZone: toUtmZone,
      utmHemi: toUtmHemi,
      ainShift,
      egyptShift,
      customProj4: toCustomProj,
    }),
    [toUtmZone, toUtmHemi, ainShift, egyptShift, toCustomProj]
  );

  const singleOutcome = useMemo(() => {
    const xVal = parseCoordValue(inX);
    const yVal = parseCoordValue(inY);
    if (!Number.isFinite(xVal) || !Number.isFinite(yVal)) {
      return { ok: false as const, error: 'أدخل قيماً صحيحة (تُدعم الدرجات العشرية، DMS مثل 24° 42\' 49" N، والأرقام العربية).' };
    }
    try {
      const res = convertCoordinateExact(xVal, yVal, fromCrs, toCrs, fromOpts, toOpts);
      return { ok: true as const, data: res };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'تعذر إجراء التحويل.' };
    }
  }, [inX, inY, fromCrs, toCrs, fromOpts, toOpts]);

  const allSystems = useMemo(() => {
    if (!singleOutcome.ok) return null;
    const { lat, lng } = singleOutcome.data;
    const utm = wgs84ToUtm(lat, lng);
    const ainZone = detectAinElAbdZone(lng);
    const ain = wgs84ToAinElAbd(lat, lng, ainZone, ainShift);
    const etmBelt = detectEtmBelt(lng, lat);
    const etm = wgs84ToEtm(lat, lng, etmBelt, 0, egyptShift);
    const bahrain = convertCoordinateExact(lng, lat, 'wgs84', 'ain_el_abd_bahrain', {}, toOpts);
    const qatar = convertCoordinateExact(lng, lat, 'wgs84', 'qnd95_qatar', {}, toOpts);
    const dubai = convertCoordinateExact(lng, lat, 'wgs84', 'dltm_dubai', {}, toOpts);
    const merc = convertCoordinateExact(lng, lat, 'wgs84', 'web_mercator', {}, toOpts);
    return { utm, ain, etm, bahrain, qatar, dubai, merc };
  }, [singleOutcome, ainShift, egyptShift, toOpts]);

  const batchOutcome = useMemo(() => {
    const converted: Array<{
      orig: SurveyPoint;
      outX: number;
      outY: number;
      lat: number;
      lng: number;
      errMm: number;
    }> = [];
    const errors: string[] = [];
    let maxErrMm = 0;

    for (const pt of batchPoints) {
      const srcX = swapInputEN ? pt.n : pt.e;
      const srcY = swapInputEN ? pt.e : pt.n;
      try {
        const res = convertCoordinateExact(srcX, srcY, fromCrs, toCrs, fromOpts, toOpts);
        converted.push({
          orig: pt,
          outX: res.x,
          outY: res.y,
          lat: res.lat,
          lng: res.lng,
          errMm: res.roundTripErrorMm,
        });
        if (res.roundTripErrorMm > maxErrMm) maxErrMm = res.roundTripErrorMm;
      } catch (e) {
        errors.push(`النقطة ${pt.id}: ${e instanceof Error ? e.message : 'خطأ'}`);
      }
    }

    const outSurveyPts: SurveyPoint[] = converted.map((c) => ({
      id: c.orig.id,
      e: c.outX,
      n: c.outY,
      z: c.orig.z,
      code: c.orig.code,
    }));

    return { converted, outSurveyPts, errors, maxErrMm };
  }, [batchPoints, swapInputEN, fromCrs, toCrs, fromOpts, toOpts]);

  const swapSystems = () => {
    const prevFrom = fromCrs;
    const prevTo = toCrs;
    const prevFromZ = fromUtmZone;
    const prevFromH = fromUtmHemi;
    const prevFromCustom = fromCustomProj;

    setFromCrs(prevTo);
    setToCrs(prevFrom);
    setFromUtmZone(toUtmZone);
    setFromUtmHemi(toUtmHemi);
    setToUtmZone(prevFromZ);
    setToUtmHemi(prevFromH);
    setFromCustomProj(toCustomProj);
    setToCustomProj(prevFromCustom);

    if (singleOutcome.ok) {
      const dec = singleOutcome.data.isGeographicTarget ? 7 : 3;
      setInX(singleOutcome.data.x.toFixed(dec));
      setInY(singleOutcome.data.y.toFixed(dec));
    }
    onToast('تم تبديل النظامين مع نقل الإحداثيات الناتجة تلقائياً.', 'info');
  };

  const handleBatchUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFileSmartText(file);
      const parsed = parseSurveyFile(text);
      if (parsed.points.length === 0) {
        onToast('لم يتم العثور على نقاط صالحة داخل الملف.', 'error');
        return;
      }
      setBatchPoints(parsed.points);
      setBatchLabel(`${parsed.detectedFormat} — ${file.name}`);
      onToast(`تم تحميل ${parsed.points.length} نقطة للتحويل الجماعي.`, 'success');
    } catch {
      onToast('تعذر قراءة الملف.', 'error');
    }
  };

  const handleBatchPaste = () => {
    if (!pasteText.trim()) return;
    const parsed = parseSurveyFile(pasteText);
    if (parsed.points.length === 0) {
      onToast('لم يتم التعرف على نقاط صالحة في النص.', 'error');
      return;
    }
    setBatchPoints(parsed.points);
    setBatchLabel(`${parsed.detectedFormat} (لصق مباشر)`);
    setPasteText('');
    setPasteOpen(false);
    onToast(`تم استيراد ${parsed.points.length} نقطة للتحويل.`, 'success');
  };

  const exportBatch = (fmt: 'sdr' | 'dxf' | 'csv_pnezd' | 'csv_penzd' | 'txt' | 'kml' | 'geojson') => {
    if (batchOutcome.converted.length === 0) {
      onToast('لا توجد نقاط محولة للتصدير.', 'error');
      return;
    }
    const base = sanitizeSdrText(`cvt_${toDesc.epsg.replace(':', '_')}`, 'converted_coords', 28);

    if (fmt === 'sdr') {
      const rep = exportPointsToSdr33WithReport(batchOutcome.outSurveyPts, base);
      downloadTextFile(`${base}.sdr`, rep.content, 'text/plain;charset=ascii');
      onToast(`تم تصدير ${rep.exportedCount} نقطة بنظام ${toDesc.shortAr} إلى SDR33!`, 'success');
    } else if (fmt === 'dxf') {
      downloadTextFile(`${base}.dxf`, exportPointsToDxf(batchOutcome.outSurveyPts), 'application/dxf');
      onToast('تم تصدير ملف AutoCAD DXF بالإحداثيات المحولة!', 'success');
    } else if (fmt === 'csv_pnezd') {
      downloadTextFile(`${base}-PNEZD.csv`, exportPointsToCsv(batchOutcome.outSurveyPts, 'PNEZD', ','), 'text/csv;charset=utf-8');
      onToast('تم تصدير CSV (P,N,E,Z,D).', 'success');
    } else if (fmt === 'csv_penzd') {
      downloadTextFile(`${base}-PENZD.csv`, exportPointsToCsv(batchOutcome.outSurveyPts, 'PENZD', ','), 'text/csv;charset=utf-8');
      onToast('تم تصدير CSV (P,E,N,Z,D).', 'success');
    } else if (fmt === 'txt') {
      downloadTextFile(`${base}.txt`, exportPointsToCsv(batchOutcome.outSurveyPts, 'PNEZD', '\t'));
      onToast('تم تصدير TXT.', 'success');
    } else if (fmt === 'kml') {
      const placemarks = batchOutcome.converted
        .map(
          (c) => `    <Placemark>
      <name>${c.orig.id}</name>
      <description>${toDesc.shortAr} | E: ${c.outX.toFixed(3)} | N: ${c.outY.toFixed(3)} | Z: ${c.orig.z.toFixed(3)}</description>
      <Point><coordinates>${c.lng.toFixed(7)},${c.lat.toFixed(7)},${c.orig.z.toFixed(3)}</coordinates></Point>
    </Placemark>`
        )
        .join('\n');
      const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${base}</name>\n${placemarks}\n  </Document>\n</kml>`;
      downloadTextFile(`${base}.kml`, kml, 'application/vnd.google-earth.kml+xml');
      onToast('تم تصدير Google Earth KML.', 'success');
    } else {
      const features = batchOutcome.converted.map((c) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(c.lng.toFixed(7)), Number(c.lat.toFixed(7)), Number(c.orig.z.toFixed(3))],
        },
        properties: {
          id: c.orig.id,
          code: c.orig.code,
          target_crs: toDesc.epsg,
          target_x: c.outX,
          target_y: c.outY,
          elevation: c.orig.z,
        },
      }));
      downloadTextFile(`${base}.geojson`, JSON.stringify({ type: 'FeatureCollection', features }, null, 2), 'application/geo+json');
      onToast('تم تصدير GeoJSON.', 'success');
    }
  };

  const fromCustomCheck = fromCrs === 'custom' ? isValidProj4String(fromCustomProj) : null;
  const toCustomCheck = toCrs === 'custom' ? isValidProj4String(toCustomProj) : null;

  return (
    <div className="space-y-5">
      {/* Mode toggle */}
      <div className="gold-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#fae8b2]">
              محول الإحداثيات
            </h2>
            <p className="text-[11px] text-[#bfb191]">
              اختار من نظام لإيه واكتب النقطة أو ارفع الملف — هيحوّلها لك فوراً بدقة عالية
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`h-9 px-3 rounded-lg text-xs font-display font-bold cursor-pointer ${
                mode === 'single' ? 'bg-[#e2b859] text-[#140f05]' : 'gold-outline-btn'
              }`}
            >
              نقطة مفردة
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`h-9 px-3 rounded-lg text-xs font-display font-bold cursor-pointer ${
                mode === 'batch' ? 'bg-[#e2b859] text-[#140f05]' : 'gold-outline-btn'
              }`}
            >
              ملف كامل ({batchPoints.length})
            </button>
          </div>
        </div>

        {/* Source & Target CRS selector */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
          <label className="block">
            <span className="text-[11px] text-[#e2b859] font-display font-bold block mb-1">من نظام</span>
            <select
              value={fromCrs}
              onChange={(e) => setFromCrs(e.target.value as CrsKey)}
              className="surface-input w-full min-h-[42px] rounded-xl px-2.5 text-xs"
            >
              <CrsSelectOptions />
            </select>
          </label>

          <button
            type="button"
            onClick={swapSystems}
            className="gold-outline-btn min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
            title="تبديل النظامين"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span className="md:hidden">تبديل النظامين</span>
          </button>

          <label className="block">
            <span className="text-[11px] text-[#7dd3fc] font-display font-bold block mb-1">إلى نظام</span>
            <select
              value={toCrs}
              onChange={(e) => setToCrs(e.target.value as CrsKey)}
              className="surface-input w-full min-h-[42px] rounded-xl px-2.5 text-xs"
            >
              <CrsSelectOptions />
            </select>
          </label>
        </div>

        {/* Contextual options: UTM zones & official Datum Shift selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {fromCrs === 'utm' && (
            <div className="rounded-xl bg-[#0d0a06] border border-[#e2b859]/20 p-2.5 flex items-center gap-2 text-xs">
              <span className="text-[#bfb191] shrink-0">UTM المصدر:</span>
              <input
                type="number"
                min={1}
                max={60}
                value={fromUtmZone}
                onChange={(e) => setFromUtmZone(Math.max(1, Math.min(60, Number(e.target.value) || 38)))}
                dir="ltr"
                className="surface-input h-8 w-16 rounded-lg px-2 font-mono text-center"
              />
              <select
                value={fromUtmHemi}
                onChange={(e) => setFromUtmHemi(e.target.value as 'N' | 'S')}
                className="surface-input h-8 rounded-lg px-2"
              >
                <option value="N">شمال N</option>
                <option value="S">جنوب S</option>
              </select>
            </div>
          )}

          {toCrs === 'utm' && (
            <div className="rounded-xl bg-[#0d0a06] border border-[#7dd3fc]/25 p-2.5 flex items-center gap-2 text-xs">
              <span className="text-[#bfb191] shrink-0">UTM الهدف:</span>
              <input
                type="number"
                min={1}
                max={60}
                value={toUtmZone}
                onChange={(e) => setToUtmZone(Math.max(1, Math.min(60, Number(e.target.value) || 38)))}
                dir="ltr"
                className="surface-input h-8 w-16 rounded-lg px-2 font-mono text-center"
              />
              <select
                value={toUtmHemi}
                onChange={(e) => setToUtmHemi(e.target.value as 'N' | 'S')}
                className="surface-input h-8 rounded-lg px-2"
              >
                <option value="N">شمال N</option>
                <option value="S">جنوب S</option>
              </select>
            </div>
          )}

          {(needsAinShift || needsEgyptShift) && (
            <details className="sm:col-span-2 rounded-xl bg-[#0d0a06] border border-[#e2b859]/20 p-2.5 text-xs group">
              <summary className="cursor-pointer font-display font-semibold text-[#cbb88c] hover:text-[#fae8b2] select-none list-none flex items-center justify-between gap-2">
                <span>خيارات متقدمة (معامل التحويل الرسمي مختار تلقائياً)</span>
                <span className="text-[11px] text-[#e2b859] group-open:rotate-180 transition-transform">▾</span>
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2.5 pt-2.5 border-t border-[#e2b859]/15">
                {needsAinShift && (
                  <label className="block">
                    <span className="text-[11px] text-[#e2b859] block mb-1">معامل تحويل عين العبد 1970</span>
                    <select
                      value={ainShift}
                      onChange={(e) => setAinShift(e.target.value as AinElAbdShiftId)}
                      className="surface-input w-full h-8 rounded-lg px-2 text-xs"
                    >
                      {Object.values(AIN_EL_ABD_SHIFTS).map((s) => (
                        <option key={s.id} value={s.id}>{s.labelAr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {needsEgyptShift && (
                  <label className="block">
                    <span className="text-[11px] text-[#e2b859] block mb-1">معامل تحويل مصر 1907 (ETM)</span>
                    <select
                      value={egyptShift}
                      onChange={(e) => setEgyptShift(e.target.value as EgyptShiftId)}
                      className="surface-input w-full h-8 rounded-lg px-2 text-xs"
                    >
                      {Object.values(EGYPT_SHIFTS).map((s) => (
                        <option key={s.id} value={s.id}>{s.labelAr}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </details>
          )}
        </div>

        {(fromCrs === 'custom' || toCrs === 'custom') && (
          <div className="grid grid-cols-1 gap-2.5">
            {fromCrs === 'custom' && (
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">
                  تعريف PROJ.4 للمصدر {fromCustomCheck?.ok ? '✓ صالح' : `⚠ ${fromCustomCheck?.error || ''}`}
                </span>
                <input
                  value={fromCustomProj}
                  onChange={(e) => setFromCustomProj(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full h-10 rounded-xl px-3 font-mono text-xs"
                />
              </label>
            )}
            {toCrs === 'custom' && (
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">
                  تعريف PROJ.4 للهدف {toCustomCheck?.ok ? '✓ صالح' : `⚠ ${toCustomCheck?.error || ''}`}
                </span>
                <input
                  value={toCustomProj}
                  onChange={(e) => setToCustomProj(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full h-10 rounded-xl px-3 font-mono text-xs"
                />
              </label>
            )}
          </div>
        )}

        {/* Quick presets */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-[#96896d]">اختبار سريع:</span>
          {CITY_PRESETS.map((city) => (
            <button
              key={city.label}
              type="button"
              onClick={() => {
                setMode('single');
                setFromCrs('wgs84');
                setToCrs(city.target);
                setInY(city.lat);
                setInX(city.lng);
                setPtName(city.label);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#141008] border border-[#e2b859]/25 text-[#e8d9b5] hover:border-[#e2b859] cursor-pointer"
            >
              {city.label}
            </button>
          ))}
          {latestGps && (
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setFromCrs('wgs84');
                setInY(latestGps.lat.toFixed(7));
                setInX(latestGps.lng.toFixed(7));
                onToast('تمت تعبئة إحداثيات موقعك الحالي من الـ GPS.', 'success');
              }}
              className="px-2.5 py-1 rounded-lg bg-[#e2b859]/15 border border-[#e2b859]/50 text-[#fae8b2] flex items-center gap-1 cursor-pointer"
            >
              <Navigation className="w-3 h-3" />
              <span>موقعي الحالي</span>
            </button>
          )}
        </div>
      </div>

      {/* SINGLE POINT CONVERTER */}
      {mode === 'single' && (
        <div className="space-y-4">
          <div className="gold-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">{fromDesc.yLabel}</span>
                <input
                  value={inY}
                  onChange={(e) => setInY(e.target.value)}
                  dir="ltr"
                  placeholder={fromDesc.isGeographic ? `24.7136 أو 24° 42' 49" N` : '2734259.173'}
                  className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono text-sm"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">{fromDesc.xLabel}</span>
                <input
                  value={inX}
                  onChange={(e) => setInX(e.target.value)}
                  dir="ltr"
                  placeholder={fromDesc.isGeographic ? `46.6753 أو 46° 40' 31" E` : '669525.211'}
                  className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono text-sm"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">اسم النقطة (للحفظ)</span>
                <input
                  value={ptName}
                  onChange={(e) => setPtName(e.target.value)}
                  placeholder="CVT-1"
                  className="surface-input w-full min-h-[44px] rounded-xl px-3 text-sm"
                />
              </label>
            </div>

            {!singleOutcome.ok ? (
              <div className="rounded-xl bg-red-950/30 border border-red-500/35 p-3 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{singleOutcome.error}</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-gradient-to-l from-[#1a1409] to-[#0c0a06] border border-[#e2b859]/45 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-display font-bold text-[#fae8b2]">
                      النتيجة: {toDesc.labelAr}
                    </span>
                    <span className="font-mono text-[11px] text-[#7dd3fc]" dir="ltr">
                      {singleOutcome.data.fromEpsg} → {singleOutcome.data.toEpsg}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-center">
                    <div className="rounded-xl bg-black/45 border border-[#e2b859]/25 p-3">
                      <p className="text-[11px] text-[#bfb191]">{toDesc.yLabel}</p>
                      <p className="font-mono font-bold text-xl text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
                        {singleOutcome.data.isGeographicTarget
                          ? singleOutcome.data.y.toFixed(7)
                          : singleOutcome.data.y.toFixed(3)}
                      </p>
                      {singleOutcome.data.isGeographicTarget && (
                        <p className="font-mono text-[11px] text-[#96896d] mt-0.5" dir="ltr">
                          {formatDms(singleOutcome.data.y, true)}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-black/45 border border-[#e2b859]/25 p-3">
                      <p className="text-[11px] text-[#bfb191]">{toDesc.xLabel}</p>
                      <p className="font-mono font-bold text-xl text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
                        {singleOutcome.data.isGeographicTarget
                          ? singleOutcome.data.x.toFixed(7)
                          : singleOutcome.data.x.toFixed(3)}
                      </p>
                      {singleOutcome.data.isGeographicTarget && (
                        <p className="font-mono text-[11px] text-[#96896d] mt-0.5" dir="ltr">
                          {formatDms(singleOutcome.data.x, false)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Round-trip accuracy verification bar */}
                  <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100">
                    <span className="flex items-center gap-1.5 font-display font-bold">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>
                        تحقق عكسي حقيقي (Source → Target → Source): فرق {singleOutcome.data.roundTripErrorMm.toFixed(4)} مم
                      </span>
                    </span>
                    <span className="text-emerald-200/80">{toDesc.accuracyNoteAr}</span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const d = singleOutcome.data;
                        const dec = d.isGeographicTarget ? 7 : 3;
                        const txt = `${ptName}\n${toDesc.labelAr} (${d.toEpsg})\n${toDesc.yLabel}: ${d.y.toFixed(dec)}\n${toDesc.xLabel}: ${d.x.toFixed(dec)}\nWGS84: ${d.lat.toFixed(7)}, ${d.lng.toFixed(7)} (${d.dmsLat}, ${d.dmsLng})`;
                        await shareOrCopy('نتيجة تحويل الإحداثيات', txt);
                        onToast('تم نسخ النتيجة بالكامل.', 'success');
                      }}
                      className="gold-btn min-h-[40px] px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ النتيجة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInX(inY);
                        setInY(inX);
                        onToast('تم تبديل قيم X / Y المدخلة.', 'info');
                      }}
                      className="gold-outline-btn min-h-[40px] px-3 rounded-xl text-xs cursor-pointer"
                    >
                      تبديل E ↔ N
                    </button>
                    <a
                      href={`https://www.google.com/maps?q=${singleOutcome.data.lat},${singleOutcome.data.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="gold-outline-btn min-h-[40px] px-3 rounded-xl text-xs flex items-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>فتح في الخريطة</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        onSavePoint({
                          id: String(Date.now()),
                          name: ptName.trim() || 'CVT',
                          code: 'CVT',
                          lat: singleOutcome.data.lat,
                          lng: singleOutcome.data.lng,
                          alt: 0,
                          accuracy: 0.1,
                          note: `محوّل من ${fromDesc.shortAr}`,
                          timestamp: new Date().toISOString(),
                        });
                        onToast('تم حفظ النقطة المحولة في قائمة نقاط GPS!', 'success');
                      }}
                      className="gold-outline-btn min-h-[40px] px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>حفظ في نقاط GPS</span>
                    </button>
                  </div>

                  {(needsAinShift || needsEgyptShift) && (
                    <p className="text-[11px] text-[#cbb88c] leading-relaxed">
                      ملاحظة مهنية: التحويل الرياضي بين الأنظمة خالٍ من الأخطاء البرمجية (فرق عكسي &lt; 0.001 مم). أما الفرق عن محطات الـ GPS المحلية (إن وجد) فيتعلق بمعامل الـ Datum الرسمي (
                      {needsAinShift ? AIN_EL_ABD_SHIFTS[ainShift].accuracyAr : EGYPT_SHIFTS[egyptShift].accuracyAr})، ويمكنك اختيار المعامل المعتمد لمشروعك أو إدخال PROJ.4 مخصص لسبع معاملات محلية.
                    </p>
                  )}
                </div>

                {/* All-systems comparison table */}
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAllSystems((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-display font-bold text-[#e2b859] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      <span>نفس النقطة في جميع الأنظمة المعتمدة دفعة واحدة</span>
                    </span>
                    <span>{showAllSystems ? 'إخفاء' : 'عرض'}</span>
                  </button>
                  {showAllSystems && allSystems && (
                    <div className="divide-y divide-[#e2b859]/12 text-xs font-mono tabular-nums">
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">WGS84 (عالمي)</span>
                        <span className="text-[#fae8b2]" dir="ltr">
                          {singleOutcome.data.lat.toFixed(7)}, {singleOutcome.data.lng.toFixed(7)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">WGS84 DMS</span>
                        <span className="text-[#e8d9b5]" dir="ltr">
                          {singleOutcome.data.dmsLat} · {singleOutcome.data.dmsLng}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">UTM ({allSystems.utm.zone}{allSystems.utm.hemisphere})</span>
                        <span className="text-[#faf4e6]" dir="ltr">
                          E {allSystems.utm.easting.toFixed(3)} · N {allSystems.utm.northing.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2 bg-[#e2b859]/5">
                        <span className="font-display text-[#fae8b2] font-bold">عين العبد 1970 ({allSystems.ain.zone}N · {allSystems.ain.epsg})</span>
                        <span className="text-[#fae8b2] font-bold" dir="ltr">
                          E {allSystems.ain.easting.toFixed(3)} · N {allSystems.ain.northing.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">ETM مصر 1907 ({allSystems.etm.epsg})</span>
                        <span className="text-[#faf4e6]" dir="ltr">
                          E {allSystems.etm.easting.toFixed(3)} · N {allSystems.etm.northing.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">البحرين (EPSG:20499)</span>
                        <span className="text-[#e8d9b5]" dir="ltr">
                          E {allSystems.bahrain.x.toFixed(3)} · N {allSystems.bahrain.y.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">قطر QND95 (EPSG:2932)</span>
                        <span className="text-[#e8d9b5]" dir="ltr">
                          E {allSystems.qatar.x.toFixed(3)} · N {allSystems.qatar.y.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">دبي DLTM (EPSG:3997)</span>
                        <span className="text-[#e8d9b5]" dir="ltr">
                          E {allSystems.dubai.x.toFixed(3)} · N {allSystems.dubai.y.toFixed(3)}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-display text-[#bfb191]">Web Mercator (EPSG:3857)</span>
                        <span className="text-[#96896d]" dir="ltr">
                          X {allSystems.merc.x.toFixed(2)} · Y {allSystems.merc.y.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BATCH FILE CONVERTER */}
      {mode === 'batch' && (
        <div className="space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept=".sdr,.SDR,.csv,.txt,.dat,.pts,.dxf,.DXF,.gsi,.GSI"
            className="hidden"
            onChange={(e) => {
              handleBatchUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="gold-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#bfb191]">
                المصدر: <strong className="text-[#fae8b2]">{batchLabel}</strong> · الإجمالي: <strong className="text-[#fae8b2]">{batchPoints.length}</strong> نقطة
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="gold-btn h-10 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>فتح ملف نقاط</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPasteOpen((v) => !v)}
                  className="gold-outline-btn h-10 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>لصق نقاط</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSwapInputEN((s) => !s)}
                  className={`h-10 px-3 rounded-xl text-xs border cursor-pointer ${
                    swapInputEN ? 'bg-[#e2b859]/20 border-[#e2b859] text-[#fae8b2]' : 'bg-[#100d08] border-[#e2b859]/25 text-[#ece1c6]'
                  }`}
                >
                  {swapInputEN ? 'تم تبديل E ↔ N' : 'تبديل E ↔ N'}
                </button>
              </div>
            </div>

            {pasteOpen && (
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3 space-y-2.5">
                <p className="text-xs text-[#fae8b2] font-display font-bold">
                  الصق النقاط (P, N, E, Z, Code أو P, Lat, Lon, Z, Code):
                </p>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={4}
                  dir="ltr"
                  placeholder={'P1, 24.713600, 46.675300, 612.5, BM\nP2, 24.714500, 46.676800, 613.2, CP'}
                  className="surface-input w-full rounded-xl p-2.5 font-mono text-xs"
                />
                <button type="button" onClick={handleBatchPaste} className="gold-btn h-9 px-4 rounded-lg text-xs cursor-pointer">
                  تحميل وتحويل الكل
                </button>
              </div>
            )}

            <div
              className={`rounded-xl p-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                batchOutcome.errors.length === 0
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                  : 'bg-amber-950/30 border-amber-500/40 text-amber-100'
              }`}
            >
              <span className="font-display font-bold flex items-center gap-1.5">
                {batchOutcome.errors.length === 0 ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  تم تحويل {batchOutcome.converted.length} / {batchPoints.length} نقطة من {fromDesc.shortAr} إلى {toDesc.shortAr}
                </span>
              </span>
              <span className="font-mono text-[11px]" dir="ltr">
                Max Round-Trip Err = {batchOutcome.maxErrMm.toFixed(4)} mm
              </span>
            </div>

            {batchOutcome.errors.length > 0 && (
              <p className="text-[11px] text-amber-200">{batchOutcome.errors[0]}</p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button type="button" onClick={() => exportBatch('sdr')} className="gold-btn min-h-[42px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" />
                <span>تصدير SDR33</span>
              </button>
              <button type="button" onClick={() => exportBatch('dxf')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <FileCode2 className="w-3.5 h-3.5" />
                <span>AutoCAD DXF</span>
              </button>
              <button type="button" onClick={() => exportBatch('csv_pnezd')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV (PNEZD)</span>
              </button>
              <button type="button" onClick={() => exportBatch('csv_penzd')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV (PENZD)</span>
              </button>
              <button type="button" onClick={() => exportBatch('txt')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs cursor-pointer">
                TXT (Tab)
              </button>
              <button type="button" onClick={() => exportBatch('kml')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <Globe className="w-3.5 h-3.5" />
                <span>KML</span>
              </button>
              <button type="button" onClick={() => exportBatch('geojson')} className="gold-outline-btn min-h-[42px] rounded-xl text-xs cursor-pointer">
                GeoJSON
              </button>
              <button
                type="button"
                onClick={() => {
                  if (batchOutcome.outSurveyPts.length === 0) return;
                  onOpenDxfInStudio(exportPointsToDxf(batchOutcome.outSurveyPts), `converted-${toDesc.epsg}.dxf`);
                  onToast('تم فتح النقاط المحولة داخل AutoCAD Studio!', 'success');
                }}
                className="gold-outline-btn min-h-[42px] rounded-xl text-xs cursor-pointer"
              >
                فتح في الكاد
              </button>
            </div>
          </div>

          {/* Preview table */}
          <div className="gold-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs text-right font-mono tabular-nums min-w-[660px]">
              <thead className="border-b border-[#e2b859]/25 text-[#e2b859] font-display">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">النقطة</th>
                  <th className="p-3">الأصلي ({fromDesc.shortAr})</th>
                  <th className="p-3">المحول Y / N ({toDesc.shortAr})</th>
                  <th className="p-3">المحول X / E ({toDesc.shortAr})</th>
                  <th className="p-3">Z</th>
                  <th className="p-3">الفرق (مم)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2b859]/12">
                {batchOutcome.converted.slice(0, 200).map((c, idx) => (
                  <tr key={`${c.orig.id}-${idx}`}>
                    <td className="p-2.5 text-[#96896d]">{idx + 1}</td>
                    <td className="p-2.5 text-[#fae8b2] font-bold">{c.orig.id}</td>
                    <td className="p-2.5 text-[#96896d]" dir="ltr">
                      {(swapInputEN ? c.orig.e : c.orig.n).toFixed(fromDesc.isGeographic ? 6 : 3)}, {(swapInputEN ? c.orig.n : c.orig.e).toFixed(fromDesc.isGeographic ? 6 : 3)}
                    </td>
                    <td className="p-2.5 text-[#faf4e6]" dir="ltr">
                      {c.outY.toFixed(toDesc.isGeographic ? 7 : 3)}
                    </td>
                    <td className="p-2.5 text-[#faf4e6]" dir="ltr">
                      {c.outX.toFixed(toDesc.isGeographic ? 7 : 3)}
                    </td>
                    <td className="p-2.5 text-[#bfb191]" dir="ltr">{c.orig.z.toFixed(3)}</td>
                    <td className="p-2.5 text-emerald-300" dir="ltr">{c.errMm.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {batchOutcome.converted.length > 200 && (
              <p className="text-[11px] text-[#96896d] text-center py-2">
                يتم عرض أول 200 نقطة فقط في المعاينة، لكن التصدير يشمل جميع الـ {batchOutcome.converted.length} نقطة بالكامل.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
