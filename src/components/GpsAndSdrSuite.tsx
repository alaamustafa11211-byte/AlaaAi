import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Navigation,
  Copy,
  Download,
  Trash2,
  Save,
  Upload,
  StopCircle,
  Crosshair,
  FileSpreadsheet,
  Globe,
  FileCode2,
  ArrowLeftRight,
  Eye,
  EyeOff,
  SlidersHorizontal,
} from 'lucide-react';
import { GpsPoint } from '../types';
import {
  DEFAULT_SDR_EXPORT_OPTIONS,
  exportPointsToCsv,
  exportPointsToDxf,
  exportPointsToGeoJson,
  exportPointsToKml,
  exportPointsToSdr33,
  haversineDistanceAndBearing,
  parseSurveyFile,
  SAMPLE_SDR33,
  sanitizeSdrText,
  SdrAlign,
  SdrExportOptions,
  SdrRecordType,
  SdrVersion,
  SurveyPoint,
  utmToWgs84,
  wgs84ToUtm,
} from '../utils/sdrConverter';
import { downloadTextFile, formatNumber, shareOrCopy } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

interface FixSample {
  lat: number;
  lng: number;
  alt: number | null;
  acc: number;
}

export function GpsAndSdrSuiteScreen({
  points,
  onAddPoint,
  onDeletePoint,
  onOpenDxfInStudio,
  onBack,
  onToast,
}: {
  points: GpsPoint[];
  onAddPoint: (p: GpsPoint) => void;
  onDeletePoint: (id: string) => void;
  onOpenDxfInStudio: (dxfText: string, name: string) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [tab, setTab] = useState<'gps' | 'sdr'>('gps');

  // High-accuracy GPS state
  const [watching, setWatching] = useState(false);
  const [samples, setSamples] = useState<FixSample[]>([]);
  const [latest, setLatest] = useState<FixSample | null>(null);
  const [err, setErr] = useState('');
  const [ptName, setPtName] = useState(`CP-${points.length + 1}`);
  const [ptCode, setPtCode] = useState('BM');
  const [ptNote, setPtNote] = useState('');
  const [distA, setDistA] = useState('');
  const [distB, setDistB] = useState('');
  const watchIdRef = useRef<number | null>(null);

  // SDR Converter state
  const [sdrPoints, setSdrPoints] = useState<SurveyPoint[]>(() => parseSurveyFile(SAMPLE_SDR33).points);
  const [sdrFormat, setSdrFormat] = useState('Sokkia SDR33 / SDR20 (نموذج تجريبي)');
  const [utmZone, setUtmZone] = useState(36);
  const [utmHemi, setUtmHemi] = useState<'N' | 'S'>('N');
  const [swapEN, setSwapEN] = useState(false);
  const [sdrJobName, setSdrJobName] = useState('ALAA_SITE');
  const [sdrOptions, setSdrOptions] = useState<Required<SdrExportOptions>>({ ...DEFAULT_SDR_EXPORT_OPTIONS });
  const [showSdrPreview, setShowSdrPreview] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const stopWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
  };

  useEffect(() => () => stopWatch(), []);

  const startHighAccuracy = () => {
    setErr('');
    if (!navigator.geolocation) {
      setErr('المتصفح لا يدعم خدمة تحديد الموقع GPS.');
      return;
    }
    setSamples([]);
    setWatching(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const s: FixSample = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          alt: pos.coords.altitude,
          acc: Math.max(0.5, pos.coords.accuracy || 10),
        };
        setLatest(s);
        setSamples((prev) => [...prev.slice(-24), s]);
      },
      (geoErr) => {
        setErr(`تنبيه GPS: ${geoErr.message}. تأكد من تفعيل الموقع عالي الدقة في الهاتف.`);
        stopWatch();
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Inverse-variance weighted average (1 / accuracy²) for ultra-accurate coordinate estimation
  const averaged = useMemo(() => {
    if (samples.length === 0) return latest;
    let wSum = 0;
    let latSum = 0;
    let lngSum = 0;
    let altSum = 0;
    let altW = 0;
    let bestAcc = Infinity;
    for (const s of samples) {
      const w = 1 / (s.acc * s.acc);
      wSum += w;
      latSum += s.lat * w;
      lngSum += s.lng * w;
      if (s.alt !== null) {
        altSum += s.alt * w;
        altW += w;
      }
      if (s.acc < bestAcc) bestAcc = s.acc;
    }
    const estAcc = Math.max(0.1, 1 / Math.sqrt(wSum));
    return {
      lat: latSum / wSum,
      lng: lngSum / wSum,
      alt: altW > 0 ? altSum / altW : null,
      acc: Math.min(bestAcc, estAcc),
    };
  }, [samples, latest]);

  const utm = useMemo(() => {
    if (!averaged) return null;
    return wgs84ToUtm(averaged.lat, averaged.lng);
  }, [averaged]);

  const gpsAsSurveyPoints: SurveyPoint[] = useMemo(() => {
    return points.map((p) => {
      const u = wgs84ToUtm(p.lat, p.lng);
      return {
        id: p.name,
        n: u.northing,
        e: u.easting,
        z: p.alt ?? 0,
        code: p.code,
      };
    });
  }, [points]);

  const pairMeasurement = useMemo(() => {
    const a = points.find((p) => p.id === distA);
    const b = points.find((p) => p.id === distB);
    if (!a || !b) return null;
    return haversineDistanceAndBearing(a.lat, a.lng, b.lat, b.lng);
  }, [points, distA, distB]);

  const savePoint = () => {
    if (!averaged) {
      onToast('ابدأ التقاط الموقع عالي الدقة أولاً.', 'error');
      return;
    }
    onAddPoint({
      id: String(Date.now()),
      name: ptName.trim() || `CP-${points.length + 1}`,
      code: ptCode.trim() || 'BM',
      lat: averaged.lat,
      lng: averaged.lng,
      alt: averaged.alt,
      accuracy: averaged.acc,
      note: ptNote.trim(),
      timestamp: new Date().toISOString(),
    });
    setPtName(`CP-${points.length + 2}`);
    setPtNote('');
    onToast(`تم تسجيل النقطة بدقة ±${averaged.acc.toFixed(1)} م (متوسط ${samples.length || 1} قراءة).`, 'success');
  };

  const normalizedSdrPoints = useMemo(
    () =>
      sdrPoints.map((p) =>
        swapEN ? { ...p, n: p.e, e: p.n } : p
      ),
    [sdrPoints, swapEN]
  );

  const handleSurveyUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = parseSurveyFile(text);
    if (res.points.length === 0) {
      onToast('لم يتم العثور على نقاط صالحة داخل الملف.', 'error');
      return;
    }
    setSdrPoints(res.points);
    setSdrFormat(`${res.detectedFormat} — ${file.name}`);
    onToast(`تم استيراد ${res.points.length} نقطة من ${file.name}`, 'success');
  };

  const safeJobName = useMemo(() => sanitizeSdrText(sdrJobName, 'ALAA_SITE', 16).toUpperCase(), [sdrJobName]);

  const rawSdrPreview = useMemo(
    () => exportPointsToSdr33(normalizedSdrPoints, safeJobName, sdrOptions),
    [normalizedSdrPoints, safeJobName, sdrOptions]
  );

  const exportSdr = (
    fmt: 'sdr' | 'csv_pnezd' | 'csv_penzd' | 'txt' | 'dxf' | 'kml' | 'geojson',
    srcPts = normalizedSdrPoints,
    baseName = safeJobName
  ) => {
    if (srcPts.length === 0) {
      onToast('لا توجد نقاط للتصدير.', 'error');
      return;
    }
    const cleanFileBase = sanitizeSdrText(baseName, 'survey-export', 32).replace(/\s+/g, '_');
    if (fmt === 'sdr') {
      downloadTextFile(
        `${cleanFileBase}.sdr`,
        exportPointsToSdr33(srcPts, baseName, sdrOptions),
        'text/plain;charset=ascii'
      );
      onToast(`تم تصدير ملف ${sdrOptions.version} (${sdrOptions.recordType}) بنجاح بصيغة Lazy Converter!`, 'success');
    } else if (fmt === 'csv_pnezd') {
      downloadTextFile(`${cleanFileBase}-PNEZD.csv`, exportPointsToCsv(srcPts, 'PNEZD', ','), 'text/csv;charset=utf-8');
      onToast('تم تصدير CSV (P,N,E,Z,D).', 'success');
    } else if (fmt === 'csv_penzd') {
      downloadTextFile(`${cleanFileBase}-PENZD.csv`, exportPointsToCsv(srcPts, 'PENZD', ','), 'text/csv;charset=utf-8');
      onToast('تم تصدير CSV (P,E,N,Z,D).', 'success');
    } else if (fmt === 'txt') {
      downloadTextFile(`${cleanFileBase}.txt`, exportPointsToCsv(srcPts, 'PNEZD', '\t'));
      onToast('تم تصدير ملف نصي TXT مفصول بـ Tab.', 'success');
    } else if (fmt === 'dxf') {
      downloadTextFile(`${cleanFileBase}.dxf`, exportPointsToDxf(srcPts), 'application/dxf');
      onToast('تم تصدير ملف AutoCAD DXF بنجاح!', 'success');
    } else if (fmt === 'kml') {
      downloadTextFile(`${cleanFileBase}.kml`, exportPointsToKml(srcPts, utmZone, utmHemi), 'application/vnd.google-earth.kml+xml');
      onToast('تم تصدير ملف Google Earth KML بنجاح!', 'success');
    } else {
      downloadTextFile(`${cleanFileBase}.geojson`, exportPointsToGeoJson(srcPts, utmZone, utmHemi), 'application/geo+json');
      onToast('تم تصدير ملف GeoJSON بنجاح!', 'success');
    }
  };

  // Mini SVG plot of SDR points
  const renderMiniPlot = () => {
    if (normalizedSdrPoints.length === 0) return null;
    const minE = Math.min(...normalizedSdrPoints.map((p) => p.e));
    const maxE = Math.max(...normalizedSdrPoints.map((p) => p.e));
    const minN = Math.min(...normalizedSdrPoints.map((p) => p.n));
    const maxN = Math.max(...normalizedSdrPoints.map((p) => p.n));
    const spanE = Math.max(1, maxE - minE);
    const spanN = Math.max(1, maxN - minN);
    const scale = Math.min(300 / spanE, 140 / spanN);
    const mx = (e: number) => 50 + (e - minE) * scale + (300 - spanE * scale) / 2;
    const my = (n: number) => 160 - (n - minN) * scale - (140 - spanN * scale) / 2;

    return (
      <svg viewBox="0 0 400 185" className="w-full h-44 bg-[#07090e] rounded-xl border border-[#e2b859]/25">
        {normalizedSdrPoints.map((p) => (
          <g key={p.id}>
            <circle cx={mx(p.e)} cy={my(p.n)} r="3.5" fill="#e2b859" />
            <text x={mx(p.e) + 6} y={my(p.n) - 4} fill="#fae8b2" fontSize="9.5" fontFamily="IBM Plex Mono">
              {p.id}
            </text>
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="GPS الدقيق ومحول SDR"
        subtitle="رصد WGS84/UTM بالمتوسط المرجّح + تحويل Sokkia SDR33 لجميع الصيغ"
        onBack={onBack}
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('gps')}
          className={`min-h-[46px] rounded-xl text-sm font-display font-bold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'gps' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          <span>GPS عالي الدقة</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('sdr')}
          className={`min-h-[46px] rounded-xl text-sm font-display font-bold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'sdr' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>محول ملفات SDR</span>
        </button>
      </div>

      {tab === 'gps' && (
        <div className="space-y-5">
          <div className="gold-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {!watching ? (
                <button
                  type="button"
                  onClick={startHighAccuracy}
                  className="gold-btn min-h-[48px] px-5 rounded-xl flex items-center gap-2 text-sm cursor-pointer"
                >
                  <Navigation className="w-4 h-4" />
                  <span>بدء الرصد عالي الدقة</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopWatch}
                  className="min-h-[48px] px-5 rounded-xl border border-amber-400 bg-amber-950/40 text-amber-200 flex items-center gap-2 text-sm font-display font-bold cursor-pointer"
                >
                  <StopCircle className="w-4 h-4" />
                  <span>إيقاف وتثبيت ({samples.length} قراءة)</span>
                </button>
              )}

              {averaged && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const txt = `WGS84: ${averaged.lat.toFixed(7)}, ${averaged.lng.toFixed(7)}\nUTM: Zone ${utm?.zone}${utm?.hemisphere} E=${utm?.easting.toFixed(3)} N=${utm?.northing.toFixed(3)}`;
                      await shareOrCopy('إحداثيات GPS دقيقة', txt);
                      onToast('تم نسخ WGS84 و UTM.', 'success');
                    }}
                    className="gold-outline-btn min-h-[42px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ</span>
                  </button>
                  <a
                    href={`https://www.google.com/maps?q=${averaged.lat},${averaged.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gold-outline-btn min-h-[42px] px-3 rounded-lg text-xs flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>الخريطة</span>
                  </a>
                </div>
              )}
            </div>

            {err && <p className="text-xs text-red-300 bg-red-950/30 border border-red-500/30 rounded-xl p-3">{err}</p>}

            {/* Precision metrics WGS84 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">Latitude (WGS84)</p>
                <p className="font-mono font-bold text-sm sm:text-base text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
                  {averaged ? averaged.lat.toFixed(7) : '---'}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">Longitude (WGS84)</p>
                <p className="font-mono font-bold text-sm sm:text-base text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
                  {averaged ? averaged.lng.toFixed(7) : '---'}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">الارتفاع (م)</p>
                <p className="font-mono font-bold text-sm sm:text-base text-[#faf4e6] mt-1 tabular-nums" dir="ltr">
                  {averaged && averaged.alt !== null ? averaged.alt.toFixed(2) : '---'}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                <p className="text-[11px] text-[#bfb191]">الدقة المرجّحة (±م)</p>
                <p className="font-mono font-bold text-sm sm:text-base text-[#e2b859] mt-1 tabular-nums" dir="ltr">
                  {averaged ? `${averaged.acc.toFixed(2)} m` : '---'}
                </p>
              </div>
            </div>

            {/* UTM Easting/Northing readout */}
            {utm && (
              <div className="grid grid-cols-3 gap-3 text-center pt-1">
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">UTM Zone</p>
                  <p className="font-mono font-bold text-base text-[#f3d78a]" dir="ltr">
                    {utm.zone}{utm.hemisphere}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">Easting (X)</p>
                  <p className="font-mono font-bold text-base text-[#faf4e6] tabular-nums" dir="ltr">
                    {utm.easting.toFixed(3)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">Northing (Y)</p>
                  <p className="font-mono font-bold text-base text-[#faf4e6] tabular-nums" dir="ltr">
                    {utm.northing.toFixed(3)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#e2b859]/15">
              <input value={ptName} onChange={(e) => setPtName(e.target.value)} placeholder="اسم النقطة" className="surface-input min-h-[42px] rounded-xl px-3 text-sm" />
              <input value={ptCode} onChange={(e) => setPtCode(e.target.value)} placeholder="الكود (BM/CP)" className="surface-input min-h-[42px] rounded-xl px-3 text-sm" />
              <input value={ptNote} onChange={(e) => setPtNote(e.target.value)} placeholder="ملاحظة" className="surface-input min-h-[42px] rounded-xl px-3 text-sm" />
            </div>
            <button
              type="button"
              onClick={savePoint}
              disabled={!averaged}
              className="gold-btn w-full min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-40"
            >
              <Save className="w-4 h-4" />
              <span>حفظ النقطة المساحية الدقيقة</span>
            </button>
          </div>

          {/* Saved points + Export to ALL formats */}
          <div className="gold-card rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#f3d78a]">
              النقاط المسجلة ({points.length}) — تصدير بكل الصيغ للهاتف
            </h2>

            {points.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => exportSdr('sdr', gpsAsSurveyPoints, 'gps-points')} className="gold-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  تصدير SDR33 (.sdr)
                </button>
                <button type="button" onClick={() => exportSdr('dxf', gpsAsSurveyPoints, 'gps-points')} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  DXF (AutoCAD)
                </button>
                <button type="button" onClick={() => exportSdr('csv_pnezd', gpsAsSurveyPoints, 'gps-points')} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  CSV (PNEZD)
                </button>
                <button type="button" onClick={() => exportSdr('kml', gpsAsSurveyPoints, 'gps-points')} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  KML (Google Earth)
                </button>
                <button type="button" onClick={() => exportSdr('geojson', gpsAsSurveyPoints, 'gps-points')} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  GeoJSON
                </button>
              </div>
            )}

            {points.length >= 2 && (
              <div className="rounded-xl bg-[#0b0a07] border border-[#e2b859]/20 p-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#bfb191]">قياس بين نقطتين:</span>
                <select value={distA} onChange={(e) => setDistA(e.target.value)} className="surface-input rounded-lg px-2 py-1.5">
                  <option value="">نقطة 1</option>
                  {points.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select value={distB} onChange={(e) => setDistB(e.target.value)} className="surface-input rounded-lg px-2 py-1.5">
                  <option value="">نقطة 2</option>
                  {points.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {pairMeasurement && (
                  <span className="font-mono text-[#fae8b2]">
                    المسافة: {formatNumber(pairMeasurement.distanceM)} م · الانحراف: {pairMeasurement.bearingDeg.toFixed(2)}°
                  </span>
                )}
              </div>
            )}

            {points.length === 0 ? (
              <p className="text-sm text-[#96896d] py-5 text-center">لم يتم تسجيل نقاط GPS بعد.</p>
            ) : (
              <div className="divide-y divide-[#e2b859]/12">
                {points.map((p) => {
                  const u = wgs84ToUtm(p.lat, p.lng);
                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-[#faf4e6]">
                          {p.name} <span className="text-xs font-mono text-[#e2b859]">({p.code})</span>
                        </p>
                        <p className="font-mono text-[11px] text-[#bfb191] tabular-nums" dir="ltr">
                          {p.lat.toFixed(6)}, {p.lng.toFixed(6)} · E {u.easting.toFixed(2)} · N {u.northing.toFixed(2)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePoint(p.id)}
                        className="text-[#96896d] hover:text-red-400 p-2 cursor-pointer"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'sdr' && (
        <div className="space-y-5">
          <input
            ref={fileRef}
            type="file"
            accept=".sdr,.SDR,.csv,.txt,.dat,.pts"
            className="hidden"
            onChange={(e) => {
              handleSurveyUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="gold-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#fae8b2]">محول ملفات المساحة SDR بكل الصيغ</h2>
                <p className="text-xs text-[#bfb191] mt-0.5">المصدر الحالي: {sdrFormat} ({normalizedSdrPoints.length} نقطة)</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="gold-btn min-h-[44px] px-4 rounded-xl text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>فتح SDR / CSV / TXT</span>
                </button>
              </div>
            </div>

            {/* UTM Zone settings + Swap E/N */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e2b859]/15">
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">نطاق UTM Zone</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={utmZone}
                  onChange={(e) => setUtmZone(Math.max(1, Math.min(60, Number(e.target.value) || 36)))}
                  dir="ltr"
                  className="surface-input w-full min-h-[40px] rounded-lg px-3 font-mono text-sm"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">نصف الكرة</span>
                <select
                  value={utmHemi}
                  onChange={(e) => setUtmHemi(e.target.value as 'N' | 'S')}
                  className="surface-input w-full min-h-[40px] rounded-lg px-2 text-sm"
                >
                  <option value="N">شمال (N)</option>
                  <option value="S">جنوب (S)</option>
                </select>
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setSwapEN((s) => !s)}
                  className={`w-full min-h-[40px] rounded-lg text-xs border cursor-pointer ${
                    swapEN ? 'bg-[#e2b859]/20 border-[#e2b859] text-[#fae8b2]' : 'bg-[#100d08] border-[#e2b859]/25 text-[#ece1c6]'
                  }`}
                >
                  {swapEN ? 'تم تبديل E ↔ N' : 'تبديل E ↔ N'}
                </button>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    onOpenDxfInStudio(exportPointsToDxf(normalizedSdrPoints), 'sdr-survey-plan.dxf');
                    onToast('تم فتح النقاط مباشرة داخل AutoCAD Studio!', 'success');
                  }}
                  className="gold-outline-btn w-full min-h-[40px] rounded-lg text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>فتح في AutoCAD</span>
                </button>
              </div>
            </div>

            {renderMiniPlot()}

            {/* Lazy Converter / Sokkia SDR export settings */}
            <div className="rounded-2xl bg-[#0b0906] border border-[#e2b859]/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-display font-bold text-[#fae8b2] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#e2b859]" />
                  <span>إعدادات تصدير SDR (نظام Lazy Converter / Sokkia)</span>
                </p>
                <span className="font-mono text-[10px] text-[#7dd3fc] bg-[#141821] px-2 py-0.5 rounded" dir="ltr">
                  {sdrOptions.recordType} | ID | {swapEN ? 'E (swapped)' : 'N'} | {swapEN ? 'N (swapped)' : 'E'} | Z | CODE
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-[11px] text-[#bfb191] block mb-1">اسم Job (ASCII)</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={sdrJobName}
                    onChange={(e) => setSdrJobName(e.target.value)}
                    placeholder="ALAA_SITE"
                    dir="ltr"
                    className="surface-input w-full min-h-[38px] rounded-lg px-2.5 font-mono text-xs"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#bfb191] block mb-1">الإصدار</span>
                  <select
                    value={sdrOptions.version}
                    onChange={(e) => setSdrOptions((o) => ({ ...o, version: e.target.value as SdrVersion }))}
                    className="surface-input w-full min-h-[38px] rounded-lg px-2 text-xs"
                  >
                    <option value="SDR33">SDR33 (أجهزة حديثة)</option>
                    <option value="SDR20">SDR20 (قديم / 4 أرقام)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#bfb191] block mb-1">نوع السجل</span>
                  <select
                    value={sdrOptions.recordType}
                    onChange={(e) => setSdrOptions((o) => ({ ...o, recordType: e.target.value as SdrRecordType }))}
                    className="surface-input w-full min-h-[38px] rounded-lg px-2 text-xs"
                  >
                    <option value="08KI">08KI (توقيع / مدخل)</option>
                    <option value="08TP">08TP (رفع / مقاس)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#bfb191] block mb-1">الخانات العشرية</span>
                  <select
                    value={sdrOptions.decimals}
                    onChange={(e) => setSdrOptions((o) => ({ ...o, decimals: Number(e.target.value) as 3 | 4 }))}
                    className="surface-input w-full min-h-[38px] rounded-lg px-2 text-xs"
                  >
                    <option value={3}>3 خانات (0.000)</option>
                    <option value={4}>4 خانات (0.0000)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#bfb191] block mb-1">المحاذاة</span>
                  <select
                    value={sdrOptions.coordAlign}
                    onChange={(e) => setSdrOptions((o) => ({ ...o, coordAlign: e.target.value as SdrAlign }))}
                    className="surface-input w-full min-h-[38px] rounded-lg px-2 text-xs"
                  >
                    <option value="left">يسار (Left - قياسي)</option>
                    <option value="right">يمين (Right)</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#ece1c6]">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sdrOptions.includeScale}
                      onChange={(e) => setSdrOptions((o) => ({ ...o, includeScale: e.target.checked }))}
                      className="accent-[#e2b859]"
                    />
                    <span>تضمين Scale (06NM)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sdrOptions.includeInstrument}
                      onChange={(e) => setSdrOptions((o) => ({ ...o, includeInstrument: e.target.checked }))}
                      className="accent-[#e2b859]"
                    />
                    <span>تضمين الجهاز (01NM)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sdrOptions.autoIndexNumeric}
                      onChange={(e) => setSdrOptions((o) => ({ ...o, autoIndexNumeric: e.target.checked }))}
                      className="accent-[#e2b859]"
                    />
                    <span>ترقيم تلقائي (1,2,3...)</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSdrPreview((v) => !v)}
                    className="gold-outline-btn h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    {showSdrPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showSdrPreview ? 'إخفاء المعاينة' : 'معاينة نص SDR الخام'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await shareOrCopy(`${safeJobName}.sdr`, rawSdrPreview);
                      onToast('تم نسخ نص ملف SDR الخام للحافظة.', 'success');
                    }}
                    className="gold-outline-btn h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ SDR</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#96896d]">
                اسم الملف النهائي: <span className="font-mono text-[#fae8b2]" dir="ltr">{safeJobName}.sdr</span> · ترميز ASCII صافي · فواصل أسطر CRLF (متوافق مع Sokkia SET / CX / FX / IM و Sokkia Link).
              </p>

              {showSdrPreview && (
                <div className="rounded-xl bg-[#07090e] border border-[#e2b859]/25 p-3 overflow-x-auto" dir="ltr">
                  <pre className="font-mono text-[10.5px] leading-relaxed text-[#e2e8f0] whitespace-pre">
                    {rawSdrPreview}
                  </pre>
                </div>
              )}
            </div>

            {/* All export format buttons */}
            <div>
              <p className="text-xs font-display font-bold text-[#e2b859] mb-2">
                تحويل وحفظ الملف على الهاتف بالصيغة المطلوبة:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button type="button" onClick={() => exportSdr('sdr')} className="gold-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير {sdrOptions.version} (.sdr)</span>
                </button>
                <button type="button" onClick={() => exportSdr('dxf')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>AutoCAD DXF</span>
                </button>
                <button type="button" onClick={() => exportSdr('csv_pnezd')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV (PNEZD)</span>
                </button>
                <button type="button" onClick={() => exportSdr('csv_penzd')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV (PENZD)</span>
                </button>
                <button type="button" onClick={() => exportSdr('txt')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT (Tab)</span>
                </button>
                <button type="button" onClick={() => exportSdr('kml')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Google Earth KML</span>
                </button>
                <button type="button" onClick={() => exportSdr('geojson')} className="gold-outline-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                  <Globe className="w-3.5 h-3.5" />
                  <span>GeoJSON (GIS)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = parseSurveyFile(SAMPLE_SDR33).points;
                    setSdrPoints(p);
                    setSdrFormat('Sokkia SDR33 (نموذج تجريبي)');
                  }}
                  className="gold-outline-btn min-h-[44px] rounded-xl text-xs cursor-pointer"
                >
                  تحميل نموذج SDR
                </button>
              </div>
            </div>
          </div>

          {/* Preview table */}
          <div className="gold-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs text-right font-mono tabular-nums min-w-[540px]">
              <thead className="border-b border-[#e2b859]/25 text-[#e2b859] font-display">
                <tr>
                  <th className="p-3">النقطة</th>
                  <th className="p-3">Northing (N)</th>
                  <th className="p-3">Easting (E)</th>
                  <th className="p-3">المنسوب (Z)</th>
                  <th className="p-3">الكود</th>
                  <th className="p-3">WGS84 (Lat, Lng)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2b859]/12">
                {normalizedSdrPoints.map((p, idx) => {
                  const ll = utmToWgs84(p.e, p.n, utmZone, utmHemi);
                  return (
                    <tr key={`${p.id}-${idx}`}>
                      <td className="p-2.5 text-[#fae8b2] font-bold">{p.id}</td>
                      <td className="p-2.5" dir="ltr">{p.n.toFixed(3)}</td>
                      <td className="p-2.5" dir="ltr">{p.e.toFixed(3)}</td>
                      <td className="p-2.5" dir="ltr">{p.z.toFixed(3)}</td>
                      <td className="p-2.5 text-[#bfb191]">{p.code}</td>
                      <td className="p-2.5 text-[#96896d]" dir="ltr">
                        {Number.isFinite(ll.lat) ? `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
