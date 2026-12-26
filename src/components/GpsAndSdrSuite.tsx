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
  ShieldCheck,
  AlertTriangle,
  ClipboardPaste,
  Plus,
} from 'lucide-react';
import { GpsPoint } from '../types';
import {
  DEFAULT_SDR_EXPORT_OPTIONS,
  exportPointsToCsv,
  exportPointsToDxf,
  exportPointsToGeoJson,
  exportPointsToKml,
  exportPointsToSdr33WithReport,
  haversineDistanceAndBearing,
  parseSurveyFile,
  readFileSmartText,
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
import {
  detectEtmBelt,
  ETM_BELTS,
  EtmBeltId,
  etmToWgs84,
  wgs84ToEtm,
} from '../utils/egyptEtm';
import {
  AIN_EL_ABD_SHIFTS,
  AinElAbdShiftId,
  AinElAbdZoneId,
  ainElAbdToWgs84,
  detectAinElAbdZone,
  formatDms,
  wgs84ToAinElAbd,
} from '../utils/coordSystems';
import { UniversalCoordConverter } from './UniversalCoordConverter';
import { downloadTextFile, formatNumber, shareOrCopy } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

interface FixSample {
  lat: number;
  lng: number;
  alt: number | null;
  acc: number;
}

type CoordSystem = 'utm' | 'etm' | 'ain';

function exportPointsToKmlWithFn(
  points: SurveyPoint[],
  toLatLng: (e: number, n: number) => { lat: number; lng: number },
  label: string
): string {
  const placemarks = points
    .map((p) => {
      const { lat, lng } = toLatLng(p.e, p.n);
      return `    <Placemark>
      <name>${p.id}</name>
      <description>${label} | Code: ${p.code} | Z: ${p.z.toFixed(3)} m | E: ${p.e.toFixed(3)} | N: ${p.n.toFixed(3)}</description>
      <Point>
        <coordinates>${lng.toFixed(7)},${lat.toFixed(7)},${p.z.toFixed(3)}</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>العبقري العربي - علاء AI (${label})</name>
${placemarks}
  </Document>
</kml>`;
}

function exportPointsToGeoJsonWithFn(
  points: SurveyPoint[],
  toLatLng: (e: number, n: number) => { lat: number; lng: number },
  crsLabel: string
): string {
  const features = points.map((p) => {
    const { lat, lng } = toLatLng(p.e, p.n);
    return {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(lng.toFixed(7)), Number(lat.toFixed(7)), Number(p.z.toFixed(3))],
      },
      properties: {
        id: p.id,
        code: p.code,
        easting: p.e,
        northing: p.n,
        elevation: p.z,
        crs: crsLabel,
      },
    };
  });
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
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
  const [tab, setTab] = useState<'gps' | 'convert' | 'sdr'>('gps');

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
  const [gpsCoordSys, setGpsCoordSys] = useState<CoordSystem>('ain');
  const [etmBeltChoice, setEtmBeltChoice] = useState<'auto' | EtmBeltId>('auto');
  const [ainZoneChoice, setAinZoneChoice] = useState<'auto' | AinElAbdZoneId>('auto');
  const [ainShift, setAinShift] = useState<AinElAbdShiftId>('saudi_1111');
  const watchIdRef = useRef<number | null>(null);

  // SDR Converter state
  const [sdrPoints, setSdrPoints] = useState<SurveyPoint[]>(() => parseSurveyFile(SAMPLE_SDR33).points);
  const [sdrFormat, setSdrFormat] = useState('Sokkia SDR33 (نموذج تجريبي)');
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [sdrCoordSys, setSdrCoordSys] = useState<CoordSystem>('utm');
  const [sdrEtmBelt, setSdrEtmBelt] = useState<EtmBeltId>('red');
  const [sdrAinZone, setSdrAinZone] = useState<AinElAbdZoneId>(38);
  const [utmZone, setUtmZone] = useState(36);
  const [utmHemi, setUtmHemi] = useState<'N' | 'S'>('N');
  const [swapEN, setSwapEN] = useState(false);
  const [sdrJobName, setSdrJobName] = useState('ALAA_SITE');
  const [sdrOptions, setSdrOptions] = useState<Required<SdrExportOptions>>({ ...DEFAULT_SDR_EXPORT_OPTIONS });
  const [showSdrPreview, setShowSdrPreview] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualN, setManualN] = useState('');
  const [manualE, setManualE] = useState('');
  const [manualZ, setManualZ] = useState('0');
  const [manualCode, setManualCode] = useState('PT');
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

  const etm = useMemo(() => {
    if (!averaged) return null;
    const belt = etmBeltChoice === 'auto' ? detectEtmBelt(averaged.lng, averaged.lat) : etmBeltChoice;
    return wgs84ToEtm(averaged.lat, averaged.lng, belt, averaged.alt ?? 0);
  }, [averaged, etmBeltChoice]);

  const ain = useMemo(() => {
    if (!averaged) return null;
    const zone = ainZoneChoice === 'auto' ? detectAinElAbdZone(averaged.lng) : ainZoneChoice;
    return wgs84ToAinElAbd(averaged.lat, averaged.lng, zone, ainShift);
  }, [averaged, ainZoneChoice, ainShift]);

  const gpsAsSurveyPoints: SurveyPoint[] = useMemo(() => {
    return points.map((p) => {
      if (gpsCoordSys === 'ain') {
        const z = ainZoneChoice === 'auto' ? detectAinElAbdZone(p.lng) : ainZoneChoice;
        const a = wgs84ToAinElAbd(p.lat, p.lng, z, ainShift);
        return {
          id: p.name,
          n: a.northing,
          e: a.easting,
          z: p.alt ?? 0,
          code: p.code,
        };
      }
      if (gpsCoordSys === 'etm') {
        const belt = etmBeltChoice === 'auto' ? detectEtmBelt(p.lng, p.lat) : etmBeltChoice;
        const c = wgs84ToEtm(p.lat, p.lng, belt, p.alt ?? 0);
        return {
          id: p.name,
          n: c.northing,
          e: c.easting,
          z: p.alt ?? 0,
          code: p.code,
        };
      }
      const u = wgs84ToUtm(p.lat, p.lng);
      return {
        id: p.name,
        n: u.northing,
        e: u.easting,
        z: p.alt ?? 0,
        code: p.code,
      };
    });
  }, [points, gpsCoordSys, etmBeltChoice, ainZoneChoice, ainShift]);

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

  const safeJobName = useMemo(() => sanitizeSdrText(sdrJobName, 'ALAA_SITE', 16).toUpperCase(), [sdrJobName]);

  const sdrReport = useMemo(
    () => exportPointsToSdr33WithReport(normalizedSdrPoints, safeJobName, sdrOptions),
    [normalizedSdrPoints, safeJobName, sdrOptions]
  );

  const handleSurveyUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readFileSmartText(file);
      const res = parseSurveyFile(text);
      if (res.points.length === 0) {
        onToast('لم يتم العثور على نقاط صالحة داخل الملف.', 'error');
        return;
      }
      setSdrPoints(res.points);
      setSdrFormat(`${res.detectedFormat} — ${file.name}`);
      setUploadWarnings(res.warnings);
      setSwapEN(false);
      // Suggest file base name as Job Name automatically
      const rawBase = file.name.replace(/\.[^.]+$/, '');
      const cleanBase = sanitizeSdrText(rawBase, 'ALAA_SITE', 16).toUpperCase();
      if (cleanBase) setSdrJobName(cleanBase);
      onToast(
        `تم استيراد ${res.points.length} نقطة من ${file.name}${res.skippedLines > 0 ? ` (تُخطي ${res.skippedLines} سطر ناقص)` : ''}`,
        res.skippedLines > 0 ? 'info' : 'success'
      );
    } catch {
      onToast('تعذر قراءة الملف. تأكد أنه ملف SDR أو CSV أو TXT أو DXF أو GSI صالح.', 'error');
    }
  };

  const handlePasteImport = (append: boolean) => {
    if (!pasteText.trim()) {
      onToast('الصق النقاط أولاً داخل المربع.', 'error');
      return;
    }
    const res = parseSurveyFile(pasteText);
    if (res.points.length === 0) {
      onToast('لم يتم التعرف على نقاط صالحة في النص الملصوق.', 'error');
      return;
    }
    setSdrPoints((prev) => (append ? [...prev, ...res.points] : res.points));
    setSdrFormat(`${res.detectedFormat} (لصق مباشر)`);
    setUploadWarnings(res.warnings);
    setPasteText('');
    setShowPasteBox(false);
    onToast(`تمت إضافة ${res.points.length} نقطة بنجاح بدون فقدان!`, 'success');
  };

  const handleAddManualPoint = () => {
    const nVal = Number(manualN);
    const eVal = Number(manualE);
    const zVal = Number(manualZ || '0');
    if (!Number.isFinite(nVal) || !Number.isFinite(eVal)) {
      onToast('أدخل قيم Northing و Easting رقمية صحيحة.', 'error');
      return;
    }
    const nextId = manualId.trim() || `P${sdrPoints.length + 1}`;
    setSdrPoints((prev) => [
      ...prev,
      {
        id: nextId,
        n: nVal,
        e: eVal,
        z: Number.isFinite(zVal) ? zVal : 0,
        code: manualCode.trim() || 'PT',
      },
    ]);
    setManualId('');
    setManualN('');
    setManualE('');
    onToast(`تمت إضافة النقطة ${nextId}.`, 'success');
  };

  const exportSdr = (
    fmt: 'sdr' | 'csv_pnezd' | 'csv_penzd' | 'txt' | 'dxf' | 'kml' | 'geojson',
    srcPts = normalizedSdrPoints,
    baseName = safeJobName,
    activeSys: CoordSystem = sdrCoordSys
  ) => {
    if (srcPts.length === 0) {
      onToast('لا توجد نقاط للتصدير.', 'error');
      return;
    }
    const cleanFileBase = sanitizeSdrText(baseName, 'survey-export', 32).replace(/\s+/g, '_');
    const activeBelt: EtmBeltId =
      activeSys === 'etm'
        ? etmBeltChoice !== 'auto' && tab === 'gps'
          ? etmBeltChoice
          : sdrEtmBelt
        : sdrEtmBelt;

    const activeAinZone: AinElAbdZoneId =
      activeSys === 'ain' && ainZoneChoice !== 'auto' && tab === 'gps' ? ainZoneChoice : sdrAinZone;

    if (fmt === 'sdr') {
      const rep = exportPointsToSdr33WithReport(srcPts, baseName, sdrOptions);
      downloadTextFile(`${cleanFileBase}.sdr`, rep.content, 'text/plain;charset=ascii');
      onToast(
        rep.roundTripOk
          ? `تم تصدير ${rep.exportedCount}/${rep.inputCount} نقطة في ${cleanFileBase}.sdr (مطابقة 100% — فرق ≤ ${rep.maxDeltaM.toFixed(4)} م)!`
          : `تم تصدير ${rep.exportedCount} نقطة مع تنبيه — راجع تقرير التحقق.`,
        rep.roundTripOk ? 'success' : 'info'
      );
    } else if (fmt === 'csv_pnezd') {
      downloadTextFile(`${cleanFileBase}-PNEZD.csv`, exportPointsToCsv(srcPts, 'PNEZD', ','), 'text/csv;charset=utf-8');
      onToast(`تم تصدير ${srcPts.length} نقطة إلى CSV (P,N,E,Z,D).`, 'success');
    } else if (fmt === 'csv_penzd') {
      downloadTextFile(`${cleanFileBase}-PENZD.csv`, exportPointsToCsv(srcPts, 'PENZD', ','), 'text/csv;charset=utf-8');
      onToast(`تم تصدير ${srcPts.length} نقطة إلى CSV (P,E,N,Z,D).`, 'success');
    } else if (fmt === 'txt') {
      downloadTextFile(`${cleanFileBase}.txt`, exportPointsToCsv(srcPts, 'PNEZD', '\t'));
      onToast(`تم تصدير ${srcPts.length} نقطة إلى ملف TXT.`, 'success');
    } else if (fmt === 'dxf') {
      downloadTextFile(`${cleanFileBase}.dxf`, exportPointsToDxf(srcPts), 'application/dxf');
      onToast(`تم تصدير ${srcPts.length} نقطة إلى AutoCAD DXF بنجاح!`, 'success');
    } else if (fmt === 'kml') {
      const kml =
        activeSys === 'ain'
          ? exportPointsToKmlWithFn(srcPts, (e, n) => ainElAbdToWgs84(e, n, activeAinZone, ainShift), `Ain el Abd ${activeAinZone}N`)
          : activeSys === 'etm'
            ? exportPointsToKmlWithFn(srcPts, (e, n) => etmToWgs84(e, n, activeBelt), `ETM ${ETM_BELTS[activeBelt].epsg}`)
            : exportPointsToKml(srcPts, utmZone, utmHemi);
      downloadTextFile(`${cleanFileBase}.kml`, kml, 'application/vnd.google-earth.kml+xml');
      onToast('تم تصدير ملف Google Earth KML بنجاح!', 'success');
    } else {
      const geo =
        activeSys === 'ain'
          ? exportPointsToGeoJsonWithFn(srcPts, (e, n) => ainElAbdToWgs84(e, n, activeAinZone, ainShift), `EPSG:204${activeAinZone}`)
          : activeSys === 'etm'
            ? exportPointsToGeoJsonWithFn(srcPts, (e, n) => etmToWgs84(e, n, activeBelt), ETM_BELTS[activeBelt].epsg)
            : exportPointsToGeoJson(srcPts, utmZone, utmHemi);
      downloadTextFile(`${cleanFileBase}.geojson`, geo, 'application/geo+json');
      onToast('تم تصدير ملف GeoJSON بنجاح!', 'success');
    }
  };

  // Mini SVG plot of SDR points — index-based key so duplicate IDs never vanish!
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
        {normalizedSdrPoints.map((p, idx) => (
          <g key={`${p.id}-${idx}`}>
            <circle cx={mx(p.e)} cy={my(p.n)} r="3.5" fill="#e2b859" />
            {normalizedSdrPoints.length <= 150 && (
              <text x={mx(p.e) + 6} y={my(p.n) - 4} fill="#fae8b2" fontSize="9.5" fontFamily="IBM Plex Mono">
                {p.id}
              </text>
            )}
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="GPS ومحول الإحداثيات و SDR"
        subtitle="لقط موقعك، تحويل الإحداثيات، وتجهيز ملفات SDR لجهاز المساحة"
        onBack={onBack}
      />

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setTab('gps')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'gps' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <Crosshair className="w-4 h-4 shrink-0" />
          <span>GPS المباشر</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('convert')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'convert' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <Globe className="w-4 h-4 shrink-0" />
          <span>تحويل الإحداثيات</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('sdr')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'sdr' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          <span>محول SDR</span>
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
                      const txt = [
                        `WGS84: ${averaged.lat.toFixed(7)}, ${averaged.lng.toFixed(7)}`,
                        `DMS: ${formatDms(averaged.lat, true)}, ${formatDms(averaged.lng, false)}`,
                        ain ? `Ain el Abd 1970 (Zone ${ain.zone}N / ${ain.epsg}): E=${ain.easting.toFixed(3)} N=${ain.northing.toFixed(3)}` : '',
                        `UTM: Zone ${utm?.zone}${utm?.hemisphere} E=${utm?.easting.toFixed(3)} N=${utm?.northing.toFixed(3)}`,
                        etm ? `ETM (${etm.beltNameAr} / ${etm.epsg}): E=${etm.easting.toFixed(3)} N=${etm.northing.toFixed(3)}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n');
                      await shareOrCopy('إحداثيات GPS دقيقة', txt);
                      onToast('تم نسخ WGS84 وعين العبد و ETM و UTM.', 'success');
                    }}
                    className="gold-outline-btn min-h-[42px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الكل</span>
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
            {!watching && !averaged && !err && (
              <p className="text-xs text-[#cbb88c] leading-relaxed">
                اضغط «بدء الرصد» وانتظر شوية لحد ما رقم الدقة (±م) يقل، وبعدين احفظ النقطة أو انسخها — يشتغل أوفلاين من غير نت.
              </p>
            )}

            {/* Coordinate System Selector (Ain el Abd 1970 / ETM Egypt 1907 / UTM) */}
            <div className="rounded-xl bg-[#0d0a06] border border-[#e2b859]/25 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGpsCoordSys('ain')}
                  className={`h-8 px-3 rounded-lg text-xs font-display font-bold cursor-pointer ${
                    gpsCoordSys === 'ain' ? 'bg-[#e2b859] text-[#140f05]' : 'bg-[#17130c] text-[#e8d9b5] border border-[#e2b859]/25'
                  }`}
                >
                  عين العبد 1970 (السعودية والخليج)
                </button>
                <button
                  type="button"
                  onClick={() => setGpsCoordSys('etm')}
                  className={`h-8 px-3 rounded-lg text-xs font-display font-bold cursor-pointer ${
                    gpsCoordSys === 'etm' ? 'bg-[#e2b859] text-[#140f05]' : 'bg-[#17130c] text-[#e8d9b5] border border-[#e2b859]/25'
                  }`}
                >
                  ETM المصري (Helmert 1906)
                </button>
                <button
                  type="button"
                  onClick={() => setGpsCoordSys('utm')}
                  className={`h-8 px-3 rounded-lg text-xs font-display font-bold cursor-pointer ${
                    gpsCoordSys === 'utm' ? 'bg-[#e2b859] text-[#140f05]' : 'bg-[#17130c] text-[#e8d9b5] border border-[#e2b859]/25'
                  }`}
                >
                  UTM العالمي (WGS84)
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#cbb88c]">
                <label className="flex items-center gap-1.5">
                  <span>نطاق عين العبد:</span>
                  <select
                    value={ainZoneChoice}
                    onChange={(e) => setAinZoneChoice(e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as AinElAbdZoneId))}
                    className="surface-input h-8 rounded-lg px-2 text-xs"
                  >
                    <option value="auto">تلقائي حسب الموقع</option>
                    <option value={36}>36N (غرب 36°E · 20436)</option>
                    <option value={37}>37N (جدة/مكة/المدينة · 20437)</option>
                    <option value={38}>38N (الرياض/الكويت · 20438)</option>
                    <option value={39}>39N (الدمام/البحرين · 20439)</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <span>المعامل:</span>
                  <select
                    value={ainShift}
                    onChange={(e) => setAinShift(e.target.value as AinElAbdShiftId)}
                    className="surface-input h-8 rounded-lg px-2 text-xs"
                  >
                    {Object.values(AIN_EL_ABD_SHIFTS).map((s) => (
                      <option key={s.id} value={s.id}>{s.epsg} ({s.id === 'saudi_1111' ? 'السعودية/الخليج' : 'البحرين'})</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <span>حزام ETM:</span>
                  <select
                    value={etmBeltChoice}
                    onChange={(e) => setEtmBeltChoice(e.target.value as 'auto' | EtmBeltId)}
                    className="surface-input h-8 rounded-lg px-2 text-xs"
                  >
                    <option value="auto">تلقائي حسب الموقع</option>
                    <option value="red">الأحمر Red (31°E · 22992)</option>
                    <option value="purple">البنفسجي Purple (27°E · 22993)</option>
                    <option value="blue">الأزرق Blue (35°E · 22991)</option>
                    <option value="ext_purple">بنفسجي ممتد (22994)</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Precision metrics WGS84 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">خط العرض (Lat)</p>
                <p className="font-mono font-bold text-sm sm:text-base text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
                  {averaged ? averaged.lat.toFixed(7) : '---'}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">خط الطول (Lng)</p>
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

            {/* Ain el Abd 1970 readout */}
            {ain && (
              <div className="rounded-xl bg-gradient-to-l from-[#1c1508] to-[#0d0a06] border border-[#e2b859]/45 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-display font-bold text-[#fae8b2]">
                    نظام عين العبد 1970 — {ain.labelAr}
                  </span>
                  <span className="font-mono text-[#7dd3fc]" dir="ltr">
                    {ain.epsg} · {ain.shiftEpsg} · International 1924
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/25 p-2.5">
                    <p className="text-[11px] text-[#bfb191]">Ain el Abd Easting (E)</p>
                    <p className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                      {ain.easting.toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/25 p-2.5">
                    <p className="text-[11px] text-[#bfb191]">Ain el Abd Northing (N)</p>
                    <p className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                      {ain.northing.toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/20 p-2.5 col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-[#bfb191]">Zone / المعامل</p>
                    <p className="font-mono font-bold text-sm text-[#e2b859] mt-1" dir="ltr">
                      {ain.zone}N · {ain.shiftEpsg}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ETM Egypt 1907 readout */}
            {etm && (
              <div className="rounded-xl bg-gradient-to-l from-[#1a1409] to-[#0f0c07] border border-[#e2b859]/35 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-display font-bold text-[#fae8b2]">
                    نظام ETM المصري — {etm.beltNameAr}
                  </span>
                  <span className="font-mono text-[#7dd3fc]" dir="ltr">{etm.epsg} · {etm.shiftEpsg} · Helmert 1906</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/20 p-2.5">
                    <p className="text-[11px] text-[#bfb191]">ETM Easting (E)</p>
                    <p className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                      {etm.easting.toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/20 p-2.5">
                    <p className="text-[11px] text-[#bfb191]">ETM Northing (N)</p>
                    <p className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                      {etm.northing.toFixed(3)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-[#e2b859]/20 p-2.5 col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-[#bfb191]">نطاق الحزام</p>
                    <p className="font-display text-xs text-[#e8d9b5] mt-1">
                      {ETM_BELTS[etm.belt].coverageAr}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* UTM Easting/Northing readout */}
            {utm && (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">UTM Zone</p>
                  <p className="font-mono font-bold text-base text-[#f3d78a]" dir="ltr">
                    {utm.zone}{utm.hemisphere}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">UTM Easting (X)</p>
                  <p className="font-mono font-bold text-base text-[#faf4e6] tabular-nums" dir="ltr">
                    {utm.easting.toFixed(3)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0f0c07] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#96896d]">UTM Northing (Y)</p>
                  <p className="font-mono font-bold text-base text-[#faf4e6] tabular-nums" dir="ltr">
                    {utm.northing.toFixed(3)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#e2b859]/15">
              <input value={ptName} onChange={(e) => setPtName(e.target.value)} placeholder="اسم النقطة" className="surface-input w-full min-w-0 min-h-[42px] rounded-xl px-3 text-sm" />
              <input value={ptCode} onChange={(e) => setPtCode(e.target.value)} placeholder="الكود (BM/CP)" className="surface-input w-full min-w-0 min-h-[42px] rounded-xl px-3 text-sm" />
              <input value={ptNote} onChange={(e) => setPtNote(e.target.value)} placeholder="ملاحظة" className="surface-input w-full min-w-0 min-h-[42px] rounded-xl px-3 text-sm" />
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

          {/* Saved points + Export to ALL formats (UTM or ETM!) */}
          <div className="gold-card rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#f3d78a]">
              النقاط المسجلة ({points.length}) — تصدير بنظام {gpsCoordSys === 'ain' ? 'عين العبد 1970' : gpsCoordSys === 'etm' ? 'ETM المصري' : 'UTM العالمي'}
            </h2>

            {points.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => exportSdr('sdr', gpsAsSurveyPoints, `gps-${gpsCoordSys}`, gpsCoordSys)} className="gold-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  تصدير SDR33 (.sdr)
                </button>
                <button type="button" onClick={() => exportSdr('dxf', gpsAsSurveyPoints, `gps-${gpsCoordSys}`, gpsCoordSys)} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  DXF (AutoCAD)
                </button>
                <button type="button" onClick={() => exportSdr('csv_pnezd', gpsAsSurveyPoints, `gps-${gpsCoordSys}`, gpsCoordSys)} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  CSV (PNEZD)
                </button>
                <button type="button" onClick={() => exportSdr('kml', gpsAsSurveyPoints, `gps-${gpsCoordSys}`, gpsCoordSys)} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
                  KML (Google Earth)
                </button>
                <button type="button" onClick={() => exportSdr('geojson', gpsAsSurveyPoints, `gps-${gpsCoordSys}`, gpsCoordSys)} className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs cursor-pointer">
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
                  const az = ainZoneChoice === 'auto' ? detectAinElAbdZone(p.lng) : ainZoneChoice;
                  const aa = wgs84ToAinElAbd(p.lat, p.lng, az, ainShift);
                  const b = etmBeltChoice === 'auto' ? detectEtmBelt(p.lng, p.lat) : etmBeltChoice;
                  const et = wgs84ToEtm(p.lat, p.lng, b, p.alt ?? 0);
                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-display font-bold text-sm text-[#faf4e6]">
                          {p.name} <span className="text-xs font-mono text-[#e2b859]">({p.code})</span>
                        </p>
                        <p className="font-mono text-[11px] text-[#fae8b2] tabular-nums" dir="ltr">
                          Ain el Abd ({aa.zone}N): E {aa.easting.toFixed(3)} · N {aa.northing.toFixed(3)}
                        </p>
                        <p className="font-mono text-[11px] text-[#e8d9b5] tabular-nums" dir="ltr">
                          ETM ({ETM_BELTS[et.belt].shortName}): E {et.easting.toFixed(3)} · N {et.northing.toFixed(3)}
                        </p>
                        <p className="font-mono text-[11px] text-[#bfb191] tabular-nums" dir="ltr">
                          UTM {u.zone}{u.hemisphere}: E {u.easting.toFixed(3)} · N {u.northing.toFixed(3)}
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

      {tab === 'convert' && (
        <UniversalCoordConverter
          latestGps={averaged}
          onSavePoint={onAddPoint}
          onOpenDxfInStudio={onOpenDxfInStudio}
          onToast={onToast}
        />
      )}

      {tab === 'sdr' && (
        <div className="space-y-5">
          <input
            ref={fileRef}
            type="file"
            accept=".sdr,.SDR,.csv,.txt,.dat,.pts,.dxf,.DXF,.gsi,.GSI"
            className="hidden"
            onChange={(e) => {
              handleSurveyUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="gold-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#fae8b2]">محول ملفات المساحة SDR (دقة مطابقة 100%)</h2>
                <p className="text-xs text-[#bfb191] mt-0.5">
                  المصدر: {sdrFormat} · إجمالي النقاط: <strong className="text-[#fae8b2]">{normalizedSdrPoints.length}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="gold-btn min-h-[42px] px-4 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>فتح SDR / CSV / DXF / GSI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="gold-outline-btn min-h-[42px] px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-4 h-4" />
                  <span>لصق / إضافة</span>
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5 space-y-3">
                <p className="text-xs font-display font-bold text-[#fae8b2]">
                  لصق نقاط مباشرة من إكسل أو واتساب (P,N,E,Z,Code أو N,E,Z):
                </p>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={4}
                  dir="ltr"
                  placeholder={'PT1, 3324150.245, 335412.110, 24.850, BM\nPT2, 3324162.800, 335425.430, 24.620, CORNER'}
                  className="surface-input w-full rounded-xl p-2.5 font-mono text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => handlePasteImport(false)} className="gold-btn h-9 px-3 rounded-lg text-xs cursor-pointer">
                    استبدال الجدول
                  </button>
                  <button type="button" onClick={() => handlePasteImport(true)} className="gold-outline-btn h-9 px-3 rounded-lg text-xs cursor-pointer">
                    إضافة فوق النقاط الحالية
                  </button>
                </div>

                <div className="pt-2 border-t border-[#e2b859]/15 grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <input value={manualId} onChange={(e) => setManualId(e.target.value)} placeholder="ID" dir="ltr" className="surface-input w-full min-w-0 h-9 rounded-lg px-2 text-xs font-mono" />
                  <input value={manualN} onChange={(e) => setManualN(e.target.value)} placeholder="Northing" dir="ltr" className="surface-input w-full min-w-0 h-9 rounded-lg px-2 text-xs font-mono" />
                  <input value={manualE} onChange={(e) => setManualE(e.target.value)} placeholder="Easting" dir="ltr" className="surface-input w-full min-w-0 h-9 rounded-lg px-2 text-xs font-mono" />
                  <input value={manualZ} onChange={(e) => setManualZ(e.target.value)} placeholder="Z" dir="ltr" className="surface-input w-full min-w-0 h-9 rounded-lg px-2 text-xs font-mono" />
                  <input value={manualCode} onChange={(e) => setManualCode(e.target.value)} placeholder="Code" dir="ltr" className="surface-input w-full min-w-0 h-9 rounded-lg px-2 text-xs font-mono" />
                  <button type="button" onClick={handleAddManualPoint} className="gold-outline-btn h-9 rounded-lg text-xs flex items-center justify-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>
              </div>
            )}

            {/* CRS Settings: UTM or ETM + Swap E/N */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-[#e2b859]/15">
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">نظام الإحداثيات</span>
                <select
                  value={sdrCoordSys}
                  onChange={(e) => setSdrCoordSys(e.target.value as CoordSystem)}
                  className="surface-input w-full min-h-[40px] rounded-lg px-2 text-xs"
                >
                  <option value="utm">UTM (WGS84)</option>
                  <option value="ain">عين العبد 1970</option>
                  <option value="etm">ETM (مصر 1907)</option>
                </select>
              </label>

              {sdrCoordSys === 'utm' ? (
                <>
                  <label className="block">
                    <span className="text-[11px] text-[#bfb191] block mb-1">UTM Zone</span>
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
                </>
              ) : sdrCoordSys === 'ain' ? (
                <label className="block col-span-2">
                  <span className="text-[11px] text-[#bfb191] block mb-1">نطاق عين العبد 1970 (International 1924)</span>
                  <select
                    value={sdrAinZone}
                    onChange={(e) => setSdrAinZone(Number(e.target.value) as AinElAbdZoneId)}
                    className="surface-input w-full min-h-[40px] rounded-lg px-2 text-xs"
                  >
                    <option value={36}>Zone 36N (غرب 36°E · EPSG:20436)</option>
                    <option value={37}>Zone 37N (جدة/مكة/المدينة · EPSG:20437)</option>
                    <option value={38}>Zone 38N (الرياض/الكويت · EPSG:20438)</option>
                    <option value={39}>Zone 39N (الدمام/البحرين · EPSG:20439)</option>
                  </select>
                </label>
              ) : (
                <label className="block col-span-2">
                  <span className="text-[11px] text-[#bfb191] block mb-1">حزام ETM المصري</span>
                  <select
                    value={sdrEtmBelt}
                    onChange={(e) => setSdrEtmBelt(e.target.value as EtmBeltId)}
                    className="surface-input w-full min-h-[40px] rounded-lg px-2 text-xs"
                  >
                    <option value="red">الأحمر Red Belt (31°E · 22992)</option>
                    <option value="purple">البنفسجي Purple Belt (27°E · 22993)</option>
                    <option value="blue">الأزرق Blue Belt (35°E · 22991)</option>
                    <option value="ext_purple">البنفسجي الممتد (22994)</option>
                  </select>
                </label>
              )}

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
                    onOpenDxfInStudio(exportPointsToDxf(normalizedSdrPoints), `${safeJobName}.dxf`);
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

            {/* Real Round-Trip Integrity Verification Banner */}
            <div
              className={`rounded-xl p-3.5 border space-y-1.5 text-xs ${
                sdrReport.roundTripOk && sdrReport.skippedCount === 0
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                  : 'bg-amber-950/30 border-amber-500/40 text-amber-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-bold flex items-center gap-1.5">
                  {sdrReport.roundTripOk && sdrReport.skippedCount === 0 ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  )}
                  <span>
                    فحص سلامة ملف SDR: تم تجهيز {sdrReport.exportedCount} / {sdrReport.inputCount} نقطة (إعادة قراءة: {sdrReport.roundTripCount} نقطة)
                  </span>
                </span>
                <span className="font-mono text-[11px]" dir="ltr">
                  Max Δ = {sdrReport.maxDeltaM.toFixed(4)} m
                </span>
              </div>

              {[...uploadWarnings, ...sdrReport.warnings].map((w, i) => (
                <p key={i} className="text-[11px] opacity-90">• {w}</p>
              ))}
            </div>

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
                    <option value="SDR33">SDR33 (موصى به — دقة كاملة)</option>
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
                      await shareOrCopy(`${safeJobName}.sdr`, sdrReport.content);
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
                اسم الملف: <span className="font-mono text-[#fae8b2]" dir="ltr">{safeJobName}.sdr</span> · ترميز ASCII صافي · فواصل CRLF · يمنع تكرار الأسماء تلقائياً.
              </p>

              {showSdrPreview && (
                <div className="rounded-xl bg-[#07090e] border border-[#e2b859]/25 p-3 overflow-x-auto" dir="ltr">
                  <pre className="font-mono text-[10.5px] leading-relaxed text-[#e2e8f0] whitespace-pre">
                    {sdrReport.content}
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
                    const res = parseSurveyFile(SAMPLE_SDR33);
                    setSdrPoints(res.points);
                    setSdrFormat('Sokkia SDR33 (نموذج تجريبي)');
                    setUploadWarnings([]);
                    setSdrJobName('ALAA_SITE');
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
            <table className="w-full text-xs text-right font-mono tabular-nums min-w-[580px]">
              <thead className="border-b border-[#e2b859]/25 text-[#e2b859] font-display">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">النقطة</th>
                  <th className="p-3">Northing (N)</th>
                  <th className="p-3">Easting (E)</th>
                  <th className="p-3">المنسوب (Z)</th>
                  <th className="p-3">الكود</th>
                  <th className="p-3">WGS84 ({sdrCoordSys.toUpperCase()})</th>
                  <th className="p-3">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2b859]/12">
                {normalizedSdrPoints.map((p, idx) => {
                  const ll =
                    sdrCoordSys === 'ain'
                      ? ainElAbdToWgs84(p.e, p.n, sdrAinZone, ainShift)
                      : sdrCoordSys === 'etm'
                        ? etmToWgs84(p.e, p.n, sdrEtmBelt)
                        : utmToWgs84(p.e, p.n, utmZone, utmHemi);
                  return (
                    <tr key={`${p.id}-${idx}`}>
                      <td className="p-2.5 text-[#96896d]">{idx + 1}</td>
                      <td className="p-2.5 text-[#fae8b2] font-bold">{p.id}</td>
                      <td className="p-2.5" dir="ltr">{p.n.toFixed(sdrOptions.decimals)}</td>
                      <td className="p-2.5" dir="ltr">{p.e.toFixed(sdrOptions.decimals)}</td>
                      <td className="p-2.5" dir="ltr">{p.z.toFixed(sdrOptions.decimals)}</td>
                      <td className="p-2.5 text-[#bfb191]">{p.code}</td>
                      <td className="p-2.5 text-[#96896d]" dir="ltr">
                        {Number.isFinite(ll.lat) ? `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}` : '-'}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => setSdrPoints((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#96896d] hover:text-red-400 p-1 cursor-pointer"
                          aria-label="حذف النقطة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
