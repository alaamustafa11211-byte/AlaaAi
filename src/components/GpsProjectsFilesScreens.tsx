import React, { useState } from 'react';
import {
  MapPin,
  Navigation,
  Copy,
  Download,
  Trash2,
  Plus,
  Printer,
  Save,
  Upload,
  FileCode2,
} from 'lucide-react';
import {
  AppSettings,
  CadFileRecord,
  ContractorProject,
  GpsPoint,
  SavedRecord,
} from '../types';
import {
  downloadTextFile,
  formatArabicDate,
  formatBytes,
  formatNumber,
  shareOrCopy,
} from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

export function GpsTrackerScreen({
  points,
  onAddPoint,
  onDeletePoint,
  onBack,
  onToast,
}: {
  points: GpsPoint[];
  onAddPoint: (p: GpsPoint) => void;
  onDeletePoint: (id: string) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [locating, setLocating] = useState(false);
  const [current, setCurrent] = useState<{ lat: number; lng: number; alt: number | null; acc: number | null } | null>(null);
  const [ptName, setPtName] = useState(`P-${points.length + 1}`);
  const [ptCode, setPtCode] = useState('BM');
  const [ptNote, setPtNote] = useState('');
  const [err, setErr] = useState('');

  const locateNow = () => {
    setErr('');
    if (!navigator.geolocation) {
      setErr('المتصفح الحالي لا يدعم خدمة تحديد الموقع GPS.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrent({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          alt: pos.coords.altitude,
          acc: pos.coords.accuracy,
        });
        setLocating(false);
        onToast('تم التقاط إحداثيات GPS بنجاح.', 'success');
      },
      (geoErr) => {
        setLocating(false);
        setErr(`تعذر تحديد الموقع: ${geoErr.message}. يمكنك إدخال الإحداثيات يدوياً أو السماح بالموقع.`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const saveCurrentPoint = () => {
    if (!current) {
      onToast('التقط الموقع الحالي أولاً.', 'error');
      return;
    }
    onAddPoint({
      id: String(Date.now()),
      name: ptName.trim() || `P-${points.length + 1}`,
      code: ptCode.trim() || 'PT',
      lat: current.lat,
      lng: current.lng,
      alt: current.alt,
      accuracy: current.acc,
      note: ptNote.trim(),
      timestamp: new Date().toISOString(),
    });
    setPtName(`P-${points.length + 2}`);
    setPtNote('');
    onToast('تم تسجيل النقطة المساحية في الهاتف.', 'success');
  };

  const exportCsv = () => {
    if (points.length === 0) return;
    const head = 'Name,Code,Latitude,Longitude,Altitude,Accuracy_m,Note,Timestamp\n';
    const rows = points
      .map(
        (p) =>
          `${p.name},${p.code},${p.lat.toFixed(7)},${p.lng.toFixed(7)},${p.alt ?? ''},${p.accuracy?.toFixed(1) ?? ''},"${p.note}",${p.timestamp}`
      )
      .join('\n');
    downloadTextFile('gps-survey-points.csv', head + rows, 'text/csv;charset=utf-8');
    onToast('تم تنزيل ملف نقاط GPS (CSV).', 'success');
  };

  const mapUrl = current
    ? `https://www.google.com/maps?q=${current.lat},${current.lng}`
    : '';

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title="GPS - الموقع المباشر"
        subtitle="التقاط الإحداثيات المساحية بدقة عالية وحفظها وتصديرها"
        onBack={onBack}
      />

      <div className="gold-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={locateNow}
            disabled={locating}
            className="gold-btn min-h-[48px] px-6 rounded-xl flex items-center gap-2 text-sm cursor-pointer disabled:opacity-50"
          >
            <Navigation className="w-4 h-4" />
            <span>{locating ? 'جاري تحديد الموقع...' : 'التقاط الموقع الآن'}</span>
          </button>

          {current && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await shareOrCopy(
                    'إحداثيات GPS',
                    `${current.lat.toFixed(6)}, ${current.lng.toFixed(6)}\n${mapUrl}`
                  );
                  onToast('تم نسخ الإحداثيات.', 'success');
                }}
                className="gold-outline-btn min-h-[44px] px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ</span>
              </button>
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gold-outline-btn min-h-[44px] px-3.5 rounded-xl text-xs flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>خرائط جوجل</span>
              </a>
            </div>
          )}
        </div>

        {err && <p className="text-xs text-red-300 bg-red-950/30 border border-red-500/30 rounded-xl p-3">{err}</p>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
            <p className="text-[11px] text-[#bfb191]">خط العرض (Lat)</p>
            <p className="font-mono font-bold text-sm sm:text-base text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
              {current ? current.lat.toFixed(6) : '---'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
            <p className="text-[11px] text-[#bfb191]">خط الطول (Lng)</p>
            <p className="font-mono font-bold text-sm sm:text-base text-[#fae8b2] mt-1 tabular-nums" dir="ltr">
              {current ? current.lng.toFixed(6) : '---'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
            <p className="text-[11px] text-[#bfb191]">الارتفاع (م)</p>
            <p className="font-mono font-bold text-sm sm:text-base text-[#faf4e6] mt-1 tabular-nums" dir="ltr">
              {current && current.alt !== null ? current.alt.toFixed(1) : '---'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3">
            <p className="text-[11px] text-[#bfb191]">الدقة (±م)</p>
            <p className="font-mono font-bold text-sm sm:text-base text-[#e2b859] mt-1 tabular-nums" dir="ltr">
              {current && current.acc !== null ? current.acc.toFixed(1) : '---'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#e2b859]/15">
          <input
            type="text"
            value={ptName}
            onChange={(e) => setPtName(e.target.value)}
            placeholder="اسم النقطة"
            className="surface-input min-h-[44px] rounded-xl px-3 text-sm"
          />
          <input
            type="text"
            value={ptCode}
            onChange={(e) => setPtCode(e.target.value)}
            placeholder="الكود (BM/CP)"
            className="surface-input min-h-[44px] rounded-xl px-3 text-sm"
          />
          <input
            type="text"
            value={ptNote}
            onChange={(e) => setPtNote(e.target.value)}
            placeholder="ملاحظة (اختياري)"
            className="surface-input min-h-[44px] rounded-xl px-3 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={saveCurrentPoint}
          disabled={!current}
          className="gold-btn w-full min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-40"
        >
          <Save className="w-4 h-4" />
          <span>حفظ النقطة المساحية</span>
        </button>
      </div>

      {/* Saved points list */}
      <div className="gold-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#f3d78a]">
            النقاط المسجلة ({points.length})
          </h2>
          {points.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير CSV</span>
            </button>
          )}
        </div>
        {points.length === 0 ? (
          <p className="text-sm text-[#96896d] py-6 text-center">لم يتم تسجيل نقاط GPS بعد.</p>
        ) : (
          <div className="divide-y divide-[#e2b859]/12">
            {points.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-[#faf4e6]">
                    {p.name} <span className="text-xs text-[#e2b859] font-mono">({p.code})</span>
                  </p>
                  <p className="font-mono text-xs text-[#bfb191] tabular-nums" dir="ltr">
                    {p.lat.toFixed(6)}, {p.lng.toFixed(6)}
                    {p.alt !== null ? ` · Z ${p.alt.toFixed(1)}m` : ''}
                  </p>
                  {p.note && <p className="text-xs text-[#96896d] mt-0.5">{p.note}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePoint(p.id)}
                  className="min-w-[40px] min-h-[40px] rounded-lg text-[#96896d] hover:text-red-400 flex items-center justify-center cursor-pointer"
                  aria-label="حذف النقطة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ProjectsScreen({
  projects,
  onSaveProjects,
  onBack,
  onToast,
}: {
  projects: ContractorProject[];
  onSaveProjects: (items: ContractorProject[]) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const addProject = () => {
    if (!name.trim()) {
      onToast('أدخل اسم المشروع أولاً.', 'error');
      return;
    }
    const next: ContractorProject = {
      id: String(Date.now()),
      name: name.trim(),
      client: client.trim() || 'عميل عام',
      location: location.trim() || 'غير محدد',
      budget: Math.max(0, parseFloat(budget) || 0),
      spent: 0,
      progress: 0,
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
    onSaveProjects([next, ...projects]);
    setName(''); setClient(''); setLocation(''); setBudget(''); setShowAdd(false);
    onToast('تمت إضافة المشروع بنجاح.', 'success');
  };

  const updateProgress = (id: string, progress: number) => {
    onSaveProjects(
      projects.map((p) =>
        p.id === id
          ? {
              ...p,
              progress,
              status: progress >= 100 ? 'completed' : 'active',
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="مقاولاتي"
        subtitle="إدارة المشاريع، الميزانيات، ونسب الإنجاز"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="gold-btn min-h-[42px] px-4 rounded-xl text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>مشروع جديد</span>
          </button>
        }
      />

      {showAdd && (
        <div className="gold-card rounded-2xl p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اسم المشروع"
              className="surface-input min-h-[44px] rounded-xl px-3.5 text-sm"
            />
            <input
              value={client}
              onChange={(e) => setClient(e.target.value)}
              placeholder="العميل / المالك"
              className="surface-input min-h-[44px] rounded-xl px-3.5 text-sm"
            />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="الموقع"
              className="surface-input min-h-[44px] rounded-xl px-3.5 text-sm"
            />
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="الميزانية التقديرية"
              dir="ltr"
              className="surface-input min-h-[44px] rounded-xl px-3.5 font-mono text-sm"
            />
          </div>
          <button
            type="button"
            onClick={addProject}
            className="gold-btn w-full min-h-[44px] rounded-xl text-sm cursor-pointer"
          >
            حفظ المشروع
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((p) => (
          <div key={p.id} className="gold-card rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-[#faf4e6] truncate">{p.name}</h2>
                <p className="text-xs text-[#bfb191] mt-0.5">
                  {p.client} · {p.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSaveProjects(projects.filter((x) => x.id !== p.id))}
                className="text-[#96896d] hover:text-red-400 p-1.5 cursor-pointer"
                aria-label="حذف المشروع"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#e2b859]/12 tabular-nums">
              <div>
                <span className="text-[#96896d] block">الميزانية</span>
                <span className="font-mono font-bold text-sm text-[#fae8b2]">
                  {formatNumber(p.budget, 0)}
                </span>
              </div>
              <div>
                <span className="text-[#96896d] block">الحالة</span>
                <span className="font-display font-semibold text-sm text-[#e2b859]">
                  {p.status === 'completed' ? 'مكتمل' : 'قيد التنفيذ'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#bfb191]">نسبة الإنجاز</span>
                <span className="font-mono font-bold text-[#fae8b2] tabular-nums">{p.progress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={p.progress}
                onChange={(e) => updateProgress(p.id, Number(e.target.value))}
                className="w-full accent-[#d4a64a] cursor-pointer"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PdfReportScreen({
  settings,
  records,
  gpsPoints,
  onBack,
}: {
  settings: AppSettings;
  records: SavedRecord[];
  gpsPoints: GpsPoint[];
  onBack: () => void;
}) {
  const [reportTitle, setReportTitle] = useState('التقرير الهندسي الشامل للموقع');
  const [engineerName] = useState('م. علاء - العبقري العربي AI');
  const [notes, setNotes] = useState('تم إعداد هذا التقرير آلياً بواسطة تطبيق العبقري العربي - علاء AI.');

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <div className="no-print">
        <ScreenHeader
          title="تقارير PDF"
          subtitle="إنشاء ومعاينة وتصدير التقارير الهندسية للطباعة أو الحفظ كـ PDF"
          onBack={onBack}
          action={
            <button
              type="button"
              onClick={() => window.print()}
              className="gold-btn min-h-[44px] px-5 rounded-xl text-sm flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / حفظ PDF</span>
            </button>
          }
        />

        <div className="gold-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <input
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="عنوان التقرير"
            className="surface-input min-h-[44px] rounded-xl px-3.5 text-sm"
          />
          <div className="surface-input min-h-[44px] rounded-xl px-3.5 text-sm flex items-center text-[#fae8b2] font-display font-semibold">
            {engineerName}
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="ملاحظات إضافية"
            className="surface-input sm:col-span-2 rounded-xl p-3 text-sm"
          />
        </div>
      </div>

      {/* Printable sheet */}
      <div className="print-surface rounded-2xl bg-[#14110b] border border-[#e2b859]/30 p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between border-b border-[#e2b859]/30 pb-4">
          <div>
            <h2 className="font-display font-extrabold text-2xl text-[#fae8b2]">{reportTitle}</h2>
            <p className="text-sm text-[#bfb191] mt-1">{settings.companyName}</p>
          </div>
          <div className="text-left text-xs text-[#bfb191] font-mono">
            <div>{engineerName}</div>
            <div>{new Date().toLocaleDateString('ar-EG')}</div>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#ece1c6]">{notes}</p>

        <div>
          <h3 className="font-display font-bold text-base text-[#e2b859] mb-3">
            النتائج والحسابات المحفوظة ({records.length})
          </h3>
          {records.length === 0 ? (
            <p className="text-sm text-[#96896d]">لا توجد حسابات محفوظة حتى الآن.</p>
          ) : (
            <div className="divide-y divide-[#e2b859]/15 text-sm">
              {records.map((r) => (
                <div key={r.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-[#faf4e6]">{r.title}</p>
                    <p className="text-xs text-[#bfb191] mt-0.5">{r.details}</p>
                  </div>
                  <span className="font-mono font-semibold text-[#fae8b2] shrink-0">{r.summary}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className="font-display font-bold text-base text-[#e2b859] mb-3">
            نقاط الرفع المساحي GPS ({gpsPoints.length})
          </h3>
          {gpsPoints.length === 0 ? (
            <p className="text-sm text-[#96896d]">لا توجد نقاط GPS مسجلة حتى الآن.</p>
          ) : (
            <table className="w-full text-xs font-mono text-right tabular-nums">
              <thead className="border-b border-[#e2b859]/25 text-[#e2b859]">
                <tr>
                  <th className="py-2">النقطة</th>
                  <th className="py-2">الكود</th>
                  <th className="py-2">Lat</th>
                  <th className="py-2">Lng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2b859]/12">
                {gpsPoints.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2">{p.name}</td>
                    <td className="py-2">{p.code}</td>
                    <td className="py-2" dir="ltr">{p.lat.toFixed(6)}</td>
                    <td className="py-2" dir="ltr">{p.lng.toFixed(6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export function FilesManagerScreen({
  records,
  cadFiles,
  onDeleteRecord,
  onDeleteCadFile,
  onOpenCadInStudio,
  onBack,
  onToast,
}: {
  records: SavedRecord[];
  cadFiles: CadFileRecord[];
  onDeleteRecord: (id: string) => void;
  onDeleteCadFile: (id: string) => void;
  onOpenCadInStudio: (f: CadFileRecord) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [filter, setFilter] = useState<'all' | 'cad' | 'calc'>('all');

  const exportBackup = () => {
    const payload = JSON.stringify({ records, cadFiles, exportedAt: new Date().toISOString() }, null, 2);
    downloadTextFile('alaa-ai-files-backup.json', payload, 'application/json');
    onToast('تم حفظ نسخة احتياطية من ملفاتك على الهاتف.', 'success');
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="ملفاتي"
        subtitle="جميع رسومات AutoCAD والنتائج الهندسية المحفوظة محلياً"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={exportBackup}
            className="gold-outline-btn min-h-[42px] px-4 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>حفظ نسخة على الهاتف</span>
          </button>
        }
      />

      <div className="flex items-center gap-2">
        {[
          { id: 'all' as const, label: `الكل (${records.length + cadFiles.length})` },
          { id: 'cad' as const, label: `رسومات AutoCAD (${cadFiles.length})` },
          { id: 'calc' as const, label: `الحسابات والتقارير (${records.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-display font-semibold cursor-pointer ${
              filter === t.id ? 'gold-btn' : 'bg-[#120f09] border border-[#e2b859]/25 text-[#ece1c6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(filter === 'all' || filter === 'cad') && (
        <div className="gold-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-[#f3d78a]">
            رسومات ومخططات AutoCAD المحفوظة ({cadFiles.length})
          </h2>
          {cadFiles.length === 0 ? (
            <p className="text-sm text-[#96896d] py-3">لم تحفظ أي رسم بعد. افتح قسم AutoCAD لرسم وحفظ مخططاتك.</p>
          ) : (
            <div className="divide-y divide-[#e2b859]/12">
              {cadFiles.map((f) => (
                <div key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenCadInStudio(f)}
                    className="flex items-center gap-3 text-right min-w-0 flex-1 cursor-pointer hover:text-[#fae8b2]"
                  >
                    <FileCode2 className="w-5 h-5 text-[#e2b859] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm truncate">{f.name}</p>
                      <p className="text-xs text-[#96896d]">
                        {f.ext} · {formatBytes(f.size)} · {formatArabicDate(f.addedAt)}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {f.content && (
                      <button
                        type="button"
                        onClick={() => {
                          downloadTextFile(
                            f.name.endsWith('.dxf') ? f.name : `${f.name}.dxf`,
                            f.content || '',
                            'application/dxf'
                          );
                          onToast(`تم تنزيل ${f.name} على الهاتف.`, 'success');
                        }}
                        className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تنزيل</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteCadFile(f.id)}
                      className="min-w-[38px] min-h-[38px] rounded-lg text-[#96896d] hover:text-red-400 flex items-center justify-center cursor-pointer"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(filter === 'all' || filter === 'calc') && (
        <div className="gold-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-[#f3d78a]">
            النتائج والتقارير المحفوظة ({records.length})
          </h2>
          {records.length === 0 ? (
            <p className="text-sm text-[#96896d] py-3">لا توجد نتائج محفوظة بعد.</p>
          ) : (
            <div className="divide-y divide-[#e2b859]/12">
              {records.map((r) => (
                <div key={r.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-[#faf4e6]">{r.title}</p>
                    <p className="font-mono text-sm text-[#fae8b2] mt-0.5">{r.summary}</p>
                    <p className="text-xs text-[#bfb191] mt-0.5 line-clamp-2">{r.details}</p>
                    <p className="text-[11px] text-[#96896d] mt-1">{formatArabicDate(r.createdAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(r.id)}
                    className="min-w-[38px] min-h-[38px] rounded-lg text-[#96896d] hover:text-red-400 flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SettingsScreen({
  settings,
  onSaveSettings,
  onClearAll,
  onExportAll,
  onImportAll,
  onBack,
  onToast,
}: {
  settings: AppSettings;
  onSaveSettings: (s: AppSettings) => void;
  onClearAll: () => void;
  onExportAll: () => void;
  onImportAll: (file: File) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  return (
    <div className="animate-panel max-w-2xl mx-auto space-y-5">
      <ScreenHeader
        title="الإعدادات"
        subtitle="بيانات المكتب، النسخ الاحتياطي، وتحميل ملف HTML المستقل"
        onBack={onBack}
      />

      <div className="gold-card rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-bold text-base text-[#f3d78a]">بيانات المكتب والمصمم</h2>
        <div className="rounded-xl bg-[#0b0a07] border border-[#e2b859]/25 px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-[#bfb191]">اسم المصمم والمطور (ثابت)</span>
          <span className="font-display font-bold text-sm text-[#fae8b2]">العبقري العربي - علاء</span>
        </div>
        <label className="block">
          <span className="text-xs text-[#bfb191] block mb-1">اسم المكتب أو الشركة (يظهر في تقارير PDF)</span>
          <input
            value={settings.companyName}
            onChange={(e) => onSaveSettings({ ...settings, companyName: e.target.value })}
            className="surface-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
          />
        </label>
      </div>

      {/* Standalone HTML single file download */}
      <div className="gold-card rounded-2xl p-5 space-y-3">
        <h2 className="font-display font-bold text-base text-[#f3d78a]">ملف HTML المستقل الواحد</h2>
        <p className="text-xs sm:text-sm text-[#bfb191] leading-relaxed">
          حمّل التطبيق بالكامل في ملف HTML واحد يجمع التصميم والبرمجة معاً ليعمل مباشرة عند فتحه في أي متصفح على الهاتف أو الكمبيوتر بدون إنترنت.
        </p>
        <a
          href="/alaa-ai-single-file.html"
          download="alaa-ai-arabic-genius.html"
          onClick={() => onToast('بدأ تنزيل ملف HTML الكامل.', 'success')}
          className="gold-btn w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-sm"
        >
          <Download className="w-4 h-4" />
          <span>تحميل التطبيق في ملف HTML واحد</span>
        </a>
      </div>

      <div className="gold-card rounded-2xl p-5 space-y-3">
        <h2 className="font-display font-bold text-base text-[#f3d78a]">النسخ الاحتياطي وإدارة البيانات</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={onExportAll}
            className="gold-outline-btn min-h-[44px] rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير نسخة كاملة</span>
          </button>
          <label className="gold-outline-btn min-h-[44px] rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>استعادة نسخة</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportAll(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[44px] rounded-xl border border-red-500/40 bg-red-950/25 text-red-200 hover:bg-red-950/45 text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>مسح البيانات</span>
          </button>
        </div>
      </div>
    </div>
  );
}
