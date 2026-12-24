import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Shovel,
  Network,
  Route,
  FileBarChart2,
  Scale,
  TrendingUp,
  Save,
  Upload,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FolderOpen,
  FileText,
  FileCode2,
  Layers,
} from 'lucide-react';
import { CadFileRecord, SavedRecord, ScreenId } from '../types';
import { formatBytes, formatNumber } from '../utils/storage';
import { parseAsciiDxf, SAMPLE_FLOORPLAN_DXF } from '../utils/dxfParser';
import { AutoCadEmblem, ScreenHeader } from './UiPrimitives';

type CivilSub = 'hub' | 'earthwork' | 'networks' | 'roads' | 'section' | 'profile';

export function CivilToolsScreen({
  onBack,
  onNavigate,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onNavigate: (s: ScreenId) => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [sub, setSub] = useState<CivilSub>('hub');

  // Earthwork state
  const [ewLen, setEwLen] = useState('40');
  const [ewWidth, setEwWidth] = useState('12');
  const [ewDepth, setEwDepth] = useState('2.5');
  const [ewSlope, setEwSlope] = useState('0.5'); // H:V side slope
  const [ewSwell, setEwSwell] = useState('20'); // %

  // Pipe network (Manning formula)
  const [pipeDiaMm, setPipeDiaMm] = useState('300');
  const [pipeSlopePct, setPipeSlopePct] = useState('0.5');
  const [manningN, setManningN] = useState('0.013');

  // Road horizontal curve
  const [curveR, setCurveR] = useState('250');
  const [curveDeltaDeg, setCurveDeltaDeg] = useState('32');

  // Cross section
  const [csBottom, setCsBottom] = useState('8');
  const [csDepth, setCsDepth] = useState('2.2');
  const [csSide, setCsSide] = useState('1.5');

  // Longitudinal profile
  const [stations, setStations] = useState([
    { st: '0+000', ngl: '102.4', fgl: '101.8' },
    { st: '0+050', ngl: '101.9', fgl: '101.5' },
    { st: '0+100', ngl: '100.8', fgl: '101.2' },
    { st: '0+150', ngl: '100.5', fgl: '100.9' },
    { st: '0+200', ngl: '101.6', fgl: '100.6' },
  ]);

  const earthwork = useMemo(() => {
    const L = Math.max(0, parseFloat(ewLen) || 0);
    const B = Math.max(0, parseFloat(ewWidth) || 0);
    const D = Math.max(0, parseFloat(ewDepth) || 0);
    const z = Math.max(0, parseFloat(ewSlope) || 0);
    const swell = Math.max(0, parseFloat(ewSwell) || 0);
    const bottomArea = L * B;
    const topW = B + 2 * z * D;
    const topL = L + 2 * z * D;
    const topArea = topW * topL;
    const midArea = (L + z * D) * (B + z * D);
    const vol = (D / 6) * (bottomArea + 4 * midArea + topArea); // Prismoidal
    const looseVol = vol * (1 + swell / 100);
    const trucks = Math.ceil(looseVol / 16);
    return { vol, looseVol, trucks, topW, topL };
  }, [ewLen, ewWidth, ewDepth, ewSlope, ewSwell]);

  const pipe = useMemo(() => {
    const D = Math.max(0.05, (parseFloat(pipeDiaMm) || 300) / 1000);
    const S = Math.max(0.0001, (parseFloat(pipeSlopePct) || 0.5) / 100);
    const n = Math.max(0.008, parseFloat(manningN) || 0.013);
    const area = (Math.PI * D * D) / 4;
    const Rh = D / 4; // full pipe
    const v = (1 / n) * Math.pow(Rh, 2 / 3) * Math.sqrt(S);
    const q = area * v; // m³/s
    return { v, qLs: q * 1000, qM3h: q * 3600 };
  }, [pipeDiaMm, pipeSlopePct, manningN]);

  const road = useMemo(() => {
    const R = Math.max(1, parseFloat(curveR) || 250);
    const deg = Math.max(0.1, parseFloat(curveDeltaDeg) || 32);
    const rad = (deg * Math.PI) / 180;
    const T = R * Math.tan(rad / 2);
    const L = R * rad;
    const E = R * (1 / Math.cos(rad / 2) - 1);
    const M = R * (1 - Math.cos(rad / 2));
    const C = 2 * R * Math.sin(rad / 2);
    return { T, L, E, M, C };
  }, [curveR, curveDeltaDeg]);

  const csArea = useMemo(() => {
    const b = Math.max(0, parseFloat(csBottom) || 0);
    const d = Math.max(0, parseFloat(csDepth) || 0);
    const z = Math.max(0, parseFloat(csSide) || 0);
    const top = b + 2 * z * d;
    return { b, d, z, top, area: (b + z * d) * d };
  }, [csBottom, csDepth, csSide]);

  if (sub === 'hub') {
    const cards: Array<{ id: CivilSub | 'pdf'; title: string; subtitle: string; icon: React.ReactNode }> = [
      { id: 'earthwork', title: 'حفر وردم', subtitle: 'حساب كميات وميول', icon: <Shovel className="w-7 h-7 text-[#e2b859]" /> },
      { id: 'networks', title: 'شبكات', subtitle: 'صرف - مياه - ري', icon: <Network className="w-7 h-7 text-[#e2b859]" /> },
      { id: 'roads', title: 'تصميم الطرق', subtitle: 'محاور ومنحنيات', icon: <Route className="w-7 h-7 text-[#e2b859]" /> },
      { id: 'profile', title: 'منسوب مواقع', subtitle: 'مقاطع طولية', icon: <TrendingUp className="w-7 h-7 text-[#e2b859]" /> },
      { id: 'section', title: 'قطاعات أرضية', subtitle: 'حساب مساحات المقطع', icon: <Scale className="w-7 h-7 text-[#e2b859]" /> },
      { id: 'pdf', title: 'تقارير هندسية', subtitle: 'تقارير شاملة للطباعة', icon: <FileBarChart2 className="w-7 h-7 text-[#e2b859]" /> },
    ];

    return (
      <div className="animate-panel space-y-5">
        <ScreenHeader
          title="Civil Tools"
          subtitle="حزمة أدوات الهندسة المدنية والبنية التحتية"
          onBack={onBack}
        />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => (c.id === 'pdf' ? onNavigate('pdf') : setSub(c.id))}
              className="gold-card gold-card-interactive rounded-2xl p-5 flex flex-col items-center text-center min-h-[150px] justify-center cursor-pointer"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#0b0a07] border border-[#e2b859]/25 flex items-center justify-center mb-3">
                {c.icon}
              </div>
              <h2 className="font-display font-bold text-base text-[#faf4e6]">{c.title}</h2>
              <p className="text-xs text-[#bfb191] mt-1">{c.subtitle}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title={
          sub === 'earthwork'
            ? 'حساب كميات الحفر والردم'
            : sub === 'networks'
            ? 'هيدروليكا الشبكات (ماننج)'
            : sub === 'roads'
            ? 'تصميم المنحنى الأفقي للطرق'
            : sub === 'section'
            ? 'قطاعات أرضية (شبه منحرف)'
            : 'المقطع الطولي لمواقع العمل'
        }
        onBack={() => setSub('hub')}
      />

      {sub === 'earthwork' && (
        <div className="gold-card rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {[
              { label: 'الطول السفلي (م)', val: ewLen, set: setEwLen },
              { label: 'العرض السفلي (م)', val: ewWidth, set: setEwWidth },
              { label: 'العمق (م)', val: ewDepth, set: setEwDepth },
              { label: 'ميل الجوانب (H:1V)', val: ewSlope, set: setEwSlope },
              { label: 'نسبة الانتفاش (%)', val: ewSwell, set: setEwSwell },
            ].map((f) => (
              <label key={f.label} className="block">
                <span className="text-xs text-[#bfb191] block mb-1">{f.label}</span>
                <input
                  type="number"
                  step="any"
                  value={f.val}
                  onChange={(e) => f.set(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono tabular-nums"
                />
              </label>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">حجم الحفر الصافي</p>
              <p className="font-mono font-bold text-lg text-[#fae8b2] mt-1 tabular-nums">{formatNumber(earthwork.vol)} م³</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">الحجم بعد الانتفاش</p>
              <p className="font-mono font-bold text-lg text-[#e2b859] mt-1 tabular-nums">{formatNumber(earthwork.looseVol)} م³</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">قلابات (16 م³)</p>
              <p className="font-mono font-bold text-lg text-[#faf4e6] mt-1 tabular-nums">{earthwork.trucks}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSaveRecord({
                type: 'civil',
                title: `حفر وردم (${ewLen}×${ewWidth}×${ewDepth} م)`,
                summary: `${formatNumber(earthwork.vol)} م³ (منفوش: ${formatNumber(earthwork.looseVol)} م³)`,
                details: `ميل الجوانب: ${ewSlope}:1 | عدد النقلات: ${earthwork.trucks}`,
              });
              onToast('تم حفظ حساب الحفر والردم.', 'success');
            }}
            className="gold-btn w-full min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ النتيجة</span>
          </button>
        </div>
      )}

      {sub === 'networks' && (
        <div className="gold-card rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">قطر الماسورة (مم)</span>
              <input
                type="number"
                value={pipeDiaMm}
                onChange={(e) => setPipeDiaMm(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">الميل (%)</span>
              <input
                type="number"
                step="0.05"
                value={pipeSlopePct}
                onChange={(e) => setPipeSlopePct(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">معامل ماننج (n)</span>
              <select
                value={manningN}
                onChange={(e) => setManningN(e.target.value)}
                className="surface-input w-full min-h-[46px] rounded-xl px-3 text-xs"
              >
                <option value="0.011">uPVC / HDPE (0.011)</option>
                <option value="0.013">خرسانة ملساء (0.013)</option>
                <option value="0.015">حديد زهر (0.015)</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">السرعة (م/ث)</p>
              <p className="font-mono font-bold text-xl text-[#fae8b2] mt-1 tabular-nums">{formatNumber(pipe.v)}</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">التصرف (لتر/ث)</p>
              <p className="font-mono font-bold text-xl text-[#e2b859] mt-1 tabular-nums">{formatNumber(pipe.qLs)}</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3.5">
              <p className="text-xs text-[#bfb191]">التصرف (م³/س)</p>
              <p className="font-mono font-bold text-xl text-[#faf4e6] mt-1 tabular-nums">{formatNumber(pipe.qM3h, 1)}</p>
            </div>
          </div>
          <p className="text-xs text-[#bfb191] text-center">
            {pipe.v < 0.6
              ? 'ملاحظة: السرعة أقل من 0.6 م/ث (قد يحدث ترسب) — يفضل زيادة الميل.'
              : pipe.v > 3
              ? 'ملاحظة: السرعة أعلى من 3.0 م/ث (قد يحدث نحر للماسورة).'
              : 'السرعة ضمن الحدود التصميمية الآمنة (0.6 إلى 3.0 م/ث).'}
          </p>
        </div>
      )}

      {sub === 'roads' && (
        <div className="gold-card rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">نصف قطر المنحنى R (م)</span>
              <input
                type="number"
                value={curveR}
                onChange={(e) => setCurveR(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">زاوية الانحراف Δ (درجة)</span>
              <input
                type="number"
                value={curveDeltaDeg}
                onChange={(e) => setCurveDeltaDeg(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            {[
              { label: 'المماس T', v: `${formatNumber(road.T)} م` },
              { label: 'طول القوس L', v: `${formatNumber(road.L)} م` },
              { label: 'الوتر الطويل C', v: `${formatNumber(road.C)} م` },
              { label: 'المسافة الخارجية E', v: `${formatNumber(road.E)} م` },
              { label: 'السهم الأوسط M', v: `${formatNumber(road.M)} م` },
            ].map((i) => (
              <div key={i.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
                <p className="text-[11px] text-[#bfb191]">{i.label}</p>
                <p className="font-mono font-bold text-sm text-[#fae8b2] mt-1 tabular-nums">{i.v}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'section' && (
        <div className="gold-card rounded-2xl p-5 space-y-5">
          <svg viewBox="0 0 380 170" className="w-full h-44 bg-[#0a0805] rounded-xl border border-[#e2b859]/20">
            <polygon points="50,35 330,35 265,135 115,135" fill="rgba(226,184,89,0.12)" stroke="#e2b859" strokeWidth="2.4" />
            <text x="190" y="25" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
              العرض العلوي = {formatNumber(csArea.top)} م
            </text>
            <text x="190" y="155" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
              العرض السفلي = {formatNumber(csArea.b)} م
            </text>
            <text x="190" y="92" textAnchor="middle" fill="#f3d78a" fontSize="16" fontFamily="IBM Plex Mono" fontWeight="600">
              A = {formatNumber(csArea.area)} م²
            </text>
          </svg>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">القاع B (م)</span>
              <input
                type="number"
                value={csBottom}
                onChange={(e) => setCsBottom(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">العمق D (م)</span>
              <input
                type="number"
                value={csDepth}
                onChange={(e) => setCsDepth(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1">الميل الجانبي Z</span>
              <input
                type="number"
                value={csSide}
                onChange={(e) => setCsSide(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[44px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
          </div>
        </div>
      )}

      {sub === 'profile' && (() => {
        const vals = stations.flatMap((s) => [parseFloat(s.ngl) || 0, parseFloat(s.fgl) || 0]);
        const minV = Math.min(...vals) - 0.5;
        const maxV = Math.max(...vals) + 0.5;
        const range = Math.max(0.5, maxV - minV);
        const mapX = (i: number) => 40 + (i / Math.max(1, stations.length - 1)) * 320;
        const mapY = (v: number) => 150 - ((v - minV) / range) * 115;
        const nglPts = stations.map((s, i) => `${mapX(i)},${mapY(parseFloat(s.ngl) || 0)}`).join(' ');
        const fglPts = stations.map((s, i) => `${mapX(i)},${mapY(parseFloat(s.fgl) || 0)}`).join(' ');

        return (
          <div className="gold-card rounded-2xl p-5 space-y-4">
            <svg viewBox="0 0 400 180" className="w-full h-48 bg-[#0a0805] rounded-xl border border-[#e2b859]/20">
              <polyline points={nglPts} fill="none" stroke="#a3a3a3" strokeWidth="2.2" strokeDasharray="5 3" />
              <polyline points={fglPts} fill="none" stroke="#e2b859" strokeWidth="2.6" />
              {stations.map((s, i) => (
                <g key={s.st}>
                  <circle cx={mapX(i)} cy={mapY(parseFloat(s.fgl) || 0)} r="3.5" fill="#fae8b2" />
                  <text x={mapX(i)} y="170" textAnchor="middle" fill="#bfb191" fontSize="9.5" fontFamily="IBM Plex Mono">
                    {s.st}
                  </text>
                </g>
              ))}
              <text x="20" y="20" fill="#a3a3a3" fontSize="10" fontFamily="Tajawal">--- الأرض الطبيعية NGL</text>
              <text x="150" y="20" fill="#e2b859" fontSize="10" fontFamily="Tajawal">─── المنسوب التصميمي FGL</text>
            </svg>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right font-mono tabular-nums min-w-[420px]">
                <thead className="text-[#e2b859] border-b border-[#e2b859]/25 font-display">
                  <tr>
                    <th className="p-2">المحطة</th>
                    <th className="p-2">NGL</th>
                    <th className="p-2">FGL</th>
                    <th className="p-2">الحالة (حفر / ردم)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2b859]/12">
                  {stations.map((s, idx) => {
                    const diff = (parseFloat(s.fgl) || 0) - (parseFloat(s.ngl) || 0);
                    return (
                      <tr key={idx}>
                        <td className="p-2" dir="ltr">{s.st}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.1"
                            value={s.ngl}
                            onChange={(e) =>
                              setStations((p) => p.map((it, i) => (i === idx ? { ...it, ngl: e.target.value } : it)))
                            }
                            dir="ltr"
                            className="surface-input w-20 min-h-[34px] rounded px-2"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.1"
                            value={s.fgl}
                            onChange={(e) =>
                              setStations((p) => p.map((it, i) => (i === idx ? { ...it, fgl: e.target.value } : it)))
                            }
                            dir="ltr"
                            className="surface-input w-20 min-h-[34px] rounded px-2"
                          />
                        </td>
                        <td className={`p-2 font-display font-semibold ${diff >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {diff >= 0 ? `ردم ${diff.toFixed(2)} م` : `حفر ${Math.abs(diff).toFixed(2)} م`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export function AutoCadViewerScreen({
  cadFiles,
  onAddCadFile,
  onBack,
  onToast,
}: {
  cadFiles: CadFileRecord[];
  onAddCadFile: (f: CadFileRecord) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [activeDxfText, setActiveDxfText] = useState<string>(SAMPLE_FLOORPLAN_DXF);
  const [activeName, setActiveName] = useState<string>('مخطط فيلا نموذجي (Sample Villa).dxf');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [dwgInfo, setDwgInfo] = useState<{ name: string; size: number; header: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(new Set());
  const dragging = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => parseAsciiDxf(activeDxfText), [activeDxfText]);

  const layerColors: Record<string, string> = {
    WALLS: '#f3d78a',
    COLUMNS: '#ef4444',
    DOORS: '#38bdf8',
    FURNITURE: '#a78bfa',
    DIMENSIONS: '#4ade80',
    LABELS: '#faf4e6',
    '0': '#e2b859',
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || pdfUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;

    ctx.fillStyle = '#080a0f';
    ctx.fillRect(0, 0, w, h);

    // Subtle drafting grid
    ctx.strokeStyle = 'rgba(226,184,89,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const { minX, minY, maxX, maxY } = parsed.bounds;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const baseScale = Math.min((w - 60) / spanX, (h - 60) / spanY);
    const s = baseScale * zoom;
    const cx = w / 2 + pan.x;
    const cy = h / 2 + pan.y;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const tx = (x: number) => cx + (x - midX) * s;
    const ty = (y: number) => cy - (y - midY) * s;

    for (const e of parsed.entities) {
      if (hiddenLayers.has(e.layer)) continue;
      const color = layerColors[e.layer.toUpperCase()] ?? '#e2b859';
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = e.layer.toUpperCase() === 'WALLS' ? 2.2 : 1.3;

      if (e.type === 'LINE') {
        ctx.beginPath();
        ctx.moveTo(tx(e.x1), ty(e.y1));
        ctx.lineTo(tx(e.x2), ty(e.y2));
        ctx.stroke();
      } else if (e.type === 'CIRCLE') {
        ctx.beginPath();
        ctx.arc(tx(e.cx), ty(e.cy), Math.max(2, e.r * s), 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'ARC') {
        ctx.beginPath();
        ctx.arc(
          tx(e.cx),
          ty(e.cy),
          Math.max(2, e.r * s),
          (-e.endAngle * Math.PI) / 180,
          (-e.startAngle * Math.PI) / 180
        );
        ctx.stroke();
      } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(tx(e.points[0].x), ty(e.points[0].y));
        for (let i = 1; i < e.points.length; i++) {
          ctx.lineTo(tx(e.points[i].x), ty(e.points[i].y));
        }
        if (e.closed) ctx.closePath();
        ctx.stroke();
      } else if (e.type === 'TEXT') {
        ctx.font = `600 ${Math.max(9, Math.min(20, e.h * s * 0.9))}px "IBM Plex Mono", sans-serif`;
        ctx.fillText(e.text, tx(e.x), ty(e.y));
      }
    }
  }, [parsed, zoom, pan, hiddenLayers, pdfUrl]);

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toUpperCase() || '';
    if (ext === 'DXF') {
      const text = await file.text();
      setPdfUrl(null);
      setDwgInfo(null);
      setActiveDxfText(text);
      setActiveName(file.name);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setHiddenLayers(new Set());
      onAddCadFile({
        id: String(Date.now()),
        name: file.name,
        ext: 'DXF',
        size: file.size,
        addedAt: new Date().toISOString(),
        content: text.slice(0, 120000),
      });
      onToast(`تم فتح ملف المخطط: ${file.name}`, 'success');
    } else if (ext === 'PDF') {
      const url = URL.createObjectURL(file);
      setDwgInfo(null);
      setPdfUrl(url);
      setActiveName(file.name);
      onAddCadFile({
        id: String(Date.now()),
        name: file.name,
        ext: 'PDF',
        size: file.size,
        addedAt: new Date().toISOString(),
      });
      onToast(`تم فتح ملف PDF: ${file.name}`, 'success');
    } else if (ext === 'DWG') {
      const buf = await file.slice(0, 6).arrayBuffer();
      const header = new TextDecoder().decode(buf);
      setPdfUrl(null);
      setDwgInfo({ name: file.name, size: file.size, header });
      setActiveName(file.name);
      onAddCadFile({
        id: String(Date.now()),
        name: file.name,
        ext: 'DWG',
        size: file.size,
        addedAt: new Date().toISOString(),
      });
      onToast('تمت قراءة بيانات ملف DWG. للرسم التفاعلي الكامل صدّره كـ DXF.', 'info');
    } else {
      onToast('الصيغ المدعومة: DXF, PDF, DWG.', 'error');
    }
  };

  const triggerPick = (accept: string) => {
    if (!fileInputRef.current) return;
    fileInputRef.current.accept = accept;
    fileInputRef.current.click();
  };

  const toggleLayer = (layer: string) => {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return next;
    });
  };

  return (
    <div className="animate-panel space-y-5">
      <ScreenHeader
        title="AutoCAD"
        subtitle="فتح واستعراض ملفات المخططات DXF و PDF و DWG"
        onBack={onBack}
      />

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          handleFilePick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Brand Banner */}
      <div className="gold-card rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AutoCadEmblem size={48} />
          <div>
            <p className="font-mono font-bold text-xl tracking-widest text-[#faf4e6]" dir="ltr">
              AUTOCAD
            </p>
            <p className="text-xs text-[#bfb191]">الملف الحالي: {activeName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => triggerPick('.dxf,.dwg,.pdf')}
          className="gold-btn min-h-[44px] px-5 rounded-xl text-sm flex items-center gap-2 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>فتح مخطط من جهازك</span>
        </button>
      </div>

      {/* Format quick cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'ملفات DXF', desc: 'استعراض تفاعلي كامل', accept: '.dxf', icon: <FileCode2 className="w-6 h-6 text-[#e2b859]" /> },
          { label: 'ملفات DWG', desc: 'فحص بيانات الملف', accept: '.dwg', icon: <Layers className="w-6 h-6 text-[#e2b859]" /> },
          { label: 'فتح PDF', desc: 'استعراض المخططات', accept: '.pdf', icon: <FileText className="w-6 h-6 text-[#e2b859]" /> },
          { label: 'مخطط تجريبي', desc: 'فيلا معمارية DXF', accept: '', icon: <FolderOpen className="w-6 h-6 text-[#e2b859]" /> },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => {
              if (!card.accept) {
                setPdfUrl(null);
                setDwgInfo(null);
                setActiveDxfText(SAMPLE_FLOORPLAN_DXF);
                setActiveName('مخطط فيلا نموذجي (Sample Villa).dxf');
                setZoom(1);
                setPan({ x: 0, y: 0 });
                setHiddenLayers(new Set());
              } else {
                triggerPick(card.accept);
              }
            }}
            className="gold-card gold-card-interactive rounded-xl p-3.5 flex items-center gap-3 text-right cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-[#0b0a07] border border-[#e2b859]/25 flex items-center justify-center shrink-0">
              {card.icon}
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-[#faf4e6] truncate">{card.label}</p>
              <p className="text-[11px] text-[#bfb191] truncate">{card.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Viewer Stage */}
      <div className="gold-card rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#e2b859]/20 bg-[#0d0b08]">
          <div className="flex items-center gap-2 text-xs text-[#bfb191] tabular-nums">
            <span>{parsed.entities.length} عنصر</span>
            <span aria-hidden="true">·</span>
            <span>{parsed.layers.length} طبقات</span>
            <span aria-hidden="true">·</span>
            <span dir="ltr">{Math.round(zoom * 100)}%</span>
          </div>
          {!pdfUrl && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(6, z * 1.25))}
                className="min-w-[38px] min-h-[38px] rounded-lg bg-[#16130d] border border-[#e2b859]/25 text-[#f3d78a] flex items-center justify-center cursor-pointer"
                aria-label="تكبير"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}
                className="min-w-[38px] min-h-[38px] rounded-lg bg-[#16130d] border border-[#e2b859]/25 text-[#f3d78a] flex items-center justify-center cursor-pointer"
                aria-label="تصغير"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                className="min-w-[38px] min-h-[38px] rounded-lg bg-[#16130d] border border-[#e2b859]/25 text-[#f3d78a] flex items-center justify-center cursor-pointer"
                aria-label="إعادة ضبط"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {pdfUrl ? (
          <iframe src={pdfUrl} title={activeName} className="w-full h-[460px] bg-white" />
        ) : dwgInfo ? (
          <div className="p-8 text-center space-y-3">
            <AutoCadEmblem size={56} />
            <h3 className="font-display font-bold text-lg text-[#fae8b2]">{dwgInfo.name}</h3>
            <p className="text-sm text-[#bfb191]">
              الحجم: {formatBytes(dwgInfo.size)} · التوقيع: <span className="font-mono" dir="ltr">{dwgInfo.header}</span>
            </p>
            <p className="text-xs text-[#96896d] max-w-md mx-auto leading-relaxed">
              ملفات DWG صيغة ثنائية مغلقة من AutoCAD. لعرض الهندسة والتكبير وإدارة الطبقات مباشرة في المتصفح بدون برامج، قم بتصدير المخطط بصيغة ASCII DXF وافتحه هنا.
            </p>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                dragging.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
              }}
              onPointerMove={(e) => {
                if (!dragging.current) return;
                setPan({
                  x: dragging.current.px + (e.clientX - dragging.current.x),
                  y: dragging.current.py + (e.clientY - dragging.current.y),
                });
              }}
              onPointerUp={() => { dragging.current = null; }}
              onPointerLeave={() => { dragging.current = null; }}
              className="w-full h-[380px] sm:h-[440px] cursor-grab active:cursor-grabbing touch-none block"
            />
            {parsed.layers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 p-3 border-t border-[#e2b859]/15 bg-[#0b0a07]">
                <span className="text-xs text-[#96896d]">الطبقات:</span>
                {parsed.layers.map((layer) => {
                  const hidden = hiddenLayers.has(layer);
                  return (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => toggleLayer(layer)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono border cursor-pointer transition-opacity ${
                        hidden
                          ? 'opacity-40 border-[#e2b859]/15 text-[#96896d]'
                          : 'border-[#e2b859]/40 text-[#faf4e6] bg-[#16130d]'
                      }`}
                    >
                      {layer}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {cadFiles.length > 0 && (
        <div className="gold-card rounded-2xl p-4 space-y-2">
          <h3 className="font-display font-bold text-sm text-[#e2b859]">الملفات المفتوحة مؤخراً</h3>
          <div className="divide-y divide-[#e2b859]/12">
            {cadFiles.slice(0, 6).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  if (f.content) {
                    setPdfUrl(null);
                    setDwgInfo(null);
                    setActiveDxfText(f.content);
                    setActiveName(f.name);
                  }
                }}
                className="w-full py-2.5 flex items-center justify-between text-right text-sm hover:text-[#fae8b2] cursor-pointer"
              >
                <span className="truncate">{f.name}</span>
                <span className="text-xs font-mono text-[#96896d] shrink-0 mr-2">
                  {f.ext} · {formatBytes(f.size)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
