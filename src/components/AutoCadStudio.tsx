import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Hand,
  MousePointer2,
  Minus,
  Square,
  Circle,
  Pentagon,
  Dot,
  Type,
  Ruler,
  Eraser,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Upload,
  Download,
  Save,
  Layers,
  Grid3x3,
  Plus,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Compass,
  Copy,
  FlipHorizontal2,
  Terminal,
  Move,
  RotateCw,
  Scaling,
  ArrowRight,
  SlidersHorizontal,
  X,
  FilePlus2,
  Printer,
  Crosshair,
  Hexagon,
  Spline,
  Scissors,
  CornerUpRight,
  Grid2x2,
  Ungroup,
  BoxSelect,
  Cloud,
  Table,
  Link2,
  List,
  Hash,
  Sparkles,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  CircleDot,
  Filter,
  Split,
  Share2,
  FileText,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  Palette,
  Search,
  ClipboardCopy,
  ClipboardPaste,
  RotateCcw,
} from 'lucide-react';
import { CadFileRecord } from '../types';
import {
  computeBounds,
  DxfEntity,
  exportEntitiesToDxf,
  nextCadId,
  parseAsciiDxf,
  parseDxfBuffer,
  ParsedDxf,
  SAMPLE_FLOORPLAN_DXF,
} from '../utils/dxfParser';
import {
  CAD_CLIPBOARD_LOCAL_KEY,
  CAD_SYNC_CHANNEL,
  clearCadWorkspaceDb,
  getUnitScaleToMeters,
  getUnitShortLabel,
  loadCadClipboardDb,
  loadCadWorkspaceDb,
  readLocalClipboardFast,
  saveCadClipboardDb,
  saveCadWorkspaceDb,
  SavedCadTab,
} from '../utils/cadWorkspaceDb';
import {
  adaptInkForBackground,
  lineweightToPx,
  resolveLineDash,
} from '../utils/aciColors';
import {
  applyPolarTracking,
  computeEntityArea,
  computeEntityLength,
  computeExtendLine,
  computeFilletLines,
  computeTrimLine,
  entityMatchesBox,
  explodeEntityToLines,
  findNearestOsnap,
  makeHatchLines,
  OsnapHit,
  parseCadCoordinate,
} from '../utils/cadGeometry';
import {
  BUILT_IN_BLOCKS,
  BuiltInBlockId,
  cloneEntityWithId,
  computeBreakLine,
  computeChamferLines,
  computeDivideOrMeasure,
  computeJoinEntities,
  computeLengthenLine,
  computeOverkill,
  computePolarArray,
  computeRectArray,
  makeAngularDimEntities,
  makeBlockEntities,
  makeCoordTableEntities,
  makeDonutEntities,
  makeLeaderEntities,
  makeLinearOrthoDim,
  makeRevCloudPoints,
  makeSplinePoints,
  makeXline,
} from '../utils/cadExtras';
import { downloadTextFile, formatBytes, formatNumber } from '../utils/storage';
import {
  computeFullBounds,
  downloadBlob,
  exportCoordsTable,
  exportDrawingToPdfBlob,
  exportEntitiesToSvg,
  ExportFormat,
  loadImageToUnderlay,
  parseProjectJson,
  parseSurveyTextToEntities,
  parseSvgToEntities,
  renderDrawingToBlob,
  renderPdfPageToUnderlay,
  shareBlobOnPhone,
  UnderlaySheet,
} from '../utils/cadFileIO';
import { parseDwgBuffer } from '../utils/dwgReader';
import {
  computePointRadiusPx,
  DEFAULT_POINT_STYLE,
  drawCadPointOnCanvas,
  PointStyleConfig,
  PTYPE_OPTIONS,
} from '../utils/cadPointStyle';
import { AutoCadEmblem, PortraitAvatar } from './UiPrimitives';

type CadTool =
  | 'pan'
  | 'select'
  | 'winselect'
  | 'line'
  | 'polyline'
  | 'xline'
  | 'ray'
  | 'spline'
  | 'rect'
  | 'circle'
  | 'arc'
  | 'ellipse'
  | 'polygon'
  | 'donut'
  | 'revcloud'
  | 'point'
  | 'divide'
  | 'measure'
  | 'text'
  | 'mtext'
  | 'leader'
  | 'dim'
  | 'dimlinear'
  | 'dimcontinue'
  | 'dimradius'
  | 'dimdiameter'
  | 'dimangular'
  | 'table'
  | 'id'
  | 'list'
  | 'block'
  | 'hatch'
  | 'trim'
  | 'extend'
  | 'fillet'
  | 'chamfer'
  | 'break'
  | 'join'
  | 'lengthen'
  | 'matchprop'
  | 'explode'
  | 'offset'
  | 'move'
  | 'copy'
  | 'align'
  | 'rotate'
  | 'scale'
  | 'mirror'
  | 'stretch'
  | 'arrayrect'
  | 'arraypolar'
  | 'solid'
  | 'layoff'
  | 'dist'
  | 'area'
  | 'erase';

type RibbonTab = 'home' | 'modify' | 'annotate' | 'insert' | 'tools' | 'layers' | 'view' | 'output';

interface CadCmdDef {
  cmd: string;
  alias: string;
  label: string;
  syntax: string;
}

const CAD_COMMANDS: CadCmdDef[] = [
  { cmd: 'LINE', alias: 'L', label: 'رسم خط متواصل', syntax: 'L x1,y1 x2,y2 | @dx,dy | @len<ang' },
  { cmd: 'POLYLINE', alias: 'PL', label: 'رسم خط متعدد', syntax: 'PL (على اللوحة)' },
  { cmd: 'XLINE', alias: 'XL', label: 'خط إنشاء لا نهائي (Construction)', syntax: 'XL (نقطتين)' },
  { cmd: 'RAY', alias: 'RAY', label: 'شعاع نصف لا نهائي', syntax: 'RAY (نقطتين)' },
  { cmd: 'SPLINE', alias: 'SPL', label: 'منحنى سبلاين ناعم', syntax: 'SPL (عدة نقاط ثم Enter)' },
  { cmd: 'RECTANG', alias: 'REC', label: 'رسم مستطيل', syntax: 'REC x1,y1 x2,y2' },
  { cmd: 'CIRCLE', alias: 'C', label: 'رسم دائرة', syntax: 'C cx,cy r' },
  { cmd: 'ARC', alias: 'A', label: 'رسم قوس', syntax: 'A cx,cy r' },
  { cmd: 'ELLIPSE', alias: 'EL', label: 'رسم شكل بيضاوي', syntax: 'EL cx,cy rx,ry' },
  { cmd: 'POLYGON', alias: 'POL', label: 'مضلع منتظم (سداسي/خماسي)', syntax: 'POL cx,cy r sides' },
  { cmd: 'DONUT', alias: 'DO', label: 'حلقة مفرغة (Donut)', syntax: 'DO [rIn rOut]' },
  { cmd: 'REVCLOUD', alias: 'REVCLOUD', label: 'سحابة مراجعة هندسية', syntax: 'REVCLOUD (ركنين)' },
  { cmd: 'POINT', alias: 'PO', label: 'إضافة نقطة', syntax: 'PO x,y' },
  { cmd: 'PTYPE', alias: 'DDPTYPE', label: 'شكل وحجم النقاط (Point Style)', syntax: 'PTYPE | PDMODE n | PDSIZE s' },
  { cmd: 'PDMODE', alias: 'PDMODE', label: 'تغيير رمز النقطة (0-99)', syntax: 'PDMODE 35' },
  { cmd: 'PDSIZE', alias: 'PDSIZE', label: 'تغيير حجم النقطة (% أو m)', syntax: 'PDSIZE 3' },
  { cmd: 'DIVIDE', alias: 'DIV', label: 'تقسيم عنصر لأجزاء متساوية', syntax: 'DIV [count]' },
  { cmd: 'MEASURE', alias: 'ME', label: 'توزيع نقاط بمسافة ثابتة', syntax: 'ME [step]' },
  { cmd: 'TEXT', alias: 'T', label: 'إضافة نص', syntax: 'T x,y النص' },
  { cmd: 'MTEXT', alias: 'MT', label: 'نص متعدد الأسطر', syntax: 'MT' },
  { cmd: 'LEADER', alias: 'LE', label: 'سهم ملاحظة (Leader / MLeader)', syntax: 'LE (رأس السهم ثم الذيل)' },
  { cmd: 'DIMLINEAR', alias: 'DLI', label: 'بُعد أفقي/رأسي متعامد', syntax: 'DLI (نقطتين)' },
  { cmd: 'DIMALIGNED', alias: 'DAL', label: 'بُعد مائل موازي (Aligned Dim)', syntax: 'DAL x1,y1 x2,y2' },
  { cmd: 'DIMCONTINUE', alias: 'DCO', label: 'أبعاد متسلسلة متواصلة', syntax: 'DCO' },
  { cmd: 'DIMRADIUS', alias: 'DRA', label: 'قياس نصف قطر دائرة/قوس', syntax: 'DRA (اختر دائرة)' },
  { cmd: 'DIMDIAMETER', alias: 'DDI', label: 'قياس قطر دائرة/قوس', syntax: 'DDI (اختر دائرة)' },
  { cmd: 'DIMANGULAR', alias: 'DAN', label: 'قياس الزاوية بين خطين', syntax: 'DAN (اختر خطين)' },
  { cmd: 'TABLE', alias: 'TB', label: 'إدراج جدول إحداثيات/ملخص', syntax: 'TB' },
  { cmd: 'ID', alias: 'ID', label: 'قراءة وختم إحداثيات نقطة (E,N)', syntax: 'ID' },
  { cmd: 'LIST', alias: 'LI', label: 'عرض تقرير هندسي كامل للعنصر', syntax: 'LI' },
  { cmd: 'INSERT', alias: 'I', label: 'إدراج بلوك هندسي', syntax: 'I [DOOR|COLUMN|NORTH|...]' },
  { cmd: 'HATCH', alias: 'H', label: 'تهشير ANSI31 داخل شكل مغلق', syntax: 'H (اختر شكل مغلق أو دائرة)' },
  { cmd: 'TRIM', alias: 'TR', label: 'قص الخط عند التقاطع (Trim)', syntax: 'TR (انقر على الجزء المراد قصه)' },
  { cmd: 'EXTEND', alias: 'EX', label: 'تمديد الخط لأقرب حد (Extend)', syntax: 'EX (انقر قرب طرف الخط)' },
  { cmd: 'FILLET', alias: 'F', label: 'عمل زاوية أو كيرف بين خطين', syntax: 'F [radius]' },
  { cmd: 'CHAMFER', alias: 'CHA', label: 'شطف زاوية بين خطين (Chamfer)', syntax: 'CHA [dist]' },
  { cmd: 'BREAK', alias: 'BR', label: 'كسر الخط إلى جزئين (Break)', syntax: 'BR [gap]' },
  { cmd: 'JOIN', alias: 'J', label: 'دمج خطين/مضلعين في Polyline', syntax: 'J (اختر عنصرين)' },
  { cmd: 'LENGTHEN', alias: 'LEN', label: 'تطويل/تقصير خط بقيمة delta', syntax: 'LEN [delta]' },
  { cmd: 'MATCHPROP', alias: 'MA', label: 'نسخ خصائص الطبقة واللون', syntax: 'MA' },
  { cmd: 'ARRAYRECT', alias: 'AR', label: 'مصفوفة مستطيلة (Rows × Cols)', syntax: 'AR' },
  { cmd: 'ARRAYPOLAR', alias: 'ARP', label: 'مصفوفة دائرية حول نقطة', syntax: 'ARP' },
  { cmd: 'EXPLODE', alias: 'X', label: 'تفجير المضلع إلى خطوط مفردة', syntax: 'X (اختر مضلع)' },
  { cmd: 'ALIGN', alias: 'AL', label: 'محاذاة كائن بين نقطتين (Align)', syntax: 'AL (اختر عنصر ثم S1->D1, S2->D2)' },
  { cmd: 'MOVE', alias: 'M', label: 'تحريك عنصر محدد', syntax: 'M dx,dy' },
  { cmd: 'COPY', alias: 'CO', label: 'نسخ عنصر محدد', syntax: 'CO dx,dy' },
  { cmd: 'OFFSET', alias: 'O', label: 'عمل موازي (Offset)', syntax: 'O dist' },
  { cmd: 'STRETCH', alias: 'S', label: 'شد وتعديل رؤوس العنصر (Stretch)', syntax: 'S' },
  { cmd: 'ROTATE', alias: 'RO', label: 'تدوير العنصر المحدد', syntax: 'RO angleDeg' },
  { cmd: 'SCALE', alias: 'SC', label: 'تكبير/تصغير العنصر', syntax: 'SC factor' },
  { cmd: 'MIRROR', alias: 'MI', label: 'عكس أفقي للعنصر', syntax: 'MI' },
  { cmd: 'PEDIT', alias: 'PE', label: 'تعديل إغلاق/فتح المضلع', syntax: 'PE' },
  { cmd: 'OVERKILL', alias: 'OV', label: 'حذف الخطوط والنقاط المكررة', syntax: 'OV' },
  { cmd: 'PURGE', alias: 'PU', label: 'تنظيف الطبقات الفارغة', syntax: 'PU' },
  { cmd: 'QSELECT', alias: 'QS', label: 'تحديد سريع حسب النوع/الطبقة', syntax: 'QS' },
  { cmd: 'SELECTSIMILAR', alias: 'SS', label: 'تحديد كل العناصر المشابهة', syntax: 'SS' },
  { cmd: 'ISOLATE', alias: 'ISO', label: 'عزل طبقة العنصر المحدد', syntax: 'ISO' },
  { cmd: 'UNISOLATE', alias: 'UNISO', label: 'إظهار جميع الطبقات المعزولة', syntax: 'UNISO' },
  { cmd: 'ERASE', alias: 'E', label: 'حذف المحدد أو الكل', syntax: 'E | E ALL' },
  { cmd: 'SELECTALL', alias: 'ALL', label: 'تحديد كل العناصر', syntax: 'ALL' },
  { cmd: 'DIST', alias: 'DI', label: 'قياس مسافة وزاوية', syntax: 'DI (نقطتين)' },
  { cmd: 'AREA', alias: 'AA', label: 'حساب مساحة مضلع', syntax: 'AA (نقاط)' },
  { cmd: 'ZOOM', alias: 'Z', label: 'ملاءمة الشاشة (Zoom Extents)', syntax: 'Z | ZE' },
  { cmd: 'UNDO', alias: 'U', label: 'تراجع عن آخر عملية', syntax: 'U' },
  { cmd: 'REDO', alias: 'REDO', label: 'إعادة آخر تراجع', syntax: 'REDO' },
  { cmd: 'GRID', alias: 'F7', label: 'إظهار/إخفاء الشبكة', syntax: 'GRID' },
  { cmd: 'ORTHO', alias: 'F8', label: 'تشغيل/إيقاف التعامد 90°', syntax: 'ORTHO' },
  { cmd: 'OSNAP', alias: 'F3', label: 'التقاط النهاية/المنتصف/التقاطع', syntax: 'OSNAP' },
  { cmd: 'POLAR', alias: 'F10', label: 'التتبع القطبي 45°/90°', syntax: 'POLAR' },
  { cmd: 'LAYER', alias: 'LA', label: 'فتح مدير الطبقات', syntax: 'LA' },
  { cmd: 'LAYOUT', alias: 'LAYOUT', label: 'التبديل لورقة الطباعة (Layout1)', syntax: 'LAYOUT | MODEL' },
  { cmd: 'MODEL', alias: 'MODEL', label: 'العودة لفضاء الرسم (Model)', syntax: 'MODEL' },
  { cmd: 'XYZ', alias: 'XYZ', label: 'تصدير إحداثيات النقاط CSV', syntax: 'XYZ' },
  { cmd: 'NEW', alias: 'NEW', label: 'فتح لوحة رسم جديدة', syntax: 'NEW' },
  { cmd: 'SAVE', alias: 'SAVE', label: 'حفظ ملف DXF للهاتف', syntax: 'SAVE' },
  { cmd: 'REGEN', alias: 'RE', label: 'إعادة توليد ورسم اللوحة', syntax: 'RE' },
  { cmd: 'OPEN', alias: 'OPEN', label: 'فتح ملف DWG / DXF / PDF', syntax: 'OPEN' },
  { cmd: 'EXPORT', alias: 'PLOT', label: 'حفظ ومشاركة بجميع الصيغ', syntax: 'EXPORT | PDF | SVG | PNG' },
  { cmd: 'PNG', alias: 'PNG', label: 'تصدير صورة المخطط PNG', syntax: 'PNG' },
  { cmd: 'COLOR', alias: 'COL', label: 'تغيير لون العنصر المحدد أو لون الرسم', syntax: 'COL [#hex|red|bylayer]' },
  { cmd: 'CHPROP', alias: 'CH', label: 'تعديل الخصائص (لون/طبقة/خط/سُمك)', syntax: 'CH' },
  { cmd: 'PROPERTIES', alias: 'PR', label: 'فتح/إغلاق لوحة الخصائص', syntax: 'PR | MO' },
  { cmd: 'SETBYLAYER', alias: 'SBL', label: 'إرجاع لون وخط المحدد للطبقة', syntax: 'SBL' },
  { cmd: 'SOLID', alias: 'SO', label: 'رسم مستطيل ملوّن مصمت (Solid Fill)', syntax: 'SO (ركنين)' },
  { cmd: 'LAYOFF', alias: 'LO', label: 'إخفاء طبقة العنصر المنقور عليه', syntax: 'LO' },
  { cmd: 'COPYBASE', alias: 'CB', label: 'نسخ العناصر للحافظة (تشتغل بين اللوحات)', syntax: 'CB' },
  { cmd: 'PASTECLIP', alias: 'PASTE', label: 'لصق العناصر المنسوخة بإزاحة بسيطة', syntax: 'PASTE' },
  { cmd: 'PASTEORIG', alias: 'PCAL', label: 'لصق بنفس الإحداثيات الأصلية (Paste Calibrate)', syntax: 'PCAL | PASTEORIG' },
  { cmd: 'FIND', alias: 'FI', label: 'بحث وتحديد النصوص داخل اللوحة', syntax: 'FIND نص' },
  { cmd: 'TEXTEDIT', alias: 'ED', label: 'تعديل النص المحدد مباشرة', syntax: 'ED' },
  { cmd: 'REVERSE', alias: 'REV', label: 'عكس اتجاه نقاط الـ Polyline', syntax: 'REV' },
  { cmd: 'FLATTEN', alias: 'FLAT', label: 'تصفير الارتفاعات Z لكل اللوحة', syntax: 'FLAT' },
  { cmd: 'OOPS', alias: 'OOPS', label: 'استرجاع آخر عناصر تم حذفها', syntax: 'OOPS' },
  { cmd: 'HELP', alias: 'HELP', label: 'عرض جميع الأوامر', syntax: 'HELP' },
];

const LAYER_PALETTE = ['#f3d78a', '#ef4444', '#38bdf8', '#4ade80', '#a78bfa', '#fb923c', '#f472b6', '#faf4e6'];
const DEFAULT_LAYER_COLORS: Record<string, string> = {
  WALLS: '#f3d78a',
  COLUMNS: '#ef4444',
  DOORS: '#38bdf8',
  FURNITURE: '#a78bfa',
  DIMENSIONS: '#4ade80',
  LABELS: '#faf4e6',
  POINTS: '#ef4444',
  PT_ID: '#facc15',
  ELEV: '#4ade80',
  CODES: '#22d3ee',
  DRAW: '#f3d78a',
  HATCH: '#94a3b8',
  '0': '#ffffff',
};

const CAD_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#ef4444', label: 'أحمر' },
  { hex: '#facc15', label: 'أصفر' },
  { hex: '#22c55e', label: 'أخضر' },
  { hex: '#06b6d4', label: 'سماوي' },
  { hex: '#3b82f6', label: 'أزرق' },
  { hex: '#d946ef', label: 'ماجنتا' },
  { hex: '#ffffff', label: 'أبيض' },
  { hex: '#94a3b8', label: 'رمادي' },
  { hex: '#f97316', label: 'برتقالي' },
  { hex: '#84cc16', label: 'ليموني' },
  { hex: '#e2b859', label: 'ذهبي' },
  { hex: '#a855f7', label: 'بنفسجي' },
  { hex: '#b45309', label: 'بني' },
  { hex: '#f472b6', label: 'وردي' },
  { hex: '#14b8a6', label: 'تركواز' },
  { hex: '#111827', label: 'أسود' },
];

const CAD_LINETYPES = ['ByLayer', 'CONTINUOUS', 'DASHED', 'HIDDEN', 'CENTER', 'DASHDOT', 'PHANTOM', 'DOT'] as const;
const CAD_LINEWEIGHTS: Array<{ val: number; label: string }> = [
  { val: -1, label: 'ByLayer' },
  { val: 9, label: '0.09 mm' },
  { val: 15, label: '0.15 mm' },
  { val: 25, label: '0.25 mm' },
  { val: 35, label: '0.35 mm' },
  { val: 50, label: '0.50 mm' },
  { val: 70, label: '0.70 mm' },
  { val: 100, label: '1.00 mm' },
  { val: 140, label: '1.40 mm' },
];

const NAMED_CAD_COLORS: Record<string, string> = {
  RED: '#ef4444',
  YELLOW: '#facc15',
  GREEN: '#22c55e',
  CYAN: '#06b6d4',
  BLUE: '#3b82f6',
  MAGENTA: '#d946ef',
  WHITE: '#ffffff',
  GRAY: '#94a3b8',
  GREY: '#94a3b8',
  ORANGE: '#f97316',
  GOLD: '#e2b859',
  PURPLE: '#a855f7',
  PINK: '#f472b6',
  TEAL: '#14b8a6',
  BROWN: '#b45309',
  BLACK: '#111827',
};

function distToEntity(e: DxfEntity, x: number, y: number): number {
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(x - x1, y - y1);
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq));
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  if (e.type === 'LINE') return seg(e.x1, e.y1, e.x2, e.y2);
  if (e.type === 'CIRCLE') {
    const distFromCenter = Math.hypot(x - e.cx, y - e.cy);
    return distFromCenter <= e.r * 0.25 ? 0 : Math.abs(distFromCenter - e.r);
  }
  if (e.type === 'ARC') return Math.abs(Math.hypot(x - e.cx, y - e.cy) - e.r);
  if (e.type === 'POINT') return Math.hypot(x - e.x, y - e.y);
  if (e.type === 'TEXT') {
    const estW = Math.max(e.h * 1.5, (e.text?.length || 2) * e.h * 0.62);
    const dx = Math.max(e.x - x, 0, x - (e.x + estW));
    const dy = Math.max(e.y - e.h * 0.25 - y, 0, y - (e.y + e.h * 1.15));
    return Math.hypot(dx, dy);
  }
  let best = Infinity;
  for (let i = 0; i < e.points.length - 1; i++) {
    best = Math.min(best, seg(e.points[i].x, e.points[i].y, e.points[i + 1].x, e.points[i + 1].y));
  }
  if (e.closed && e.points.length > 2) {
    const a = e.points[e.points.length - 1];
    const b = e.points[0];
    best = Math.min(best, seg(a.x, a.y, b.x, b.y));
  }
  return best;
}

function getEntityCenter(e: DxfEntity): { x: number; y: number } {
  if (e.type === 'LINE') return { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 };
  if (e.type === 'CIRCLE' || e.type === 'ARC') return { x: e.cx, y: e.cy };
  if (e.type === 'POINT' || e.type === 'TEXT') return { x: e.x, y: e.y };
  const n = Math.max(1, e.points.length);
  return {
    x: e.points.reduce((s, p) => s + p.x, 0) / n,
    y: e.points.reduce((s, p) => s + p.y, 0) / n,
  };
}

function translateEntity(e: DxfEntity, dx: number, dy: number): DxfEntity {
  if (e.type === 'LINE') return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy };
  if (e.type === 'CIRCLE' || e.type === 'ARC') return { ...e, cx: e.cx + dx, cy: e.cy + dy };
  if (e.type === 'POINT' || e.type === 'TEXT') return { ...e, x: e.x + dx, y: e.y + dy };
  return {
    ...e,
    points: e.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    holes: e.holes ? e.holes.map((h) => h.map((p) => ({ x: p.x + dx, y: p.y + dy }))) : undefined,
  };
}

/** Scales an entity around the World Origin (0,0) for exact unit conversion (e.g. mm <-> m) without shifting position! */
function scaleEntityFromOrigin(e: DxfEntity, f: number): DxfEntity {
  if (!Number.isFinite(f) || f <= 0 || Math.abs(f - 1) < 1e-12) return e;
  if (e.type === 'LINE') return { ...e, x1: e.x1 * f, y1: e.y1 * f, x2: e.x2 * f, y2: e.y2 * f };
  if (e.type === 'CIRCLE' || e.type === 'ARC') return { ...e, cx: e.cx * f, cy: e.cy * f, r: e.r * f };
  if (e.type === 'POINT') return { ...e, x: e.x * f, y: e.y * f, z: e.z !== undefined ? e.z * f : undefined };
  if (e.type === 'TEXT') return { ...e, x: e.x * f, y: e.y * f, h: Math.max(1e-6, e.h * f), width: e.width !== undefined ? e.width * f : undefined };
  return {
    ...e,
    points: e.points.map((p) => ({ x: p.x * f, y: p.y * f })),
    holes: e.holes ? e.holes.map((h) => h.map((p) => ({ x: p.x * f, y: p.y * f }))) : undefined,
  };
}

function rotateEntity(e: DxfEntity, angleDeg: number): DxfEntity {
  const c = getEntityCenter(e);
  const rad = (angleDeg * Math.PI) / 180;
  const rot = (px: number, py: number) => ({
    x: c.x + (px - c.x) * Math.cos(rad) - (py - c.y) * Math.sin(rad),
    y: c.y + (px - c.x) * Math.sin(rad) + (py - c.y) * Math.cos(rad),
  });
  if (e.type === 'LINE') {
    const a = rot(e.x1, e.y1);
    const b = rot(e.x2, e.y2);
    return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }
  if (e.type === 'ARC') return { ...e, startAngle: e.startAngle + angleDeg, endAngle: e.endAngle + angleDeg };
  if (e.type === 'POLYLINE') return { ...e, points: e.points.map((p) => rot(p.x, p.y)) };
  return e;
}

function scaleEntity(e: DxfEntity, factor: number): DxfEntity {
  const f = Math.max(0.05, factor);
  const c = getEntityCenter(e);
  const sc = (px: number, py: number) => ({ x: c.x + (px - c.x) * f, y: c.y + (py - c.y) * f });
  if (e.type === 'LINE') {
    const a = sc(e.x1, e.y1);
    const b = sc(e.x2, e.y2);
    return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }
  if (e.type === 'CIRCLE' || e.type === 'ARC') return { ...e, r: Math.max(0.05, e.r * f) };
  if (e.type === 'TEXT') return { ...e, h: Math.max(0.15, e.h * f) };
  if (e.type === 'POLYLINE') return { ...e, points: e.points.map((p) => sc(p.x, p.y)) };
  return e;
}

function mirrorEntityH(e: DxfEntity): DxfEntity {
  const c = getEntityCenter(e);
  const m = (px: number) => c.x - (px - c.x);
  if (e.type === 'LINE') return { ...e, x1: m(e.x1), x2: m(e.x2) };
  if (e.type === 'POLYLINE') return { ...e, points: e.points.map((p) => ({ x: m(p.x), y: p.y })) };
  return e;
}

function alignEntity(
  e: DxfEntity,
  s1: { x: number; y: number },
  d1: { x: number; y: number },
  s2: { x: number; y: number },
  d2: { x: number; y: number },
  scaleToFit: boolean
): DxfEntity {
  const sdx = s2.x - s1.x;
  const sdy = s2.y - s1.y;
  const ddx = d2.x - d1.x;
  const ddy = d2.y - d1.y;
  const sLen = Math.hypot(sdx, sdy);
  const dLen = Math.hypot(ddx, ddy);
  if (sLen < 1e-6 || dLen < 1e-6) {
    return translateEntity(e, d1.x - s1.x, d1.y - s1.y);
  }
  const ang = Math.atan2(ddy, ddx) - Math.atan2(sdy, sdx);
  const angDeg = (ang * 180) / Math.PI;
  const f = scaleToFit ? dLen / sLen : 1;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const mapPt = (px: number, py: number) => {
    const rx = (px - s1.x) * f;
    const ry = (py - s1.y) * f;
    return {
      x: d1.x + rx * cos - ry * sin,
      y: d1.y + rx * sin + ry * cos,
    };
  };
  if (e.type === 'LINE') {
    const a = mapPt(e.x1, e.y1);
    const b = mapPt(e.x2, e.y2);
    return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }
  if (e.type === 'CIRCLE') {
    const c = mapPt(e.cx, e.cy);
    return { ...e, cx: c.x, cy: c.y, r: Math.max(0.05, e.r * f) };
  }
  if (e.type === 'ARC') {
    const c = mapPt(e.cx, e.cy);
    return {
      ...e,
      cx: c.x,
      cy: c.y,
      r: Math.max(0.05, e.r * f),
      startAngle: e.startAngle + angDeg,
      endAngle: e.endAngle + angDeg,
    };
  }
  if (e.type === 'POINT') {
    const p = mapPt(e.x, e.y);
    return { ...e, x: p.x, y: p.y };
  }
  if (e.type === 'TEXT') {
    const p = mapPt(e.x, e.y);
    return { ...e, x: p.x, y: p.y, h: Math.max(0.15, e.h * f) };
  }
  return { ...e, points: e.points.map((p) => mapPt(p.x, p.y)) };
}

function offsetEntity(e: DxfEntity, d: number): DxfEntity | null {
  if (e.type === 'LINE') {
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const nx = (-dy / len) * d;
    const ny = (dx / len) * d;
    return { ...e, id: nextCadId('ln'), x1: e.x1 + nx, y1: e.y1 + ny, x2: e.x2 + nx, y2: e.y2 + ny };
  }
  if (e.type === 'CIRCLE') return { ...e, id: nextCadId('ci'), r: Math.max(0.1, e.r + d) };
  if (e.type === 'POLYLINE') return { ...e, id: nextCadId('pl'), points: e.points.map((p) => ({ x: p.x + d, y: p.y + d })) };
  return null;
}

function makePolygonPoints(cx: number, cy: number, r: number, sides = 6) {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < Math.max(3, Math.min(24, sides)); i++) {
    const a = (i / sides) * Math.PI * 2;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function makeEllipsePoints(cx: number, cy: number, rx: number, ry: number) {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return pts;
}

const readSavedCadClipboard = readLocalClipboardFast;

interface CadDrawingTab extends SavedCadTab {
  undoStack: DxfEntity[][];
  redoStack: DxfEntity[][];
  selectedIds: string[];
  pdfBytes: ArrayBuffer | null;
  pdfUrl: string | null;
  dwgInfo: { name: string; size: number; header: string } | null;
}

// Instant in-memory clipboard shared across ALL open CAD tabs & remounts (synced with IndexedDB)
let liveCadClipboard: {
  entities: DxfEntity[];
  layerColors: Record<string, string>;
  sourceFile: string;
  basePoint?: { x: number; y: number };
  insunits?: number;
  insbase?: { x: number; y: number };
  copiedAt: number;
} | null = null;

export function AutoCadStudioScreen({
  cadFiles,
  initialDxf,
  initialName,
  onConsumeInitial,
  onAddCadFile,
  onBack,
  onToast,
}: {
  cadFiles: CadFileRecord[];
  initialDxf?: string | null;
  initialName?: string | null;
  onConsumeInitial?: () => void;
  onAddCadFile: (f: CadFileRecord) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const initialParsed = useMemo(() => parseAsciiDxf(SAMPLE_FLOORPLAN_DXF), []);
  const [entities, setEntities] = useState<DxfEntity[]>(initialParsed.entities);
  const [undoStack, setUndoStack] = useState<DxfEntity[][]>([]);
  const [redoStack, setRedoStack] = useState<DxfEntity[][]>([]);
  const [layers, setLayers] = useState<string[]>(initialParsed.layers);
  const [layerColors, setLayerColors] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = { ...DEFAULT_LAYER_COLORS };
    initialParsed.layers.forEach((l, i) => {
      if (!map[l]) map[l] = LAYER_PALETTE[i % LAYER_PALETTE.length];
    });
    return map;
  });
  const [activeLayer, setActiveLayer] = useState('WALLS');
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(new Set());
  const [newLayerName, setNewLayerName] = useState('');

  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [showProps, setShowProps] = useState(false);
  const [fileName, setFileName] = useState('Drawing1.dxf');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [dwgInfo, setDwgInfo] = useState<{ name: string; size: number; header: string } | null>(null);
  const [underlay, setUnderlay] = useState<UnderlaySheet | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [pointStyle, setPointStyle] = useState<PointStyleConfig>(DEFAULT_POINT_STYLE);
  const [showPtypeModal, setShowPtypeModal] = useState(false);
  const [exportDarkBg, setExportDarkBg] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [openAsOverlay, setOpenAsOverlay] = useState(false);
  const openInNewTabRef = useRef(false);
  const initialTabIdRef = useRef('tab_1');
  const [tabs, setTabs] = useState<CadDrawingTab[]>(() => [{
    id: initialTabIdRef.current,
    fileName: 'Drawing1.dxf',
    entities: initialParsed.entities,
    layers: initialParsed.layers,
    layerColors: { ...DEFAULT_LAYER_COLORS },
    hiddenLayers: [],
    activeLayer: 'WALLS',
    activeColor: 'bylayer',
    insunits: initialParsed.insunits,
    insbase: initialParsed.insbase,
    spaceFilter: 'model',
    paperEntityCount: 0,
    pointStyle: DEFAULT_POINT_STYLE,
    customBlocks: {},
    underlay: null,
    view: { scale: 34, offsetX: 0, offsetY: 0, originX: 0, originY: 0 },
    workspaceMode: 'model',
    undoStack: [],
    redoStack: [],
    selectedIds: [],
    pdfBytes: null,
    pdfUrl: null,
    dwgInfo: null,
  }]);
  const [activeTabId, setActiveTabId] = useState<string>(initialTabIdRef.current);
  const tabsRef = useRef<CadDrawingTab[]>(tabs);
  const activeTabIdRef = useRef<string>(activeTabId);
  useEffect(() => { tabsRef.current = tabs; }, [tabs]);
  useEffect(() => { activeTabIdRef.current = activeTabId; }, [activeTabId]);
  const underlayImgRef = useRef<HTMLImageElement | null>(null);
  const pdfBytesRef = useRef<ArrayBuffer | null>(null);

  const [tool, setTool] = useState<CadTool>('select');
  const [showGrid, setShowGrid] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [snapStep, setSnapStep] = useState(0.5);
  const [orthoEnabled, setOrthoEnabled] = useState(false);
  const [osnapEnabled, setOsnapEnabled] = useState(true);
  const [polarEnabled, setPolarEnabled] = useState(true);
  const [showLineweight, setShowLineweight] = useState(true);
  const [workspaceMode, setWorkspaceMode] = useState<'model' | 'layout'>('model');
  const [spaceFilter, setSpaceFilter] = useState<'model' | 'all'>('model');
  const [paperEntityCount, setPaperEntityCount] = useState(0);

  const [offsetDist, setOffsetDist] = useState('1.0');
  const [filletRadius, setFilletRadius] = useState('0.5');
  const [chamferDist, setChamferDist] = useState('0.5');
  const [breakGap, setBreakGap] = useState('0.0');
  const [lengthenDelta, setLengthenDelta] = useState('1.0');
  const [divideCount, setDivideCount] = useState('4');
  const [measureStep, setMeasureStep] = useState('1.0');
  const [arrayRows, setArrayRows] = useState('2');
  const [arrayCols, setArrayCols] = useState('3');
  const [arrayDx, setArrayDx] = useState('2.5');
  const [arrayDy, setArrayDy] = useState('2.5');
  const [polarCount, setPolarCount] = useState('6');
  const [donutIn, setDonutIn] = useState('0.35');
  const [donutOut, setDonutOut] = useState('0.7');
  const [blockScale, setBlockScale] = useState('1.0');
  const [activeBlock, setActiveBlock] = useState<string>('DOOR');
  const [customBlocks, setCustomBlocks] = useState<Record<string, DxfEntity[]>>({});
  const [newBlockName, setNewBlockName] = useState('BLK1');
  const [hatchSpacing, setHatchSpacing] = useState('0.45');
  const [polySides, setPolySides] = useState('6');
  const [textDraft, setTextDraft] = useState('ROOM');
  const [textHeight, setTextHeight] = useState('0.55');
  const [qSelectType, setQSelectType] = useState<'ALL' | 'LINE' | 'POLYLINE' | 'CIRCLE' | 'ARC' | 'POINT' | 'TEXT'>('LINE');

  const [cmdInput, setCmdInput] = useState('');
  const [cmdLog, setCmdLog] = useState<string[]>([
    'AutoCAD Studio — العبقري العربي علاء AI جاهز للعمل. اكتب HELP أو L / C / REC / TR / EX / F / H / X.',
  ]);
  const [showCmdSuggest, setShowCmdSuggest] = useState(false);
  const [showCmdHistory, setShowCmdHistory] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null;
  const setSelectedId = (id: string | null) => setSelectedIds(id ? [id] : []);
  const [filletFirstId, setFilletFirstId] = useState<string | null>(null);
  const [chamferFirstId, setChamferFirstId] = useState<string | null>(null);
  const [joinFirstId, setJoinFirstId] = useState<string | null>(null);
  const [angularFirstId, setAngularFirstId] = useState<string | null>(null);
  const [matchSrcEnt, setMatchSrcEnt] = useState<{
    layer: string;
    color?: string;
    fillColor?: string;
    linetype?: string;
    lineweight?: number;
  } | null>(null);
  const [dimContLast, setDimContLast] = useState<{ x: number; y: number } | null>(null);
  const [activeColor, setActiveColor] = useState<string>('bylayer');
  const [showColorPopover, setShowColorPopover] = useState(false);
  const [activeInsunits, setActiveInsunits] = useState<number | undefined>(initialParsed.insunits);
  const [activeInsbase, setActiveInsbase] = useState<{ x: number; y: number } | undefined>(initialParsed.insbase);
  const [clipboardEnts, setClipboardEnts] = useState<DxfEntity[]>(() => readSavedCadClipboard().entities);
  const [clipboardMeta, setClipboardMeta] = useState<{
    layerColors: Record<string, string>;
    sourceFile: string;
    basePoint?: { x: number; y: number };
    insunits?: number;
    insbase?: { x: number; y: number };
  }>(() => {
    const saved = readSavedCadClipboard();
    return {
      layerColors: saved.layerColors,
      sourceFile: saved.sourceFile,
      basePoint: saved.basePoint,
      insunits: saved.insunits,
      insbase: saved.insbase,
    };
  });
  const [showPasteSpecial, setShowPasteSpecial] = useState(false);
  const [psMode, setPsMode] = useState<'original' | 'offset' | 'custom' | 'block'>('original');
  const [psDx, setPsDx] = useState('0');
  const [psDy, setPsDy] = useState('0');
  const [psX, setPsX] = useState('0');
  const [psY, setPsY] = useState('0');
  const [psScale, setPsScale] = useState('1');
  const [psRot, setPsRot] = useState('0');
  const [psActiveLayer, setPsActiveLayer] = useState(false);
  const [psScaleFromOrigin, setPsScaleFromOrigin] = useState(false);
  const [hasIdbClip, setHasIdbClip] = useState(false);
  const workspaceLoadedRef = useRef(false);
  const userTouchedDocRef = useRef(false);

  const syncClipFromDbRef = useRef<() => Promise<void>>(async () => {});

  // Sync clipboard from IndexedDB on mount + across tabs via BroadcastChannel & localStorage events
  useEffect(() => {
    let alive = true;
    const syncClipFromDb = async () => {
      const saved = await loadCadClipboardDb();
      if (!alive || saved.entities.length === 0) return;
      if (!liveCadClipboard || (saved.copiedAt || 0) >= (liveCadClipboard.copiedAt || 0)) {
        liveCadClipboard = saved;
      }
      setHasIdbClip(true);
      setClipboardEnts(liveCadClipboard.entities);
      setClipboardMeta({
        layerColors: liveCadClipboard.layerColors,
        sourceFile: liveCadClipboard.sourceFile,
        basePoint: liveCadClipboard.basePoint,
        insunits: liveCadClipboard.insunits,
        insbase: liveCadClipboard.insbase,
      });
    };
    syncClipFromDbRef.current = syncClipFromDb;
    void syncClipFromDb();

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== CAD_CLIPBOARD_LOCAL_KEY) return;
      void syncClipFromDb();
    };
    window.addEventListener('storage', onStorage);
    const onFocus = () => { void syncClipFromDb(); };
    window.addEventListener('focus', onFocus);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(CAD_SYNC_CHANNEL);
        bc.onmessage = (ev) => {
          if (ev.data?.type === 'clipboard-updated') void syncClipFromDb();
        };
      }
    } catch {
      bc = null;
    }
    return () => {
      alive = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      try { bc?.close(); } catch { /* ignore */ }
    };
  }, []);
  const [findQuery, setFindQuery] = useState('');
  const [propDx, setPropDx] = useState('1');
  const [propDy, setPropDy] = useState('0');
  const [propRot, setPropRot] = useState('45');
  const [propScale, setPropScale] = useState('1.5');
  const [ctxMenu, setCtxMenu] = useState<{
    sx: number;
    sy: number;
    mode: 'command' | 'edit' | 'default';
    wx: number;
    wy: number;
  } | null>(null);
  const [ctxSub, setCtxSub] = useState<'recent' | 'isolate' | 'basic' | 'clipboard' | 'aec' | null>(null);
  const [ctxSub2, setCtxSub2] = useState<'order' | null>(null);
  const [showObjectViewer, setShowObjectViewer] = useState(false);
  const [recentCmds, setRecentCmds] = useState<string[]>(['L', 'REC', 'C', 'TR', 'DAL']);

  const [draftStart, setDraftStart] = useState<{ x: number; y: number } | null>(null);
  const [polyDraft, setPolyDraft] = useState<Array<{ x: number; y: number }>>([]);
  const [moveRef, setMoveRef] = useState<{ x: number; y: number } | null>(null);
  const [alignPts, setAlignPts] = useState<Array<{ x: number; y: number }>>([]);
  const [alignScale, setAlignScale] = useState(false);
  const [measureText, setMeasureText] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cmdRef = useRef<HTMLInputElement | null>(null);
  const coordsSpanRef = useRef<HTMLSpanElement | null>(null);
  const scaleSpanRef = useRef<HTMLSpanElement | null>(null);
  const lastCmdRef = useRef<string>('');

  // Hot-path refs to keep pan, zoom, and pointermove at 60fps without React re-renders
  const FREE_MIN_SCALE = 1e-18;
  const FREE_MAX_SCALE = 1e18;
  const viewRef = useRef({ scale: 34, offsetX: 0, offsetY: 0, originX: 0, originY: 0 });
  const cursorWorldRef = useRef({ x: 0, y: 0 });
  const osnapRef = useRef<OsnapHit | null>(null);
  const polarGuideRef = useRef<{ base: { x: number; y: number }; angleDeg: number } | null>(null);
  const selBoxRef = useRef<{ x1: number; y1: number; x2: number; y2: number; startWorld: { x: number; y: number }; pointerId: number } | null>(null);
  const canvasSizeRef = useRef({ w: 900, h: 520, dpr: 1 });
  const rafRef = useRef<number | null>(null);
  const panState = useRef<{ x: number; y: number; ox: number; oy: number; pointerId: number; isSelectPan?: boolean; moved?: boolean } | null>(null);
  const pinchState = useRef<{ dist: number; scale: number; midX: number; midY: number; ox: number; oy: number; wx: number; wy: number } | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragEntityRef = useRef<{ id: string; orig: DxfEntity; startWorld: { x: number; y: number }; moved: boolean; gripKind?: 'line1' | 'line2' | 'lineMid' | 'poly' | 'circleR'; polyIdx?: number } | null>(null);
  const touchRippleRef = useRef<{ x: number; y: number; start: number } | null>(null);
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const loupeRef = useRef<{ sx: number; sy: number; wx: number; wy: number } | null>(null);
  const lastOsnapKeyRef = useRef<string | null>(null);
  const [mouseMode, setMouseMode] = useState(false);
  const mouseCursorRef = useRef({ sx: 180, sy: 180, init: false });
  const mouseTrackRef = useRef<{ pointerId: number; lastX: number; lastY: number; startX: number; startY: number; moved: boolean } | null>(null);

  const haptic = (ms = 8) => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch { /* ignore */ }
  };

  const stateRef = useRef({
    entities,
    hiddenLayers,
    layerColors,
    showGrid,
    draftStart,
    polyDraft,
    tool,
    pdfUrl,
    dwgInfo,
    selectedId,
    selectedIds,
    polySides,
    snapEnabled,
    snapStep,
    orthoEnabled,
    osnapEnabled,
    polarEnabled,
    showLineweight,
    workspaceMode,
    mouseMode,
    fileName,
    filletFirstId,
    moveRef,
    alignPts,
    alignScale,
    underlay,
    pointStyle,
    spaceFilter,
    activeLayer,
    activeColor,
  });
  stateRef.current = {
    entities,
    hiddenLayers,
    layerColors,
    showGrid,
    draftStart,
    polyDraft,
    tool,
    pdfUrl,
    dwgInfo,
    selectedId,
    selectedIds,
    polySides,
    snapEnabled,
    snapStep,
    orthoEnabled,
    osnapEnabled,
    polarEnabled,
    showLineweight,
    workspaceMode,
    mouseMode,
    fileName,
    filletFirstId,
    moveRef,
    alignPts,
    alignScale,
    underlay,
    pointStyle,
    spaceFilter,
    activeLayer,
    activeColor,
  };

  const updateCoordsDom = (wp: { x: number; y: number }) => {
    const sc = Math.max(FREE_MIN_SCALE, viewRef.current.scale);
    if (coordsSpanRef.current) {
      const dec = sc > 1e6 ? 8 : sc > 1e4 ? 6 : sc > 1e3 ? 5 : sc > 150 ? 4 : sc < 1 ? 1 : 2;
      coordsSpanRef.current.textContent = `${wp.x.toFixed(dec)}, ${wp.y.toFixed(dec)}, 0.00`;
    }
    if (scaleSpanRef.current) {
      const ratio = 3780 / sc;
      const fmt = (n: number) =>
        n >= 1e9 ? `${(n / 1e9).toFixed(1)}B`
        : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M`
        : n >= 1e4 ? `${(n / 1e3).toFixed(0)}K`
        : Math.round(n).toString();
      scaleSpanRef.current.textContent = ratio >= 1 ? `1:${fmt(ratio)}` : `${fmt(1 / ratio)}:1`;
    }
  };

  const zoomViewAround = (mx: number, my: number, targetScale: number) => {
    const v = viewRef.current;
    const nextScale = Number.isFinite(targetScale)
      ? Math.max(FREE_MIN_SCALE, Math.min(FREE_MAX_SCALE, targetScale))
      : v.scale;
    const wx = v.originX + (mx - v.offsetX) / v.scale;
    const wy = v.originY + (v.offsetY - my) / v.scale;
    viewRef.current = {
      scale: nextScale,
      offsetX: 0,
      offsetY: 0,
      originX: wx - mx / nextScale,
      originY: wy + my / nextScale,
    };
    scheduleDraw();
  };

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedId) ?? null,
    [entities, selectedId]
  );

  const selectedEntities = useMemo(
    () => entities.filter((e) => selectedIds.includes(e.id)),
    [entities, selectedIds]
  );

  const matchingCommands = useMemo(() => {
    const q = cmdInput.trim().toUpperCase().split(/\s+/)[0];
    if (!q) return [];
    return CAD_COMMANDS.filter(
      (c) => c.cmd.startsWith(q) || c.alias.startsWith(q) || c.label.includes(cmdInput.trim())
    ).slice(0, 7);
  }, [cmdInput]);

  const pushLog = (msg: string) => {
    setCmdLog((prev) => [...prev.slice(-60), msg]);
  };

  useEffect(() => {
    if (initialDxf) {
      loadDxfContent(initialDxf, initialName || 'imported.dxf');
      onConsumeInitial?.();
    }
  }, [initialDxf]);

  // Function keys (F3, F7, F8, F9, F10, Esc, Delete, Ctrl+Z, Ctrl+Y, Ctrl+A)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'F3') { e.preventDefault(); setOsnapEnabled((v) => !v); }
      else if (e.key === 'F7') { e.preventDefault(); setShowGrid((v) => !v); }
      else if (e.key === 'F8') { e.preventDefault(); setOrthoEnabled((v) => !v); }
      else if (e.key === 'F9') { e.preventDefault(); setSnapEnabled((v) => !v); }
      else if (e.key === 'F10') { e.preventDefault(); setPolarEnabled((v) => !v); }
      else if (e.key === 'Escape') {
        setDraftStart(null);
        setPolyDraft([]);
        setMoveRef(null);
        setAlignPts([]);
        setFilletFirstId(null);
        setChamferFirstId(null);
        setJoinFirstId(null);
        setAngularFirstId(null);
        setMatchSrcEnt(null);
        setDimContLast(null);
        selBoxRef.current = null;
        polarGuideRef.current = null;
        setTool('select');
        setShowCmdSuggest(false);
        setShowPasteSpecial(false);
        setShowObjectViewer(false);
        setCtxMenu(null);
        setCtxSub(null);
        setCtxSub2(null);
        pushLog('*Cancel*');
      } else if (!inInput && (e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        const delSet = new Set(selectedIds);
        commitEntities(entities.filter((x) => !delSet.has(x.id)));
        pushLog(`ERASE: ${selectedIds.length} object(s) deleted.`);
        setSelectedIds([]);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(entities.filter((x) => !hiddenLayers.has(x.layer)).map((x) => x.id));
        pushLog(`Selected all (${entities.length} objects).`);
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        copySelectionToClipboard(undefined, true);
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectionToClipboard(cursorWorldRef.current, false);
      } else if (!inInput && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectionToClipboard(undefined, false);
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboardEntities({ mode: 'block' });
      } else if (!inInput && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboardEntities({ mode: 'offset' });
      } else if (!inInput && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        pasteClipboardEntities({ mode: 'original' });
      } else if (!inInput && (e.key === 'Enter' || e.key === ' ')) {
        if (tool === 'line' && draftStart) {
          e.preventDefault();
          setDraftStart(null);
          polarGuideRef.current = null;
          pushLog('LINE ended.');
        } else if (tool === 'polyline' && polyDraft.length >= 2) {
          e.preventDefault();
          commitEntities([...entities, { id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: false, points: polyDraft }]);
          setPolyDraft([]);
          pushLog('POLYLINE completed.');
        } else if (tool === 'spline' && polyDraft.length >= 2) {
          e.preventDefault();
          commitEntities([...entities, { id: nextCadId('sp'), type: 'POLYLINE', layer: activeLayer, closed: false, points: makeSplinePoints(polyDraft) }]);
          setPolyDraft([]);
          pushLog('SPLINE completed.');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const commitEntities = (next: DxfEntity[]) => {
    setUndoStack((s) => [...s.slice(-45), entities]);
    setRedoStack([]);
    setEntities(next);
  };

  const withActiveColor = <T extends DxfEntity>(ent: T): T =>
    activeColor !== 'bylayer' ? { ...ent, color: activeColor } : ent;

  const applyPropsToIds = (
    ids: string[],
    patch: {
      color?: string;
      clearColor?: boolean;
      linetype?: string;
      clearLinetype?: boolean;
      lineweight?: number;
      clearLineweight?: boolean;
      fillColor?: string;
      clearFill?: boolean;
      fillOpacity?: number;
      layer?: string;
    }
  ) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    commitEntities(
      entities.map((x) => {
        if (!idSet.has(x.id)) return x;
        const next: DxfEntity = { ...x };
        if (patch.layer !== undefined) next.layer = patch.layer;
        if (patch.clearColor) {
          delete next.color;
          if (next.type === 'POLYLINE' && next.fillColor) next.fillColor = layerColors[next.layer] || '#94a3b8';
        } else if (patch.color !== undefined) {
          next.color = patch.color;
          if (next.type === 'POLYLINE' && next.fillColor) next.fillColor = patch.color;
        }
        if (patch.clearLinetype) delete next.linetype;
        else if (patch.linetype !== undefined) next.linetype = patch.linetype;
        if (patch.clearLineweight) delete next.lineweight;
        else if (patch.lineweight !== undefined) next.lineweight = patch.lineweight;
        if (next.type === 'POLYLINE') {
          if (patch.clearFill) {
            delete next.fillColor;
            delete next.fillOpacity;
            if (next.stroke === false) next.stroke = true;
          } else if (patch.fillColor !== undefined) {
            next.fillColor = patch.fillColor;
            if (patch.fillOpacity !== undefined) next.fillOpacity = patch.fillOpacity;
            else if (next.fillOpacity === undefined) next.fillOpacity = 0.55;
          }
        }
        return next;
      })
    );
  };

  const applyColorToSelected = (hexOrBylayer: string) => {
    if (selectedIds.length === 0) {
      setActiveColor(hexOrBylayer);
      pushLog(`COLOR: Active drawing color set to ${hexOrBylayer.toUpperCase()}.`);
      return;
    }
    if (hexOrBylayer === 'bylayer') {
      applyPropsToIds(selectedIds, { clearColor: true });
      pushLog(`COLOR: Reset ${selectedIds.length} object(s) to ByLayer.`);
    } else {
      applyPropsToIds(selectedIds, { color: hexOrBylayer });
      pushLog(`COLOR: Changed ${selectedIds.length} object(s) to ${hexOrBylayer.toUpperCase()}.`);
    }
    haptic(8);
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) {
      setTool('erase');
      setDraftStart(null);
      setPolyDraft([]);
      setMoveRef(null);
      pushLog('ERASE: Tap any object to delete it.');
      return;
    }
    const delSet = new Set(selectedIds);
    const count = selectedIds.length;
    commitEntities(entities.filter((x) => !delSet.has(x.id)));
    setSelectedIds([]);
    setShowColorPopover(false);
    pushLog(`ERASE: ${count} object(s) deleted.`);
  };

  const undo = () => {
    if (polyDraft.length > 0) {
      setPolyDraft((pts) => pts.slice(0, -1));
      pushLog('UNDO: Removed last draft point.');
      return;
    }
    if (undoStack.length === 0) {
      pushLog('UNDO: Nothing to undo.');
      return;
    }
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, entities]);
    setEntities(prev);
    setSelectedIds([]);
    setDraftStart(null);
    pushLog(`Command: UNDO (${undoStack.length - 1} left)`);
  };

  const redo = () => {
    if (redoStack.length === 0) {
      pushLog('REDO: Nothing to redo.');
      return;
    }
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, entities]);
    setEntities(next);
    setSelectedIds([]);
    setDraftStart(null);
    pushLog(`Command: REDO (${redoStack.length - 1} left)`);
  };

  const fitView = (
    target = stateRef.current.entities,
    targetUnderlay: UnderlaySheet | null = stateRef.current.underlay,
    includePaper = stateRef.current.spaceFilter === 'all',
    hidden = stateRef.current.hiddenLayers
  ) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const w = rect?.width || canvasSizeRef.current.w || 900;
    const h = rect?.height || canvasSizeRef.current.h || 520;
    const b = targetUnderlay
      ? computeFullBounds(target, hidden, targetUnderlay, includePaper)
      : computeBounds(target, { includePaperSpace: includePaper, hiddenLayers: hidden });
    const spanX = Math.max(1e-9, b.maxX - b.minX);
    const spanY = Math.max(1e-9, b.maxY - b.minY);
    const padX = Math.min(100, w * 0.14);
    const padY = Math.min(100, h * 0.14);
    const fitScale = Math.min(Math.max(40, w - padX) / spanX, Math.max(40, h - padY) / spanY);
    const safeScale = Number.isFinite(fitScale) && fitScale > 0
      ? Math.max(FREE_MIN_SCALE, Math.min(FREE_MAX_SCALE, fitScale))
      : 34;
    const midX = (b.minX + b.maxX) / 2;
    const midY = (b.minY + b.maxY) / 2;
    // Store drawing center as originX/originY to preserve sub-mm float accuracy on UTM/ETM coordinates
    viewRef.current = { scale: safeScale, offsetX: 0, offsetY: 0, originX: midX, originY: midY };
    scheduleDraw();
  };

  useEffect(() => {
    if (!underlay?.dataUrl) {
      underlayImgRef.current = null;
      scheduleDraw();
      return;
    }
    const img = new Image();
    img.onload = () => {
      underlayImgRef.current = img;
      scheduleDraw();
    };
    img.src = underlay.dataUrl;
  }, [underlay?.dataUrl]);

  const snapshotCurrentTab = (): CadDrawingTab => ({
    id: activeTabIdRef.current,
    fileName,
    entities,
    layers,
    layerColors,
    hiddenLayers: Array.from(hiddenLayers),
    activeLayer,
    activeColor,
    insunits: activeInsunits,
    insbase: activeInsbase,
    spaceFilter,
    paperEntityCount,
    pointStyle,
    customBlocks,
    underlay,
    view: { ...viewRef.current },
    workspaceMode,
    undoStack,
    redoStack,
    selectedIds,
    pdfBytes: pdfBytesRef.current,
    pdfUrl,
    dwgInfo,
  });

  const hydrateFromTab = (tab: CadDrawingTab) => {
    setFileName(tab.fileName || 'Drawing1.dxf');
    setEntities(tab.entities);
    setLayers(tab.layers.length > 0 ? tab.layers : ['0']);
    setLayerColors(tab.layerColors || {});
    setHiddenLayers(new Set(tab.hiddenLayers || []));
    setActiveLayer(tab.activeLayer || tab.layers[0] || '0');
    setActiveColor(tab.activeColor || 'bylayer');
    setActiveInsunits(tab.insunits);
    setActiveInsbase(tab.insbase);
    setSpaceFilter(tab.spaceFilter || 'model');
    setPaperEntityCount(tab.paperEntityCount || 0);
    setPointStyle(tab.pointStyle || DEFAULT_POINT_STYLE);
    setCustomBlocks(tab.customBlocks || {});
    setUnderlay(tab.underlay ?? null);
    setWorkspaceMode(tab.workspaceMode || 'model');
    setUndoStack(tab.undoStack || []);
    setRedoStack(tab.redoStack || []);
    setSelectedIds(tab.selectedIds || []);
    pdfBytesRef.current = tab.pdfBytes ?? null;
    setPdfUrl(tab.pdfUrl ?? null);
    setDwgInfo(tab.dwgInfo ?? null);
    setDraftStart(null);
    setPolyDraft([]);
    setMoveRef(null);
    setAlignPts([]);
    setCtxMenu(null);
    setCtxSub(null);
    setCtxSub2(null);
    if (tab.view && Number.isFinite(tab.view.scale) && tab.view.scale > 0) {
      viewRef.current = { ...tab.view };
      window.setTimeout(() => scheduleDraw(), 15);
    } else {
      window.setTimeout(() => fitView(tab.entities, tab.underlay ?? null, tab.spaceFilter === 'all', new Set(tab.hiddenLayers || [])), 30);
    }
  };

  const switchToTab = (targetId: string) => {
    if (targetId === activeTabIdRef.current) return;
    const snap = snapshotCurrentTab();
    const updated = tabsRef.current.map((t) => (t.id === snap.id ? snap : t));
    const target = updated.find((t) => t.id === targetId);
    if (!target) return;
    tabsRef.current = updated;
    setTabs(updated);
    activeTabIdRef.current = targetId;
    setActiveTabId(targetId);
    hydrateFromTab(target);
    pushLog(`Switched tab: ${target.fileName} (${target.entities.length} objects).`);
  };

  const createBlankTab = (customName?: string): string => {
    const snap = snapshotCurrentTab();
    const updated = tabsRef.current.map((t) => (t.id === snap.id ? snap : t));
    const usedNums = new Set(
      updated
        .map((t) => /^Drawing(\d+)\.dxf$/i.exec(t.fileName)?.[1])
        .filter(Boolean)
        .map((n) => parseInt(n!, 10))
    );
    let nextNum = 1;
    while (usedNums.has(nextNum)) nextNum++;
    const newId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const blankName = customName || `Drawing${nextNum}.dxf`;
    const newTab: CadDrawingTab = {
      id: newId,
      fileName: blankName,
      entities: [],
      layers: ['0', 'WALLS', 'SURVEY_PTS', 'SURVEY_LBL'],
      layerColors: { ...DEFAULT_LAYER_COLORS },
      hiddenLayers: [],
      activeLayer: '0',
      activeColor: 'bylayer',
      insunits: undefined,
      insbase: undefined,
      spaceFilter: 'model',
      paperEntityCount: 0,
      pointStyle: { ...DEFAULT_POINT_STYLE },
      customBlocks: {},
      underlay: null,
      view: { scale: 34, offsetX: 0, offsetY: 0, originX: 0, originY: 0 },
      workspaceMode: 'model',
      undoStack: [],
      redoStack: [],
      selectedIds: [],
      pdfBytes: null,
      pdfUrl: null,
      dwgInfo: null,
    };
    const nextTabs = [...updated, newTab];
    tabsRef.current = nextTabs;
    setTabs(nextTabs);
    activeTabIdRef.current = newId;
    setActiveTabId(newId);
    userTouchedDocRef.current = true;
    hydrateFromTab(newTab);
    return newId;
  };

  const closeTab = (targetId: string) => {
    const currentList = tabsRef.current.map((t) => (t.id === activeTabIdRef.current ? snapshotCurrentTab() : t));
    if (currentList.length <= 1) {
      // Closing the final tab clears to a clean blank Drawing1.dxf
      const fresh: CadDrawingTab = {
        ...currentList[0],
        id: 'tab_1',
        fileName: 'Drawing1.dxf',
        entities: [],
        layers: ['0', 'WALLS'],
        layerColors: { ...DEFAULT_LAYER_COLORS },
        hiddenLayers: [],
        activeLayer: '0',
        activeColor: 'bylayer',
        insunits: undefined,
        insbase: undefined,
        spaceFilter: 'model',
        paperEntityCount: 0,
        pointStyle: { ...DEFAULT_POINT_STYLE },
        underlay: null,
        pdfBytes: null,
        pdfUrl: null,
        dwgInfo: null,
        undoStack: [],
        redoStack: [],
        selectedIds: [],
        view: { scale: 34, offsetX: 0, offsetY: 0, originX: 0, originY: 0 },
        workspaceMode: 'model',
      };
      tabsRef.current = [fresh];
      setTabs([fresh]);
      activeTabIdRef.current = fresh.id;
      setActiveTabId(fresh.id);
      hydrateFromTab(fresh);
      return;
    }
    const idx = currentList.findIndex((t) => t.id === targetId);
    if (idx === -1) return;
    const remaining = currentList.filter((t) => t.id !== targetId);
    tabsRef.current = remaining;
    setTabs(remaining);
    if (targetId === activeTabIdRef.current) {
      const nextTab = remaining[Math.min(idx, remaining.length - 1)];
      activeTabIdRef.current = nextTab.id;
      setActiveTabId(nextTab.id);
      hydrateFromTab(nextTab);
    }
  };

  // Restore user's last open AutoCAD workspace & ALL open tabs automatically when returning to the app!
  useEffect(() => {
    let alive = true;
    const restore = async () => {
      if (initialDxf || userTouchedDocRef.current) {
        workspaceLoadedRef.current = true;
        fitView(initialParsed.entities);
        return;
      }
      const saved = await loadCadWorkspaceDb();
      if (!alive || userTouchedDocRef.current) {
        workspaceLoadedRef.current = true;
        return;
      }
      if (saved && Array.isArray(saved.tabs) && saved.tabs.length > 0) {
        const restoredTabs: CadDrawingTab[] = saved.tabs.map((st, idx) => ({
          ...st,
          id: st.id || `tab_${idx + 1}`,
          layers: st.layers && st.layers.length > 0 ? st.layers : ['0'],
          layerColors: st.layerColors || {},
          hiddenLayers: st.hiddenLayers || [],
          activeLayer: st.activeLayer || st.layers?.[0] || '0',
          activeColor: st.activeColor || 'bylayer',
          spaceFilter: st.spaceFilter || 'model',
          paperEntityCount: st.paperEntityCount || 0,
          pointStyle: st.pointStyle || DEFAULT_POINT_STYLE,
          customBlocks: st.customBlocks || {},
          underlay: st.underlay ?? null,
          workspaceMode: st.workspaceMode || 'model',
          undoStack: [],
          redoStack: [],
          selectedIds: [],
          pdfBytes: null,
          pdfUrl: null,
          dwgInfo: null,
        }));
        const target = restoredTabs.find((t) => t.id === saved.activeTabId) || restoredTabs[0];
        tabsRef.current = restoredTabs;
        setTabs(restoredTabs);
        activeTabIdRef.current = target.id;
        setActiveTabId(target.id);
        hydrateFromTab(target);
        if (saved.lastCmd) lastCmdRef.current = saved.lastCmd;
        if (Array.isArray(saved.recentCmds) && saved.recentCmds.length > 0) setRecentCmds(saved.recentCmds);
        userTouchedDocRef.current = true;
        pushLog(`Restored ${restoredTabs.length} open tab(s) — active: ${target.fileName} (${target.entities.length} objects).`);
        onToast(`تم استرجاع ${restoredTabs.length > 1 ? `${restoredTabs.length} تبويبات مفتوحة` : `آخر شغل لك: ${target.fileName}`} (${target.entities.length.toLocaleString()} عنصر)`, 'info');
      } else if (saved && (saved.entities.length > 0 || saved.underlay || saved.fileName !== 'Drawing1.dxf')) {
        const singleTab: CadDrawingTab = {
          id: 'tab_1',
          fileName: saved.fileName || 'Drawing1.dxf',
          entities: saved.entities,
          layers: saved.layers.length > 0 ? saved.layers : ['0'],
          layerColors: saved.layerColors || {},
          hiddenLayers: saved.hiddenLayers || [],
          activeLayer: saved.activeLayer || saved.layers[0] || '0',
          activeColor: saved.activeColor || 'bylayer',
          insunits: saved.insunits,
          insbase: saved.insbase,
          spaceFilter: saved.spaceFilter || 'model',
          paperEntityCount: saved.paperEntityCount || 0,
          pointStyle: saved.pointStyle || DEFAULT_POINT_STYLE,
          customBlocks: saved.customBlocks || {},
          underlay: saved.underlay ?? null,
          view: saved.view,
          workspaceMode: 'model',
          undoStack: [],
          redoStack: [],
          selectedIds: [],
          pdfBytes: null,
          pdfUrl: null,
          dwgInfo: null,
        };
        tabsRef.current = [singleTab];
        setTabs([singleTab]);
        activeTabIdRef.current = singleTab.id;
        setActiveTabId(singleTab.id);
        hydrateFromTab(singleTab);
        if (saved.lastCmd) lastCmdRef.current = saved.lastCmd;
        if (Array.isArray(saved.recentCmds) && saved.recentCmds.length > 0) setRecentCmds(saved.recentCmds);
        userTouchedDocRef.current = true;
        pushLog(`Restored last session: ${saved.fileName} (${saved.entities.length} objects).`);
        onToast(`تم استرجاع آخر شغل لك: ${saved.fileName} (${saved.entities.length.toLocaleString()} عنصر)`, 'info');
      } else {
        fitView(initialParsed.entities);
      }
      workspaceLoadedRef.current = true;
    };
    const t = window.setTimeout(() => { void restore(); }, 40);
    return () => { alive = false; window.clearTimeout(t); };
  }, []);

  const persistWorkspaceNow = () => {
    if (!workspaceLoadedRef.current) return;
    const liveSnap = snapshotCurrentTab();
    const mergedTabs = tabsRef.current.map((t) => (t.id === liveSnap.id ? liveSnap : t));
    const savedTabs: SavedCadTab[] = mergedTabs.map((t) => ({
      id: t.id,
      fileName: t.fileName,
      entities: t.entities,
      layers: t.layers,
      layerColors: t.layerColors,
      hiddenLayers: t.hiddenLayers,
      activeLayer: t.activeLayer,
      activeColor: t.activeColor,
      insunits: t.insunits,
      insbase: t.insbase,
      spaceFilter: t.spaceFilter,
      paperEntityCount: t.paperEntityCount,
      pointStyle: t.pointStyle,
      customBlocks: t.customBlocks,
      underlay: t.underlay,
      view: t.view,
      workspaceMode: t.workspaceMode,
    }));
    void saveCadWorkspaceDb({
      fileName,
      entities,
      layers,
      layerColors,
      hiddenLayers: Array.from(hiddenLayers),
      activeLayer,
      activeColor,
      insunits: activeInsunits,
      insbase: activeInsbase,
      spaceFilter,
      paperEntityCount,
      pointStyle,
      customBlocks,
      underlay,
      view: { ...viewRef.current },
      lastCmd: lastCmdRef.current,
      recentCmds,
      savedAt: Date.now(),
      tabs: savedTabs,
      activeTabId: activeTabIdRef.current,
    });
  };

  useEffect(() => {
    if (!workspaceLoadedRef.current) return;
    const timer = window.setTimeout(persistWorkspaceNow, 450);
    return () => window.clearTimeout(timer);
  }, [tabs, activeTabId, fileName, entities, layers, layerColors, hiddenLayers, activeLayer, activeColor, activeInsunits, activeInsbase, spaceFilter, paperEntityCount, pointStyle, customBlocks, underlay, workspaceMode, recentCmds]);

  useEffect(() => {
    const flush = () => persistWorkspaceNow();
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    const onVis = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  });

  const applyParsedDxf = (p: ParsedDxf, name: string, asOverlay = false) => {
    userTouchedDocRef.current = true;
    setPdfUrl(null);
    setDwgInfo(null);
    if (!asOverlay) {
      setUnderlay(null);
      pdfBytesRef.current = null;
      setEntities(p.entities);
      setUndoStack([]);
      setRedoStack([]);
      setLayers(p.layers);
      setActiveLayer(p.layers[0] || '0');
      setHiddenLayers(new Set(p.hiddenLayers || []));
      setActiveInsunits(p.insunits);
      setActiveInsbase(p.insbase);
      setLayerColors(() => {
        const next: Record<string, string> = {};
        p.layers.forEach((l, i) => {
          next[l] = p.layerColors?.[l] || DEFAULT_LAYER_COLORS[l] || LAYER_PALETTE[i % LAYER_PALETTE.length];
        });
        return next;
      });
    } else {
      // Exact 1:1 overlay: NEVER silently rescale by $INSUNITS headers (survey DXF/DWG files often have mismatched mm/m headers while sharing exact meter coordinates)
      const incoming = spaceFilter === 'model'
        ? p.entities.map((e) => (e.isPaperSpace ? { ...e, isPaperSpace: false } : e))
        : p.entities;
      commitEntities([...entities, ...incoming]);
      setLayers((prev) => Array.from(new Set([...prev, ...p.layers])));
      setLayerColors((prev) => {
        const next = { ...prev };
        p.layers.forEach((l, i) => {
          if (!next[l]) next[l] = p.layerColors?.[l] || DEFAULT_LAYER_COLORS[l] || LAYER_PALETTE[(layers.length + i) % LAYER_PALETTE.length];
        });
        return next;
      });
      if (p.insunits && activeInsunits && p.insunits !== activeInsunits) {
        pushLog(`Overlay note: kept exact 1:1 coordinates (source header=${getUnitShortLabel(p.insunits) || p.insunits}, target header=${getUnitShortLabel(activeInsunits) || activeInsunits}).`);
      }
    }
    setSelectedIds([]);
    if (!asOverlay) setFileName(name);
    const hiddenSet = asOverlay ? hiddenLayers : new Set(p.hiddenLayers || []);
    const nextFilter: 'model' | 'all' = asOverlay
      ? (spaceFilter === 'all' ? 'all' : 'model')
      : (p.modelCount === 0 && p.paperCount > 0 ? 'all' : 'model');
    setSpaceFilter(nextFilter);
    setPaperEntityCount(asOverlay ? paperEntityCount + (p.paperCount || 0) : p.paperCount || 0);
    if (p.pdmode !== undefined && PTYPE_OPTIONS.some((o) => o.pdmode === p.pdmode)) {
      setPointStyle((prev) => ({
        pdmode: p.pdmode!,
        pdsize:
          p.pdsize !== undefined && p.pdsize !== 0
            ? Math.max(0.05, Math.min(50, Math.abs(p.pdsize)))
            : prev.pdsize,
        relative: p.pdsize !== undefined && p.pdsize !== 0 ? p.pdsize < 0 : prev.relative,
      }));
    }
    const blkInfo = p.expandedInserts > 0 ? `, ${p.expandedInserts} blocks` : '';
    const spaceInfo = p.paperCount > 0 ? `, ${p.paperCount} layout` : '';
    pushLog(`${asOverlay ? 'Overlaid' : 'Opened'}: ${name} (${p.entities.length} entities, ${p.layers.length} layers${blkInfo}${spaceInfo}${p.insunits ? `, units=${getUnitShortLabel(p.insunits) || p.insunits}` : ''})`);
    p.warnings.forEach((w) => pushLog(`Note: ${w}`));
    if (!asOverlay) {
      window.setTimeout(() => fitView(p.entities, null, nextFilter === 'all', hiddenSet), 50);
    }
  };

  const loadDxfContent = (content: string, name: string) => {
    const p = parseAsciiDxf(content);
    applyParsedDxf(p, name);
  };

  const screenToWorld = (sx: number, sy: number, rect: DOMRect) => {
    const st = stateRef.current;
    const v = viewRef.current;
    const cx = rect.width / 2 + v.offsetX;
    const cy = rect.height / 2 + v.offsetY;
    const rx = v.originX + (sx - cx) / v.scale;
    const ry = v.originY + (cy - sy) / v.scale;

    polarGuideRef.current = null;
    const snap = !st.osnapEnabled || st.tool === 'pan' || st.tool === 'winselect' || st.entities.length > 25000
      ? null
      : findNearestOsnap(rx, ry, st.entities, st.hiddenLayers, 14 / v.scale);
    osnapRef.current = snap;
    if (snap) return { x: snap.x, y: snap.y };

    let wx = rx;
    let wy = ry;
    if (st.snapEnabled && st.tool !== 'pan' && st.tool !== 'winselect') {
      wx = Math.round(wx / st.snapStep) * st.snapStep;
      wy = Math.round(wy / st.snapStep) * st.snapStep;
    }

    const base = st.draftStart || (st.tool === 'polyline' && st.polyDraft.length > 0 ? st.polyDraft[st.polyDraft.length - 1] : null) || st.moveRef;
    if (st.orthoEnabled && base) {
      if (Math.abs(wx - base.x) >= Math.abs(wy - base.y)) wy = base.y;
      else wx = base.x;
    } else if (st.polarEnabled && base) {
      const polar = applyPolarTracking(base, wx, wy, 45, 5);
      if (polar) {
        wx = polar.x;
        wy = polar.y;
        polarGuideRef.current = { base, angleDeg: polar.angleDeg };
      }
    }
    return { x: wx, y: wy };
  };

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    const st = stateRef.current;
    if (!canvas || st.pdfUrl || st.dwgInfo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h, dpr } = canvasSizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const v = viewRef.current;
    const cx = w / 2 + v.offsetX;
    const cy = h / 2 + v.offsetY;
    const tx = (x: number) => cx + (x - v.originX) * v.scale;
    const ty = (y: number) => cy - (y - v.originY) * v.scale;
    const vMinX = v.originX - cx / v.scale;
    const vMaxX = v.originX + (w - cx) / v.scale;
    const vMinY = v.originY + (cy - h) / v.scale;
    const vMaxY = v.originY + cy / v.scale;
    const padW = (vMaxX - vMinX) * 0.05;
    const padH = (vMaxY - vMinY) * 0.05;
    const cullMinX = vMinX - padW;
    const cullMaxX = vMaxX + padW;
    const cullMinY = vMinY - padH;
    const cullMaxY = vMaxY + padH;

    const isLayout = st.workspaceMode === 'layout';

    // Background: dark AutoCAD Model Space OR white Paper Space sheet
    if (isLayout) {
      ctx.fillStyle = '#333b48';
      ctx.fillRect(0, 0, w, h);
      const padX = Math.max(16, w * 0.04);
      const padY = Math.max(14, h * 0.045);
      const sw = w - padX * 2;
      const sh = h - padY * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(padX + 6, padY + 6, sw, sh);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(padX, padY, sw, sh);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.strokeRect(padX + 10, padY + 10, sw - 20, sh - 20);
      ctx.lineWidth = 0.8;
      ctx.strokeRect(padX + 14, padY + 14, sw - 28, sh - 28);
    } else {
      ctx.fillStyle = '#10141c';
      ctx.fillRect(0, 0, w, h);
    }

    if (st.showGrid && !isLayout) {
      // Adaptive power-of-10 grid spacing (1, 2, 5 × 10^n) — works smoothly across unlimited free zoom!
      const rawStep = 64 / Math.max(1e-30, v.scale);
      const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
      const norm = rawStep / mag;
      const gridWorld = norm <= 1.5 ? mag : norm <= 3.5 ? 2 * mag : norm <= 7.5 ? 5 * mag : 10 * mag;
      const majorStep = gridWorld * 5;
      if (Number.isFinite(gridWorld) && gridWorld > 0 && Number.isFinite(vMinX) && Number.isFinite(vMaxX)) {
      const sx0 = Math.floor(vMinX / gridWorld) * gridWorld;
      const sx1 = Math.ceil(vMaxX / gridWorld) * gridWorld;
      const sy0 = Math.floor(vMinY / gridWorld) * gridWorld;
      const sy1 = Math.ceil(vMaxY / gridWorld) * gridWorld;

      const xCount = Math.min(80, Math.max(0, Math.ceil((sx1 - sx0) / gridWorld) + 1));
      const yCount = Math.min(80, Math.max(0, Math.ceil((sy1 - sy0) / gridWorld) + 1));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.032)';
      for (let i = 0; i < xCount; i++) {
        const x = sx0 + i * gridWorld;
        const isMajor = Math.abs(Math.round(x / majorStep) * majorStep - x) < gridWorld * 0.01;
        if (!isMajor) { const px = tx(x); ctx.moveTo(px, 0); ctx.lineTo(px, h); }
      }
      for (let j = 0; j < yCount; j++) {
        const y = sy0 + j * gridWorld;
        const isMajor = Math.abs(Math.round(y / majorStep) * majorStep - y) < gridWorld * 0.01;
        if (!isMajor) { const py = ty(y); ctx.moveTo(0, py); ctx.lineTo(w, py); }
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.085)';
      for (let i = 0; i < xCount; i++) {
        const x = sx0 + i * gridWorld;
        const isMajor = Math.abs(Math.round(x / majorStep) * majorStep - x) < gridWorld * 0.01;
        if (isMajor) { const px = tx(x); ctx.moveTo(px, 0); ctx.lineTo(px, h); }
      }
      for (let j = 0; j < yCount; j++) {
        const y = sy0 + j * gridWorld;
        const isMajor = Math.abs(Math.round(y / majorStep) * majorStep - y) < gridWorld * 0.01;
        if (isMajor) { const py = ty(y); ctx.moveTo(0, py); ctx.lineTo(w, py); }
      }
      ctx.stroke();
      }
    }

    // Imported PDF / Image Underlay Sheet (traceable behind CAD vector entities)
    if (st.underlay && st.underlay.visible && underlayImgRef.current) {
      const u = st.underlay;
      const ux = tx(u.x - u.worldWidth / 2);
      const uy = ty(u.y + u.worldHeight / 2);
      const uw = u.worldWidth * v.scale;
      const uh = u.worldHeight * v.scale;
      ctx.save();
      ctx.globalAlpha = u.opacity;
      ctx.drawImage(underlayImgRef.current, ux, uy, uw, uh);
      ctx.restore();
      ctx.strokeStyle = 'rgba(226,184,89,0.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(ux, uy, uw, uh);
      ctx.setLineDash([]);
    }

    // World origin UCS lines (drawn only when origin 0,0 is near the viewport)
    if (!isLayout) {
      const ox = tx(0);
      const oy = ty(0);
      if (oy >= -20 && oy <= h + 20) {
        ctx.strokeStyle = 'rgba(239,68,68,0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();
      }
      if (ox >= -20 && ox <= w + 20) {
        ctx.strokeStyle = 'rgba(34,197,94,0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke();
      }
    }

    // Entities: authentic colors, HATCH island fills, linetypes, lineweights, rotated multiline text, + viewport culling
    const selSet = new Set(st.selectedIds);
    const hidePaper = st.spaceFilter === 'model';
    let selectedEnt: DxfEntity | null = null;
    const drawHeavy = st.entities.length > 15000;
    const darkBg = !isLayout;

    for (let idx = 0; idx < st.entities.length; idx++) {
      const e = st.entities[idx];
      if (st.hiddenLayers.has(e.layer)) continue;
      if (hidePaper && e.isPaperSpace) continue;

      const sel = selSet.has(e.id);
      if (e.id === st.selectedId && selSet.size === 1) selectedEnt = e;

      // Fast frustum culling so massive 50k–250k drawings stay silky smooth without dropping data
      if (!sel && !e.isConstruction) {
        if (e.type === 'LINE') {
          if (
            (e.x1 < cullMinX && e.x2 < cullMinX) ||
            (e.x1 > cullMaxX && e.x2 > cullMaxX) ||
            (e.y1 < cullMinY && e.y2 < cullMinY) ||
            (e.y1 > cullMaxY && e.y2 > cullMaxY)
          ) continue;
        } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
          if (
            e.cx + e.r < cullMinX || e.cx - e.r > cullMaxX ||
            e.cy + e.r < cullMinY || e.cy - e.r > cullMaxY
          ) continue;
        } else if (e.type === 'POINT') {
          if (e.x < cullMinX || e.x > cullMaxX || e.y < cullMinY || e.y > cullMaxY) continue;
        }
      }

      const isFilletFirst = e.id === st.filletFirstId && st.tool === 'fillet';
      const hov = !drawHeavy && !sel && e.id === hoveredIdRef.current && (st.tool === 'select' || st.tool === 'trim' || st.tool === 'extend' || st.tool === 'fillet' || st.tool === 'hatch' || st.tool === 'explode');

      const rawColor = e.color || st.layerColors[e.layer] || '#ffffff';
      const baseColor = adaptInkForBackground(rawColor, darkBg);
      const color = isFilletFirst ? '#facc15' : sel ? '#38bdf8' : hov ? (st.tool === 'trim' ? '#f87171' : '#93c5fd') : baseColor;

      const fileLw = st.showLineweight ? lineweightToPx(e.lineweight) : undefined;
      const lw = fileLw ?? (drawHeavy ? 1.0 : 1.15);

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = sel || isFilletFirst ? 2.6 : hov ? 2.3 : lw;
      if (sel) ctx.setLineDash([6, 3]);
      else if (e.linetype && !drawHeavy) ctx.setLineDash(resolveLineDash(e.linetype, 1));
      else ctx.setLineDash([]);

      const clipSeg = (x1: number, y1: number, x2: number, y2: number): [number, number, number, number] | null => {
        if (Math.abs(x1) <= 20000 && Math.abs(y1) <= 20000 && Math.abs(x2) <= 20000 && Math.abs(y2) <= 20000) {
          return [x1, y1, x2, y2];
        }
        let t0 = 0;
        let t1 = 1;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const p = [-dx, dx, -dy, dy];
        const q = [x1 + 50, w + 50 - x1, y1 + 50, h + 50 - y1];
        for (let k = 0; k < 4; k++) {
          if (Math.abs(p[k]) < 1e-12) {
            if (q[k] < 0) return null;
          } else {
            const t = q[k] / p[k];
            if (p[k] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
            else { if (t < t0) return null; if (t < t1) t1 = t; }
          }
        }
        return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
      };

      if (e.type === 'LINE') {
        const seg = clipSeg(tx(e.x1), ty(e.y1), tx(e.x2), ty(e.y2));
        if (seg) {
          ctx.beginPath(); ctx.moveTo(seg[0], seg[1]); ctx.lineTo(seg[2], seg[3]); ctx.stroke();
        }
      } else if (e.type === 'CIRCLE') {
        const rPx = e.r * v.scale;
        if (rPx < 0.25 && !sel) { ctx.fillRect(tx(e.cx), ty(e.cy), 1, 1); continue; }
        const scx = tx(e.cx);
        const scy = ty(e.cy);
        if (rPx > 25000) {
          const dist = Math.hypot(w / 2 - scx, h / 2 - scy);
          const diag = Math.hypot(w, h);
          if (Math.abs(dist - rPx) > diag) continue;
          const ang = Math.atan2(h / 2 - scy, w / 2 - scx);
          const span = Math.min(Math.PI, (diag / rPx) * 1.5);
          if (rPx < 5e7) {
            ctx.beginPath(); ctx.arc(scx, scy, rPx, ang - span, ang + span); ctx.stroke();
          } else {
            // Ultra-deep zoom tangent approximation keeps curved edge razor-sharp
            const px1 = scx + rPx * Math.cos(ang - span);
            const py1 = scy + rPx * Math.sin(ang - span);
            const px2 = scx + rPx * Math.cos(ang + span);
            const py2 = scy + rPx * Math.sin(ang + span);
            const seg = clipSeg(px1, py1, px2, py2);
            if (seg) { ctx.beginPath(); ctx.moveTo(seg[0], seg[1]); ctx.lineTo(seg[2], seg[3]); ctx.stroke(); }
          }
        } else {
          ctx.beginPath(); ctx.arc(scx, scy, Math.max(0.3, rPx), 0, Math.PI * 2); ctx.stroke();
        }
      } else if (e.type === 'ARC') {
        const rPx = e.r * v.scale;
        if (rPx < 0.25 && !sel) continue;
        if (!Number.isFinite(rPx) || rPx > 5e7) continue;
        ctx.beginPath();
        ctx.arc(tx(e.cx), ty(e.cy), Math.max(0.3, rPx), (-e.endAngle * Math.PI) / 180, (-e.startAngle * Math.PI) / 180);
        ctx.stroke();
      } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(tx(e.points[0].x), ty(e.points[0].y));
        for (let i = 1; i < e.points.length; i++) ctx.lineTo(tx(e.points[i].x), ty(e.points[i].y));
        if (e.closed) ctx.closePath();
        if (e.holes && e.holes.length > 0) {
          for (let hIdx = 0; hIdx < e.holes.length; hIdx++) {
            const hole = e.holes[hIdx];
            if (hole.length < 3) continue;
            ctx.moveTo(tx(hole[0].x), ty(hole[0].y));
            for (let i = 1; i < hole.length; i++) ctx.lineTo(tx(hole[i].x), ty(hole[i].y));
            ctx.closePath();
          }
        }
        if (e.fillColor && !sel) {
          ctx.save();
          ctx.globalAlpha = e.fillOpacity ?? 0.85;
          ctx.fillStyle = adaptInkForBackground(e.fillColor, darkBg);
          ctx.fill(e.holes && e.holes.length > 0 ? 'evenodd' : 'nonzero');
          ctx.restore();
        }
        if (e.stroke !== false || sel) ctx.stroke();
      } else if (e.type === 'POINT') {
        ctx.setLineDash([]);
        const rPx = computePointRadiusPx(st.pointStyle, h, v.scale);
        drawCadPointOnCanvas(ctx, tx(e.x), ty(e.y), rPx, st.pointStyle.pdmode);
      } else if (e.type === 'TEXT' && e.text) {
        const fs = e.h * v.scale;
        if (fs < 1.2 && !sel) continue;
        const sx = tx(e.x);
        const sy = ty(e.y);
        // Quick screen reject for text anchor
        const maxSpan = fs * Math.max(4, e.text.length);
        if (!sel && (sx < -maxSpan || sx > w + maxSpan || sy < -maxSpan || sy > h + maxSpan)) continue;
        ctx.save();
        ctx.setLineDash([]);
        ctx.translate(sx, sy);
        if (e.rotation) ctx.rotate((-e.rotation * Math.PI) / 180);
        const safeFs = Math.min(240, fs);
        ctx.font = `500 ${safeFs}px "IBM Plex Mono", "Cairo", sans-serif`;
        ctx.textAlign = e.hAlign === 'center' ? 'center' : e.hAlign === 'right' ? 'right' : 'left';
        ctx.textBaseline = e.vAlign === 'middle' ? 'middle' : e.vAlign === 'top' ? 'top' : e.vAlign === 'bottom' ? 'bottom' : 'alphabetic';
        if (e.text.includes('\n')) {
          const lines = e.text.split('\n');
          const lh = safeFs * 1.28;
          for (let li = 0; li < lines.length; li++) ctx.fillText(lines[li], 0, li * lh);
        } else {
          ctx.fillText(e.text, 0, 0);
        }
        ctx.restore();
      }
    }
    ctx.setLineDash([]);

    // Paper Space Title Block overlay
    if (isLayout) {
      const padX = Math.max(16, w * 0.04);
      const padY = Math.max(14, h * 0.045);
      const sw = w - padX * 2;
      const sh = h - padY * 2;
      const tbW = Math.min(280, sw * 0.55);
      const tbH = 66;
      const tbx = padX + sw - 14 - tbW;
      const tby = padY + sh - 14 - tbH;
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.6;
      ctx.fillRect(tbx, tby, tbW, tbH);
      ctx.strokeRect(tbx, tby, tbW, tbH);
      ctx.beginPath();
      ctx.moveTo(tbx, tby + 24); ctx.lineTo(tbx + tbW, tby + 24);
      ctx.moveTo(tbx, tby + 45); ctx.lineTo(tbx + tbW, tby + 45);
      ctx.moveTo(tbx + tbW * 0.58, tby + 24); ctx.lineTo(tbx + tbW * 0.58, tby + tbH);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '700 11px "Cairo", "IBM Plex Mono", sans-serif';
      ctx.fillText('المطور / علاء — العبقري العربي AI', tbx + 8, tby + 16);
      ctx.font = '600 9.5px "IBM Plex Mono", monospace';
      ctx.fillText(st.fileName.slice(0, 22), tbx + 8, tby + 38);
      const approxRatio = Math.max(1, Math.round(3780 / Math.max(1, v.scale)));
      ctx.fillText(`SCALE 1:${approxRatio}`, tbx + tbW * 0.61, tby + 38);
      ctx.fillText(`ENT: ${st.entities.length}`, tbx + 8, tby + 59);
      ctx.fillText(new Date().toISOString().slice(0, 10), tbx + tbW * 0.61, tby + 59);
    }

    // Classic blue AutoCAD selection grip squares
    if (selectedEnt) {
      const drawGrip = (gx: number, gy: number) => {
        const sx = tx(gx);
        const sy = ty(gy);
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.strokeRect(sx - 4, sy - 4, 8, 8);
      };
      if (selectedEnt.type === 'LINE') {
        const mx = (selectedEnt.x1 + selectedEnt.x2) / 2;
        const my = (selectedEnt.y1 + selectedEnt.y2) / 2;
        drawGrip(selectedEnt.x1, selectedEnt.y1);
        drawGrip(mx, my);
        drawGrip(selectedEnt.x2, selectedEnt.y2);

        // Live Length & Angle badge on selected line
        const lineLen = Math.hypot(selectedEnt.x2 - selectedEnt.x1, selectedEnt.y2 - selectedEnt.y1);
        const lineAng = ((Math.atan2(selectedEnt.y2 - selectedEnt.y1, selectedEnt.x2 - selectedEnt.x1) * 180) / Math.PI + 360) % 360;
        const label = `L: ${lineLen.toFixed(2)}m · ∠${lineAng.toFixed(1)}°`;
        const lx = tx(mx);
        const ly = ty(my) - 18;
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(12, 16, 23, 0.92)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 1;
        ctx.fillRect(lx - tw / 2, ly - 10, tw, 17);
        ctx.strokeRect(lx - tw / 2, ly - 10, tw, 17);
        ctx.fillStyle = '#bae6fd';
        ctx.textAlign = 'center';
        ctx.fillText(label, lx, ly + 2);
        ctx.textAlign = 'left';
      } else if (selectedEnt.type === 'CIRCLE') {
        drawGrip(selectedEnt.cx, selectedEnt.cy);
        drawGrip(selectedEnt.cx + selectedEnt.r, selectedEnt.cy);
        drawGrip(selectedEnt.cx - selectedEnt.r, selectedEnt.cy);
        drawGrip(selectedEnt.cx, selectedEnt.cy + selectedEnt.r);
        drawGrip(selectedEnt.cx, selectedEnt.cy - selectedEnt.r);
      } else if (selectedEnt.type === 'ARC') {
        drawGrip(selectedEnt.cx, selectedEnt.cy);
      } else if (selectedEnt.type === 'POINT' || selectedEnt.type === 'TEXT') {
        drawGrip(selectedEnt.x, selectedEnt.y);
      } else if (selectedEnt.type === 'POLYLINE') {
        selectedEnt.points.slice(0, 20).forEach((p) => drawGrip(p.x, p.y));
      }
    }

    // Active rubberband preview
    const cw = cursorWorldRef.current;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#fae8b2';
    ctx.fillStyle = '#fae8b2';
    ctx.lineWidth = 1.5;
    if (st.draftStart && (st.tool === 'line' || st.tool === 'dist' || st.tool === 'dim' || st.tool === 'dimlinear' || st.tool === 'xline' || st.tool === 'ray' || st.tool === 'leader')) {
      if (st.tool === 'xline' || st.tool === 'ray') {
        const dx = cw.x - st.draftStart.x;
        const dy = cw.y - st.draftStart.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.01) {
          const ux = dx / len;
          const uy = dy / len;
          ctx.strokeStyle = '#94a3b8';
          ctx.setLineDash([7, 4]);
          ctx.beginPath();
          ctx.moveTo(tx(st.tool === 'ray' ? st.draftStart.x : st.draftStart.x - ux * 300), ty(st.tool === 'ray' ? st.draftStart.y : st.draftStart.y - uy * 300));
          ctx.lineTo(tx(st.draftStart.x + ux * 300), ty(st.draftStart.y + uy * 300));
          ctx.stroke();
        }
      } else if (st.tool === 'dim' || st.tool === 'dimlinear') {
        const dx = cw.x - st.draftStart.x;
        const dy = cw.y - st.draftStart.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.05) {
          const isOrtho = st.tool === 'dimlinear';
          const ux = dx / len;
          const uy = dy / len;
          const nx = -uy;
          const ny = ux;
          const off = 0.65;
          const p1 = { x: st.draftStart.x + nx * off, y: st.draftStart.y + ny * off };
          const p2 = { x: cw.x + nx * off, y: cw.y + ny * off };
          const tk = 0.16;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.25;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(tx(st.draftStart.x), ty(st.draftStart.y)); ctx.lineTo(tx(p1.x + nx * 0.15), ty(p1.y + ny * 0.15));
          ctx.moveTo(tx(cw.x), ty(cw.y)); ctx.lineTo(tx(p2.x + nx * 0.15), ty(p2.y + ny * 0.15));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(tx(p1.x), ty(p1.y)); ctx.lineTo(tx(p2.x), ty(p2.y));
          ctx.moveTo(tx(p1.x - (ux + nx) * tk), ty(p1.y - (uy + ny) * tk)); ctx.lineTo(tx(p1.x + (ux + nx) * tk), ty(p1.y + (uy + ny) * tk));
          ctx.moveTo(tx(p2.x - (ux + nx) * tk), ty(p2.y - (uy + ny) * tk)); ctx.lineTo(tx(p2.x + (ux + nx) * tk), ty(p2.y + (uy + ny) * tk));
          ctx.stroke();
          const ang = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          ctx.fillStyle = '#bae6fd';
          ctx.font = '700 11px "IBM Plex Mono", monospace';
          const lbl = isOrtho
            ? (Math.abs(dx) >= Math.abs(dy) ? `DLI H=${Math.abs(dx).toFixed(2)}m` : `DLI V=${Math.abs(dy).toFixed(2)}m`)
            : `DAL ${len.toFixed(2)}m ∠${ang.toFixed(1)}°`;
          ctx.fillText(lbl, tx((p1.x + p2.x) / 2) - 36, ty((p1.y + p2.y) / 2) - 8);
        }
      } else {
        ctx.beginPath(); ctx.moveTo(tx(st.draftStart.x), ty(st.draftStart.y)); ctx.lineTo(tx(cw.x), ty(cw.y)); ctx.stroke();
        const len = Math.hypot(cw.x - st.draftStart.x, cw.y - st.draftStart.y);
        const ang = ((Math.atan2(cw.y - st.draftStart.y, cw.x - st.draftStart.x) * 180) / Math.PI + 360) % 360;
        ctx.setLineDash([]);
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillText(`${len.toFixed(2)}m ∠${ang.toFixed(1)}°`, tx(cw.x) + 12, ty(cw.y) - 10);
      }
    } else if (st.tool === 'revcloud' && st.draftStart) {
      const pts = makeRevCloudPoints(st.draftStart, cw, 0.7);
      if (pts.length > 2) {
        ctx.strokeStyle = '#fb923c';
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(tx(pts[0].x), ty(pts[0].y));
        pts.forEach((p) => ctx.lineTo(tx(p.x), ty(p.y)));
        ctx.closePath();
        ctx.stroke();
      }
    } else if (st.tool === 'align' && st.alignPts.length > 0) {
      const pts = st.alignPts;
      ctx.save();
      ctx.setLineDash([5, 4]);
      const drawPair = (a: { x: number; y: number }, b: { x: number; y: number }, color: string, l1: string, l2: string) => {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(tx(a.x), ty(a.y)); ctx.lineTo(tx(b.x), ty(b.y)); ctx.stroke();
        ctx.beginPath(); ctx.arc(tx(a.x), ty(a.y), 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(tx(b.x), ty(b.y), 4, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 10px "IBM Plex Mono", monospace';
        ctx.fillText(l1, tx(a.x) + 7, ty(a.y) - 6);
        if (l2) ctx.fillText(l2, tx(b.x) + 7, ty(b.y) - 6);
      };
      if (pts.length === 1) drawPair(pts[0], cw, '#38bdf8', 'S1', 'D1?');
      else if (pts.length === 2) drawPair(pts[0], pts[1], '#38bdf8', 'S1', 'D1');
      else if (pts.length === 3) {
        drawPair(pts[0], pts[1], '#38bdf8', 'S1', 'D1');
        drawPair(pts[2], cw, '#facc15', 'S2', 'D2?');
      }
      ctx.restore();
    } else if (st.draftStart && (st.tool === 'rect' || st.tool === 'solid')) {
      const rx = Math.min(tx(st.draftStart.x), tx(cw.x));
      const ry = Math.min(ty(st.draftStart.y), ty(cw.y));
      const rw = Math.abs(tx(cw.x) - tx(st.draftStart.x));
      const rh = Math.abs(ty(cw.y) - ty(st.draftStart.y));
      if (st.tool === 'solid') {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = st.activeColor !== 'bylayer' ? st.activeColor : (st.layerColors[st.activeLayer] || '#e2b859');
        ctx.fillRect(rx, ry, rw, rh);
        ctx.restore();
      }
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (st.draftStart && (st.tool === 'circle' || st.tool === 'arc' || st.tool === 'polygon' || st.tool === 'ellipse')) {
      const r = Math.hypot(cw.x - st.draftStart.x, cw.y - st.draftStart.y);
      ctx.beginPath();
      if (st.tool === 'ellipse') {
        const pts = makeEllipsePoints(st.draftStart.x, st.draftStart.y, Math.abs(cw.x - st.draftStart.x) || 0.5, Math.abs(cw.y - st.draftStart.y) || 0.3);
        ctx.moveTo(tx(pts[0].x), ty(pts[0].y));
        pts.forEach((p) => ctx.lineTo(tx(p.x), ty(p.y)));
        ctx.closePath();
      } else if (st.tool === 'polygon') {
        const pts = makePolygonPoints(st.draftStart.x, st.draftStart.y, Math.max(0.2, r), parseInt(st.polySides, 10) || 6);
        ctx.moveTo(tx(pts[0].x), ty(pts[0].y));
        pts.forEach((p) => ctx.lineTo(tx(p.x), ty(p.y)));
        ctx.closePath();
      } else {
        ctx.arc(tx(st.draftStart.x), ty(st.draftStart.y), r * v.scale, 0, st.tool === 'arc' ? Math.PI : Math.PI * 2);
      }
      ctx.stroke();
    } else if ((st.tool === 'polyline' || st.tool === 'area' || st.tool === 'spline') && st.polyDraft.length > 0) {
      const previewPts = st.tool === 'spline' && st.polyDraft.length >= 2 ? makeSplinePoints([...st.polyDraft, cw]) : [...st.polyDraft, cw];
      ctx.beginPath();
      ctx.moveTo(tx(previewPts[0].x), ty(previewPts[0].y));
      previewPts.forEach((p) => ctx.lineTo(tx(p.x), ty(p.y)));
      if (st.tool === 'area' && st.polyDraft.length >= 2) ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Polar Tracking green dashed guide ray (classic AutoCAD F10)
    const pg = polarGuideRef.current;
    if (pg && !isLayout) {
      const rad = (pg.angleDeg * Math.PI) / 180;
      const far = Math.max(w, h) * 1.5;
      const px0 = tx(pg.base.x);
      const py0 = ty(pg.base.y);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.lineTo(px0 + Math.cos(rad) * far, py0 - Math.sin(rad) * far);
      ctx.stroke();
      ctx.restore();
    }

    // AutoCAD Blue Window (L->R) / Green Crossing (R->L) Selection Box
    const sb = selBoxRef.current;
    if (sb) {
      const crossing = sb.x2 < sb.x1;
      const bx = Math.min(sb.x1, sb.x2);
      const by = Math.min(sb.y1, sb.y2);
      const bw = Math.abs(sb.x2 - sb.x1);
      const bh = Math.abs(sb.y2 - sb.y1);
      ctx.save();
      ctx.fillStyle = crossing ? 'rgba(34, 197, 94, 0.16)' : 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = crossing ? '#22c55e' : '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash(crossing ? [6, 4] : []);
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
    }

    // OSNAP marker (END / MID / CTR / QUA / INT)
    const os = osnapRef.current;
    if (os && !isLayout) {
      const ox = tx(os.x);
      const oy = ty(os.y);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2.2;
      if (os.kind === 'end') ctx.strokeRect(ox - 5.5, oy - 5.5, 11, 11);
      else if (os.kind === 'ctr') { ctx.beginPath(); ctx.arc(ox, oy, 6.5, 0, Math.PI * 2); ctx.stroke(); }
      else if (os.kind === 'qua') {
        ctx.beginPath(); ctx.moveTo(ox, oy - 7); ctx.lineTo(ox + 7, oy); ctx.lineTo(ox, oy + 7); ctx.lineTo(ox - 7, oy); ctx.closePath(); ctx.stroke();
      } else if (os.kind === 'int') {
        ctx.beginPath(); ctx.moveTo(ox - 6, oy - 6); ctx.lineTo(ox + 6, oy + 6); ctx.moveTo(ox + 6, oy - 6); ctx.lineTo(ox - 6, oy + 6); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(ox, oy - 6.5); ctx.lineTo(ox - 6.5, oy + 5.5); ctx.lineTo(ox + 6.5, oy + 5.5); ctx.closePath(); ctx.stroke();
      }
      const lbl = os.kind.toUpperCase();
      ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
      ctx.fillRect(ox + 9, oy - 11, 28, 14);
      ctx.fillStyle = '#4ade80';
      ctx.font = '700 9px "IBM Plex Mono", monospace';
      ctx.fillText(lbl, ox + 13, oy - 1);
    }

    // Precision Finger Magnifier Loupe (floats above fingertip when touching)
    const lp = loupeRef.current;
    if (lp) {
      const R = 48;
      const lx = Math.max(R + 10, Math.min(w - R - 10, lp.sx));
      const ly = lp.sy > R * 2 + 34 ? lp.sy - R - 42 : Math.min(h - R - 12, lp.sy + R + 42);
      const zoom = 2.2;
      const lScale = v.scale * zoom;
      const ltx = (x: number) => lx + (x - lp.wx) * lScale;
      const lty = (y: number) => ly - (y - lp.wy) * lScale;

      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, R, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1017';
      ctx.fill();
      ctx.clip();

      // Zoomed mini grid
      const gStep = st.snapStep || 0.5;
      const gx0 = Math.floor((lp.wx - R / lScale) / gStep) * gStep;
      const gx1 = Math.ceil((lp.wx + R / lScale) / gStep) * gStep;
      const gy0 = Math.floor((lp.wy - R / lScale) / gStep) * gStep;
      const gy1 = Math.ceil((lp.wy + R / lScale) / gStep) * gStep;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let x = gx0; x <= gx1; x += gStep) { const px = ltx(x); ctx.moveTo(px, ly - R); ctx.lineTo(px, ly + R); }
      for (let y = gy0; y <= gy1; y += gStep) { const py = lty(y); ctx.moveTo(lx - R, py); ctx.lineTo(lx + R, py); }
      ctx.stroke();

      // Zoomed entities
      for (const e of st.entities) {
        if (st.hiddenLayers.has(e.layer)) continue;
        const sel = e.id === st.selectedId;
        ctx.strokeStyle = sel ? '#38bdf8' : e.color || st.layerColors[e.layer] || '#ffffff';
        ctx.lineWidth = sel ? 2.4 : 1.6;
        if (e.type === 'LINE') {
          ctx.beginPath(); ctx.moveTo(ltx(e.x1), lty(e.y1)); ctx.lineTo(ltx(e.x2), lty(e.y2)); ctx.stroke();
        } else if (e.type === 'CIRCLE') {
          ctx.beginPath(); ctx.arc(ltx(e.cx), lty(e.cy), Math.max(2, e.r * lScale), 0, Math.PI * 2); ctx.stroke();
        } else if (e.type === 'ARC') {
          ctx.beginPath(); ctx.arc(ltx(e.cx), lty(e.cy), Math.max(2, e.r * lScale), (-e.endAngle * Math.PI) / 180, (-e.startAngle * Math.PI) / 180); ctx.stroke();
        } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(ltx(e.points[0].x), lty(e.points[0].y));
          for (let i = 1; i < e.points.length; i++) ctx.lineTo(ltx(e.points[i].x), lty(e.points[i].y));
          if (e.closed) ctx.closePath();
          ctx.stroke();
        }
      }

      // Precision center crosshair inside loupe
      ctx.strokeStyle = os ? '#4ade80' : '#fae8b2';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lx - 14, ly); ctx.lineTo(lx - 4, ly);
      ctx.moveTo(lx + 4, ly); ctx.lineTo(lx + 14, ly);
      ctx.moveTo(lx, ly - 14); ctx.lineTo(lx, ly - 4);
      ctx.moveTo(lx, ly + 4); ctx.lineTo(lx, ly + 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fillStyle = os ? '#4ade80' : '#e2b859';
      ctx.fill();
      ctx.restore();

      // Gold outer ring around loupe
      ctx.beginPath();
      ctx.arc(lx, ly, R, 0, Math.PI * 2);
      ctx.strokeStyle = os ? '#22c55e' : '#e2b859';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Crisp coordinate pill underneath loupe
      const badge = `${lp.wx.toFixed(2)}, ${lp.wy.toFixed(2)}${os ? ' · ' + os.kind.toUpperCase() : ''}`;
      ctx.font = '700 10px "IBM Plex Mono", monospace';
      const bw = ctx.measureText(badge).width + 14;
      const by = ly + R + 6;
      ctx.fillStyle = 'rgba(12, 16, 23, 0.94)';
      ctx.strokeStyle = os ? '#22c55e' : 'rgba(226, 184, 89, 0.7)';
      ctx.lineWidth = 1;
      ctx.fillRect(lx - bw / 2, by, bw, 19);
      ctx.strokeRect(lx - bw / 2, by, bw, 19);
      ctx.fillStyle = os ? '#86efac' : '#fae8b2';
      ctx.textAlign = 'center';
      ctx.fillText(badge, lx, by + 13);
      ctx.textAlign = 'left';
    }

    // Instant finger-tap ripple feedback
    const rip = touchRippleRef.current;
    if (rip) {
      const elapsed = performance.now() - rip.start;
      if (elapsed < 260) {
        const p = elapsed / 260;
        const r = 8 + p * 26;
        ctx.save();
        ctx.strokeStyle = `rgba(226, 184, 89, ${(1 - p) * 0.75})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        scheduleDraw();
      } else {
        touchRippleRef.current = null;
      }
    }

    // Classic Desktop AutoCAD Full-Screen Crosshair + Pickbox (Virtual Mouse Mode)
    if (st.mouseMode) {
      if (!mouseCursorRef.current.init) {
        mouseCursorRef.current = { sx: w / 2, sy: h / 2, init: true };
      }
      const msx = mouseCursorRef.current.sx;
      const msy = mouseCursorRef.current.sy;
      const hasSnap = Boolean(os);
      const hasHov = Boolean(hoveredIdRef.current);
      const cCol = hasSnap ? '#4ade80' : hasHov ? '#38bdf8' : 'rgba(255,255,255,0.72)';

      ctx.save();
      // Full-screen hairline crosshairs
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, msy); ctx.lineTo(msx - 8, msy);
      ctx.moveTo(msx + 8, msy); ctx.lineTo(w, msy);
      ctx.moveTo(msx, 0); ctx.lineTo(msx, msy - 8);
      ctx.moveTo(msx, msy + 8); ctx.lineTo(msx, h);
      ctx.stroke();

      // Center AutoCAD pickbox square
      ctx.strokeStyle = cCol;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(msx - 6, msy - 6, 12, 12);

      // Tiny crisp center dot
      ctx.fillStyle = hasSnap ? '#4ade80' : '#e2b859';
      ctx.beginPath();
      ctx.arc(msx, msy, 2, 0, Math.PI * 2);
      ctx.fill();

      // Coordinate readout next to cursor
      const cwPt = cursorWorldRef.current;
      const txt = `${cwPt.x.toFixed(2)}, ${cwPt.y.toFixed(2)}${os ? ' · ' + os.kind.toUpperCase() : ''}`;
      ctx.font = '700 10px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(txt).width + 10;
      const bx = msx + 14 + tw > w ? msx - 14 - tw : msx + 14;
      const by = msy + 14 + 18 > h ? msy - 26 : msy + 14;
      ctx.fillStyle = 'rgba(12, 16, 23, 0.9)';
      ctx.strokeStyle = hasSnap ? '#22c55e' : 'rgba(226, 184, 89, 0.5)';
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by, tw, 17);
      ctx.strokeRect(bx, by, tw, 17);
      ctx.fillStyle = hasSnap ? '#86efac' : '#fae8b2';
      ctx.fillText(txt, bx + 5, by + 12);
      ctx.restore();
    }

    // Bottom-left UCS icon (classic AutoCAD)
    if (!isLayout) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath(); ctx.moveTo(28, h - 28); ctx.lineTo(66, h - 28); ctx.stroke();
      ctx.strokeStyle = '#22c55e';
      ctx.beginPath(); ctx.moveTo(28, h - 28); ctx.lineTo(28, h - 66); ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.font = '700 10px monospace'; ctx.fillText('X', 70, h - 25);
      ctx.fillStyle = '#22c55e'; ctx.fillText('Y', 24, h - 71);
    }

    // Top-right Classic AutoCAD ViewCube / North Compass
    if (!isLayout && w > 360) {
      const vx = w - 46;
      const vy = 46;
      ctx.save();
      ctx.beginPath();
      ctx.arc(vx, vy, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 20, 28, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 184, 89, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(33, 39, 52, 0.9)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(vx - 14, vy - 14, 28, 28);
      ctx.strokeRect(vx - 14, vy - 14, 28, 28);
      ctx.fillStyle = '#fae8b2';
      ctx.font = '700 8.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TOP', vx, vy + 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillText('N', vx, vy - 19);
      ctx.fillStyle = '#9aa4b4';
      ctx.fillText('S', vx, vy + 25);
      ctx.fillText('W', vx - 21, vy + 3);
      ctx.fillText('E', vx + 21, vy + 3);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  };

  function scheduleDraw() {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      drawCanvas();
    });
  }

  // Size canvas buffer ONLY on real container resize (never per frame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || pdfUrl || dwgInfo) return;
    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      canvasSizeRef.current = { w, h, dpr };
      scheduleDraw();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [pdfUrl, dwgInfo]);

  // Redraw whenever structural React state changes
  useEffect(() => {
    scheduleDraw();
  }, [entities, hiddenLayers, layerColors, showGrid, draftStart, polyDraft, tool, pdfUrl, dwgInfo, selectedIds, polySides, mouseMode, showLineweight, workspaceMode, filletFirstId, underlay, pointStyle, spaceFilter]);

  const performClickAt = (sx: number, sy: number, pointerType: string, pointerId: number, clientX: number, clientY: number, button = 0, shiftKey = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    // Immediate finger-press visual ripple feedback
    touchRippleRef.current = { x: sx, y: sy, start: performance.now() };
    scheduleDraw();

    const wp = screenToWorld(sx, sy, rect);
    cursorWorldRef.current = wp;
    updateCoordsDom(wp);

    if (tool === 'pan' || button === 1) {
      const v = viewRef.current;
      panState.current = { x: clientX, y: clientY, ox: v.offsetX, oy: v.offsetY, pointerId };
      return;
    }

    if (button !== 2 && ctxMenu) {
      setCtxMenu(null);
      setCtxSub(null);
      setCtxSub2(null);
    }

    const findHit = (rx: number, ry: number) => {
      const pxTol = pointerType === 'touch' && !mouseMode ? 30 : 14;
      const tol = pxTol / viewRef.current.scale;
      let hit: DxfEntity | null = null;
      let best = tol;
      for (const ent of entities) {
        if (hiddenLayers.has(ent.layer)) continue;
        const d = distToEntity(ent, rx, ry);
        if (d < best) { best = d; hit = ent; }
      }
      return hit;
    };

    const rawWorld = (() => {
      const v = viewRef.current;
      const cx = rect.width / 2 + v.offsetX;
      const cy = rect.height / 2 + v.offsetY;
      return { x: v.originX + (sx - cx) / v.scale, y: v.originY + (cy - sy) / v.scale };
    })();

    // Classic Desktop AutoCAD Right-Click Context Menu (Command / Edit / Default modes!)
    if (button === 2) {
      const isCommandActive =
        (tool === 'line' && Boolean(draftStart)) ||
        ((tool === 'polyline' || tool === 'spline' || tool === 'area') && polyDraft.length > 0) ||
        (tool === 'align' && alignPts.length > 0) ||
        ((tool === 'rect' || tool === 'solid' || tool === 'circle' || tool === 'arc' || tool === 'ellipse' || tool === 'polygon' || tool === 'revcloud' || tool === 'dim' || tool === 'dimlinear' || tool === 'leader' || tool === 'dist' || tool === 'xline' || tool === 'ray') && Boolean(draftStart)) ||
        (tool === 'move' && Boolean(moveRef)) ||
        (tool === 'copy' && Boolean(moveRef));

      let mode: 'command' | 'edit' | 'default' = 'default';
      if (isCommandActive) {
        mode = 'command';
      } else {
        const hitUnder = findHit(rawWorld.x, rawWorld.y);
        if (hitUnder && !selectedIds.includes(hitUnder.id)) {
          setSelectedIds([hitUnder.id]);
          mode = 'edit';
        } else if (selectedIds.length > 0 || hitUnder) {
          mode = 'edit';
        } else {
          mode = 'default';
        }
      }

      setCtxSub(null);
      setCtxSub2(null);
      setShowColorPopover(false);
      setShowCmdSuggest(false);
      void syncClipFromDbRef.current();
      setCtxMenu({ sx, sy, mode, wx: wp.x, wy: wp.y });
      return;
    }

    // Window / Crossing Selection box tool (Blue L->R, Green R->L)
    if (tool === 'winselect') {
      if (!selBoxRef.current) {
        selBoxRef.current = { x1: sx, y1: sy, x2: sx, y2: sy, startWorld: rawWorld, pointerId };
        scheduleDraw();
      } else {
        // Two-tap mode support (great for Virtual Mouse / phone)
        const sb = selBoxRef.current;
        const crossing = sx < sb.x1;
        const box = {
          minX: Math.min(sb.startWorld.x, rawWorld.x),
          maxX: Math.max(sb.startWorld.x, rawWorld.x),
          minY: Math.min(sb.startWorld.y, rawWorld.y),
          maxY: Math.max(sb.startWorld.y, rawWorld.y),
        };
        const matched = entities.filter((ent) => !hiddenLayers.has(ent.layer) && entityMatchesBox(ent, box, crossing)).map((ent) => ent.id);
        setSelectedIds(matched);
        if (matched.length > 0) setShowProps(true);
        pushLog(`${crossing ? 'CROSSING' : 'WINDOW'}: ${matched.length} object(s) selected.`);
        selBoxRef.current = null;
        setTool('select');
        scheduleDraw();
      }
      return;
    }

    // Show magnifier loupe when touching directly (not in virtual mouse mode)
    if (pointerType === 'touch' && !mouseMode) {
      loupeRef.current = { sx, sy, wx: wp.x, wy: wp.y };
    }

    if (tool === 'select') {
      // Check precision blue grip hit first on single selected entity
      const selEnt = selectedIds.length === 1 ? entities.find((x) => x.id === selectedIds[0]) : null;
      if (selEnt) {
        const gTol = (pointerType === 'touch' && !mouseMode ? 24 : 12) / viewRef.current.scale;
        if (selEnt.type === 'LINE') {
          const midX = (selEnt.x1 + selEnt.x2) / 2;
          const midY = (selEnt.y1 + selEnt.y2) / 2;
          if (Math.hypot(rawWorld.x - selEnt.x1, rawWorld.y - selEnt.y1) <= gTol) {
            haptic(10);
            dragEntityRef.current = { id: selEnt.id, orig: selEnt, startWorld: rawWorld, moved: false, gripKind: 'line1' };
            scheduleDraw();
            return;
          }
          if (Math.hypot(rawWorld.x - selEnt.x2, rawWorld.y - selEnt.y2) <= gTol) {
            haptic(10);
            dragEntityRef.current = { id: selEnt.id, orig: selEnt, startWorld: rawWorld, moved: false, gripKind: 'line2' };
            scheduleDraw();
            return;
          }
          if (Math.hypot(rawWorld.x - midX, rawWorld.y - midY) <= gTol) {
            haptic(10);
            dragEntityRef.current = { id: selEnt.id, orig: selEnt, startWorld: rawWorld, moved: false, gripKind: 'lineMid' };
            scheduleDraw();
            return;
          }
        } else if (selEnt.type === 'CIRCLE') {
          if (Math.abs(Math.hypot(rawWorld.x - selEnt.cx, rawWorld.y - selEnt.cy) - selEnt.r) <= gTol) {
            haptic(10);
            dragEntityRef.current = { id: selEnt.id, orig: selEnt, startWorld: rawWorld, moved: false, gripKind: 'circleR' };
            scheduleDraw();
            return;
          }
        } else if (selEnt.type === 'POLYLINE') {
          const idx = selEnt.points.findIndex((p) => Math.hypot(rawWorld.x - p.x, rawWorld.y - p.y) <= gTol);
          if (idx >= 0) {
            haptic(10);
            dragEntityRef.current = { id: selEnt.id, orig: selEnt, startWorld: rawWorld, moved: false, gripKind: 'poly', polyIdx: idx };
            scheduleDraw();
            return;
          }
        }
      }

      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        haptic(8);
        if (shiftKey) {
          setSelectedIds((prev) => (prev.includes(hit.id) ? prev.filter((id) => id !== hit.id) : [...prev, hit.id]));
        } else {
          setSelectedIds([hit.id]);
        }
        setShowProps(true);
        if (!mouseMode && !shiftKey) {
          dragEntityRef.current = { id: hit.id, orig: hit, startWorld: rawWorld, moved: false };
        }
        loupeRef.current = null;
        scheduleDraw();
      } else {
        loupeRef.current = null;
        if (mouseMode) {
          setSelectedIds([]);
          scheduleDraw();
          return;
        }
        // Double-tap empty space = instant Zoom Extents!
        const now = performance.now();
        const lt = lastTapRef.current;
        if (lt && now - lt.t < 300 && Math.hypot(clientX - lt.x, clientY - lt.y) < 36) {
          lastTapRef.current = null;
          haptic(10);
          fitView();
          return;
        }
        lastTapRef.current = { t: now, x: clientX, y: clientY };

        // Smart drag-to-pan on empty space — click/tap without drag clears selection!
        const v = viewRef.current;
        panState.current = { x: clientX, y: clientY, ox: v.offsetX, oy: v.offsetY, pointerId, isSelectPan: true, moved: false };
      }
      return;
    }

    // Real AutoCAD TRIM (TR)
    if (tool === 'trim') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && hit.type === 'LINE') {
        const res = computeTrimLine(hit, rawWorld.x, rawWorld.y, entities, hiddenLayers);
        if (res) {
          haptic(10);
          commitEntities([...entities.filter((x) => x.id !== hit.id), ...res]);
          pushLog(`TRIM: line trimmed (${res.length} segment(s) kept).`);
        } else {
          pushLog('TRIM: No intersection found on this line.');
        }
      } else {
        pushLog('TRIM: Click directly on a LINE segment crossing another object.');
      }
      return;
    }

    // Real AutoCAD EXTEND (EX)
    if (tool === 'extend') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && hit.type === 'LINE') {
        const res = computeExtendLine(hit, rawWorld.x, rawWorld.y, entities, hiddenLayers);
        if (res) {
          haptic(10);
          commitEntities(entities.map((x) => (x.id === hit.id ? res : x)));
          pushLog('EXTEND: line extended to boundary.');
        } else {
          pushLog('EXTEND: No boundary found ahead of this line end.');
        }
      } else {
        pushLog('EXTEND: Click near the end of a LINE to extend it.');
      }
      return;
    }

    // Real AutoCAD FILLET (F)
    if (tool === 'fillet') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (!hit || hit.type !== 'LINE') {
        pushLog('FILLET: Select two LINE entities.');
        return;
      }
      if (!filletFirstId) {
        setFilletFirstId(hit.id);
        pushLog(`FILLET (R=${filletRadius}): Select second line.`);
      } else if (filletFirstId !== hit.id) {
        const a = entities.find((x) => x.id === filletFirstId);
        if (a && a.type === 'LINE') {
          const r = Math.max(0, parseFloat(filletRadius) || 0);
          const res = computeFilletLines(a, hit, r);
          if (res) {
            haptic(10);
            const next = entities.map((x) => (x.id === a.id ? res.lineA : x.id === hit.id ? res.lineB : x));
            if (res.arc) next.push(res.arc);
            commitEntities(next);
            pushLog(`FILLET applied (R=${r.toFixed(2)}m).`);
          } else {
            pushLog('FILLET: Lines are parallel or invalid.');
          }
        }
        setFilletFirstId(null);
      }
      return;
    }

    // Real AutoCAD HATCH (H — ANSI31 diagonal hatch lines)
    if (tool === 'hatch') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && (hit.type === 'CIRCLE' || hit.type === 'POLYLINE')) {
        const sp = Math.max(0.15, parseFloat(hatchSpacing) || 0.45);
        const hLines = makeHatchLines(hit, sp, 45, 'HATCH');
        if (hLines.length > 0) {
          haptic(10);
          if (!layers.includes('HATCH')) setLayers((l) => [...l, 'HATCH']);
          commitEntities([...entities, ...hLines]);
          pushLog(`HATCH ANSI31: ${hLines.length} lines generated.`);
        } else {
          pushLog('HATCH: Shape too small for spacing.');
        }
      } else {
        pushLog('HATCH: Click a closed rectangle/polygon or circle.');
      }
      return;
    }

    // Real AutoCAD EXPLODE (X)
    if (tool === 'explode') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && hit.type === 'POLYLINE') {
        const parts = explodeEntityToLines(hit);
        if (parts && parts.length > 0) {
          haptic(10);
          commitEntities([...entities.filter((x) => x.id !== hit.id), ...parts]);
          setSelectedIds(parts.map((p) => p.id));
          pushLog(`EXPLODE: broke polyline into ${parts.length} LINEs.`);
        }
      } else {
        pushLog('EXPLODE: Click a polyline/rectangle/polygon.');
      }
      return;
    }

    if (tool === 'erase') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        commitEntities(entities.filter((x) => x.id !== hit.id));
        setSelectedIds((prev) => prev.filter((id) => id !== hit.id));
        pushLog('ERASE: 1 object removed.');
      }
      return;
    }
    if (tool === 'offset') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        const d = parseFloat(offsetDist) || 1;
        const off = offsetEntity(hit, d);
        if (off) { commitEntities([...entities, off]); pushLog(`OFFSET distance=${d}`); }
      }
      return;
    }
    if (tool === 'rotate') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) { commitEntities(entities.map((x) => (x.id === hit.id ? rotateEntity(x, 45) : x))); pushLog('ROTATE 45°'); }
      return;
    }
    if (tool === 'scale') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) { commitEntities(entities.map((x) => (x.id === hit.id ? scaleEntity(x, 1.25) : x))); pushLog('SCALE 1.25x'); }
      return;
    }
    if (tool === 'mirror') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) { commitEntities([...entities, { ...mirrorEntityH(hit), id: nextCadId('mr') }]); pushLog('MIRROR created'); }
      return;
    }
    if (tool === 'align') {
      if (selectedIds.length === 0) {
        const hit = findHit(rawWorld.x, rawWorld.y);
        if (hit) {
          haptic(10);
          setSelectedIds([hit.id]);
          setAlignPts([]);
          pushLog('ALIGN: Pick Source Point 1 (S1).');
        } else {
          pushLog('ALIGN: First click an object to align.');
        }
        return;
      }
      const next = [...alignPts, wp];
      if (next.length === 1) {
        setAlignPts(next);
        pushLog('ALIGN: Pick Destination Point 1 (D1).');
      } else if (next.length === 2) {
        setAlignPts(next);
        pushLog('ALIGN: Pick Source Point 2 (S2) — or press Enter to move only.');
      } else if (next.length === 3) {
        setAlignPts(next);
        pushLog('ALIGN: Pick Destination Point 2 (D2).');
      } else if (next.length >= 4) {
        const [s1, d1, s2, d2] = next;
        const selSet = new Set(selectedIds);
        haptic(12);
        commitEntities(entities.map((x) => (selSet.has(x.id) ? alignEntity(x, s1, d1, s2, d2, alignScale) : x)));
        const angDeg = ((Math.atan2(d2.y - d1.y, d2.x - d1.x) - Math.atan2(s2.y - s1.y, s2.x - s1.x)) * 180) / Math.PI;
        pushLog(`ALIGN done (${selectedIds.length} object(s), rot=${angDeg.toFixed(1)}°, scale=${alignScale ? 'ON' : 'OFF'}).`);
        setAlignPts([]);
      }
      return;
    }
    if (tool === 'move' || tool === 'copy') {
      if (selectedIds.length === 0) {
        const hit = findHit(rawWorld.x, rawWorld.y);
        if (hit) { setSelectedIds([hit.id]); setMoveRef(wp); pushLog(`${tool.toUpperCase()}: Pick destination point`); }
      } else if (!moveRef) {
        setMoveRef(wp);
        pushLog(`${tool.toUpperCase()}: Pick destination point (or type @dx,dy)`);
      } else {
        const dx = wp.x - moveRef.x;
        const dy = wp.y - moveRef.y;
        const selSet = new Set(selectedIds);
        if (tool === 'move') {
          commitEntities(entities.map((x) => (selSet.has(x.id) ? translateEntity(x, dx, dy) : x)));
        } else {
          const copies = entities.filter((x) => selSet.has(x.id)).map((t) => translateEntity({ ...t, id: nextCadId('cp') }, dx, dy));
          commitEntities([...entities, ...copies]);
        }
        pushLog(`${tool.toUpperCase()} ${selectedIds.length} object(s) (${dx.toFixed(2)}, ${dy.toFixed(2)})`);
        setMoveRef(null);
      }
      return;
    }
    if (tool === 'chamfer') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (!hit || hit.type !== 'LINE') { pushLog('CHAMFER: Select two LINE entities.'); return; }
      if (!chamferFirstId) {
        setChamferFirstId(hit.id);
        pushLog(`CHAMFER (D=${chamferDist}): Select second line.`);
      } else if (chamferFirstId !== hit.id) {
        const a = entities.find((x) => x.id === chamferFirstId);
        if (a && a.type === 'LINE') {
          const res = computeChamferLines(a, hit, Math.max(0, parseFloat(chamferDist) || 0.5));
          if (res) {
            haptic(10);
            const next = entities.map((x) => (x.id === a.id ? res.lineA : x.id === hit.id ? res.lineB : x));
            if (res.bevel) next.push(res.bevel);
            commitEntities(next);
            pushLog(`CHAMFER applied (D=${chamferDist}m).`);
          } else pushLog('CHAMFER: Lines are parallel.');
        }
        setChamferFirstId(null);
      }
      return;
    }
    if (tool === 'break') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && hit.type === 'LINE') {
        const res = computeBreakLine(hit, rawWorld.x, rawWorld.y, Math.max(0, parseFloat(breakGap) || 0));
        if (res) {
          haptic(10);
          commitEntities([...entities.filter((x) => x.id !== hit.id), ...res]);
          pushLog('BREAK: Line split into 2 segments.');
        }
      } else pushLog('BREAK: Click on a LINE to split.');
      return;
    }
    if (tool === 'join') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (!hit || (hit.type !== 'LINE' && hit.type !== 'POLYLINE')) { pushLog('JOIN: Select two LINE or POLYLINE entities.'); return; }
      if (!joinFirstId) {
        setJoinFirstId(hit.id);
        pushLog('JOIN: Select second line/polyline.');
      } else if (joinFirstId !== hit.id) {
        const a = entities.find((x) => x.id === joinFirstId);
        if (a) {
          const joined = computeJoinEntities(a, hit);
          if (joined) {
            haptic(10);
            commitEntities([...entities.filter((x) => x.id !== a.id && x.id !== hit.id), joined]);
            setSelectedIds([joined.id]);
            pushLog(`JOIN: Merged into 1 polyline (${joined.points.length} vertices).`);
          }
        }
        setJoinFirstId(null);
      }
      return;
    }
    if (tool === 'lengthen') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && hit.type === 'LINE') {
        const d = parseFloat(lengthenDelta) || 1;
        const res = computeLengthenLine(hit, rawWorld.x, rawWorld.y, d);
        if (res) {
          haptic(10);
          commitEntities(entities.map((x) => (x.id === hit.id ? res : x)));
          pushLog(`LENGTHEN: ${d > 0 ? '+' : ''}${d}m applied.`);
        }
      } else pushLog('LENGTHEN: Click near the end of a LINE.');
      return;
    }
    if (tool === 'layoff') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        setHiddenLayers((prev) => new Set([...prev, hit.layer]));
        haptic(8);
        pushLog(`LAYOFF: Layer "${hit.layer}" turned off.`);
      } else pushLog('LAYOFF: Click an object to turn off its layer.');
      return;
    }
    if (tool === 'matchprop') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (!hit) return;
      if (!matchSrcEnt) {
        setMatchSrcEnt({
          layer: hit.layer,
          color: hit.color,
          fillColor: hit.type === 'POLYLINE' ? hit.fillColor : undefined,
          linetype: hit.linetype,
          lineweight: hit.lineweight,
        });
        pushLog(`MATCHPROP: Source layer=${hit.layer}${hit.color ? ` color=${hit.color}` : ''}. Click target object(s).`);
      } else {
        haptic(8);
        commitEntities(
          entities.map((x) => {
            if (x.id !== hit.id) return x;
            const next: DxfEntity = { ...x, layer: matchSrcEnt.layer };
            if (matchSrcEnt.color !== undefined) next.color = matchSrcEnt.color;
            else delete next.color;
            if (matchSrcEnt.fillColor !== undefined && next.type === 'POLYLINE' && next.fillColor !== undefined) next.fillColor = matchSrcEnt.fillColor;
            if (matchSrcEnt.linetype !== undefined) next.linetype = matchSrcEnt.linetype;
            else delete next.linetype;
            if (matchSrcEnt.lineweight !== undefined) next.lineweight = matchSrcEnt.lineweight;
            else delete next.lineweight;
            return next;
          })
        );
        pushLog(`MATCHPROP: Applied properties from "${matchSrcEnt.layer}".`);
      }
      return;
    }
    if (tool === 'divide' || tool === 'measure') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && (hit.type === 'LINE' || hit.type === 'CIRCLE' || hit.type === 'POLYLINE')) {
        const v = tool === 'divide' ? parseFloat(divideCount) || 4 : parseFloat(measureStep) || 1;
        const pts = computeDivideOrMeasure(hit, tool, v, activeLayer);
        if (pts.length > 0) {
          haptic(10);
          commitEntities([...entities, ...pts]);
          pushLog(`${tool.toUpperCase()}: Created ${pts.length} point node(s).`);
        }
      } else pushLog(`${tool.toUpperCase()}: Click a line, circle, or polyline.`);
      return;
    }
    if (tool === 'donut') {
      const r1 = parseFloat(donutIn) || 0.35;
      const r2 = parseFloat(donutOut) || 0.7;
      haptic(10);
      commitEntities([...entities, ...makeDonutEntities(wp.x, wp.y, r1, r2, activeLayer)]);
      pushLog(`DONUT placed (${r1} / ${r2}).`);
      return;
    }
    if (tool === 'arrayrect') {
      const targets = selectedIds.length > 0 ? entities.filter((e) => selectedIds.includes(e.id)) : (() => { const h = findHit(rawWorld.x, rawWorld.y); return h ? [h] : []; })();
      if (targets.length === 0) { pushLog('ARRAYRECT: Select object(s) first.'); return; }
      const copies = computeRectArray(targets, parseFloat(arrayRows) || 2, parseFloat(arrayCols) || 3, parseFloat(arrayDx) || 2.5, parseFloat(arrayDy) || 2.5);
      haptic(12);
      commitEntities([...entities, ...copies]);
      pushLog(`ARRAYRECT: Added ${copies.length} objects (${arrayRows}×${arrayCols}).`);
      return;
    }
    if (tool === 'arraypolar') {
      const targets = selectedIds.length > 0 ? entities.filter((e) => selectedIds.includes(e.id)) : [];
      if (targets.length === 0) { pushLog('ARRAYPOLAR: Select object(s) first, then click center.'); return; }
      const copies = computePolarArray(targets, wp.x, wp.y, parseFloat(polarCount) || 6);
      haptic(12);
      commitEntities([...entities, ...copies]);
      pushLog(`ARRAYPOLAR: Added ${copies.length} copies around (${wp.x.toFixed(1)}, ${wp.y.toFixed(1)}).`);
      return;
    }
    if (tool === 'dimradius' || tool === 'dimdiameter') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit && (hit.type === 'CIRCLE' || hit.type === 'ARC')) {
        if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
        const isDia = tool === 'dimdiameter';
        const val = isDia ? hit.r * 2 : hit.r;
        const lbl = isDia ? `Ø${val.toFixed(2)} m` : `R${val.toFixed(2)} m`;
        const ang = Math.atan2(wp.y - hit.cy, wp.x - hit.cx);
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        commitEntities([
          ...entities,
          { id: nextCadId('dr'), type: 'LINE', layer: 'DIMENSIONS', x1: isDia ? hit.cx - ux * hit.r : hit.cx, y1: isDia ? hit.cy - uy * hit.r : hit.cy, x2: hit.cx + ux * hit.r, y2: hit.cy + uy * hit.r },
          { id: nextCadId('dt'), type: 'TEXT', layer: 'DIMENSIONS', x: hit.cx + ux * (hit.r * 0.5 + 0.3), y: hit.cy + uy * (hit.r * 0.5 + 0.3), h: 0.42, text: lbl },
        ]);
        pushLog(`${isDia ? 'DIMDIAMETER' : 'DIMRADIUS'} = ${lbl}`);
      } else pushLog('Click a CIRCLE or ARC.');
      return;
    }
    if (tool === 'dimangular') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (!hit || hit.type !== 'LINE') { pushLog('DIMANGULAR: Click two LINE entities.'); return; }
      if (!angularFirstId) {
        setAngularFirstId(hit.id);
        pushLog('DIMANGULAR: Click second line.');
      } else if (angularFirstId !== hit.id) {
        const a = entities.find((x) => x.id === angularFirstId);
        if (a && a.type === 'LINE') {
          const ents = makeAngularDimEntities(a, hit);
          if (ents) {
            if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
            commitEntities([...entities, ...ents]);
            pushLog('DIMANGULAR created.');
          } else pushLog('DIMANGULAR: Lines are parallel.');
        }
        setAngularFirstId(null);
      }
      return;
    }
    if (tool === 'dimcontinue') {
      if (!dimContLast) {
        setDimContLast(wp);
        pushLog('DIMCONTINUE: Click next point to chain dimension.');
      } else {
        const dx = wp.x - dimContLast.x;
        const dy = wp.y - dimContLast.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.05) {
          if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
          const ux = dx / len; const uy = dy / len; const nx = -uy; const ny = ux;
          const off = 0.65;
          const p1 = { x: dimContLast.x + nx * off, y: dimContLast.y + ny * off };
          const p2 = { x: wp.x + nx * off, y: wp.y + ny * off };
          commitEntities([
            ...entities,
            { id: nextCadId('de'), type: 'LINE', layer: 'DIMENSIONS', x1: dimContLast.x, y1: dimContLast.y, x2: p1.x + nx * 0.12, y2: p1.y + ny * 0.12 },
            { id: nextCadId('de'), type: 'LINE', layer: 'DIMENSIONS', x1: wp.x, y1: wp.y, x2: p2.x + nx * 0.12, y2: p2.y + ny * 0.12 },
            { id: nextCadId('dm'), type: 'LINE', layer: 'DIMENSIONS', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
            { id: nextCadId('dt'), type: 'TEXT', layer: 'DIMENSIONS', x: (p1.x + p2.x) / 2 - 0.5, y: (p1.y + p2.y) / 2 + 0.18, h: 0.4, text: `${len.toFixed(2)} m` },
          ]);
          setDimContLast(wp);
          pushLog(`DIMCONTINUE = ${len.toFixed(2)} m (Esc to stop)`);
        }
      }
      return;
    }
    if (tool === 'table') {
      if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
      haptic(10);
      commitEntities([...entities, ...makeCoordTableEntities(wp, entities, 'DIMENSIONS')]);
      pushLog('TABLE inserted.');
      return;
    }
    if (tool === 'id') {
      const msg = `E=${wp.x.toFixed(3)}, N=${wp.y.toFixed(3)}, Z=0.000`;
      setMeasureText(msg);
      pushLog(`ID: ${msg}`);
      if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
      commitEntities([
        ...entities,
        { id: nextCadId('pt'), type: 'POINT', layer: 'DIMENSIONS', x: wp.x, y: wp.y },
        { id: nextCadId('tx'), type: 'TEXT', layer: 'DIMENSIONS', x: wp.x + 0.25, y: wp.y + 0.25, h: 0.34, text: `E:${wp.x.toFixed(2)} N:${wp.y.toFixed(2)}` },
      ]);
      return;
    }
    if (tool === 'list') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        setSelectedIds([hit.id]);
        setShowProps(true);
        const len = computeEntityLength(hit);
        const area = computeEntityArea(hit);
        pushLog(`LIST [${hit.type}] Layer=${hit.layer} | L=${len.toFixed(2)}m | A=${area.toFixed(2)}m²`);
      } else pushLog('LIST: Click an object to inspect.');
      return;
    }
    if (tool === 'block') {
      const sc = Math.max(0.2, parseFloat(blockScale) || 1);
      if (customBlocks[activeBlock]) {
        const copies = customBlocks[activeBlock].map((e) => cloneEntityWithId(e, wp.x, wp.y, 'cb'));
        commitEntities([...entities, ...copies]);
        pushLog(`INSERT custom block "${activeBlock}"`);
      } else {
        commitEntities([...entities, ...makeBlockEntities(activeBlock as BuiltInBlockId, wp.x, wp.y, sc)]);
        pushLog(`INSERT block "${activeBlock}" (scale=${sc})`);
      }
      haptic(10);
      return;
    }
    if (tool === 'stretch') {
      const hit = findHit(rawWorld.x, rawWorld.y);
      if (hit) {
        setSelectedIds([hit.id]);
        setShowProps(true);
        setTool('select');
        pushLog('STRETCH: Drag any cyan grip vertex to stretch smoothly!');
      }
      return;
    }
    if (tool === 'point') {
      commitEntities([...entities, withActiveColor({ id: nextCadId('pt'), type: 'POINT', layer: activeLayer, x: wp.x, y: wp.y })]);
      pushLog(`POINT (${wp.x.toFixed(2)}, ${wp.y.toFixed(2)})`);
      return;
    }
    if (tool === 'text' || tool === 'mtext') {
      const h = Math.max(0.2, parseFloat(textHeight) || 0.55);
      const rawT = textDraft.trim() || 'TEXT';
      const lines = tool === 'mtext' ? rawT.split('|') : [rawT];
      const ents: DxfEntity[] = lines.map((ln, idx) =>
        withActiveColor({
          id: nextCadId('tx'),
          type: 'TEXT',
          layer: activeLayer,
          x: wp.x,
          y: wp.y - idx * (h * 1.45),
          h,
          text: ln.trim(),
        })
      );
      commitEntities([...entities, ...ents]);
      pushLog(`${tool.toUpperCase()} "${rawT}"`);
      return;
    }
    if (tool === 'polyline' || tool === 'area' || tool === 'spline') {
      const pts = [...polyDraft, wp];
      setPolyDraft(pts);
      if (tool === 'area' && pts.length >= 3) {
        let sum = 0;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          sum += a.x * b.y - b.x * a.y;
        }
        const msg = `Area = ${formatNumber(Math.abs(sum) / 2)} m²`;
        setMeasureText(msg);
        pushLog(msg);
      }
      return;
    }

    if (!draftStart) {
      setDraftStart(wp);
      if (tool === 'line') pushLog('LINE: Specify next point (or type length / @dx,dy / @len<ang)');
      return;
    }

    if (tool === 'dist') {
      const len = Math.hypot(wp.x - draftStart.x, wp.y - draftStart.y);
      const ang = ((Math.atan2(wp.y - draftStart.y, wp.x - draftStart.x) * 180) / Math.PI + 360) % 360;
      const msg = `DIST = ${len.toFixed(3)} m | Angle = ${ang.toFixed(1)}°`;
      setMeasureText(msg);
      pushLog(msg);
      setDraftStart(null);
    } else if (tool === 'xline' || tool === 'ray') {
      const xl = makeXline(draftStart, wp, activeLayer, tool === 'ray');
      if (xl) { commitEntities([...entities, xl]); pushLog(`${tool.toUpperCase()} added.`); }
      setDraftStart(null);
    } else if (tool === 'revcloud') {
      const pts = makeRevCloudPoints(draftStart, wp, 0.7);
      if (pts.length >= 3) {
        commitEntities([...entities, { id: nextCadId('rc'), type: 'POLYLINE', layer: activeLayer, color: '#fb923c', closed: true, points: pts }]);
        pushLog('REVCLOUD created.');
      }
      setDraftStart(null);
    } else if (tool === 'leader') {
      if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
      const txt = textDraft.trim() || 'NOTE';
      commitEntities([...entities, ...makeLeaderEntities(draftStart, wp, txt, Math.max(0.25, parseFloat(textHeight) || 0.42), 'DIMENSIONS')]);
      pushLog(`LEADER "${txt}"`);
      setDraftStart(null);
    } else if (tool === 'dimlinear') {
      if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
      const res = makeLinearOrthoDim(draftStart, wp, 'DIMENSIONS');
      if (res.dist > 0.05) {
        commitEntities([...entities, ...res.ents]);
        pushLog(`DIMLINEAR (${res.axis}) = ${res.dist.toFixed(2)} m`);
      }
      setDraftStart(null);
    } else if (tool === 'dim') {
      // Real AutoCAD DIMALIGNED — Architectural aligned dimension parallel to P1->P2
      const dx = wp.x - draftStart.x;
      const dy = wp.y - draftStart.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) { setDraftStart(null); return; }
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const off = 0.65;
      const p1 = { x: draftStart.x + nx * off, y: draftStart.y + ny * off };
      const p2 = { x: wp.x + nx * off, y: wp.y + ny * off };
      const tk = 0.16;
      if (!layers.includes('DIMENSIONS')) setLayers((l) => [...l, 'DIMENSIONS']);
      commitEntities([
        ...entities,
        // Extension lines
        { id: nextCadId('de'), type: 'LINE', layer: 'DIMENSIONS', x1: draftStart.x, y1: draftStart.y, x2: p1.x + nx * 0.15, y2: p1.y + ny * 0.15 },
        { id: nextCadId('de'), type: 'LINE', layer: 'DIMENSIONS', x1: wp.x, y1: wp.y, x2: p2.x + nx * 0.15, y2: p2.y + ny * 0.15 },
        // Dimension line
        { id: nextCadId('dm'), type: 'LINE', layer: 'DIMENSIONS', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
        // Architectural diagonal ticks
        { id: nextCadId('dk'), type: 'LINE', layer: 'DIMENSIONS', x1: p1.x - (ux + nx) * tk, y1: p1.y - (uy + ny) * tk, x2: p1.x + (ux + nx) * tk, y2: p1.y + (uy + ny) * tk },
        { id: nextCadId('dk'), type: 'LINE', layer: 'DIMENSIONS', x1: p2.x - (ux + nx) * tk, y1: p2.y - (uy + ny) * tk, x2: p2.x + (ux + nx) * tk, y2: p2.y + (uy + ny) * tk },
        // Centered text label
        { id: nextCadId('dt'), type: 'TEXT', layer: 'DIMENSIONS', x: (p1.x + p2.x) / 2 - 0.55, y: (p1.y + p2.y) / 2 + 0.18, h: 0.42, text: `${len.toFixed(2)} m` },
      ]);
      pushLog(`DIMALIGNED (DAL) = ${len.toFixed(2)} m`);
      setDraftStart(null);
    } else if (tool === 'line') {
      // Real AutoCAD continuous LINE chaining!
      commitEntities([...entities, withActiveColor({ id: nextCadId('ln'), type: 'LINE', layer: activeLayer, x1: draftStart.x, y1: draftStart.y, x2: wp.x, y2: wp.y })]);
      setDraftStart(wp);
      pushLog(`LINE segment L=${Math.hypot(wp.x - draftStart.x, wp.y - draftStart.y).toFixed(2)}m (Esc/Enter to finish)`);
    } else if (tool === 'rect') {
      commitEntities([
        ...entities,
        withActiveColor({
          id: nextCadId('rc'),
          type: 'POLYLINE',
          layer: activeLayer,
          closed: true,
          points: [draftStart, { x: wp.x, y: draftStart.y }, wp, { x: draftStart.x, y: wp.y }],
        }),
      ]);
      setDraftStart(null);
    } else if (tool === 'solid') {
      const fillHex = activeColor !== 'bylayer' ? activeColor : (layerColors[activeLayer] || '#e2b859');
      commitEntities([
        ...entities,
        {
          id: nextCadId('so'),
          type: 'POLYLINE',
          layer: activeLayer,
          color: fillHex,
          fillColor: fillHex,
          fillOpacity: 0.72,
          stroke: true,
          closed: true,
          points: [draftStart, { x: wp.x, y: draftStart.y }, wp, { x: draftStart.x, y: wp.y }],
        },
      ]);
      pushLog(`SOLID created (${fillHex}).`);
      setDraftStart(null);
    } else if (tool === 'circle') {
      const r = Math.hypot(wp.x - draftStart.x, wp.y - draftStart.y);
      if (r > 0.05) commitEntities([...entities, withActiveColor({ id: nextCadId('ci'), type: 'CIRCLE', layer: activeLayer, cx: draftStart.x, cy: draftStart.y, r })]);
      setDraftStart(null);
    } else if (tool === 'arc') {
      const r = Math.hypot(wp.x - draftStart.x, wp.y - draftStart.y);
      const endAng = ((Math.atan2(wp.y - draftStart.y, wp.x - draftStart.x) * 180) / Math.PI + 360) % 360;
      if (r > 0.05) commitEntities([...entities, withActiveColor({ id: nextCadId('ar'), type: 'ARC', layer: activeLayer, cx: draftStart.x, cy: draftStart.y, r, startAngle: 0, endAngle: Math.max(15, endAng) })]);
      setDraftStart(null);
    } else if (tool === 'ellipse') {
      const rx = Math.max(0.2, Math.abs(wp.x - draftStart.x));
      const ry = Math.max(0.2, Math.abs(wp.y - draftStart.y));
      commitEntities([...entities, withActiveColor({ id: nextCadId('el'), type: 'POLYLINE', layer: activeLayer, closed: true, points: makeEllipsePoints(draftStart.x, draftStart.y, rx, ry) })]);
      setDraftStart(null);
    } else if (tool === 'polygon') {
      const r = Math.max(0.2, Math.hypot(wp.x - draftStart.x, wp.y - draftStart.y));
      commitEntities([...entities, withActiveColor({ id: nextCadId('pg'), type: 'POLYLINE', layer: activeLayer, closed: true, points: makePolygonPoints(draftStart.x, draftStart.y, r, parseInt(polySides, 10) || 6) })]);
      setDraftStart(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }

    if (activePointersRef.current.size >= 2) {
      panState.current = null;
      dragEntityRef.current = null;
      mouseTrackRef.current = null;
      selBoxRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left - rect.width / 2;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top - rect.height / 2;
      const v = viewRef.current;
      const wx = v.originX + (midX - v.offsetX) / v.scale;
      const wy = v.originY + (v.offsetY - midY) / v.scale;
      pinchState.current = { dist: Math.max(10, d), scale: v.scale, midX, midY, ox: v.offsetX, oy: v.offsetY, wx, wy };
      return;
    }

    // In Virtual Mouse Trackpad Mode: dragging moves desktop cursor, quick tap clicks at cursor!
    if (stateRef.current.mouseMode && e.button !== 1 && e.button !== 2) {
      if (!mouseCursorRef.current.init) {
        mouseCursorRef.current = { sx: rect.width / 2, sy: rect.height / 2, init: true };
      }
      mouseTrackRef.current = {
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      scheduleDraw();
      return;
    }

    performClickAt(sx, sy, e.pointerType, e.pointerId, e.clientX, e.clientY, e.button, e.shiftKey);
  };

  const triggerVirtualMouseClick = (button = 0) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!mouseCursorRef.current.init) {
      mouseCursorRef.current = { sx: rect.width / 2, sy: rect.height / 2, init: true };
    }
    const { sx, sy } = mouseCursorRef.current;
    haptic(10);
    performClickAt(sx, sy, 'mouse', -1, rect.left + sx, rect.top + sy, button, false);
  };

  const copySelectionToClipboard = (basePoint?: { x: number; y: number }, cutAfter = false) => {
    if (selectedIds.length === 0) {
      onToast('حدد عنصر واحد على الأقل الأول', 'info');
      pushLog(`${cutAfter ? 'CUTCLIP' : 'COPYCLIP'}: Select object(s) first.`);
      return;
    }
    const selSet = new Set(selectedIds);
    const copied = entities.filter((e) => selSet.has(e.id));
    if (copied.length === 0) return;
    const usedColors: Record<string, string> = {};
    copied.forEach((e) => {
      if (e.layer && layerColors[e.layer]) usedColors[e.layer] = layerColors[e.layer];
    });
    const cbBounds = computeBounds(copied, { includePaperSpace: true });
    const centerPt = { x: (cbBounds.minX + cbBounds.maxX) / 2, y: (cbBounds.minY + cbBounds.maxY) / 2 };
    const bp = basePoint && Number.isFinite(basePoint.x) && Number.isFinite(basePoint.y) ? basePoint : undefined;
    const payload = {
      entities: copied,
      layerColors: usedColors,
      sourceFile: fileName,
      basePoint: bp,
      insunits: activeInsunits,
      insbase: activeInsbase,
      copiedAt: Date.now(),
    };
    liveCadClipboard = payload;
    setHasIdbClip(true);
    setClipboardEnts(copied);
    setClipboardMeta({
      layerColors: usedColors,
      sourceFile: fileName,
      basePoint: bp,
      insunits: activeInsunits,
      insbase: activeInsbase,
    });
    void saveCadClipboardDb(payload);
    if (cutAfter) {
      commitEntities(entities.filter((x) => !selSet.has(x.id)));
      setSelectedIds([]);
    }
    const refPt = bp || centerPt;
    const unitLbl = getUnitShortLabel(activeInsunits);
    onToast(
      `تم ${cutAfter ? 'قص' : 'نسخ'} ${copied.length.toLocaleString()} عنصر (${refPt.x.toFixed(2)}, ${refPt.y.toFixed(2)}${unitLbl ? ` · ${unitLbl}` : ''})`,
      'success'
    );
    pushLog(`${cutAfter ? 'CUTCLIP' : bp ? 'COPYBASE' : 'COPYCLIP'}: ${cutAfter ? 'Cut' : 'Copied'} ${copied.length} object(s) from ${fileName} (ref ${refPt.x.toFixed(3)}, ${refPt.y.toFixed(3)}${unitLbl ? `, unit=${unitLbl}` : ''}).`);
  };

  const getClipboardData = () => {
    if (liveCadClipboard && liveCadClipboard.entities.length > 0) {
      return {
        ents: liveCadClipboard.entities,
        colors: liveCadClipboard.layerColors,
        file: liveCadClipboard.sourceFile,
        basePoint: liveCadClipboard.basePoint,
        insunits: liveCadClipboard.insunits,
        insbase: liveCadClipboard.insbase,
      };
    }
    if (clipboardEnts.length > 0) {
      return {
        ents: clipboardEnts,
        colors: clipboardMeta.layerColors,
        file: clipboardMeta.sourceFile,
        basePoint: clipboardMeta.basePoint,
        insunits: clipboardMeta.insunits,
        insbase: clipboardMeta.insbase,
      };
    }
    const saved = readSavedCadClipboard();
    if (saved.entities.length > 0) {
      liveCadClipboard = saved;
      setClipboardEnts(saved.entities);
      setClipboardMeta({
        layerColors: saved.layerColors,
        sourceFile: saved.sourceFile,
        basePoint: saved.basePoint,
        insunits: saved.insunits,
        insbase: saved.insbase,
      });
    }
    return {
      ents: saved.entities,
      colors: saved.layerColors,
      file: saved.sourceFile,
      basePoint: saved.basePoint,
      insunits: saved.insunits,
      insbase: saved.insbase,
    };
  };

  const executePasteWithData = (
    srcData: {
      ents: DxfEntity[];
      colors: Record<string, string>;
      file: string;
      basePoint?: { x: number; y: number };
      insunits?: number;
      insbase?: { x: number; y: number };
    },
    opts: {
      mode: 'offset' | 'original' | 'point' | 'block' | 'special';
      targetPt?: { x: number; y: number };
      dx?: number;
      dy?: number;
      scale?: number;
      rot?: number;
      useActiveLayer?: boolean;
      scaleFromOrigin?: boolean;
    }
  ) => {
    const { ents: srcEnts, colors: srcColors, file: srcFile, basePoint, insunits: srcUnits } = srcData;
    if (srcEnts.length === 0) {
      onToast('الحافظة فارغة — حدد عناصر واعمل نسخ الأول', 'info');
      pushLog('PASTE: Clipboard is empty.');
      return;
    }

    // Strict 1:1 exact world coordinates by default! NEVER silently multiply by $INSUNITS headers
    // (real survey DXF/DWG files routinely have mismatched mm/m headers while sharing exact meter coordinates).
    const scaleVal = opts.scale && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 1;
    const rotDeg = opts.rot && Number.isFinite(opts.rot) ? opts.rot : 0;
    const useOriginScale = Boolean(opts.scaleFromOrigin && Math.abs(scaleVal - 1) > 1e-9);

    const originScaledSrc = useOriginScale
      ? srcEnts.map((e) => scaleEntityFromOrigin(e, scaleVal))
      : srcEnts;

    const srcBounds = computeBounds(originScaledSrc, { includePaperSpace: true });
    const srcCenter = { x: (srcBounds.minX + srcBounds.maxX) / 2, y: (srcBounds.minY + srcBounds.maxY) / 2 };
    const ref = basePoint
      ? (useOriginScale ? { x: basePoint.x * scaleVal, y: basePoint.y * scaleVal } : basePoint)
      : srcCenter;

    let dx = 0;
    let dy = 0;
    if (opts.mode === 'offset') {
      if (opts.targetPt && basePoint) {
        dx = opts.targetPt.x - ref.x;
        dy = opts.targetPt.y - ref.y;
      } else if (opts.targetPt) {
        dx = opts.targetPt.x - srcCenter.x;
        dy = opts.targetPt.y - srcCenter.y;
      } else {
        dx = 1;
        dy = 1;
      }
    } else if (opts.mode === 'block') {
      if (opts.targetPt) {
        dx = opts.targetPt.x - ref.x;
        dy = opts.targetPt.y - ref.y;
      } else {
        dx = 1;
        dy = 1;
      }
    } else if (opts.mode === 'point' && opts.targetPt) {
      dx = opts.targetPt.x - ref.x;
      dy = opts.targetPt.y - ref.y;
    } else if (opts.mode === 'special') {
      dx = opts.dx ?? 0;
      dy = opts.dy ?? 0;
    }

    const ensureModelVisible = spaceFilter === 'model';
    const pasted = originScaledSrc.map((e) => {
      let item = cloneEntityWithId(e, 0, 0, opts.mode === 'original' ? 'po' : opts.mode === 'block' ? 'pb' : 'pa');
      if (ensureModelVisible && item.isPaperSpace) item = { ...item, isPaperSpace: false };
      if (opts.useActiveLayer) item = { ...item, layer: activeLayer };
      if (!useOriginScale && Math.abs(scaleVal - 1) > 1e-9) item = scaleEntity(item, scaleVal);
      if (Math.abs(rotDeg) > 1e-9) item = rotateEntity(item, rotDeg);
      if (Math.abs(dx) > 1e-12 || Math.abs(dy) > 1e-12) item = translateEntity(item, dx, dy);
      return item;
    });

    if (opts.mode === 'block') {
      const blkName = `BLK_${Object.keys(customBlocks).length + 1}`;
      const normalized = originScaledSrc.map((e) => {
        const c = cloneEntityWithId(e, -ref.x, -ref.y, 'bl');
        return ensureModelVisible && c.isPaperSpace ? { ...c, isPaperSpace: false } : c;
      });
      setCustomBlocks((prev) => ({ ...prev, [blkName]: normalized }));
      setActiveBlock(blkName);
      pushLog(`PASTEBLOCK: Saved block "${blkName}" (${normalized.length} objects) and inserted.`);
      onToast(`تم اللصق كبلوك: ${blkName} (${pasted.length} عنصر)`, 'success');
    }

    const missingLayers: string[] = [];
    const pastedLayerSet = new Set<string>();
    pasted.forEach((e) => {
      if (e.layer) {
        pastedLayerSet.add(e.layer);
        if (!layers.includes(e.layer) && !missingLayers.includes(e.layer)) missingLayers.push(e.layer);
      }
    });
    if (missingLayers.length > 0) {
      setLayers((prev) => Array.from(new Set([...prev, ...missingLayers])));
      setLayerColors((prev) => {
        const next = { ...prev };
        missingLayers.forEach((l, i) => {
          if (!next[l]) next[l] = srcColors[l] || DEFAULT_LAYER_COLORS[l] || LAYER_PALETTE[(layers.length + i) % LAYER_PALETTE.length];
        });
        return next;
      });
    }
    if (Array.from(pastedLayerSet).some((l) => hiddenLayers.has(l))) {
      setHiddenLayers((prev) => {
        const next = new Set(prev);
        pastedLayerSet.forEach((l) => next.delete(l));
        return next;
      });
    }

    const hasPastedPoints = pasted.some((e) => e.type === 'POINT');
    if (hasPastedPoints && pointStyle.pdmode === 1) {
      // Ensure pasted survey points are NEVER invisible if target DXF header set $PDMODE=1 (None)
      setPointStyle((prev) => ({ ...prev, pdmode: 3 }));
    }

    const existingEnts = entities;
    const wasEmpty = existingEnts.length === 0;
    const dstBounds = !wasEmpty ? computeBounds(existingEnts, { includePaperSpace: spaceFilter === 'all', hiddenLayers }) : null;
    commitEntities([...existingEnts, ...pasted]);
    setSelectedIds(pasted.map((e) => e.id));
    window.setTimeout(() => scheduleDraw(), 0);

    if (opts.mode === 'original' || (opts.mode === 'special' && dx === 0 && dy === 0)) {
      const pb = computeBounds(pasted, { includePaperSpace: true });
      const midX = (pb.minX + pb.maxX) / 2;
      const midY = (pb.minY + pb.maxY) / 2;
      const cw = canvasSizeRef.current.w || 900;
      const ch = canvasSizeRef.current.h || 520;
      const v = viewRef.current;
      const pMinSX = cw / 2 + (pb.minX - v.originX) * v.scale + v.offsetX;
      const pMaxSX = cw / 2 + (pb.maxX - v.originX) * v.scale + v.offsetX;
      const pMinSY = ch / 2 - (pb.maxY - v.originY) * v.scale + v.offsetY;
      const pMaxSY = ch / 2 - (pb.minY - v.originY) * v.scale + v.offsetY;
      const isOffscreen = pMaxSX < 10 || pMinSX > cw - 10 || pMaxSY < 10 || pMinSY > ch - 10;
      // Immediately center on the pasted points/entities if they landed outside the current view!
      if (wasEmpty || isOffscreen) {
        window.setTimeout(() => fitView(pasted, null, true), 30);
      }

      let overlapNote = '';
      if (dstBounds) {
        const overlaps =
          pb.minX <= dstBounds.maxX && pb.maxX >= dstBounds.minX &&
          pb.minY <= dstBounds.maxY && pb.maxY >= dstBounds.minY;
        const dMidX = (dstBounds.minX + dstBounds.maxX) / 2;
        const dMidY = (dstBounds.minY + dstBounds.maxY) / 2;
        const dist = Math.hypot(midX - dMidX, midY - dMidY);
        if (overlaps) {
          overlapNote = ' · تطابق على نفس الإحداثيات';
        } else {
          const srcToM = getUnitScaleToMeters(srcUnits);
          const dstToM = getUnitScaleToMeters(activeInsunits);
          const suggestedRatio = srcToM && dstToM && srcUnits !== activeInsunits ? srcToM / dstToM : 1;
          const scaledMidX = midX * suggestedRatio;
          const scaledMidY = midY * suggestedRatio;
          const scaledDist = Math.hypot(scaledMidX - dMidX, scaledMidY - dMidY);
          if (Math.abs(suggestedRatio - 1) > 1e-6 && scaledDist < dist * 0.2) {
            overlapNote = ` · فرق المركزين ${dist.toFixed(1)} — لو إحدى اللوحتين بوحدة مختلفة (${getUnitShortLabel(srcUnits)}/${getUnitShortLabel(activeInsunits)}) افتح Paste Special واختر ×${suggestedRatio}`;
          } else {
            overlapNote = ` · فرق المركزين ${dist.toFixed(2)}`;
          }
        }
      }

      const fromNote = srcFile && srcFile !== fileName ? ` من ${srcFile}` : '';
      const scaleNote = useOriginScale ? ` · مقياس وحدة ×${scaleVal}` : '';
      onToast(
        `تم لصق ${pasted.length.toLocaleString()} عنصر فوراً في مكانها الأصلي (1:1)${fromNote}${scaleNote}${overlapNote} (${midX.toFixed(2)}, ${midY.toFixed(2)})`,
        'success'
      );
      pushLog(`PASTEORIG (Ctrl+B): Pasted ${pasted.length} object(s)${fromNote}${scaleNote} at exact 1:1 coordinates (${midX.toFixed(3)}, ${midY.toFixed(3)})${overlapNote}.`);
    } else if (opts.mode !== 'block') {
      pushLog(`PASTE: Inserted ${pasted.length} object(s).`);
      onToast(`تم لصق ${pasted.length} عنصر`, 'success');
    }
  };

  const pasteClipboardEntities = (opts: {
    mode: 'offset' | 'original' | 'point' | 'block' | 'special';
    targetPt?: { x: number; y: number };
    dx?: number;
    dy?: number;
    scale?: number;
    rot?: number;
    useActiveLayer?: boolean;
    scaleFromOrigin?: boolean;
  }) => {
    const syncData = getClipboardData();
    if (syncData.ents.length > 0) {
      executePasteWithData(syncData, opts);
      return;
    }
    // Async fallback for huge drawings stored exclusively in IndexedDB (>2.5 MB)
    void (async () => {
      const dbData = await loadCadClipboardDb();
      if (dbData.entities.length === 0) {
        onToast('الحافظة فارغة — حدد عناصر واعمل نسخ الأول', 'info');
        pushLog('PASTE: Clipboard is empty.');
        return;
      }
      setHasIdbClip(true);
      setClipboardEnts(dbData.entities);
      setClipboardMeta({
        layerColors: dbData.layerColors,
        sourceFile: dbData.sourceFile,
        basePoint: dbData.basePoint,
        insunits: dbData.insunits,
        insbase: dbData.insbase,
      });
      executePasteWithData(
        {
          ents: dbData.entities,
          colors: dbData.layerColors,
          file: dbData.sourceFile,
          basePoint: dbData.basePoint,
          insunits: dbData.insunits,
          insbase: dbData.insbase,
        },
        opts
      );
    })();
  };

  const pasteAsHyperlink = async (targetPt?: { x: number; y: number }) => {
    const { ents: srcEnts, file: srcFile } = getClipboardData();
    let linkText = '';
    try {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) linkText = txt.trim();
    } catch {
      /* clipboard permission unavailable */
    }
    if (!linkText) {
      if (srcEnts.length === 0) {
        onToast('مفيش رابط أو عناصر منسوخة في الحافظة', 'info');
        pushLog('PASTEHYPERLINK: Clipboard empty.');
        return;
      }
      const b = computeBounds(srcEnts, { includePaperSpace: true });
      const cx = ((b.minX + b.maxX) / 2).toFixed(2);
      const cy = ((b.minY + b.maxY) / 2).toFixed(2);
      linkText = `${srcFile || 'Drawing'} (${cx}, ${cy})`;
    }
    const pt = targetPt || { x: viewRef.current.originX, y: viewRef.current.originY };
    const h = Math.max(0.25, 14 / Math.max(1e-9, viewRef.current.scale));
    const linkEnt: DxfEntity = {
      id: nextCadId('hl'),
      type: 'TEXT',
      layer: activeLayer,
      color: '#38bdf8',
      x: pt.x,
      y: pt.y,
      h,
      text: `🔗 ${linkText}`,
    };
    commitEntities([...entities, linkEnt]);
    setSelectedIds([linkEnt.id]);
    onToast(`تم اللصق كرابط: ${linkText}`, 'success');
    pushLog(`PASTEHYPERLINK: Inserted link "${linkText}".`);
  };

  const executeCommand = (rawCmd: string) => {
    const raw = rawCmd.trim();
    setCmdInput('');
    setShowCmdSuggest(false);

    // Real AutoCAD behavior: Enter on empty prompt repeats last command (or ends active chain)
    if (!raw) {
      if (tool === 'line' && draftStart) { setDraftStart(null); polarGuideRef.current = null; pushLog('LINE ended.'); }
      else if (tool === 'align' && alignPts.length === 2 && selectedIds.length > 0) {
        const [s1, d1] = alignPts;
        const selSet = new Set(selectedIds);
        commitEntities(entities.map((x) => (selSet.has(x.id) ? translateEntity(x, d1.x - s1.x, d1.y - s1.y) : x)));
        setAlignPts([]);
        pushLog('ALIGN (1-point move) completed.');
      } else if (tool === 'polyline' && polyDraft.length >= 2) {
        commitEntities([...entities, { id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: false, points: polyDraft }]);
        setPolyDraft([]);
        pushLog('POLYLINE completed.');
      } else if (lastCmdRef.current) {
        executeCommand(lastCmdRef.current);
      }
      return;
    }

    // Real AutoCAD Direct Coordinate / Distance entry during active drawing!
    const activeBase = draftStart || (tool === 'polyline' && polyDraft.length > 0 ? polyDraft[polyDraft.length - 1] : null) || moveRef;
    const directPt = parseCadCoordinate(raw, activeBase, cursorWorldRef.current);
    if (directPt && (tool === 'line' || tool === 'polyline' || tool === 'rect' || tool === 'circle' || tool === 'dim' || tool === 'move' || tool === 'copy' || tool === 'point')) {
      pushLog(`Point: (${directPt.x.toFixed(2)}, ${directPt.y.toFixed(2)})`);
      if (tool === 'point') {
        commitEntities([...entities, { id: nextCadId('pt'), type: 'POINT', layer: activeLayer, x: directPt.x, y: directPt.y }]);
      } else if (tool === 'move' && moveRef && selectedIds.length > 0) {
        const dx = directPt.x - moveRef.x;
        const dy = directPt.y - moveRef.y;
        const selSet = new Set(selectedIds);
        commitEntities(entities.map((e) => (selSet.has(e.id) ? translateEntity(e, dx, dy) : e)));
        setMoveRef(null);
      } else if (tool === 'copy' && moveRef && selectedIds.length > 0) {
        const dx = directPt.x - moveRef.x;
        const dy = directPt.y - moveRef.y;
        const selSet = new Set(selectedIds);
        commitEntities([...entities, ...entities.filter((e) => selSet.has(e.id)).map((t) => translateEntity({ ...t, id: nextCadId('cp') }, dx, dy))]);
        setMoveRef(null);
      } else if (tool === 'polyline') {
        setPolyDraft((p) => [...p, directPt]);
      } else if (!draftStart) {
        setDraftStart(directPt);
      } else if (tool === 'line') {
        commitEntities([...entities, { id: nextCadId('ln'), type: 'LINE', layer: activeLayer, x1: draftStart.x, y1: draftStart.y, x2: directPt.x, y2: directPt.y }]);
        setDraftStart(directPt);
      } else if (tool === 'rect') {
        commitEntities([...entities, { id: nextCadId('rc'), type: 'POLYLINE', layer: activeLayer, closed: true, points: [draftStart, { x: directPt.x, y: draftStart.y }, directPt, { x: draftStart.x, y: directPt.y }] }]);
        setDraftStart(null);
      } else if (tool === 'circle') {
        const r = Math.hypot(directPt.x - draftStart.x, directPt.y - draftStart.y);
        if (r > 0.05) commitEntities([...entities, { id: nextCadId('ci'), type: 'CIRCLE', layer: activeLayer, cx: draftStart.x, cy: draftStart.y, r }]);
        setDraftStart(null);
      } else if (tool === 'dim') {
        const len = Math.hypot(directPt.x - draftStart.x, directPt.y - draftStart.y);
        commitEntities([
          ...entities,
          { id: nextCadId('dm'), type: 'LINE', layer: 'DIMENSIONS', x1: draftStart.x, y1: draftStart.y, x2: directPt.x, y2: directPt.y },
          { id: nextCadId('dt'), type: 'TEXT', layer: 'DIMENSIONS', x: (draftStart.x + directPt.x) / 2, y: (draftStart.y + directPt.y) / 2 + 0.35, h: 0.42, text: `${len.toFixed(2)} m` },
        ]);
        setDraftStart(null);
      }
      scheduleDraw();
      return;
    }

    const parts = raw.split(/\s+/);
    const cmd = parts[0].toUpperCase();
    const parsePt = (s: string | undefined, base: { x: number; y: number } | null = null) =>
      s ? parseCadCoordinate(s, base, cursorWorldRef.current) : null;

    pushLog(`Command: ${raw}`);
    const nonRepeat = new Set([
      'HELP', 'U', 'UNDO', 'REDO', 'PASTECLIP', 'PASTE', 'PASTEORIG', 'PCAL',
      'PASTECALIBRATE', 'PASTEALIGN', 'PASTEORIGINAL', 'PORIG', 'PASTEBLOCK',
      'PASTEHYPERLINK', 'COPYBASE', 'COPYCLIP', 'CUTCLIP', 'CB', 'SAVE', 'EXPORT',
    ]);
    if (cmd && !nonRepeat.has(cmd)) {
      lastCmdRef.current = cmd;
      setRecentCmds((prev) => [cmd, ...prev.filter((c) => c !== cmd)].slice(0, 6));
    }

    if (cmd === 'LINE' || cmd === 'L') {
      lastCmdRef.current = 'L';
      const a = parsePt(parts[1]);
      const b = parsePt(parts[2], a);
      if (a && b) commitEntities([...entities, { id: nextCadId('ln'), type: 'LINE', layer: activeLayer, x1: a.x, y1: a.y, x2: b.x, y2: b.y }]);
      else { setTool('line'); if (a) setDraftStart(a); pushLog('LINE: Specify first point or type x,y / @dx,dy / @len<ang'); }
    } else if (cmd === 'POLYLINE' || cmd === 'PL') { lastCmdRef.current = 'PL'; setTool('polyline'); setPolyDraft([]); }
    else if (cmd === 'CLOSE' && tool === 'polyline' && polyDraft.length >= 2) {
      commitEntities([...entities, { id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: true, points: polyDraft }]);
      setPolyDraft([]);
    } else if (cmd === 'RECTANG' || cmd === 'REC' || cmd === 'RECT') {
      lastCmdRef.current = 'REC';
      const a = parsePt(parts[1]); const b = parsePt(parts[2], a);
      if (a && b) commitEntities([...entities, { id: nextCadId('rc'), type: 'POLYLINE', layer: activeLayer, closed: true, points: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }] }]);
      else setTool('rect');
    } else if (cmd === 'CIRCLE' || cmd === 'C') {
      lastCmdRef.current = 'C';
      const c = parsePt(parts[1]); const r = parseFloat(parts[2] ?? '');
      if (c && r > 0) commitEntities([...entities, { id: nextCadId('ci'), type: 'CIRCLE', layer: activeLayer, cx: c.x, cy: c.y, r }]);
      else setTool('circle');
    } else if (cmd === 'ARC' || cmd === 'A') { lastCmdRef.current = 'A'; setTool('arc'); }
    else if (cmd === 'ELLIPSE' || cmd === 'EL') {
      lastCmdRef.current = 'EL';
      const c = parsePt(parts[1]); const rad = parsePt(parts[2]);
      if (c && rad) commitEntities([...entities, { id: nextCadId('el'), type: 'POLYLINE', layer: activeLayer, closed: true, points: makeEllipsePoints(c.x, c.y, Math.abs(rad.x), Math.abs(rad.y)) }]);
      else setTool('ellipse');
    } else if (cmd === 'POLYGON' || cmd === 'POL') {
      lastCmdRef.current = 'POL';
      const c = parsePt(parts[1]); const r = parseFloat(parts[2] ?? ''); const s = parseInt(parts[3] ?? '6', 10);
      if (c && r > 0) commitEntities([...entities, { id: nextCadId('pg'), type: 'POLYLINE', layer: activeLayer, closed: true, points: makePolygonPoints(c.x, c.y, r, s) }]);
      else setTool('polygon');
    } else if (cmd === 'POINT' || cmd === 'PO') {
      const p = parsePt(parts[1]);
      if (p) commitEntities([...entities, { id: nextCadId('pt'), type: 'POINT', layer: activeLayer, x: p.x, y: p.y }]);
      else setTool('point');
    } else if (cmd === 'PTYPE' || cmd === 'DDPTYPE' || cmd === 'PT' || cmd === 'PTAYBE' || cmd === 'PTYP') {
      setShowPtypeModal(true);
      pushLog(`PTYPE: Current PDMODE=${pointStyle.pdmode}, PDSIZE=${pointStyle.pdsize}${pointStyle.relative ? '%' : 'm'}.`);
    } else if (cmd === 'PDMODE') {
      const m = parseInt(parts[1] ?? '', 10);
      if (Number.isFinite(m) && PTYPE_OPTIONS.some((o) => o.pdmode === m)) {
        setPointStyle((prev) => ({ ...prev, pdmode: m }));
        pushLog(`PDMODE set to ${m}.`);
        onToast(`تم تغيير شكل النقاط (PDMODE=${m}).`, 'success');
      } else {
        setShowPtypeModal(true);
        pushLog('PDMODE valid values: 0,1,2,3,4,32,34,35,64,66,67,96,98,99');
      }
    } else if (cmd === 'PDSIZE') {
      const s = parseFloat(parts[1] ?? '');
      if (Number.isFinite(s) && s !== 0) {
        const rel = s < 0 ? true : pointStyle.relative;
        const val = Math.max(0.1, Math.min(50, Math.abs(s)));
        setPointStyle((prev) => ({ ...prev, pdsize: val, relative: s < 0 ? true : rel }));
        pushLog(`PDSIZE set to ${val}${s < 0 ? '%' : rel ? '%' : 'm'}.`);
        onToast(`تم تغيير حجم النقاط (PDSIZE=${val}).`, 'success');
      } else {
        setShowPtypeModal(true);
        pushLog(`PDSIZE current: ${pointStyle.pdsize}`);
      }
    } else if (cmd === 'TEXT' || cmd === 'T') {
      const p = parsePt(parts[1]);
      if (p && parts[2]) commitEntities([...entities, { id: nextCadId('tx'), type: 'TEXT', layer: activeLayer, x: p.x, y: p.y, h: parseFloat(textHeight) || 0.55, text: parts.slice(2).join(' ') }]);
      else setTool('text');
    } else if (cmd === 'DIM' || cmd === 'DIMALIGNED' || cmd === 'DAL' || cmd === 'ALIGNED') {
      lastCmdRef.current = 'DAL';
      setTool('dim');
      pushLog('DIMALIGNED (DAL): Specify first point, then second point.');
    } else if (cmd === 'ALIGN' || cmd === 'AL') {
      lastCmdRef.current = 'AL';
      setAlignPts([]);
      setTool('align');
      pushLog(selectedIds.length > 0 ? 'ALIGN: Pick Source Point 1 (S1).' : 'ALIGN: Select object(s) first.');
    } else if (cmd === 'TRIM' || cmd === 'TR') { lastCmdRef.current = 'TR'; setTool('trim'); pushLog('TRIM: Click the line segment to trim at intersections.'); }
    else if (cmd === 'EXTEND' || cmd === 'EX') { lastCmdRef.current = 'EX'; setTool('extend'); pushLog('EXTEND: Click near a line end to extend to boundary.'); }
    else if (cmd === 'FILLET' || cmd === 'F') {
      lastCmdRef.current = 'F';
      if (parts[1]) setFilletRadius(parts[1]);
      setFilletFirstId(null);
      setTool('fillet');
      pushLog(`FILLET (R=${parts[1] || filletRadius}): Select first line.`);
    } else if (cmd === 'CHAMFER' || cmd === 'CHA') {
      if (parts[1]) setChamferDist(parts[1]);
      setChamferFirstId(null); setTool('chamfer');
      pushLog(`CHAMFER (D=${parts[1] || chamferDist}): Select first line.`);
    } else if (cmd === 'XLINE' || cmd === 'XL') { setTool('xline'); }
    else if (cmd === 'RAY') { setTool('ray'); }
    else if (cmd === 'SPLINE' || cmd === 'SPL') { setTool('spline'); setPolyDraft([]); }
    else if (cmd === 'DONUT' || cmd === 'DO') {
      if (parts[1]) setDonutIn(parts[1]);
      if (parts[2]) setDonutOut(parts[2]);
      setTool('donut');
    } else if (cmd === 'REVCLOUD' || cmd === 'CLOUD') { setTool('revcloud'); }
    else if (cmd === 'DIVIDE' || cmd === 'DIV') { if (parts[1]) setDivideCount(parts[1]); setTool('divide'); }
    else if (cmd === 'MEASURE' || cmd === 'ME') { if (parts[1]) setMeasureStep(parts[1]); setTool('measure'); }
    else if (cmd === 'BREAK' || cmd === 'BR') { if (parts[1]) setBreakGap(parts[1]); setTool('break'); }
    else if (cmd === 'JOIN' || cmd === 'J') { setJoinFirstId(null); setTool('join'); }
    else if (cmd === 'LENGTHEN' || cmd === 'LEN') { if (parts[1]) setLengthenDelta(parts[1]); setTool('lengthen'); }
    else if (cmd === 'MATCHPROP' || cmd === 'MA') { setMatchSrcEnt(null); setTool('matchprop'); }
    else if (cmd === 'ARRAYRECT' || cmd === 'AR' || cmd === 'ARRAY') { setTool('arrayrect'); }
    else if (cmd === 'ARRAYPOLAR' || cmd === 'ARP') { setTool('arraypolar'); }
    else if (cmd === 'STRETCH' || cmd === 'S') { setTool('stretch'); }
    else if (cmd === 'MTEXT' || cmd === 'MT') { setTool('mtext'); }
    else if (cmd === 'LEADER' || cmd === 'LE' || cmd === 'MLEADER') { setTool('leader'); }
    else if (cmd === 'DIMLINEAR' || cmd === 'DLI') { setTool('dimlinear'); }
    else if (cmd === 'DIMCONTINUE' || cmd === 'DCO') { setDimContLast(null); setTool('dimcontinue'); }
    else if (cmd === 'DIMRADIUS' || cmd === 'DRA') { setTool('dimradius'); }
    else if (cmd === 'DIMDIAMETER' || cmd === 'DDI') { setTool('dimdiameter'); }
    else if (cmd === 'DIMANGULAR' || cmd === 'DAN') { setAngularFirstId(null); setTool('dimangular'); }
    else if (cmd === 'TABLE' || cmd === 'TB') { setTool('table'); }
    else if (cmd === 'ID') { setTool('id'); }
    else if (cmd === 'LIST' || cmd === 'LI') { setTool('list'); }
    else if (cmd === 'INSERT' || cmd === 'I' || cmd === 'BLOCK') {
      if (parts[1]) setActiveBlock(parts[1].toUpperCase());
      setRibbonTab('insert');
      setTool('block');
    } else if (cmd === 'PEDIT' || cmd === 'PE') {
      if (selectedEntity && selectedEntity.type === 'POLYLINE') {
        commitEntities(entities.map((e) => (e.id === selectedEntity.id && e.type === 'POLYLINE' ? { ...e, closed: !e.closed } : e)));
        pushLog(`PEDIT: Toggled closed=${!selectedEntity.closed}`);
      } else pushLog('PEDIT: Select a polyline first.');
    } else if (cmd === 'OVERKILL' || cmd === 'OV') {
      const res = computeOverkill(entities);
      if (res.removed > 0) commitEntities(res.kept);
      pushLog(`OVERKILL: Removed ${res.removed} duplicate object(s).`);
    } else if (cmd === 'PURGE' || cmd === 'PU') {
      const used = new Set(entities.map((e) => e.layer));
      const keptLayers = layers.filter((l) => used.has(l) || l === activeLayer || l === '0');
      const rem = layers.length - keptLayers.length;
      setLayers(keptLayers);
      pushLog(`PURGE: Cleaned ${rem} unused layer(s).`);
    } else if (cmd === 'QSELECT' || cmd === 'QS') {
      const matched = entities.filter((e) => !hiddenLayers.has(e.layer) && (qSelectType === 'ALL' || e.type === qSelectType)).map((e) => e.id);
      setSelectedIds(matched);
      setShowProps(matched.length > 0);
      pushLog(`QSELECT (${qSelectType}): ${matched.length} object(s).`);
    } else if (cmd === 'SELECTSIMILAR' || cmd === 'SS') {
      if (selectedEntity) {
        const matched = entities.filter((e) => e.type === selectedEntity.type && e.layer === selectedEntity.layer).map((e) => e.id);
        setSelectedIds(matched);
        setShowProps(true);
        pushLog(`SELECTSIMILAR: ${matched.length} object(s).`);
      } else pushLog('SELECTSIMILAR: Select 1 object first.');
    } else if (cmd === 'ISOLATE' || cmd === 'ISO') {
      if (selectedEntity) {
        setHiddenLayers(new Set(layers.filter((l) => l !== selectedEntity.layer)));
        pushLog(`ISOLATE layer: ${selectedEntity.layer}`);
      } else pushLog('ISOLATE: Select an object first.');
    } else if (cmd === 'UNISOLATE' || cmd === 'UNISO') {
      setHiddenLayers(new Set());
      pushLog('UNISOLATE: All layers visible.');
    } else if (cmd === 'XYZ') {
      const rows = ['Name,Easting_X,Northing_Y,Layer'];
      let idx = 1;
      entities.forEach((e) => {
        if (e.type === 'POINT') rows.push(`P${idx++},${e.x.toFixed(3)},${e.y.toFixed(3)},${e.layer}`);
        else if (e.type === 'LINE') {
          rows.push(`L${idx++}A,${e.x1.toFixed(3)},${e.y1.toFixed(3)},${e.layer}`);
          rows.push(`L${idx - 1}B,${e.x2.toFixed(3)},${e.y2.toFixed(3)},${e.layer}`);
        }
      });
      downloadTextFile(`${fileName.replace(/\.[^.]+$/, '')}-coords.csv`, rows.join('\n'), 'text/csv');
      onToast('تم تصدير جدول الإحداثيات XYZ بنجاح!', 'success');
    } else if (cmd === 'HATCH' || cmd === 'H' || cmd === 'BH') {
      lastCmdRef.current = 'H';
      if (parts[1]) setHatchSpacing(parts[1]);
      setTool('hatch');
      pushLog('HATCH ANSI31: Click inside/on a closed polyline or circle.');
    } else if (cmd === 'EXPLODE' || cmd === 'X') {
      if (selectedEntity && selectedEntity.type === 'POLYLINE') {
        const segs = explodeEntityToLines(selectedEntity);
        if (segs) { commitEntities([...entities.filter((x) => x.id !== selectedEntity.id), ...segs]); setSelectedIds(segs.map((s) => s.id)); pushLog(`EXPLODE: ${segs.length} lines.`); }
      } else { setTool('explode'); pushLog('EXPLODE: Click a polyline/rectangle.'); }
    } else if (cmd === 'MOVE' || cmd === 'M') {
      const d = parsePt(parts[1]);
      if (d && selectedIds.length > 0) {
        const selSet = new Set(selectedIds);
        commitEntities(entities.map((e) => (selSet.has(e.id) ? translateEntity(e, d.x, d.y) : e)));
      } else setTool('move');
    } else if (cmd === 'COPY' || cmd === 'CO') {
      const d = parsePt(parts[1]);
      if (d && selectedIds.length > 0) {
        const selSet = new Set(selectedIds);
        commitEntities([...entities, ...entities.filter((e) => selSet.has(e.id)).map((t) => translateEntity({ ...t, id: nextCadId('cp') }, d.x, d.y))]);
      } else setTool('copy');
    } else if (cmd === 'OFFSET' || cmd === 'O') {
      if (parts[1]) setOffsetDist(parts[1]);
      setTool('offset');
    } else if (cmd === 'ROTATE' || cmd === 'RO') {
      const ang = parseFloat(parts[1] ?? '');
      if (Number.isFinite(ang) && selectedIds.length > 0) {
        const selSet = new Set(selectedIds);
        commitEntities(entities.map((e) => (selSet.has(e.id) ? rotateEntity(e, ang) : e)));
      } else setTool('rotate');
    } else if (cmd === 'SCALE' || cmd === 'SC') {
      const fac = parseFloat(parts[1] ?? '');
      if (Number.isFinite(fac) && fac > 0 && selectedIds.length > 0) {
        const selSet = new Set(selectedIds);
        commitEntities(entities.map((e) => (selSet.has(e.id) ? scaleEntity(e, fac) : e)));
      } else setTool('scale');
    } else if (cmd === 'MIRROR' || cmd === 'MI') { setTool('mirror'); }
    else if (cmd === 'DIST' || cmd === 'DI') { setTool('dist'); }
    else if (cmd === 'AREA' || cmd === 'AA') { setTool('area'); setPolyDraft([]); }
    else if (cmd === 'SELECTALL' || cmd === 'ALL') {
      setSelectedIds(entities.filter((x) => !hiddenLayers.has(x.layer)).map((x) => x.id));
      setShowProps(true);
      pushLog(`Selected all (${entities.length} objects).`);
    } else if (cmd === 'ERASE' || cmd === 'E') {
      if (parts[1]?.toUpperCase() === 'ALL') { commitEntities([]); setSelectedIds([]); pushLog('Erased all objects.'); }
      else if (selectedIds.length > 0) {
        const selSet = new Set(selectedIds);
        commitEntities(entities.filter((x) => !selSet.has(x.id)));
        pushLog(`ERASE: ${selectedIds.length} object(s) deleted.`);
        setSelectedIds([]);
      } else setTool('erase');
    } else if (cmd === 'ZOOM' || cmd === 'Z' || cmd === 'ZE') { fitView(); }
    else if (cmd === 'UNDO' || cmd === 'U') { undo(); }
    else if (cmd === 'REDO') { redo(); }
    else if (cmd === 'GRID' || cmd === 'F7') { setShowGrid((v) => !v); pushLog(`GRID: ${!showGrid ? 'ON' : 'OFF'}`); }
    else if (cmd === 'ORTHO' || cmd === 'F8') { setOrthoEnabled((v) => !v); pushLog(`ORTHO: ${!orthoEnabled ? 'ON' : 'OFF'}`); }
    else if (cmd === 'POLAR' || cmd === 'F10') { setPolarEnabled((v) => !v); pushLog(`POLAR: ${!polarEnabled ? 'ON' : 'OFF'}`); }
    else if (cmd === 'SNAP' || cmd === 'F9') { setSnapEnabled((v) => !v); pushLog(`SNAP: ${!snapEnabled ? 'ON' : 'OFF'}`); }
    else if (cmd === 'OSNAP' || cmd === 'F3') { setOsnapEnabled((v) => !v); pushLog(`OSNAP: ${!osnapEnabled ? 'ON' : 'OFF'}`); }
    else if (cmd === 'LW' || cmd === 'LWT') { setShowLineweight((v) => !v); }
    else if (cmd === 'REGEN' || cmd === 'RE') { scheduleDraw(); pushLog('REGEN: Regenerating model.'); }
    else if (cmd === 'PAN' || cmd === 'P') { setTool('pan'); }
    else if (cmd === 'SELECT' || cmd === 'SEL') { setTool('select'); }
    else if (cmd === 'WINSELECT' || cmd === 'W') { setTool('winselect'); }
    else if (cmd === 'OPEN') { setOpenAsOverlay(false); fileInputRef.current?.click(); }
    else if (cmd === 'EXPORT' || cmd === 'PLOT' || cmd === 'PRINT') { setShowExportModal(true); }
    else if (cmd === 'PDF') { void handleExportFormat('pdf', false); }
    else if (cmd === 'SVG') { void handleExportFormat('svg', false); }
    else if (cmd === 'DXF') { void handleExportFormat('dxf', false); }
    else if (cmd === 'JSON') { void handleExportFormat('json', false); }
    else if (cmd === 'LAYOUT') { setWorkspaceMode('layout'); }
    else if (cmd === 'MODEL') { setWorkspaceMode('model'); }
    else if (cmd === 'LAYER' || cmd === 'LA') { setRibbonTab('layers'); }
    else if (cmd === 'NEW') {
      userTouchedDocRef.current = true;
      commitEntities([]);
      setSelectedIds([]);
      setFileName('Drawing1.dxf');
      setActiveInsunits(undefined);
      setActiveInsbase(undefined);
      setUnderlay(null);
      pdfBytesRef.current = null;
      void clearCadWorkspaceDb();
    }
    else if (cmd === 'SAVE') { saveDxfToPhone(); }
    else if (cmd === 'PNG') { savePngToPhone(); }
    else if (cmd === 'COLOR' || cmd === 'COL') {
      const arg = (parts[1] || '').trim();
      const upper = arg.toUpperCase();
      if (!arg) {
        if (selectedIds.length > 0) setShowColorPopover(true);
        else setShowProps(true);
        pushLog('COLOR: Pick a color from the palette or type COL #ff0000 | COL red | COL bylayer');
      } else if (upper === 'BYLAYER' || upper === 'BL') {
        applyColorToSelected('bylayer');
      } else if (NAMED_CAD_COLORS[upper]) {
        applyColorToSelected(NAMED_CAD_COLORS[upper]);
      } else if (/^#[0-9a-fA-F]{6}$/.test(arg)) {
        applyColorToSelected(arg);
      } else {
        pushLog('COLOR: Use a color name (red, yellow, green, cyan, blue, white, gold), #RRGGBB, or bylayer.');
      }
    } else if (cmd === 'PROPERTIES' || cmd === 'PR' || cmd === 'MO' || cmd === 'CH' || cmd === 'CHPROP') {
      setShowProps((v) => !v);
      pushLog('PROPERTIES panel toggled.');
    } else if (cmd === 'SETBYLAYER' || cmd === 'SBL') {
      const targetIds = selectedIds.length > 0 ? selectedIds : entities.map((e) => e.id);
      applyPropsToIds(targetIds, { clearColor: true, clearLinetype: true, clearLineweight: true });
      pushLog(`SETBYLAYER: Reset ${targetIds.length} object(s) to ByLayer.`);
    } else if (cmd === 'SOLID' || cmd === 'SO') {
      setTool('solid');
      pushLog('SOLID: Pick corner 1, then corner 2 for filled solid region.');
    } else if (cmd === 'LAYOFF' || cmd === 'LO') {
      setTool('layoff');
      pushLog('LAYOFF: Click an object to hide its layer.');
    } else if (cmd === 'COPYBASE' || cmd === 'CB' || cmd === 'COPYCLIP') {
      copySelectionToClipboard(cmd === 'COPYBASE' || cmd === 'CB' ? cursorWorldRef.current : undefined, false);
    } else if (cmd === 'CUTCLIP') {
      copySelectionToClipboard(undefined, true);
    } else if (cmd === 'PASTEBLOCK') {
      pasteClipboardEntities({ mode: 'block' });
    } else if (cmd === 'PASTEHYPERLINK') {
      void pasteAsHyperlink(cursorWorldRef.current);
    } else if (
      cmd === 'PASTECLIP' ||
      cmd === 'PASTE' ||
      cmd === 'PASTEORIG' ||
      cmd === 'PASTECALIBRATE' ||
      cmd === 'PASTEALIGN' ||
      cmd === 'PASTEORIGINAL' ||
      cmd === 'PORIG' ||
      cmd === 'PCAL'
    ) {
      const isOrig = cmd !== 'PASTECLIP' && cmd !== 'PASTE';
      pasteClipboardEntities({ mode: isOrig ? 'original' : 'offset' });
    } else if (cmd === 'FIND' || cmd === 'FI') {
      const q = (parts.slice(1).join(' ') || findQuery).trim().toLowerCase();
      if (!q) { pushLog('FIND: Type FIND <word> to search text objects.'); }
      else {
        const matched = entities.filter((e) => e.type === 'TEXT' && e.text.toLowerCase().includes(q)).map((e) => e.id);
        setSelectedIds(matched);
        if (matched.length > 0) setShowProps(true);
        pushLog(`FIND "${q}": Found ${matched.length} text object(s).`);
      }
    } else if (cmd === 'TEXTEDIT' || cmd === 'DDEDIT' || cmd === 'ED') {
      if (selectedEntity && selectedEntity.type === 'TEXT') {
        setShowProps(true);
        pushLog('TEXTEDIT: Edit the text inside the Properties panel.');
      } else pushLog('TEXTEDIT: Select a TEXT/MTEXT object first.');
    } else if (cmd === 'REVERSE' || cmd === 'REV') {
      const selSet = new Set(selectedIds);
      let count = 0;
      const next = entities.map((e) => {
        if (!selSet.has(e.id)) return e;
        if (e.type === 'POLYLINE') { count++; return { ...e, points: [...e.points].reverse() }; }
        if (e.type === 'LINE') { count++; return { ...e, x1: e.x2, y1: e.y2, x2: e.x1, y2: e.y1 }; }
        return e;
      });
      if (count > 0) { commitEntities(next); pushLog(`REVERSE: Reversed ${count} object(s).`); }
      else pushLog('REVERSE: Select a LINE or POLYLINE first.');
    } else if (cmd === 'FLATTEN' || cmd === 'FLAT') {
      let zCount = 0;
      const next = entities.map((e) => {
        if (e.type === 'POINT' && e.z) { zCount++; return { ...e, z: 0 }; }
        return e;
      });
      if (zCount > 0) commitEntities(next);
      pushLog(`FLATTEN: Zeroed Z on ${zCount} point(s).`);
    } else if (cmd === 'OOPS') {
      undo();
    } else if (cmd === 'HELP') {
      pushLog('Commands: L, PL, XL, RAY, SPL, REC, SO (SOLID), C, A, EL, POL, DO, REVCLOUD, PO, PTYPE, DIV, ME, T, MT, LE, DLI, DAL, DCO, DRA, DDI, DAN, TB, ID, LI, I, H, TR, EX, F, CHA, BR, J, LEN, MA, COL (COLOR), PR (PROPERTIES), SBL (SETBYLAYER), CB (COPYBASE), PASTE, PCAL (PASTEORIG), FIND, ED, REV, FLAT, OOPS, LO (LAYOFF), AR, ARP, X, AL, M, CO, O, S, RO, SC, MI, PE, OV, PU, QS, SS, ISO, UNISO, E, ALL, DI, AA, XYZ, Z, RE, U, REDO, LA, LAYOUT, MODEL, OPEN, SAVE, EXPORT, PLOT, PDF, SVG, PNG');
    } else {
      pushLog(`Unknown command "${cmd}". Type HELP or pick from list.`);
    }
  };

  const baseFileName = () => (fileName.replace(/\.[^.]+$/, '').trim() || 'Drawing1');

  const buildExportBlob = async (fmt: ExportFormat): Promise<{ blob: Blob; outName: string }> => {
    const base = baseFileName();
    if (fmt === 'dxf') {
      const dxf = exportEntitiesToDxf(entities, layers);
      return { blob: new Blob([dxf], { type: 'application/dxf' }), outName: `${base}.dxf` };
    }
    if (fmt === 'svg') {
      const svg = exportEntitiesToSvg(entities, hiddenLayers, layerColors, underlay, exportDarkBg, pointStyle);
      return { blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), outName: `${base}.svg` };
    }
    if (fmt === 'pdf') {
      const blob = await exportDrawingToPdfBlob(entities, hiddenLayers, layerColors, underlay, fileName, exportDarkBg, pointStyle);
      return { blob, outName: `${base}.pdf` };
    }
    if (fmt === 'png') {
      const blob = await renderDrawingToBlob(entities, hiddenLayers, layerColors, underlay, 'image/png', { darkBg: exportDarkBg, title: fileName, pointStyle });
      return { blob, outName: `${base}.png` };
    }
    if (fmt === 'jpg') {
      const blob = await renderDrawingToBlob(entities, hiddenLayers, layerColors, underlay, 'image/jpeg', { darkBg: exportDarkBg, title: fileName, pointStyle });
      return { blob, outName: `${base}.jpg` };
    }
    if (fmt === 'webp') {
      const blob = await renderDrawingToBlob(entities, hiddenLayers, layerColors, underlay, 'image/webp', { darkBg: exportDarkBg, title: fileName, pointStyle });
      return { blob, outName: `${base}.webp` };
    }
    if (fmt === 'json') {
      const payload = {
        format: 'ALAA_AI_CAD_PROJECT_V1',
        fileName,
        savedAt: new Date().toISOString(),
        layers,
        layerColors,
        entities,
        customBlocks,
        underlay: underlay ? { ...underlay, page: undefined, numPages: undefined } : null,
      };
      return { blob: new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), outName: `${base}.json` };
    }
    if (fmt === 'csv') {
      const csv = exportCoordsTable(entities, ',');
      return { blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }), outName: `${base}-coords.csv` };
    }
    const txt = exportCoordsTable(entities, '\t');
    return { blob: new Blob([txt], { type: 'text/plain;charset=utf-8' }), outName: `${base}-coords.txt` };
  };

  const handleExportFormat = async (fmt: ExportFormat, shareMode = false) => {
    setExportBusy(fmt);
    try {
      const { blob, outName } = await buildExportBlob(fmt);
      if (shareMode) {
        const res = await shareBlobOnPhone(blob, outName, fileName);
        onToast(res === 'shared' ? `تمت مشاركة ${outName}` : `تم حفظ ${outName} على الهاتف`, 'success');
      } else {
        downloadBlob(blob, outName);
        onToast(`تم حفظ ${outName} بنجاح!`, 'success');
      }
      pushLog(`${shareMode ? 'Shared' : 'Exported'}: ${outName} (${formatBytes(blob.size)})`);
      if (fmt === 'dxf') {
        const txt = await blob.text();
        if (txt.length <= 220000) {
          onAddCadFile({ id: String(Date.now()), name: outName, ext: 'DXF', size: blob.size, addedAt: new Date().toISOString(), content: txt });
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تصدير الملف', 'error');
    } finally {
      setExportBusy(null);
    }
  };

  const saveDxfToPhone = () => { void handleExportFormat('dxf', false); };
  const savePngToPhone = () => { void handleExportFormat('png', false); };

  const saveToAppMemory = () => {
    const dxf = exportEntitiesToDxf(entities, layers);
    onAddCadFile({ id: String(Date.now()), name: fileName, ext: 'DXF', size: new Blob([dxf]).size, addedAt: new Date().toISOString(), content: dxf });
    onToast('تم الحفظ داخل ملفاتي بالتطبيق.', 'success');
  };

  const applyLayersFromImport = (
    incomingLayers: string[],
    incomingColors?: Record<string, string>,
    incomingHidden?: string[]
  ) => {
    const merged = Array.from(new Set([...incomingLayers, '0']));
    setLayers(merged);
    setActiveLayer(merged[0] || '0');
    setHiddenLayers(new Set(incomingHidden || []));
    setLayerColors(() => {
      const next: Record<string, string> = {};
      merged.forEach((l, i) => {
        next[l] = incomingColors?.[l] || DEFAULT_LAYER_COLORS[l] || LAYER_PALETTE[i % LAYER_PALETTE.length];
      });
      return next;
    });
  };

  const switchPdfPage = async (delta: number) => {
    if (!pdfBytesRef.current || !underlay || underlay.sourceType !== 'pdf') return;
    const nextPage = Math.max(1, Math.min(underlay.numPages || 1, (underlay.page || 1) + delta));
    if (nextPage === underlay.page) return;
    setImportBusy(true);
    try {
      const res = await renderPdfPageToUnderlay(pdfBytesRef.current, underlay.name, nextPage, underlay.worldWidth);
      setUnderlay({ ...res.sheet, opacity: underlay.opacity, visible: underlay.visible, x: underlay.x, y: underlay.y });
      pushLog(`PDF page ${nextPage}/${res.numPages}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تحميل الصفحة', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const handleOpenFile = async (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toUpperCase() || '';
    const isImage = file.type.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'WEBP', 'BMP', 'GIF'].includes(ext);
    const isTextCoords = ['CSV', 'TXT', 'XYZ', 'PNEZ', 'PNEZD', 'PTS', 'DAT'].includes(ext);
    const wantsNewTab = openInNewTabRef.current;
    openInNewTabRef.current = false;
    // Open side by side in a new tab automatically if user clicked "+ فتح في تبويب" OR current tab already has user work!
    if (!openAsOverlay && (wantsNewTab || (userTouchedDocRef.current && (entities.length > 0 || Boolean(underlay))))) {
      createBlankTab(file.name);
    }
    setImportBusy(true);
    try {
      if (ext === 'DXF') {
        const buffer = await file.arrayBuffer();
        const parsed = parseDxfBuffer(buffer);
        applyParsedDxf(parsed, file.name, openAsOverlay);
        if (file.size <= 220000) {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
          onAddCadFile({ id: String(Date.now()), name: file.name, ext: 'DXF', size: file.size, addedAt: new Date().toISOString(), content: text });
        }
        onToast(`تم ${openAsOverlay ? 'دمج' : 'فتح'} لوحة ${file.name} (${parsed.entities.length.toLocaleString()} عنصر · ${parsed.layers.length} طبقة).`, 'success');
      } else if (ext === 'SVG') {
        const text = await file.text();
        const parsed = parseSvgToEntities(text);
        setPdfUrl(null);
        setDwgInfo(null);
        if (!openAsOverlay) { setUnderlay(null); pdfBytesRef.current = null; setEntities(parsed.entities); applyLayersFromImport(parsed.layers); }
        else { commitEntities([...entities, ...parsed.entities]); setLayers((prev) => Array.from(new Set([...prev, ...parsed.layers]))); }
        setSelectedIds([]);
        setFileName(file.name);
        setUndoStack([]);
        setRedoStack([]);
        pushLog(`Opened SVG: ${file.name} (${parsed.entities.length} objects)`);
        onToast(`تم فتح لوحة SVG (${parsed.entities.length} عنصر).`, 'success');
        window.setTimeout(() => fitView(openAsOverlay ? [...entities, ...parsed.entities] : parsed.entities, openAsOverlay ? underlay : null), 50);
      } else if (ext === 'JSON') {
        const text = await file.text();
        const proj = parseProjectJson(text);
        setPdfUrl(null);
        setDwgInfo(null);
        setFileName(proj.fileName || file.name);
        setEntities(proj.entities);
        setLayers(proj.layers);
        setActiveLayer(proj.layers[0] || '0');
        setLayerColors((prev) => ({ ...prev, ...proj.layerColors }));
        if (proj.customBlocks) setCustomBlocks((prev) => ({ ...prev, ...proj.customBlocks }));
        setUnderlay(proj.underlay ? { ...proj.underlay } : null);
        pdfBytesRef.current = null;
        setUndoStack([]);
        setRedoStack([]);
        setSelectedIds([]);
        pushLog(`Opened Project JSON: ${file.name} (${proj.entities.length} objects)`);
        onToast(`تم استعادة المشروع ${file.name}!`, 'success');
        window.setTimeout(() => fitView(proj.entities, proj.underlay ?? null), 60);
      } else if (isTextCoords) {
        const text = await file.text();
        const parsed = parseSurveyTextToEntities(text);
        setPdfUrl(null);
        setDwgInfo(null);
        if (!openAsOverlay) {
          setUnderlay(null);
          pdfBytesRef.current = null;
          setEntities(parsed.entities);
          applyLayersFromImport(parsed.layers);
        } else {
          commitEntities([...entities, ...parsed.entities]);
          setLayers((prev) => Array.from(new Set([...prev, ...parsed.layers])));
        }
        setFileName(file.name);
        setSelectedIds([]);
        pushLog(`Imported ${parsed.pointCount} points${parsed.shiftedNote}`);
        onToast(`تم استيراد ${parsed.pointCount} نقطة إحداثيات${parsed.shiftedNote}`, 'success');
        window.setTimeout(() => fitView(openAsOverlay ? [...entities, ...parsed.entities] : parsed.entities, openAsOverlay ? underlay : null), 50);
      } else if (ext === 'PDF') {
        const bytes = await file.arrayBuffer();
        pdfBytesRef.current = bytes;
        const { sheet, numPages } = await renderPdfPageToUnderlay(bytes, file.name, 1, 30);
        setPdfUrl(null);
        setDwgInfo(null);
        setUnderlay(sheet);
        if (!openAsOverlay) { setEntities([]); setUndoStack([]); setRedoStack([]); }
        setSelectedIds([]);
        setFileName(file.name);
        pushLog(`Opened PDF plan: ${file.name} (${numPages} page(s)) — ready to edit & export.`);
        onToast(`تم فتح لوحة PDF (${numPages} صفحة) — يمكنك الرسم والتعديل عليها وحفظها بأي صيغة!`, 'success');
        window.setTimeout(() => fitView(openAsOverlay ? entities : [], sheet), 60);
      } else if (isImage) {
        const sheet = await loadImageToUnderlay(file, 24);
        pdfBytesRef.current = null;
        setPdfUrl(null);
        setDwgInfo(null);
        setUnderlay(sheet);
        if (!openAsOverlay) { setEntities([]); setUndoStack([]); setRedoStack([]); }
        setSelectedIds([]);
        setFileName(file.name);
        pushLog(`Opened image plan: ${file.name} (${sheet.pixelWidth}×${sheet.pixelHeight}px)`);
        onToast('تم فتح صورة اللوحة داخل الأوتوكاد — ارسم وعدّل عليها واحفظ بأي صيغة!', 'success');
        window.setTimeout(() => fitView(openAsOverlay ? entities : [], sheet), 60);
      } else if (ext === 'DWG') {
        const buffer = await file.arrayBuffer();
        const header = new TextDecoder().decode(buffer.slice(0, 6)).replace(/[^\x20-\x7E]/g, '') || 'DWG';
        onToast('جارٍ قراءة لوحة DWG داخل المتصفح...', 'info');
        pushLog(`Opening binary DWG: ${file.name} (${header})...`);
        try {
          const parsed = await parseDwgBuffer(buffer, file.name);
          setPdfUrl(null);
          setDwgInfo(null);
          userTouchedDocRef.current = true;
          if (!openAsOverlay) {
            setUnderlay(null);
            pdfBytesRef.current = null;
            setEntities(parsed.entities);
            applyLayersFromImport(parsed.layers, parsed.layerColors, parsed.hiddenLayers);
            setActiveInsunits(parsed.insunits);
            setActiveInsbase(parsed.insbase);
            setUndoStack([]);
            setRedoStack([]);
          } else {
            // Exact 1:1 DWG overlay: NEVER silently rescale by $INSUNITS headers
            const incoming = spaceFilter === 'model'
              ? parsed.entities.map((e) => (e.isPaperSpace ? { ...e, isPaperSpace: false } : e))
              : parsed.entities;
            commitEntities([...entities, ...incoming]);
            setLayers((prev) => Array.from(new Set([...prev, ...parsed.layers])));
            if (parsed.layerColors) {
              setLayerColors((prev) => ({ ...parsed.layerColors, ...prev }));
            }
          }
          const nextFilter: 'model' | 'all' = openAsOverlay
            ? (spaceFilter === 'all' ? 'all' : 'model')
            : (parsed.modelCount === 0 && parsed.paperCount > 0 ? 'all' : 'model');
          setSpaceFilter(nextFilter);
          setPaperEntityCount(openAsOverlay ? paperEntityCount + (parsed.paperCount || 0) : parsed.paperCount || 0);
          if (parsed.pdmode !== undefined && PTYPE_OPTIONS.some((o) => o.pdmode === parsed.pdmode)) {
            setPointStyle((prev) => ({
              pdmode: parsed.pdmode!,
              pdsize:
                parsed.pdsize !== undefined && parsed.pdsize !== 0
                  ? Math.max(0.05, Math.min(50, Math.abs(parsed.pdsize)))
                  : prev.pdsize,
              relative: parsed.pdsize !== undefined && parsed.pdsize !== 0 ? parsed.pdsize < 0 : prev.relative,
            }));
          }
          setSelectedIds([]);
          setFileName(file.name);
          const mergedEntities = openAsOverlay ? [...entities, ...parsed.entities] : parsed.entities;
          const hiddenSet = new Set(parsed.hiddenLayers || []);
          const blkNote = parsed.expandedInserts > 0 ? `, ${parsed.expandedInserts} blocks` : '';
          pushLog(`Opened DWG ${parsed.version}: ${file.name} (${parsed.entities.length} objects, ${parsed.layers.length} layers${blkNote})`);
          parsed.warnings.forEach((w) => pushLog(`DWG note: ${w}`));
          onToast(`تم فتح لوحة DWG (${parsed.entities.length.toLocaleString()} عنصر · ${parsed.layers.length} طبقة · ${parsed.version})`, 'success');
          window.setTimeout(() => fitView(mergedEntities, openAsOverlay ? underlay : null, nextFilter === 'all', hiddenSet), 80);
          try {
            const dxfSnap = exportEntitiesToDxf(parsed.entities, parsed.layers);
            if (dxfSnap.length <= 200000) {
              onAddCadFile({
                id: String(Date.now()),
                name: `${file.name.replace(/\.dwg$/i, '')}.dxf`,
                ext: 'DXF',
                size: new Blob([dxfSnap]).size,
                addedAt: new Date().toISOString(),
                content: dxfSnap,
              });
            }
          } catch { /* ignore snapshot limit */ }
        } catch (dwgErr) {
          setPdfUrl(null);
          setUnderlay(null);
          setDwgInfo({ name: file.name, size: file.size, header });
          setFileName(file.name);
          const msg = dwgErr instanceof Error ? dwgErr.message : 'تعذر تحليل ملف DWG';
          pushLog(`DWG error: ${msg}`);
          onToast(msg, 'error');
        }
      } else {
        onToast(`صيغة .${ext} غير مدعومة مباشرة — افتح DXF / PDF / SVG / PNG / JPG / CSV / JSON.`, 'error');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر فتح الملف', 'error');
    } finally {
      setImportBusy(false);
      setOpenAsOverlay(false);
    }
  };

  const ribbonBtn = (id: CadTool, label: string, icon: React.ReactNode) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setTool(id);
        setDraftStart(null);
        setPolyDraft([]);
        setMoveRef(null);
        const toolCmdMap: Partial<Record<CadTool, string>> = {
          line: 'L', polyline: 'PL', xline: 'XL', ray: 'RAY', spline: 'SPL',
          rect: 'REC', solid: 'SO', circle: 'C', arc: 'A', ellipse: 'EL',
          polygon: 'POL', donut: 'DO', revcloud: 'REVCLOUD', point: 'PO',
          text: 'T', mtext: 'MT', leader: 'LE', dim: 'DAL', dimlinear: 'DLI',
          dimcontinue: 'DCO', dimradius: 'DRA', dimdiameter: 'DDI', dimangular: 'DAN',
          table: 'TB', hatch: 'H', trim: 'TR', extend: 'EX', fillet: 'F',
          chamfer: 'CHA', break: 'BR', join: 'J', lengthen: 'LEN',
          matchprop: 'MA', move: 'M', copy: 'CO', offset: 'O', stretch: 'S',
          rotate: 'RO', scale: 'SC', mirror: 'MI', arrayrect: 'AR',
          arraypolar: 'ARP', explode: 'X', align: 'AL', erase: 'E',
          layoff: 'LO', dist: 'DI', area: 'AA', id: 'ID', list: 'LI',
          block: 'I', divide: 'DIV', measure: 'ME',
        };
        const mapped = toolCmdMap[id];
        if (mapped) {
          lastCmdRef.current = mapped;
          setRecentCmds((prev) => [mapped, ...prev.filter((c) => c !== mapped)].slice(0, 6));
        }
      }}
      className={`flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
        tool === id
          ? 'bg-[#d4a64a]/28 border border-[#e2b859] text-[#fae8b2]'
          : 'bg-[#1f2430] border border-transparent text-[#dce2ec] hover:bg-[#2a3140]'
      }`}
    >
      {icon}
      <span className="mt-1">{label}</span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#141821] text-[#e6eaf0] select-none" dir="rtl">
      <input
        ref={fileInputRef}
        type="file"
        accept=".dxf,.dwg,.pdf,.svg,.json,.csv,.txt,.xyz,.pnez,.pnezd,.pts,.dat,.png,.jpg,.jpeg,.webp,.bmp,.gif,image/*"
        className="hidden"
        onChange={(e) => { void handleOpenFile(e.target.files?.[0]); e.target.value = ''; }}
      />

      {/* 1. Classic AutoCAD Top Title & Quick Access Bar */}
      <header className="h-11 px-2.5 bg-[#0e1117] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 rounded-md bg-[#1f2430] hover:bg-[#2b3242] text-[#fae8b2] text-xs font-display font-bold flex items-center gap-1 cursor-pointer shrink-0"
            title="العودة للتطبيق الرئيسي"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">التطبيق</span>
          </button>
          <PortraitAvatar size={28} rounded="full" className="border-[#e2b859]" />
          <AutoCadEmblem size={22} />
          <span className="font-mono font-bold text-xs text-[#f3d78a] hidden sm:inline">AutoCAD · م. علاء</span>
          <input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            dir="ltr"
            aria-label="اسم الملف"
            className="h-7 px-2 rounded bg-[#181d27] border border-white/10 text-[11px] font-mono text-white w-24 sm:w-40 focus:border-[#e2b859] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => { createBlankTab(); }} className="h-8 px-2 rounded hover:bg-white/10 text-white cursor-pointer" title="تبويب لوحة جديدة"><FilePlus2 className="w-4 h-4" /></button>
          <button
            type="button"
            onClick={() => { setOpenAsOverlay(false); openInNewTabRef.current = false; fileInputRef.current?.click(); }}
            disabled={importBusy}
            className="h-8 px-2 rounded bg-[#1f2430] hover:bg-[#2b3242] border border-[#e2b859]/35 text-[#fae8b2] text-[11px] font-display font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            title="فتح أي لوحة من الهاتف (DXF, PDF, SVG, صورة, CSV, JSON)"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{importBusy ? 'جاري الفتح...' : 'فتح لوحة'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="h-8 px-2.5 rounded bg-[#c99738] hover:bg-[#e2b859] text-[#140f05] text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
            title="حفظ بجميع الصيغ"
          >
            <Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">حفظ بكل الصيغ</span>
          </button>
          <button
            type="button"
            onClick={undo}
            disabled={undoStack.length === 0 && polyDraft.length === 0}
            className="h-8 px-2 rounded bg-[#1f2430] hover:bg-[#2b3242] border border-white/10 text-[#fae8b2] text-[11px] font-display font-bold flex items-center gap-1 disabled:opacity-30 cursor-pointer"
            title="تراجع Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">تراجع</span>
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            className="h-8 px-2 rounded bg-[#1f2430] hover:bg-[#2b3242] border border-white/10 text-[#dce2ec] text-[11px] font-display font-bold flex items-center gap-1 disabled:opacity-30 cursor-pointer"
            title="إعادة Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            className={`h-8 px-2 rounded border text-[11px] font-display font-bold flex items-center gap-1 cursor-pointer ${
              tool === 'erase' || selectedIds.length > 0
                ? 'bg-red-900/55 border-red-400/70 text-red-100 hover:bg-red-800/70'
                : 'bg-[#1f2430] border-white/10 text-red-300 hover:bg-red-900/35'
            }`}
            title={selectedIds.length > 0 ? `حذف المحدد (${selectedIds.length})` : 'حذف Erase (اضغط على أي عنصر لحذفه)'}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{selectedIds.length > 0 ? `حذف (${selectedIds.length})` : 'حذف'}</span>
          </button>
          <button type="button" onClick={() => setShowProps((v) => !v)} className={`h-8 px-2 rounded cursor-pointer ${showProps ? 'bg-[#e2b859]/25 text-[#fae8b2]' : 'hover:bg-white/10'}`} title="الخصائص"><SlidersHorizontal className="w-4 h-4" /></button>
        </div>
      </header>

      {/* 1.5 Authentic AutoCAD Side-by-Side Drawing Tabs Bar */}
      <div className="h-8 px-1.5 bg-[#0b0e14] border-b border-white/10 flex items-end gap-1 overflow-x-auto shrink-0" dir="ltr">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const displayName = isActive ? fileName : tab.fileName;
          const displayCount = isActive ? entities.length : tab.entities.length;
          return (
            <div
              key={tab.id}
              onClick={() => switchToTab(tab.id)}
              title={`${displayName} (${displayCount.toLocaleString()} عنصر)`}
              className={`group flex items-center gap-1.5 h-[28px] px-2.5 rounded-t-md text-[11px] font-mono whitespace-nowrap shrink-0 cursor-pointer border-x border-t transition-colors ${
                isActive
                  ? 'bg-[#181c26] border-white/15 border-t-2 border-t-[#e2b859] text-[#fae8b2] font-semibold'
                  : 'bg-[#10141c] border-white/5 text-[#9aa4b4] hover:bg-[#151a24] hover:text-white'
              }`}
            >
              <span className="max-w-[140px] truncate">{displayName}</span>
              <span className={`text-[9px] px-1 rounded ${isActive ? 'bg-[#e2b859]/20 text-[#fae8b2]' : 'bg-white/5 text-[#7f8a9c]'}`}>
                {displayCount}
              </span>
              {(isActive || tabs.length > 1) && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}
                  title="إغلاق التبويب"
                  className="w-4 h-4 rounded hover:bg-red-500/30 hover:text-red-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => createBlankTab()}
          title="فتح تبويب لوحة جديدة فارغة"
          className="h-[26px] px-2 mb-[1px] rounded bg-[#141923] hover:bg-[#212838] border border-white/10 text-[#fae8b2] text-[11px] font-display font-bold flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <span>+</span>
          <span className="hidden sm:inline">تبويب</span>
        </button>
        <button
          type="button"
          onClick={() => { setOpenAsOverlay(false); openInNewTabRef.current = true; fileInputRef.current?.click(); }}
          title="فتح ملف DXF / DWG / CSV / PDF في تبويب جديد جنب اللوحة الحالية"
          className="h-[26px] px-2 mb-[1px] rounded bg-[#141923] hover:bg-[#212838] border border-[#e2b859]/35 text-[#fae8b2] text-[10px] font-display font-bold flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3 h-3 text-[#e2b859]" />
          <span>فتح في تبويب</span>
        </button>
      </div>

      {/* 2. AutoCAD Ribbon Tabs */}
      <div className="bg-[#181c26] border-b border-white/10 shrink-0">
        <div className="flex items-center gap-0.5 px-2 pt-1 overflow-x-auto">
          {([
            ['home', 'Home · الرسم'],
            ['modify', 'Modify · التعديل'],
            ['annotate', 'Annotate · الأبعاد'],
            ['insert', 'Insert · بلوكات'],
            ['tools', 'Tools · أدوات'],
            ['layers', 'Layers · الطبقات'],
            ['view', 'View · العرض'],
            ['output', 'Output · الحفظ'],
          ] as Array<[RibbonTab, string]>).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRibbonTab(id)}
              className={`px-3 py-1.5 text-[11px] font-display font-semibold rounded-t-md whitespace-nowrap cursor-pointer ${
                ribbonTab === id ? 'bg-[#212734] text-[#fae8b2] border-t border-x border-white/15' : 'text-[#9aa4b4] hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Ribbon Content */}
        <div className="px-2.5 py-2 bg-[#212734] flex items-center gap-1.5 overflow-x-auto min-h-[68px]">
          {ribbonTab === 'home' && (
            <>
              {ribbonBtn('select', 'تحديد', <MousePointer2 className="w-4 h-4" />)}
              {ribbonBtn('winselect', 'نافذة', <BoxSelect className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('pan', 'تحريك', <Hand className="w-4 h-4" />)}
              <button
                type="button"
                onClick={undo}
                disabled={undoStack.length === 0 && polyDraft.length === 0}
                className="flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-[#1f2430] border border-[#e2b859]/30 text-[#fae8b2] hover:bg-[#2a3140] disabled:opacity-35"
              >
                <Undo2 className="w-4 h-4 text-[#e2b859]" />
                <span className="mt-1">تراجع Undo</span>
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={redoStack.length === 0}
                className="flex flex-col items-center justify-center min-w-[50px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-[#1f2430] border border-transparent text-[#dce2ec] hover:bg-[#2a3140] disabled:opacity-35"
              >
                <Redo2 className="w-4 h-4 text-[#93c5fd]" />
                <span className="mt-1">إعادة</span>
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className={`flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  tool === 'erase' || selectedIds.length > 0
                    ? 'bg-red-900/55 border-red-400 text-red-100'
                    : 'bg-[#1f2430] border-red-500/35 text-red-300 hover:bg-red-900/35'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span className="mt-1">{selectedIds.length > 0 ? `حذف (${selectedIds.length})` : 'حذف Erase'}</span>
              </button>
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              {ribbonBtn('line', 'Line خط', <Minus className="w-4 h-4" />)}
              {ribbonBtn('polyline', 'Polyline', <Pentagon className="w-4 h-4" />)}
              {ribbonBtn('xline', 'XLine', <Minus className="w-4 h-4 text-[#94a3b8]" />)}
              {ribbonBtn('ray', 'Ray', <CornerUpRight className="w-4 h-4 text-[#94a3b8]" />)}
              {ribbonBtn('spline', 'Spline', <Spline className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('circle', 'Circle', <Circle className="w-4 h-4" />)}
              {ribbonBtn('arc', 'Arc قوس', <Compass className="w-4 h-4" />)}
              {ribbonBtn('rect', 'Rectang', <Square className="w-4 h-4" />)}
              {ribbonBtn('ellipse', 'Ellipse', <Circle className="w-4 h-4 text-[#a78bfa]" />)}
              {ribbonBtn('polygon', 'Polygon', <Hexagon className="w-4 h-4" />)}
              {ribbonBtn('donut', 'Donut', <CircleDot className="w-4 h-4 text-[#facc15]" />)}
              {ribbonBtn('revcloud', 'Cloud', <Cloud className="w-4 h-4 text-[#fb923c]" />)}
              {ribbonBtn('hatch', 'Hatch', <Grid2x2 className="w-4 h-4 text-[#94a3b8]" />)}
              {ribbonBtn('point', 'Point', <Dot className="w-5 h-5" />)}
              <button
                type="button"
                onClick={() => setShowPtypeModal(true)}
                className="flex flex-col items-center justify-center min-w-[56px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-[#1f2430] border border-[#e2b859]/40 text-[#fae8b2] hover:bg-[#2a3140]"
              >
                <Crosshair className="w-4 h-4 text-[#e2b859]" />
                <span className="mt-1">PTYPE نقاط</span>
              </button>
              {ribbonBtn('divide', 'Divide', <Split className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('measure', 'Measure', <Hash className="w-4 h-4 text-[#4ade80]" />)}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              {ribbonBtn('text', 'Text', <Type className="w-4 h-4" />)}
              {ribbonBtn('dim', 'Aligned بُعد', <Ruler className="w-4 h-4 text-[#38bdf8]" />)}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              {ribbonBtn('solid', 'Solid تلوين', <Square className="w-4 h-4 fill-current text-[#e2b859]" />)}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              <div className="flex flex-col gap-0.5 shrink-0 px-1" dir="ltr">
                <span className="text-[9px] font-mono text-[#9aa4b4]">Active Layer</span>
                <select
                  value={activeLayer}
                  onChange={(e) => setActiveLayer(e.target.value)}
                  className="h-7 px-2 rounded bg-[#141821] border border-white/15 font-mono text-[11px] text-[#fae8b2]"
                >
                  {layers.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-0.5 shrink-0 px-1" dir="ltr">
                <span className="text-[9px] font-mono text-[#9aa4b4]">Color لون</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => applyColorToSelected('bylayer')}
                    className={`h-7 px-1.5 rounded border text-[9px] font-mono cursor-pointer ${activeColor === 'bylayer' ? 'border-[#e2b859] bg-[#e2b859]/20 text-[#fae8b2]' : 'border-white/15 bg-[#141821] text-[#9aa4b4]'}`}
                    title="لون الطبقة تلقائياً"
                  >
                    ByLayer
                  </button>
                  <input
                    type="color"
                    value={activeColor !== 'bylayer' ? activeColor : (layerColors[activeLayer] || '#e2b859')}
                    onChange={(e) => applyColorToSelected(e.target.value)}
                    title={selectedIds.length > 0 ? 'تغيير لون المحدد' : 'اختيار لون الرسم الجديد'}
                    className="w-7 h-7 p-0 rounded border border-white/25 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </>
          )}

          {ribbonTab === 'modify' && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (selectedIds.length > 0) setShowColorPopover((v) => !v);
                  else setShowProps(true);
                }}
                className="flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-[#1f2430] border border-[#e2b859]/40 text-[#fae8b2] hover:bg-[#2a3140]"
              >
                <Palette className="w-4 h-4 text-[#e2b859]" />
                <span className="mt-1">لون Color</span>
              </button>
              <button
                type="button"
                onClick={() => executeCommand('SETBYLAYER')}
                className="flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-[#1f2430] border border-transparent text-[#dce2ec] hover:bg-[#2a3140]"
              >
                <Layers className="w-4 h-4 text-[#38bdf8]" />
                <span className="mt-1">ByLayer</span>
              </button>
              {ribbonBtn('trim', 'Trim قص', <Scissors className="w-4 h-4 text-[#f87171]" />)}
              {ribbonBtn('extend', 'Extend مد', <CornerUpRight className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('fillet', 'Fillet', <Compass className="w-4 h-4 text-[#facc15]" />)}
              {ribbonBtn('chamfer', 'Chamfer', <Minus className="w-4 h-4 text-[#fb923c]" />)}
              {ribbonBtn('break', 'Break كسر', <Split className="w-4 h-4 text-[#f87171]" />)}
              {ribbonBtn('join', 'Join دمج', <Link2 className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('explode', 'Explode', <Ungroup className="w-4 h-4 text-[#c084fc]" />)}
              {ribbonBtn('lengthen', 'Lengthen', <Ruler className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('offset', 'Offset', <Copy className="w-4 h-4 text-[#e2b859]" />)}
              {ribbonBtn('matchprop', 'Match', <Sparkles className="w-4 h-4 text-[#f3d78a]" />)}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              {ribbonBtn('move', 'Move', <Move className="w-4 h-4" />)}
              {ribbonBtn('copy', 'Copy', <Copy className="w-4 h-4" />)}
              {ribbonBtn('align', 'Align محاذاة', <Crosshair className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('stretch', 'Stretch', <Scaling className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('rotate', 'Rotate 45°', <RotateCw className="w-4 h-4" />)}
              {ribbonBtn('scale', 'Scale', <Scaling className="w-4 h-4" />)}
              {ribbonBtn('mirror', 'Mirror', <FlipHorizontal2 className="w-4 h-4" />)}
              {ribbonBtn('arrayrect', 'Array مستطيل', <Grid3x3 className="w-4 h-4 text-[#e2b859]" />)}
              {ribbonBtn('arraypolar', 'Array دائري', <CircleDot className="w-4 h-4 text-[#e2b859]" />)}
              {ribbonBtn('solid', 'Solid تلوين', <Square className="w-4 h-4 fill-current text-[#e2b859]" />)}
              {ribbonBtn('layoff', 'LayOff', <EyeOff className="w-4 h-4 text-[#94a3b8]" />)}
              <button type="button" onClick={() => executeCommand('COPYBASE')} title="نسخ العناصر (CB) — يشتغل بين اللوحات" className="flex flex-col items-center justify-center min-w-[50px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer bg-[#1f2430] hover:bg-[#2a3140] text-[#dce2ec]"><ClipboardCopy className="w-4 h-4 text-[#38bdf8]" /><span className="mt-1">نسخ CB</span></button>
              <button type="button" onClick={() => executeCommand('PASTECLIP')} title="لصق بإزاحة بسيطة (PASTE)" className="flex flex-col items-center justify-center min-w-[50px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer bg-[#1f2430] hover:bg-[#2a3140] text-[#dce2ec]"><ClipboardPaste className="w-4 h-4 text-[#4ade80]" /><span className="mt-1">لصق</span></button>
              <button type="button" onClick={() => executeCommand('PASTEORIG')} title="Paste to Original Coordinates / Paste Calibrate (PASTEORIG)" className="flex flex-col items-center justify-center min-w-[58px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer bg-[#1f2430] border border-[#e2b859]/45 hover:bg-[#2a3140] text-[#fae8b2]"><Crosshair className="w-4 h-4 text-[#e2b859]" /><span className="mt-1">لصق إحداثيات</span></button>
              <button type="button" onClick={() => executeCommand('REVERSE')} className="flex flex-col items-center justify-center min-w-[50px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer bg-[#1f2430] hover:bg-[#2a3140] text-[#dce2ec]"><RotateCcw className="w-4 h-4 text-[#c084fc]" /><span className="mt-1">عكس</span></button>
              {ribbonBtn('erase', 'حذف Erase', <Eraser className="w-4 h-4 text-red-400" />)}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              <div className="flex items-center gap-1 text-[10px] shrink-0 px-1" dir="ltr">
                <span className="text-[#9aa4b4]">O:</span><input value={offsetDist} onChange={(e) => setOffsetDist(e.target.value)} className="w-10 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
                <span className="text-[#9aa4b4]">R:</span><input value={filletRadius} onChange={(e) => setFilletRadius(e.target.value)} className="w-10 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-[#facc15]" />
                <span className="text-[#9aa4b4]">D:</span><input value={chamferDist} onChange={(e) => setChamferDist(e.target.value)} className="w-10 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-[#fb923c]" />
                <span className="text-[#9aa4b4]">ΔL:</span><input value={lengthenDelta} onChange={(e) => setLengthenDelta(e.target.value)} className="w-10 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-[#4ade80]" />
                <span className="text-[#9aa4b4]">Div:</span><input value={divideCount} onChange={(e) => setDivideCount(e.target.value)} className="w-9 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
                <span className="text-[#9aa4b4]">R×C:</span><input value={arrayRows} onChange={(e) => setArrayRows(e.target.value)} className="w-8 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" /><input value={arrayCols} onChange={(e) => setArrayCols(e.target.value)} className="w-8 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
                <span className="text-[#9aa4b4]">N:</span><input value={polarCount} onChange={(e) => setPolarCount(e.target.value)} className="w-8 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
                <span className="text-[#9aa4b4]">H:</span><input value={hatchSpacing} onChange={(e) => setHatchSpacing(e.target.value)} className="w-10 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
                <span className="text-[#9aa4b4]">S:</span><input value={polySides} onChange={(e) => setPolySides(e.target.value)} className="w-8 h-7 px-1 rounded bg-[#141821] border border-white/15 font-mono text-white" />
              </div>
            </>
          )}

          {ribbonTab === 'annotate' && (
            <>
              {ribbonBtn('text', 'Text نص', <Type className="w-4 h-4" />)}
              {ribbonBtn('mtext', 'MText', <MessageSquare className="w-4 h-4 text-[#f3d78a]" />)}
              {ribbonBtn('leader', 'Leader سهم', <CornerUpRight className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('dimlinear', 'Linear DLI', <Ruler className="w-4 h-4" />)}
              {ribbonBtn('dim', 'Aligned DAL', <Ruler className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('dimcontinue', 'Continue', <Link2 className="w-4 h-4 text-[#38bdf8]" />)}
              {ribbonBtn('dimradius', 'Radius DRA', <CircleDot className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('dimdiameter', 'Diam DDI', <Circle className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('dimangular', 'Angle DAN', <Compass className="w-4 h-4 text-[#facc15]" />)}
              {ribbonBtn('table', 'Table جدول', <Table className="w-4 h-4 text-[#e2b859]" />)}
              {ribbonBtn('hatch', 'Hatch', <Grid2x2 className="w-4 h-4" />)}
              {ribbonBtn('dist', 'Dist', <Move className="w-4 h-4" />)}
              {ribbonBtn('area', 'Area', <FlipHorizontal2 className="w-4 h-4" />)}
              {ribbonBtn('id', 'ID إحداثيات', <Crosshair className="w-4 h-4 text-[#4ade80]" />)}
              {ribbonBtn('list', 'List خصائص', <List className="w-4 h-4 text-[#c084fc]" />)}
              <input value={textDraft} onChange={(e) => setTextDraft(e.target.value)} placeholder="النص (| لسطر جديد)" className="h-9 px-3 rounded bg-[#141821] border border-white/15 text-xs text-white w-36 shrink-0" />
              <input value={textHeight} onChange={(e) => setTextHeight(e.target.value)} dir="ltr" placeholder="H" className="h-9 px-2 rounded bg-[#141821] border border-white/15 text-xs font-mono text-white w-14 shrink-0" />
              <div className="flex items-center gap-1 shrink-0">
                <input value={findQuery} onChange={(e) => setFindQuery(e.target.value)} placeholder="بحث بنص..." className="h-9 px-2.5 rounded bg-[#141821] border border-white/15 text-xs text-white w-28" />
                <button type="button" onClick={() => executeCommand(`FIND ${findQuery}`)} className="h-9 px-2.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-display font-bold flex items-center gap-1 cursor-pointer"><Search className="w-3.5 h-3.5" />Find</button>
              </div>
            </>
          )}

          {ribbonTab === 'insert' && (
            <>
              {BUILT_IN_BLOCKS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => { setActiveBlock(b.id); setTool('block'); pushLog(`INSERT: Click canvas to place "${b.label}".`); }}
                  className={`flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-display font-semibold shrink-0 cursor-pointer border ${
                    tool === 'block' && activeBlock === b.id ? 'bg-[#d4a64a]/28 border-[#e2b859] text-[#fae8b2]' : 'bg-[#1f2430] border-transparent text-[#dce2ec] hover:bg-[#2a3140]'
                  }`}
                >
                  <Plus className="w-4 h-4 text-[#e2b859]" />
                  <span className="mt-1">{b.label}</span>
                </button>
              ))}
              {Object.keys(customBlocks).map((bn) => (
                <button
                  key={bn}
                  type="button"
                  onClick={() => { setActiveBlock(bn); setTool('block'); pushLog(`INSERT custom "${bn}".`); }}
                  className={`flex flex-col items-center justify-center min-w-[54px] h-[52px] px-2 rounded-lg text-[10px] font-mono shrink-0 cursor-pointer border ${
                    tool === 'block' && activeBlock === bn ? 'bg-[#0284c7]/30 border-[#38bdf8] text-[#bae6fd]' : 'bg-[#141821] border-[#38bdf8]/40 text-[#7dd3fc]'
                  }`}
                >
                  <BoxSelect className="w-4 h-4" />
                  <span className="mt-1">{bn}</span>
                </button>
              ))}
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] text-[#9aa4b4]">Scale:</span>
                <input value={blockScale} onChange={(e) => setBlockScale(e.target.value)} dir="ltr" className="w-12 h-8 px-1.5 rounded bg-[#141821] border border-white/15 font-mono text-xs text-white" />
                <input value={newBlockName} onChange={(e) => setNewBlockName(e.target.value)} dir="ltr" placeholder="اسم" className="w-16 h-8 px-1.5 rounded bg-[#141821] border border-white/15 font-mono text-xs text-white" />
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIds.length === 0) { pushLog('BLOCK: Select objects first.'); return; }
                    const sel = entities.filter((e) => selectedIds.includes(e.id));
                    const c = getEntityCenter(sel[0]);
                    const rel = sel.map((e) => translateEntity(e, -c.x, -c.y));
                    const name = (newBlockName.trim() || `BLK${Object.keys(customBlocks).length + 1}`).toUpperCase();
                    setCustomBlocks((prev) => ({ ...prev, [name]: rel }));
                    setActiveBlock(name);
                    setTool('block');
                    onToast(`تم إنشاء بلوك "${name}"! انقر على اللوحة لإدراجه.`, 'success');
                  }}
                  className="h-8 px-2.5 rounded bg-[#c99738] text-[#140f05] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  إنشاء Block
                </button>
              </div>
            </>
          )}

          {ribbonTab === 'tools' && (
            <>
              <button type="button" onClick={() => executeCommand('OVERKILL')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Sparkles className="w-4 h-4 text-[#facc15]" />Overkill مكرر</button>
              <button type="button" onClick={() => executeCommand('PURGE')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Trash2 className="w-4 h-4 text-red-400" />Purge تنظيف</button>
              <button type="button" onClick={() => executeCommand('PEDIT')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Pentagon className="w-4 h-4 text-[#38bdf8]" />PEdit إغلاق</button>
              <button type="button" onClick={() => { if (!selectedIds.length) return; const selSet = new Set(selectedIds); commitEntities([...entities.filter((e) => !selSet.has(e.id)), ...entities.filter((e) => selSet.has(e.id))]); pushLog('DRAWORDER: Brought to front.'); }} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><ArrowUp className="w-4 h-4 text-[#4ade80]" />أمام Front</button>
              <button type="button" onClick={() => { if (!selectedIds.length) return; const selSet = new Set(selectedIds); commitEntities([...entities.filter((e) => selSet.has(e.id)), ...entities.filter((e) => !selSet.has(e.id))]); pushLog('DRAWORDER: Sent to back.'); }} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><ArrowDown className="w-4 h-4 text-[#94a3b8]" />خلف Back</button>
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              <div className="flex items-center gap-1.5 shrink-0">
                <Filter className="w-3.5 h-3.5 text-[#38bdf8]" />
                <select value={qSelectType} onChange={(e) => setQSelectType(e.target.value as typeof qSelectType)} className="h-8 px-2 rounded bg-[#141821] border border-white/15 font-mono text-xs text-white">
                  {(['ALL', 'LINE', 'POLYLINE', 'CIRCLE', 'ARC', 'POINT', 'TEXT'] as const).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <button type="button" onClick={() => executeCommand('QSELECT')} className="h-8 px-2.5 rounded bg-[#0284c7] text-white text-[11px] font-bold cursor-pointer">QSelect</button>
              </div>
              <button type="button" onClick={() => executeCommand('SELECTSIMILAR')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Copy className="w-4 h-4 text-[#38bdf8]" />المشابه</button>
              <button type="button" onClick={() => executeCommand('ISOLATE')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Eye className="w-4 h-4 text-[#e2b859]" />عزل طبقة</button>
              <button type="button" onClick={() => executeCommand('UNISOLATE')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Layers className="w-4 h-4 text-[#4ade80]" />إظهار الكل</button>
              <button type="button" onClick={() => setShowPtypeModal(true)} className="h-[50px] px-3 rounded-lg bg-[#1f2430] border border-[#e2b859]/40 hover:bg-[#2a3140] text-[10px] text-[#fae8b2] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Crosshair className="w-4 h-4 text-[#e2b859]" />PTYPE النقاط</button>
              <button type="button" onClick={() => executeCommand('XYZ')} className="h-[50px] px-3 rounded-lg bg-[#c99738] text-[#140f05] font-bold text-[10px] font-display flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Download className="w-4 h-4" />تصدير XYZ</button>
            </>
          )}

          {ribbonTab === 'layers' && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 shrink-0">
                <input value={newLayerName} onChange={(e) => setNewLayerName(e.target.value)} placeholder="طبقة جديدة" className="h-9 px-2.5 rounded bg-[#141821] border border-white/15 text-xs w-28 text-white" />
                <button
                  type="button"
                  onClick={() => {
                    const n = newLayerName.trim().toUpperCase().replace(/\s+/g, '_');
                    if (!n || layers.includes(n)) return;
                    setLayers((p) => [...p, n]);
                    setLayerColors((c) => ({ ...c, [n]: LAYER_PALETTE[layers.length % LAYER_PALETTE.length] }));
                    setActiveLayer(n);
                    setNewLayerName('');
                  }}
                  className="h-9 px-2.5 rounded bg-[#c99738] text-[#140f05] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> إضافة
                </button>
              </div>
              {layers.map((l) => (
                <div key={l} className={`h-9 px-2.5 rounded border flex items-center gap-1.5 text-xs shrink-0 ${activeLayer === l ? 'border-[#e2b859] bg-[#e2b859]/20 text-[#fae8b2]' : 'border-white/15 bg-[#141821]'}`}>
                  <input
                    type="color"
                    value={layerColors[l] || '#ffffff'}
                    onChange={(e) => setLayerColors((c) => ({ ...c, [l]: e.target.value }))}
                    title="تغيير لون الطبقة"
                    className="w-5 h-5 p-0 rounded-sm border border-white/30 bg-transparent cursor-pointer shrink-0"
                  />
                  <button type="button" onClick={() => setHiddenLayers((p) => { const n = new Set(p); if (n.has(l)) n.delete(l); else n.add(l); return n; })} className="cursor-pointer">
                    {hiddenLayers.has(l) ? <EyeOff className="w-3.5 h-3.5 text-gray-500" /> : <Eye className="w-3.5 h-3.5 text-white/80" />}
                  </button>
                  <button type="button" onClick={() => setActiveLayer(l)} className="font-mono cursor-pointer">{l}</button>
                </div>
              ))}
            </div>
          )}

          {ribbonTab === 'view' && (
            <>
              <button type="button" onClick={() => fitView()} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Maximize2 className="w-4 h-4" />Zoom Ext</button>
              <button type="button" onClick={() => zoomViewAround(0, 0, viewRef.current.scale * 1.35)} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><ZoomIn className="w-4 h-4" />تكبير</button>
              <button type="button" onClick={() => zoomViewAround(0, 0, viewRef.current.scale / 1.35)} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><ZoomOut className="w-4 h-4" />تصغير</button>
              <button type="button" onClick={() => loadDxfContent(SAMPLE_FLOORPLAN_DXF, 'Villa-Sample.dxf')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><FilePlus2 className="w-4 h-4" />نموذج فيلا</button>
              <button type="button" onClick={() => { commitEntities([]); setPdfUrl(null); setDwgInfo(null); }} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-red-900/40 text-red-300 text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0"><Trash2 className="w-4 h-4" />مسح الكل</button>
            </>
          )}

          {ribbonTab === 'output' && (
            <>
              <button type="button" onClick={() => { setOpenAsOverlay(false); fileInputRef.current?.click(); }} className="h-[50px] px-3.5 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] border border-[#e2b859]/40 text-[#fae8b2] text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer shrink-0"><FolderOpen className="w-4 h-4" />فتح لوحة</button>
              <button type="button" onClick={() => { setOpenAsOverlay(true); fileInputRef.current?.click(); }} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1.5 cursor-pointer shrink-0"><Upload className="w-4 h-4 text-[#38bdf8]" />دمج كخلفية</button>
              <div className="w-px h-10 bg-white/10 mx-0.5 shrink-0" />
              <button type="button" onClick={() => setShowExportModal(true)} className="h-[50px] px-4 rounded-lg bg-[#c99738] text-[#140f05] font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"><Download className="w-4 h-4" />كل الصيغ</button>
              <button type="button" onClick={() => void handleExportFormat('dxf')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><FileCode2 className="w-4 h-4 text-[#facc15]" />DXF</button>
              <button type="button" onClick={() => void handleExportFormat('pdf')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><FileText className="w-4 h-4 text-red-400" />PDF</button>
              <button type="button" onClick={() => void handleExportFormat('svg')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><FileCode2 className="w-4 h-4 text-[#38bdf8]" />SVG</button>
              <button type="button" onClick={() => void handleExportFormat('png')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><ImageIcon className="w-4 h-4 text-[#4ade80]" />PNG</button>
              <button type="button" onClick={() => void handleExportFormat('jpg')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><ImageIcon className="w-4 h-4 text-[#fb923c]" />JPG</button>
              <button type="button" onClick={() => void handleExportFormat('json')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><FileJson className="w-4 h-4 text-[#c084fc]" />JSON</button>
              <button type="button" onClick={() => void handleExportFormat('csv')} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><FileSpreadsheet className="w-4 h-4 text-[#4ade80]" />CSV</button>
              <button type="button" onClick={saveToAppMemory} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><Save className="w-4 h-4" />ملفاتي</button>
              <button type="button" onClick={() => window.print()} className="h-[50px] px-3 rounded-lg bg-[#1f2430] hover:bg-[#2a3140] text-xs flex items-center gap-1 cursor-pointer shrink-0"><Printer className="w-4 h-4" />طباعة</button>
            </>
          )}
        </div>
      </div>

      {/* 3. Main Viewport + Side Tool Palette + Properties */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Main Canvas */}
        <div className="flex-1 relative min-w-0 bg-[#10141c]">
          {/* Floating Underlay Controls (for opened PDF / Image plans) */}
          {underlay && !dwgInfo && !pdfUrl && (
            <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0e1117]/92 border border-[#e2b859]/40 shadow-xl backdrop-blur text-[11px]">
              <button
                type="button"
                onClick={() => setUnderlay((u) => (u ? { ...u, visible: !u.visible } : null))}
                className="p-1 rounded hover:bg-white/10 text-[#fae8b2] cursor-pointer"
                title={underlay.visible ? 'إخفاء اللوحة الخلفية' : 'إظهار اللوحة الخلفية'}
              >
                {underlay.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-gray-400" />}
              </button>
              <span className="font-mono text-[10px] text-[#e8d9b5] max-w-[90px] truncate hidden sm:inline" dir="ltr">
                {underlay.name}
              </span>
              {underlay.sourceType === 'pdf' && (underlay.numPages || 1) > 1 && (
                <div className="flex items-center gap-0.5 bg-[#1a202c] rounded-lg px-1 py-0.5" dir="ltr">
                  <button type="button" onClick={() => void switchPdfPage(-1)} disabled={(underlay.page || 1) <= 1} className="p-0.5 disabled:opacity-30 cursor-pointer"><ChevronLeft className="w-3.5 h-3.5" /></button>
                  <span className="font-mono text-[10px] px-1">{underlay.page}/{underlay.numPages}</span>
                  <button type="button" onClick={() => void switchPdfPage(1)} disabled={(underlay.page || 1) >= (underlay.numPages || 1)} className="p-0.5 disabled:opacity-30 cursor-pointer"><ChevronRight className="w-3.5 h-3.5" /></button>
                </div>
              )}
              <label className="flex items-center gap-1 text-[10px] text-[#bfb191]">
                <span>شفافية</span>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={underlay.opacity}
                  onChange={(e) => setUnderlay((u) => (u ? { ...u, opacity: parseFloat(e.target.value) } : null))}
                  className="w-14 accent-[#e2b859]"
                />
              </label>
              <button
                type="button"
                onClick={() => setUnderlay((u) => (u ? { ...u, worldWidth: u.worldWidth * 0.85, worldHeight: u.worldHeight * 0.85 } : null))}
                className="px-1.5 py-0.5 rounded bg-[#1f2430] hover:bg-[#2d3548] font-mono text-[10px] cursor-pointer"
                title="تصغير مقياس اللوحة"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setUnderlay((u) => (u ? { ...u, worldWidth: u.worldWidth * 1.18, worldHeight: u.worldHeight * 1.18 } : null))}
                className="px-1.5 py-0.5 rounded bg-[#1f2430] hover:bg-[#2d3548] font-mono text-[10px] cursor-pointer"
                title="تكبير مقياس اللوحة"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => { setUnderlay(null); pdfBytesRef.current = null; }}
                className="p-1 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                title="إزالة الخلفية"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {pdfUrl ? (
            <iframe src={pdfUrl} title={fileName} className="w-full h-full bg-white" />
          ) : dwgInfo ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center gap-3 max-w-md mx-auto">
              <AutoCadEmblem size={60} />
              <h2 className="font-display font-bold text-xl text-[#fae8b2]">{dwgInfo.name}</h2>
              <p className="text-sm text-[#9aa4b4]" dir="ltr">{formatBytes(dwgInfo.size)} · {dwgInfo.header}</p>
              <p className="text-xs text-[#bfb191] leading-relaxed">
                ملفات DWG صيغة ثنائية مغلقة من Autodesk؛ للتعديل المباشر افتح نسخة DXF أو PDF أو SVG أو صورة اللوحة من هاتفك وسيتيح لك التطبيق التعديل والحفظ بجميع الصيغ.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <button type="button" onClick={() => { setOpenAsOverlay(false); fileInputRef.current?.click(); }} className="gold-btn px-4 py-2.5 rounded-xl text-sm cursor-pointer">فتح DXF / PDF / صورة</button>
                <button type="button" onClick={() => loadDxfContent(SAMPLE_FLOORPLAN_DXF, 'Villa-Sample.dxf')} className="px-4 py-2.5 rounded-xl bg-[#1f2430] hover:bg-[#2a3140] text-[#e8d9b5] text-sm cursor-pointer">العودة للوحة الرسم</button>
              </div>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={handlePointerDown}
              onPointerMove={(e) => {
                if (activePointersRef.current.has(e.pointerId)) {
                  activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                }

                // Unified 2-finger pinch-zoom + pan (zero conflict with single-finger touch)
                if (activePointersRef.current.size >= 2) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pts = Array.from(activePointersRef.current.values());
                  const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                  const midX = (pts[0].x + pts[1].x) / 2 - rect.left - rect.width / 2;
                  const midY = (pts[0].y + pts[1].y) / 2 - rect.top - rect.height / 2;
                  const pinch = pinchState.current;
                  if (pinch && pinch.dist > 10) {
                    const rawScale = pinch.scale * (d / pinch.dist);
                    const nextScale = Number.isFinite(rawScale)
                      ? Math.max(FREE_MIN_SCALE, Math.min(FREE_MAX_SCALE, rawScale))
                      : viewRef.current.scale;
                    viewRef.current = {
                      scale: nextScale,
                      offsetX: 0,
                      offsetY: 0,
                      originX: pinch.wx - midX / nextScale,
                      originY: pinch.wy + midY / nextScale,
                    };
                    scheduleDraw();
                  }
                  return;
                }

                // Direct finger drag-to-move entity OR precision grip vertex editing
                const drag = dragEntityRef.current;
                if (drag) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  const wp = screenToWorld(sx, sy, rect);
                  cursorWorldRef.current = wp;
                  updateCoordsDom(wp);

                  if (osnapRef.current) {
                    const key = `${osnapRef.current.kind}:${osnapRef.current.x.toFixed(2)},${osnapRef.current.y.toFixed(2)}`;
                    if (key !== lastOsnapKeyRef.current) { lastOsnapKeyRef.current = key; haptic(6); }
                  } else {
                    lastOsnapKeyRef.current = null;
                  }

                  const v = viewRef.current;
                  const cx = rect.width / 2 + v.offsetX;
                  const cy = rect.height / 2 + v.offsetY;
                  const rx = v.originX + (sx - cx) / v.scale;
                  const ry = v.originY + (cy - sy) / v.scale;
                  let dx = rx - drag.startWorld.x;
                  let dy = ry - drag.startWorld.y;
                  if (Math.hypot(dx * v.scale, dy * v.scale) > 5) drag.moved = true;

                  if (drag.moved) {
                    let updated: DxfEntity = drag.orig;
                    if (drag.gripKind === 'line1' && drag.orig.type === 'LINE') {
                      let nx = wp.x;
                      let ny = wp.y;
                      if (stateRef.current.orthoEnabled) {
                        if (Math.abs(nx - drag.orig.x2) >= Math.abs(ny - drag.orig.y2)) ny = drag.orig.y2;
                        else nx = drag.orig.x2;
                      }
                      updated = { ...drag.orig, x1: nx, y1: ny };
                    } else if (drag.gripKind === 'line2' && drag.orig.type === 'LINE') {
                      let nx = wp.x;
                      let ny = wp.y;
                      if (stateRef.current.orthoEnabled) {
                        if (Math.abs(nx - drag.orig.x1) >= Math.abs(ny - drag.orig.y1)) ny = drag.orig.y1;
                        else nx = drag.orig.x1;
                      }
                      updated = { ...drag.orig, x2: nx, y2: ny };
                    } else if (drag.gripKind === 'circleR' && drag.orig.type === 'CIRCLE') {
                      updated = { ...drag.orig, r: Math.max(0.1, Math.hypot(wp.x - drag.orig.cx, wp.y - drag.orig.cy)) };
                    } else if (drag.gripKind === 'poly' && drag.orig.type === 'POLYLINE' && typeof drag.polyIdx === 'number') {
                      const nextPts = drag.orig.points.slice();
                      nextPts[drag.polyIdx] = { x: wp.x, y: wp.y };
                      updated = { ...drag.orig, points: nextPts };
                    } else {
                      if (stateRef.current.snapEnabled) {
                        const s = stateRef.current.snapStep;
                        dx = Math.round(dx / s) * s;
                        dy = Math.round(dy / s) * s;
                      }
                      if (stateRef.current.orthoEnabled) {
                        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
                        else dx = 0;
                      }
                      updated = translateEntity(drag.orig, dx, dy);
                    }
                    stateRef.current = {
                      ...stateRef.current,
                      entities: stateRef.current.entities.map((ent) => (ent.id === drag.id ? updated : ent)),
                    };
                    if (e.pointerType === 'touch') {
                      loupeRef.current = { sx, sy, wx: wp.x, wy: wp.y };
                    }
                    scheduleDraw();
                  }
                  return;
                }

                const pan = panState.current;
                if (pan) {
                  const dx = e.clientX - pan.x;
                  const dy = e.clientY - pan.y;
                  if (Math.hypot(dx, dy) > 4) pan.moved = true;
                  if (pan.moved || !pan.isSelectPan) {
                    viewRef.current = {
                      ...viewRef.current,
                      offsetX: pan.ox + dx,
                      offsetY: pan.oy + dy,
                    };
                    scheduleDraw();
                  }
                  return;
                }

                // Selection Window / Crossing drag update (live Blue/Green box!)
                if (selBoxRef.current) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sb = selBoxRef.current;
                  if (mouseTrackRef.current && stateRef.current.mouseMode) {
                    const mt = mouseTrackRef.current;
                    const speed = 1.3;
                    const nextSx = Math.max(4, Math.min(rect.width - 4, mouseCursorRef.current.sx + (e.clientX - mt.lastX) * speed));
                    const nextSy = Math.max(4, Math.min(rect.height - 4, mouseCursorRef.current.sy + (e.clientY - mt.lastY) * speed));
                    mt.lastX = e.clientX; mt.lastY = e.clientY;
                    mouseCursorRef.current = { sx: nextSx, sy: nextSy, init: true };
                    sb.x2 = nextSx; sb.y2 = nextSy;
                  } else {
                    sb.x2 = e.clientX - rect.left;
                    sb.y2 = e.clientY - rect.top;
                  }
                  scheduleDraw();
                  return;
                }

                // Virtual Mouse Trackpad Mode: finger glides the desktop crosshair smoothly!
                const mt = mouseTrackRef.current;
                if (mt && stateRef.current.mouseMode) {
                  loupeRef.current = null;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const speed = 1.3;
                  const dx = (e.clientX - mt.lastX) * speed;
                  const dy = (e.clientY - mt.lastY) * speed;
                  mt.lastX = e.clientX;
                  mt.lastY = e.clientY;
                  if (Math.hypot(e.clientX - mt.startX, e.clientY - mt.startY) > 5) mt.moved = true;

                  const nextSx = Math.max(4, Math.min(rect.width - 4, mouseCursorRef.current.sx + dx));
                  const nextSy = Math.max(4, Math.min(rect.height - 4, mouseCursorRef.current.sy + dy));
                  mouseCursorRef.current = { sx: nextSx, sy: nextSy, init: true };

                  const wp = screenToWorld(nextSx, nextSy, rect);
                  cursorWorldRef.current = wp;
                  updateCoordsDom(wp);
                  if (osnapRef.current) {
                    const key = `${osnapRef.current.kind}:${osnapRef.current.x.toFixed(2)},${osnapRef.current.y.toFixed(2)}`;
                    if (key !== lastOsnapKeyRef.current) { lastOsnapKeyRef.current = key; haptic(6); }
                  } else {
                    lastOsnapKeyRef.current = null;
                  }

                  // Hover highlight under virtual crosshair
                  const v = viewRef.current;
                  const cx = rect.width / 2 + v.offsetX;
                  const cy = rect.height / 2 + v.offsetY;
                  const rx = v.originX + (nextSx - cx) / v.scale;
                  const ry = v.originY + (cy - nextSy) / v.scale;
                  const tol = 14 / v.scale;
                  let hov: string | null = null;
                  let best = tol;
                  for (const ent of stateRef.current.entities) {
                    if (stateRef.current.hiddenLayers.has(ent.layer)) continue;
                    const d = distToEntity(ent, rx, ry);
                    if (d < best) { best = d; hov = ent.id; }
                  }
                  hoveredIdRef.current = hov;
                  scheduleDraw();
                  return;
                }

                const rect = e.currentTarget.getBoundingClientRect();
                const sx = e.clientX - rect.left;
                const sy = e.clientY - rect.top;
                const wp = screenToWorld(sx, sy, rect);
                cursorWorldRef.current = wp;
                updateCoordsDom(wp);
                if (e.pointerType === 'touch' && stateRef.current.tool !== 'pan' && stateRef.current.tool !== 'select') {
                  loupeRef.current = { sx, sy, wx: wp.x, wy: wp.y };
                  if (osnapRef.current) {
                    const key = `${osnapRef.current.kind}:${osnapRef.current.x.toFixed(2)},${osnapRef.current.y.toFixed(2)}`;
                    if (key !== lastOsnapKeyRef.current) { lastOsnapKeyRef.current = key; haptic(6); }
                  } else {
                    lastOsnapKeyRef.current = null;
                  }
                } else {
                  loupeRef.current = null;
                }

                // Hover highlight in select mode (desktop/stylus)
                if (stateRef.current.tool === 'select' && e.pointerType !== 'touch') {
                  const v = viewRef.current;
                  const cx = rect.width / 2 + v.offsetX;
                  const cy = rect.height / 2 + v.offsetY;
                  const rx = v.originX + (sx - cx) / v.scale;
                  const ry = v.originY + (cy - sy) / v.scale;
                  const tol = 14 / v.scale;
                  let hov: string | null = null;
                  let best = tol;
                  for (const ent of stateRef.current.entities) {
                    if (stateRef.current.hiddenLayers.has(ent.layer)) continue;
                    const d = distToEntity(ent, rx, ry);
                    if (d < best) { best = d; hov = ent.id; }
                  }
                  hoveredIdRef.current = hov;
                  e.currentTarget.style.cursor = hov ? 'pointer' : 'grab';
                } else if (stateRef.current.tool === 'pan') {
                  e.currentTarget.style.cursor = 'grab';
                } else {
                  hoveredIdRef.current = null;
                  e.currentTarget.style.cursor = 'crosshair';
                }
                scheduleDraw();
              }}
              onPointerUp={(e) => {
                activePointersRef.current.delete(e.pointerId);
                loupeRef.current = null;
                lastOsnapKeyRef.current = null;
                try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
                if (activePointersRef.current.size < 2) {
                  pinchState.current = null;
                }
                const mt = mouseTrackRef.current;
                if (mt) {
                  mouseTrackRef.current = null;
                  if (!mt.moved) {
                    // Quick tap in Virtual Mouse Mode = exact Left Click at crosshair!
                    triggerVirtualMouseClick();
                  }
                  scheduleDraw();
                  return;
                }
                const sb = selBoxRef.current;
                if (sb && stateRef.current.tool === 'winselect' && !stateRef.current.mouseMode && Math.hypot(sb.x2 - sb.x1, sb.y2 - sb.y1) > 12) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const v = viewRef.current;
                  const cx = rect.width / 2 + v.offsetX;
                  const cy = rect.height / 2 + v.offsetY;
                  const endW = { x: v.originX + (sb.x2 - cx) / v.scale, y: v.originY + (cy - sb.y2) / v.scale };
                  const crossing = sb.x2 < sb.x1;
                  const box = {
                    minX: Math.min(sb.startWorld.x, endW.x),
                    maxX: Math.max(sb.startWorld.x, endW.x),
                    minY: Math.min(sb.startWorld.y, endW.y),
                    maxY: Math.max(sb.startWorld.y, endW.y),
                  };
                  const matched = stateRef.current.entities.filter((ent) => !stateRef.current.hiddenLayers.has(ent.layer) && entityMatchesBox(ent, box, crossing)).map((ent) => ent.id);
                  setSelectedIds(matched);
                  if (matched.length > 0) setShowProps(true);
                  pushLog(`${crossing ? 'CROSSING' : 'WINDOW'}: ${matched.length} object(s) selected.`);
                  selBoxRef.current = null;
                  setTool('select');
                  scheduleDraw();
                  return;
                }
                const drag = dragEntityRef.current;
                if (drag) {
                  dragEntityRef.current = null;
                  if (drag.moved) {
                    haptic(10);
                    commitEntities(stateRef.current.entities);
                    pushLog(drag.gripKind ? 'STRETCH (grip edit)' : 'MOVE (finger drag)');
                  }
                }
                const pan = panState.current;
                if (pan) {
                  if (pan.isSelectPan && !pan.moved) {
                    setSelectedIds([]);
                  }
                  panState.current = null;
                }
                scheduleDraw();
              }}
              onPointerCancel={(e) => {
                activePointersRef.current.delete(e.pointerId);
                loupeRef.current = null;
                mouseTrackRef.current = null;
                if (activePointersRef.current.size < 2) pinchState.current = null;
                if (dragEntityRef.current) {
                  stateRef.current = { ...stateRef.current, entities };
                  dragEntityRef.current = null;
                }
                panState.current = null;
                scheduleDraw();
              }}
              onPointerLeave={() => {
                if (!panState.current && !dragEntityRef.current && !mouseTrackRef.current) {
                  osnapRef.current = null;
                  hoveredIdRef.current = null;
                  loupeRef.current = null;
                  scheduleDraw();
                }
              }}
              onWheel={(e) => {
                e.preventDefault();
                if (ctxMenu) { setCtxMenu(null); setCtxSub(null); setCtxSub2(null); }
                const rect = e.currentTarget.getBoundingClientRect();
                const mx = e.clientX - rect.left - rect.width / 2;
                const my = e.clientY - rect.top - rect.height / 2;
                const f = Math.exp(-e.deltaY * 0.0014);
                zoomViewAround(mx, my, viewRef.current.scale * f);
              }}
              className={`w-full h-full block touch-none overscroll-none select-none ${tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : tool === 'select' ? 'cursor-grab' : 'cursor-crosshair'}`}
            />
          )}

          {/* Compact floating zoom + virtual mouse controls */}
          {!pdfUrl && !dwgInfo && (
            <div className="absolute top-3 left-3 flex flex-col gap-1 z-10">
              <button
                type="button"
                onClick={() => {
                  const next = !mouseMode;
                  setMouseMode(next);
                  if (next && canvasRef.current) {
                    const r = canvasRef.current.getBoundingClientRect();
                    mouseCursorRef.current = { sx: r.width / 2, sy: r.height / 2, init: true };
                  }
                  scheduleDraw();
                }}
                className={`h-9 px-2.5 rounded-lg border text-[11px] font-display font-bold flex items-center justify-center gap-1 cursor-pointer shadow-lg transition-colors ${
                  mouseMode
                    ? 'bg-[#e2b859] border-[#fae8b2] text-[#140f05]'
                    : 'bg-[#141821]/90 border-white/15 hover:border-[#e2b859]/60 text-[#fae8b2]'
                }`}
                title="وضع الماوس (تاتش باد مثل الكمبيوتر)"
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>ماوس</span>
              </button>
              <button
                type="button"
                onClick={() => zoomViewAround(0, 0, viewRef.current.scale * 1.35)}
                className="w-9 h-9 rounded-lg bg-[#141821]/90 border border-white/15 hover:border-[#e2b859]/60 text-[#fae8b2] flex items-center justify-center cursor-pointer shadow-lg"
                title="تكبير"
                aria-label="تكبير"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomViewAround(0, 0, viewRef.current.scale / 1.35)}
                className="w-9 h-9 rounded-lg bg-[#141821]/90 border border-white/15 hover:border-[#e2b859]/60 text-[#fae8b2] flex items-center justify-center cursor-pointer shadow-lg"
                title="تصغير"
                aria-label="تصغير"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fitView()}
                className="w-9 h-9 rounded-lg bg-[#141821]/90 border border-white/15 hover:border-[#e2b859]/60 text-[#fae8b2] flex items-center justify-center cursor-pointer shadow-lg"
                title="احتواء الرسم"
                aria-label="احتواء الرسم"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Virtual Mouse bottom thumb action bar */}
          {mouseMode && !pdfUrl && !dwgInfo && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-[#10141c]/95 border border-[#e2b859]/60 rounded-xl px-2.5 py-2 shadow-2xl">
              <button
                type="button"
                onClick={() => triggerVirtualMouseClick(0)}
                className="h-9 px-3.5 rounded-lg bg-[#e2b859] text-[#140f05] font-display font-extrabold text-xs cursor-pointer whitespace-nowrap"
              >
                نقرة يسار
              </button>
              <button
                type="button"
                onClick={() => triggerVirtualMouseClick(2)}
                className="h-9 px-2.5 rounded-lg bg-[#212734] border border-white/15 text-[#fae8b2] font-display font-bold text-xs cursor-pointer whitespace-nowrap"
                title="قائمة كليك يمين الأوتوكاد"
              >
                كليك يمين
              </button>
              <button
                type="button"
                onClick={() => { setTool('winselect'); selBoxRef.current = null; pushLog('WINDOW: Click corner 1, then corner 2.'); }}
                className={`h-9 px-2.5 rounded-lg border text-xs font-display font-bold cursor-pointer whitespace-nowrap ${tool === 'winselect' ? 'bg-[#0284c7] border-[#7dd3fc] text-white' : 'bg-[#212734] border-white/15 text-[#7dd3fc]'}`}
              >
                نافذة
              </button>
              <button
                type="button"
                onClick={() => { setDraftStart(null); setPolyDraft([]); setMoveRef(null); setAlignPts([]); setSelectedIds([]); setFilletFirstId(null); selBoxRef.current = null; setTool('select'); }}
                className="h-9 px-2.5 rounded-lg bg-[#212734] border border-white/15 text-[#fca5a5] font-display font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                Esc
              </button>
              <button
                type="button"
                onClick={() => { setMouseMode(false); scheduleDraw(); }}
                className="h-9 px-2.5 rounded-lg border border-[#e2b859]/40 text-[#fae8b2] text-xs font-display cursor-pointer whitespace-nowrap"
              >
                إيقاف
              </button>
            </div>
          )}

          {/* Active LINE chain floating action pill */}
          {tool === 'line' && draftStart && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[#141821]/95 border border-[#e2b859]/60 rounded-xl px-3 py-1.5 shadow-xl z-10">
              <span className="text-[11px] font-mono text-[#fae8b2] hidden sm:inline">LINE active · اكتب @dx,dy أو المسافة</span>
              <button type="button" onClick={() => { setDraftStart(null); polarGuideRef.current = null; }} className="px-2.5 py-1 rounded bg-[#e2b859] text-[#140f05] text-xs font-bold cursor-pointer">إنهاء</button>
              <button type="button" onClick={() => undo()} className="px-2.5 py-1 rounded border border-white/20 text-white text-xs cursor-pointer">تراجع</button>
            </div>
          )}

          {/* Selected object(s) quick floating Color / Delete / Undo bar */}
          {selectedIds.length > 0 && tool !== 'align' && !(tool === 'line' && draftStart) && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-10">
              <div className="flex items-center gap-1.5 bg-[#141821]/95 border border-[#e2b859]/60 rounded-xl px-2.5 py-1.5 shadow-xl whitespace-nowrap">
                <span className="text-[11px] font-display font-bold text-[#38bdf8]">
                  محدد: {selectedIds.length}
                </span>
                <button
                  type="button"
                  onClick={() => setShowColorPopover((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer ${showColorPopover ? 'bg-[#e2b859] border-[#fae8b2] text-[#140f05]' : 'bg-[#212734] border-[#e2b859]/45 text-[#fae8b2] hover:bg-[#2a3140]'}`}
                  title="تغيير لون المحدد"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>لون</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowProps(true)}
                  className="px-2 py-1 rounded-lg border border-white/20 text-[#dce2ec] hover:bg-white/10 text-xs font-display cursor-pointer"
                  title="خصائص العنصر"
                >
                  خصائص
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
                <button
                  type="button"
                  onClick={undo}
                  disabled={undoStack.length === 0}
                  className="px-2 py-1 rounded-lg border border-white/20 text-[#fae8b2] text-xs font-display flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedIds([]); setShowColorPopover(false); }}
                  className="px-2 py-1 rounded-lg border border-white/15 text-[#9aa4b4] text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
              {showColorPopover && (
                <div className="bg-[#141821]/98 border border-[#e2b859]/60 rounded-xl p-2.5 shadow-2xl w-[260px] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-display font-bold text-[#fae8b2]">تغيير اللون ({selectedIds.length})</span>
                    <button
                      type="button"
                      onClick={() => applyColorToSelected('bylayer')}
                      className="px-2 py-0.5 rounded bg-[#212734] border border-white/15 text-[10px] font-mono text-[#38bdf8] cursor-pointer"
                    >
                      ByLayer
                    </button>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {CAD_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => applyColorToSelected(sw.hex)}
                        title={sw.label}
                        className="w-6 h-6 rounded border border-white/25 hover:scale-110 transition-transform cursor-pointer"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#dce2ec] cursor-pointer">
                      <span>لون مخصص:</span>
                      <input
                        type="color"
                        value={selectedEntity?.color || (selectedEntity ? layerColors[selectedEntity.layer] : undefined) || '#e2b859'}
                        onChange={(e) => applyColorToSelected(e.target.value)}
                        className="w-7 h-6 p-0 rounded border border-white/25 bg-transparent cursor-pointer"
                      />
                    </label>
                    <select
                      value={selectedEntity?.linetype || 'ByLayer'}
                      onChange={(e) => {
                        const v = e.target.value;
                        applyPropsToIds(selectedIds, v === 'ByLayer' ? { clearLinetype: true } : { linetype: v });
                      }}
                      className="h-6 px-1.5 rounded bg-[#10141c] border border-white/15 font-mono text-[10px] text-white"
                      dir="ltr"
                    >
                      {CAD_LINETYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Erase mode hint pill */}
          {tool === 'erase' && selectedIds.length === 0 && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-red-950/95 border border-red-400/60 rounded-xl px-3 py-1.5 shadow-xl z-10 whitespace-nowrap">
              <span className="text-[11px] font-display font-bold text-red-100">
                وضع الحذف نشط — اضغط على أي عنصر لحذفه
              </span>
              <button
                type="button"
                onClick={() => setTool('select')}
                className="px-2 py-0.5 rounded border border-red-300/40 text-red-100 text-[10px] cursor-pointer"
              >
                إنهاء
              </button>
            </div>
          )}

          {/* Active ALIGN floating step guide */}
          {tool === 'align' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#141821]/95 border border-[#38bdf8]/60 rounded-xl px-3 py-1.5 shadow-xl z-10 whitespace-nowrap">
              <span className="text-[11px] font-display font-bold text-[#bae6fd]">
                {selectedIds.length === 0
                  ? 'ALIGN: اختر العنصر أولاً'
                  : alignPts.length === 0
                    ? 'ALIGN (1/4): اختر المصدر S1'
                    : alignPts.length === 1
                      ? 'ALIGN (2/4): اختر الهدف D1'
                      : alignPts.length === 2
                        ? 'ALIGN (3/4): اختر المصدر S2'
                        : 'ALIGN (4/4): اختر الهدف D2'}
              </span>
              <button
                type="button"
                onClick={() => setAlignScale((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] font-display font-bold border cursor-pointer ${alignScale ? 'bg-[#38bdf8] border-[#7dd3fc] text-[#082f49]' : 'border-white/20 text-[#9aa4b4]'}`}
                title="تعديل حجم العنصر ليتطابق مع المسافة الجديدة"
              >
                Scale: {alignScale ? 'نعم' : 'لا'}
              </button>
              {alignPts.length === 2 && selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const [s1, d1] = alignPts;
                    const selSet = new Set(selectedIds);
                    commitEntities(entities.map((x) => (selSet.has(x.id) ? translateEntity(x, d1.x - s1.x, d1.y - s1.y) : x)));
                    setAlignPts([]);
                    pushLog('ALIGN (1-point move) completed.');
                  }}
                  className="px-2 py-0.5 rounded bg-[#e2b859] text-[#140f05] text-[10px] font-bold cursor-pointer"
                >
                  نقل فقط
                </button>
              )}
              <button
                type="button"
                onClick={() => { setAlignPts([]); setTool('select'); }}
                className="px-2 py-0.5 rounded border border-red-500/40 text-red-300 text-[10px] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          )}

          {/* Active polyline / spline / area floating bar */}
          {(tool === 'polyline' || tool === 'area' || tool === 'spline') && polyDraft.length > 0 && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#141821]/95 border border-[#e2b859]/50 rounded-xl px-3 py-2 shadow-xl z-10">
              {tool === 'polyline' && (
                <>
                  <button type="button" onClick={() => { commitEntities([...entities, { id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: false, points: polyDraft }]); setPolyDraft([]); }} className="px-2.5 py-1 rounded bg-[#c99738] text-[#140f05] text-xs font-bold cursor-pointer">إنهاء</button>
                  <button type="button" onClick={() => { commitEntities([...entities, { id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: true, points: polyDraft }]); setPolyDraft([]); }} className="px-2.5 py-1 rounded border border-[#e2b859]/50 text-[#fae8b2] text-xs cursor-pointer">إغلاق</button>
                </>
              )}
              {tool === 'spline' && (
                <button type="button" onClick={() => { commitEntities([...entities, { id: nextCadId('sp'), type: 'POLYLINE', layer: activeLayer, closed: false, points: makeSplinePoints(polyDraft) }]); setPolyDraft([]); }} className="px-2.5 py-1 rounded bg-[#38bdf8] text-[#082f49] text-xs font-bold cursor-pointer">إنهاء Spline</button>
              )}
              <button type="button" onClick={() => setPolyDraft([])} className="px-2.5 py-1 rounded border border-red-500/40 text-red-300 text-xs cursor-pointer">إلغاء ({polyDraft.length})</button>
            </div>
          )}

          {/* Active DIMCONTINUE / MATCHPROP floating pill */}
          {tool === 'dimcontinue' && dimContLast && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#141821]/95 border border-[#38bdf8]/60 rounded-xl px-3 py-1.5 shadow-xl z-10">
              <span className="text-[11px] font-display text-[#bae6fd]">DIMCONTINUE نشط — انقر للنقطة التالية</span>
              <button type="button" onClick={() => { setDimContLast(null); setTool('select'); }} className="px-2.5 py-1 rounded bg-[#e2b859] text-[#140f05] text-xs font-bold cursor-pointer">إنهاء</button>
            </div>
          )}
          {tool === 'matchprop' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#141821]/95 border border-[#f3d78a]/60 rounded-xl px-3 py-1.5 shadow-xl z-10">
              <span className="text-[11px] font-display text-[#fae8b2]">
                {matchSrcEnt ? `MATCHPROP: مصدر (${matchSrcEnt.layer}) — انقر على الهدف` : 'MATCHPROP: اختر العنصر المصدر'}
              </span>
              <button type="button" onClick={() => { setMatchSrcEnt(null); setTool('select'); }} className="px-2 py-0.5 rounded border border-red-500/40 text-red-300 text-[10px] cursor-pointer">إنهاء</button>
            </div>
          )}

          {/* Autocomplete dropdown directly above command line */}
          {showCmdSuggest && matchingCommands.length > 0 && (
            <div className="absolute bottom-2 left-2 right-2 sm:left-4 sm:right-auto sm:w-96 rounded-xl bg-[#181d27] border border-[#e2b859]/45 shadow-2xl overflow-hidden z-20" dir="ltr">
              {matchingCommands.map((c) => (
                <button
                  key={c.cmd}
                  type="button"
                  onClick={() => {
                    executeCommand(c.alias);
                    cmdRef.current?.focus();
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left text-xs hover:bg-[#e2b859]/20 border-b border-white/5 last:border-0 cursor-pointer"
                >
                  <div>
                    <span className="font-mono font-bold text-[#fae8b2]">{c.cmd}</span>
                    <span className="ml-2 text-[#9aa4b4] font-mono">({c.alias})</span>
                  </div>
                  <span className="text-[#dce2ec] font-body" dir="rtl">{c.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Authentic Windows / AutoCAD Architecture Cascading Right-Click Context Menu */}
          {ctxMenu && (() => {
            const cw = canvasSizeRef.current.w || 900;
            const ch = canvasSizeRef.current.h || 520;
            const menuW = 196;
            const subW = 186;
            const sub2W = 168;
            const estH = ctxMenu.mode === 'edit' ? 378 : ctxMenu.mode === 'command' ? 236 : 338;
            const left = Math.max(6, Math.min(cw - menuW - 6, ctxMenu.sx));
            const top = Math.max(6, Math.min(ch - estH - 6, ctxMenu.sy));
            const flipSubLeft = left + menuW + subW + 8 > cw;
            const subLeft = flipSubLeft ? Math.max(6, left - subW + 2) : left + menuW - 2;
            const flipSub2Left = !flipSubLeft
              ? subLeft + subW + sub2W + 8 > cw
              : subLeft - sub2W + 2 >= 6;
            const sub2Left = flipSub2Left ? Math.max(6, subLeft - sub2W + 2) : subLeft + subW - 2;

            const closeMenu = () => { setCtxMenu(null); setCtxSub(null); setCtxSub2(null); };
            const runCtx = (fn: () => void) => { closeMenu(); fn(); };
            const hasRepeat = Boolean(lastCmdRef.current);
            const lastDef = hasRepeat
              ? CAD_COMMANDS.find((c) => c.alias === lastCmdRef.current || c.cmd === lastCmdRef.current)
              : null;
            const repeatLabel = hasRepeat ? `Repeat ${lastDef ? lastDef.cmd : lastCmdRef.current}` : 'Repeat';

            const openSub = (name: typeof ctxSub) => {
              setCtxSub(name);
              if (name !== 'basic') setCtxSub2(null);
            };
            const toggleSub = (name: NonNullable<typeof ctxSub>) => {
              if (ctxSub === name) {
                setCtxSub(null);
                setCtxSub2(null);
              } else {
                setCtxSub(name);
                if (name !== 'basic') setCtxSub2(null);
              }
            };

            const finishActiveCmd = () => {
              if (tool === 'line' && draftStart) {
                setDraftStart(null);
                polarGuideRef.current = null;
                pushLog('LINE ended.');
              } else if (tool === 'polyline' && polyDraft.length >= 2) {
                commitEntities([...entities, withActiveColor({ id: nextCadId('pl'), type: 'POLYLINE', layer: activeLayer, closed: false, points: polyDraft })]);
                setPolyDraft([]);
                pushLog('POLYLINE completed.');
              } else if (tool === 'spline' && polyDraft.length >= 2) {
                commitEntities([...entities, withActiveColor({ id: nextCadId('sp'), type: 'POLYLINE', layer: activeLayer, closed: false, points: makeSplinePoints(polyDraft) })]);
                setPolyDraft([]);
                pushLog('SPLINE completed.');
              } else if (tool === 'align' && alignPts.length === 2 && selectedIds.length > 0) {
                const [s1, d1] = alignPts;
                const selSet = new Set(selectedIds);
                commitEntities(entities.map((x) => (selSet.has(x.id) ? translateEntity(x, d1.x - s1.x, d1.y - s1.y) : x)));
                setAlignPts([]);
                pushLog('ALIGN (1-point move) completed.');
              } else {
                setDraftStart(null);
                setPolyDraft([]);
                setMoveRef(null);
                pushLog('Enter.');
              }
            };

            const cancelActiveCmd = () => {
              setDraftStart(null);
              setPolyDraft([]);
              setMoveRef(null);
              setAlignPts([]);
              setFilletFirstId(null);
              setChamferFirstId(null);
              setJoinFirstId(null);
              setAngularFirstId(null);
              setMatchSrcEnt(null);
              setDimContLast(null);
              selBoxRef.current = null;
              polarGuideRef.current = null;
              setTool('select');
              pushLog('*Cancel*');
            };

            const bringToFront = () => {
              const selSet = new Set(selectedIds);
              commitEntities([...entities.filter((e) => !selSet.has(e.id)), ...entities.filter((e) => selSet.has(e.id))]);
              pushLog('DRAWORDER: Brought to Front.');
            };
            const sendToBack = () => {
              const selSet = new Set(selectedIds);
              commitEntities([...entities.filter((e) => selSet.has(e.id)), ...entities.filter((e) => !selSet.has(e.id))]);
              pushLog('DRAWORDER: Sent to Back.');
            };
            const bringAboveObject = () => {
              const selSet = new Set(selectedIds);
              const next = [...entities];
              for (let i = next.length - 2; i >= 0; i--) {
                if (selSet.has(next[i].id) && !selSet.has(next[i + 1].id)) {
                  const tmp = next[i];
                  next[i] = next[i + 1];
                  next[i + 1] = tmp;
                }
              }
              commitEntities(next);
              pushLog('DRAWORDER: Brought Above Object.');
            };
            const sendUnderObject = () => {
              const selSet = new Set(selectedIds);
              const next = [...entities];
              for (let i = 1; i < next.length; i++) {
                if (selSet.has(next[i].id) && !selSet.has(next[i - 1].id)) {
                  const tmp = next[i];
                  next[i] = next[i - 1];
                  next[i - 1] = tmp;
                }
              }
              commitEntities(next);
              pushLog('DRAWORDER: Sent Under Object.');
            };

            const addSelectedAction = () => {
              const ent = selectedEntity;
              if (!ent) return;
              setActiveLayer(ent.layer);
              setActiveColor(ent.color || 'bylayer');
              if (ent.type === 'LINE') setTool('line');
              else if (ent.type === 'CIRCLE') setTool('circle');
              else if (ent.type === 'ARC') setTool('arc');
              else if (ent.type === 'POINT') setTool('point');
              else if (ent.type === 'TEXT') setTool('text');
              else setTool('polyline');
              pushLog(`ADDSELECTED: Switched to ${ent.type} on layer ${ent.layer}.`);
              onToast(`تم تفعيل رسم ${ent.type} على طبقة ${ent.layer}`, 'info');
            };

            const cutSelectedAction = () => {
              if (selectedIds.length === 0) return;
              executeCommand('COPYBASE');
              deleteSelected();
            };

            const hideSelectedLayersAction = () => {
              const selSet = new Set(selectedIds);
              const targetLayers = new Set<string>();
              entities.forEach((e) => { if (selSet.has(e.id)) targetLayers.add(e.layer); });
              if (targetLayers.size === 0) return;
              setHiddenLayers((prev) => {
                const next = new Set(prev);
                targetLayers.forEach((l) => next.add(l));
                return next;
              });
              setSelectedIds([]);
              pushLog(`HIDEOBJECTS: Hid ${targetLayers.size} layer(s).`);
            };

            const panelCls = 'absolute bg-[#f2f2f2] border border-[#9b9b9b] shadow-[0_8px_28px_rgba(0,0,0,0.48)] py-1 text-[#1a1a1a] select-none';
            const sep = <div className="my-1 mx-1 border-t border-[#d4d4d4]" />;
            const itemBase = 'group w-full px-2.5 py-[5px] flex items-center justify-between gap-2 text-left text-[12px] leading-tight text-[#1a1a1a] hover:bg-[#0078d7] hover:text-white cursor-pointer transition-none';
            const itemActive = 'bg-[#0078d7] text-white';
            const subItemCls = 'group w-full px-2.5 py-[5px] flex items-center gap-2.5 text-left text-[12px] leading-tight text-[#1a1a1a] hover:bg-[#0078d7] hover:text-white cursor-pointer transition-none';
            const arrowCls = (active: boolean) => `text-[9px] ml-2 ${active ? 'text-white' : 'text-[#333] group-hover:text-white'}`;
            const clampSubTop = (offsetY: number, subH: number) => Math.max(6, Math.min(ch - subH - 6, top + offsetY));

            return (
              <div
                className="absolute inset-0 z-40"
                dir="ltr"
                onClick={closeMenu}
                onContextMenu={(e) => { e.preventDefault(); closeMenu(); }}
              >
                {/* Level 1: Main Context Menu */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  onContextMenu={(e) => e.preventDefault()}
                  style={{ left, top, width: menuW }}
                  className={`${panelCls} z-50 font-sans`}
                >
                  {ctxMenu.mode === 'command' && (
                    <>
                      <button type="button" onClick={() => runCtx(finishActiveCmd)} className={itemBase}>
                        <span className="pl-5 font-semibold">Enter</span>
                      </button>
                      <button type="button" onClick={() => runCtx(cancelActiveCmd)} className={itemBase}>
                        <span className="pl-5">Cancel</span>
                      </button>
                      <button type="button" onClick={() => runCtx(undo)} className={itemBase}>
                        <span className="pl-5">Undo</span>
                      </button>
                      {sep}
                      <button type="button" onClick={() => runCtx(() => setTool('pan'))} className={itemBase}>
                        <span className="flex items-center gap-2"><Hand className="w-3.5 h-3.5 shrink-0" />Pan</span>
                      </button>
                      <button type="button" onClick={() => runCtx(() => fitView())} className={itemBase}>
                        <span className="flex items-center gap-2"><Maximize2 className="w-3.5 h-3.5 shrink-0" />Zoom Extents</span>
                      </button>
                      {sep}
                      <button type="button" onClick={() => runCtx(() => setOsnapEnabled((v) => !v))} className={itemBase}>
                        <span className="pl-5">OSNAP</span>
                        <span className="text-[10px] font-mono opacity-80">{osnapEnabled ? 'ON' : 'OFF'}</span>
                      </button>
                      <button type="button" onClick={() => runCtx(() => setOrthoEnabled((v) => !v))} className={itemBase}>
                        <span className="pl-5">ORTHO</span>
                        <span className="text-[10px] font-mono opacity-80">{orthoEnabled ? 'ON' : 'OFF'}</span>
                      </button>
                      <button type="button" onClick={() => runCtx(() => setPolarEnabled((v) => !v))} className={itemBase}>
                        <span className="pl-5">POLAR</span>
                        <span className="text-[10px] font-mono opacity-80">{polarEnabled ? 'ON' : 'OFF'}</span>
                      </button>
                    </>
                  )}

                  {ctxMenu.mode === 'edit' && (
                    <>
                      <button
                        type="button"
                        disabled={!hasRepeat}
                        onMouseEnter={() => openSub(null)}
                        onClick={() => { if (hasRepeat) runCtx(() => executeCommand(lastCmdRef.current)); }}
                        className={hasRepeat ? itemBase : 'w-full px-2.5 py-[5px] flex items-center justify-between gap-2 text-left text-[12px] leading-tight text-[#8c8c8c] cursor-default'}
                      >
                        <span className="pl-5 truncate">{repeatLabel}</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('recent')} onClick={() => toggleSub('recent')} className={`${itemBase} ${ctxSub === 'recent' ? itemActive : ''}`}>
                        <span className="pl-5">Recent Input</span>
                        <span className={arrowCls(ctxSub === 'recent')}>▸</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub('isolate')} onClick={() => toggleSub('isolate')} className={`${itemBase} ${ctxSub === 'isolate' ? itemActive : ''}`}>
                        <span className="pl-5">Isolate Objects</span>
                        <span className={arrowCls(ctxSub === 'isolate')}>▸</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('basic')} onClick={() => toggleSub('basic')} className={`${itemBase} ${ctxSub === 'basic' ? itemActive : ''}`}>
                        <span className="pl-5">Basic Modify Tools</span>
                        <span className={arrowCls(ctxSub === 'basic')}>▸</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('clipboard')} onClick={() => toggleSub('clipboard')} className={`${itemBase} ${ctxSub === 'clipboard' ? itemActive : ''}`}>
                        <span className="pl-5">Clipboard</span>
                        <span className={arrowCls(ctxSub === 'clipboard')}>▸</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('aec')} onClick={() => toggleSub('aec')} className={`${itemBase} ${ctxSub === 'aec' ? itemActive : ''}`}>
                        <span className="pl-5">AEC Modify Tools</span>
                        <span className={arrowCls(ctxSub === 'aec')}>▸</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => executeCommand('PEDIT'))} className={itemBase}>
                        <span className="pl-5">Polyline Edit</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(addSelectedAction)} className={itemBase}>
                        <span className="flex items-center gap-1.5"><Plus className="w-3.5 h-3.5 text-[#3e7d19] group-hover:text-white shrink-0" /><span>Add Selected</span></span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => { setTool('dim'); pushLog('AEC Dimension (DAL): Pick two points for aligned dimension.'); })} className={itemBase}>
                        <span className="pl-5">AEC Dimension</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => { setShowProps(true); setShowColorPopover(true); })} className={itemBase}>
                        <span className="pl-5">Edit Object Display...</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setShowObjectViewer(true))} className={itemBase}>
                        <span className="flex items-center gap-1.5"><BoxSelect className="w-3.5 h-3.5 text-[#2d6d34] group-hover:text-white shrink-0" /><span>Object Viewer...</span></span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => executeCommand('SELECTSIMILAR'))} className={itemBase}>
                        <span className="pl-5">Select Similar</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setSelectedIds([]))} className={itemBase}>
                        <span className="pl-5">Deselect All</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setShowProps(true))} className={itemBase}>
                        <span className="pl-5">Properties</span>
                      </button>
                    </>
                  )}

                  {ctxMenu.mode === 'default' && (
                    <>
                      <button
                        type="button"
                        disabled={!hasRepeat}
                        onMouseEnter={() => openSub(null)}
                        onClick={() => { if (hasRepeat) runCtx(() => executeCommand(lastCmdRef.current)); }}
                        className={hasRepeat ? itemBase : 'w-full px-2.5 py-[5px] flex items-center justify-between gap-2 text-left text-[12px] leading-tight text-[#8c8c8c] cursor-default'}
                      >
                        <span className="pl-5 truncate">{repeatLabel}</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('recent')} onClick={() => toggleSub('recent')} className={`${itemBase} ${ctxSub === 'recent' ? itemActive : ''}`}>
                        <span className="pl-5">Recent Input</span>
                        <span className={arrowCls(ctxSub === 'recent')}>▸</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub('clipboard')} onClick={() => toggleSub('clipboard')} className={`${itemBase} ${ctxSub === 'clipboard' ? itemActive : ''}`}>
                        <span className="pl-5">Clipboard</span>
                        <span className={arrowCls(ctxSub === 'clipboard')}>▸</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub('isolate')} onClick={() => toggleSub('isolate')} className={`${itemBase} ${ctxSub === 'isolate' ? itemActive : ''}`}>
                        <span className="pl-5">Isolate Objects</span>
                        <span className={arrowCls(ctxSub === 'isolate')}>▸</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setTool('pan'))} className={itemBase}>
                        <span className="flex items-center gap-1.5"><Hand className="w-3.5 h-3.5 shrink-0" /><span>Pan</span></span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => fitView())} className={itemBase}>
                        <span className="flex items-center gap-1.5"><Maximize2 className="w-3.5 h-3.5 shrink-0" /><span>Zoom Extents</span></span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => zoomViewAround(0, 0, viewRef.current.scale * 1.4))} className={itemBase}>
                        <span className="flex items-center gap-1.5"><ZoomIn className="w-3.5 h-3.5 shrink-0" /><span>Zoom In</span></span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => zoomViewAround(0, 0, viewRef.current.scale / 1.4))} className={itemBase}>
                        <span className="flex items-center gap-1.5"><ZoomOut className="w-3.5 h-3.5 shrink-0" /><span>Zoom Out</span></span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(undo)} className={itemBase}>
                        <span className="flex items-center gap-1.5"><Undo2 className="w-3.5 h-3.5 shrink-0" /><span>Undo</span></span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(redo)} className={itemBase}>
                        <span className="flex items-center gap-1.5"><Redo2 className="w-3.5 h-3.5 shrink-0" /><span>Redo</span></span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => executeCommand('SELECTALL'))} className={itemBase}>
                        <span className="pl-5">Select All</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => executeCommand('QSELECT'))} className={itemBase}>
                        <span className="pl-5">Quick Select...</span>
                      </button>
                      {sep}
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setShowGrid((v) => !v))} className={itemBase}>
                        <span className="pl-5">Grid</span>
                        <span className="text-[10px] font-mono opacity-80">{showGrid ? 'ON' : 'OFF'}</span>
                      </button>
                      <button type="button" onMouseEnter={() => openSub(null)} onClick={() => runCtx(() => setShowProps((v) => !v))} className={itemBase}>
                        <span className="pl-5">Options / Properties</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Level 2: Cascading Submenus */}
                {ctxSub === 'recent' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ left: subLeft, top: clampSubTop(26, 175), width: subW }}
                    className={`${panelCls} z-[55] font-sans`}
                  >
                    {recentCmds.map((rc) => {
                      const info = CAD_COMMANDS.find((c) => c.cmd === rc || c.alias === rc);
                      return (
                        <button key={rc} type="button" onClick={() => runCtx(() => executeCommand(rc))} className={itemBase}>
                          <span className="truncate">{info?.cmd || rc}</span>
                          <span className="text-[10px] font-mono opacity-75">{rc}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {ctxSub === 'isolate' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ left: subLeft, top: clampSubTop(ctxMenu.mode === 'edit' ? 56 : 82, 100), width: subW }}
                    className={`${panelCls} z-[55] font-sans`}
                  >
                    {ctxMenu.mode === 'edit' && (
                      <>
                        <button type="button" onClick={() => runCtx(() => executeCommand('ISOLATE'))} className={subItemCls}>
                          <Eye className="w-3.5 h-3.5 shrink-0 text-[#0078d7] group-hover:text-white" />
                          <span>Isolate Objects</span>
                        </button>
                        <button type="button" onClick={() => runCtx(hideSelectedLayersAction)} className={subItemCls}>
                          <EyeOff className="w-3.5 h-3.5 shrink-0 text-[#666] group-hover:text-white" />
                          <span>Hide Objects</span>
                        </button>
                        {sep}
                      </>
                    )}
                    <button type="button" onClick={() => runCtx(() => executeCommand('UNISOLATE'))} className={subItemCls}>
                      <Layers className="w-3.5 h-3.5 shrink-0 text-[#2d6d34] group-hover:text-white" />
                      <span>End Object Isolation</span>
                    </button>
                  </div>
                )}

                {ctxSub === 'basic' && ctxMenu.mode === 'edit' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ left: subLeft, top: clampSubTop(80, 250), width: subW }}
                    className={`${panelCls} z-[55] font-sans`}
                  >
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => setTool('move'))} className={subItemCls}>
                      <Move className="w-3.5 h-3.5 shrink-0 text-[#222] group-hover:text-white" />
                      <span>Move</span>
                    </button>
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => setTool('copy'))} className={subItemCls}>
                      <Copy className="w-3.5 h-3.5 shrink-0 text-[#2b6cb0] group-hover:text-white" />
                      <span>Copy</span>
                    </button>
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => { const selSet = new Set(selectedIds); commitEntities(entities.map((x) => (selSet.has(x.id) ? rotateEntity(x, 45) : x))); pushLog('ROTATE 45°'); })} className={subItemCls}>
                      <RotateCw className="w-3.5 h-3.5 shrink-0 text-[#333] group-hover:text-white" />
                      <span>Rotate</span>
                    </button>
                    {sep}
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(deleteSelected)} className={subItemCls}>
                      <Eraser className="w-3.5 h-3.5 shrink-0 text-[#b45309] group-hover:text-white" />
                      <span>Delete</span>
                    </button>
                    {sep}
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => { const selSet = new Set(selectedIds); commitEntities([...entities, ...entities.filter((x) => selSet.has(x.id)).map((t) => ({ ...mirrorEntityH(t), id: nextCadId('mr') }))]); pushLog('MIRROR created'); })} className={subItemCls}>
                      <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0 text-[#2b6cb0] group-hover:text-white" />
                      <span>Mirror</span>
                    </button>
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => setTool('arrayrect'))} className={subItemCls}>
                      <Grid2x2 className="w-3.5 h-3.5 shrink-0 text-[#0284c7] group-hover:text-white" />
                      <span>Array...</span>
                    </button>
                    <button type="button" onMouseEnter={() => setCtxSub2(null)} onClick={() => runCtx(() => setTool('scale'))} className={subItemCls}>
                      <Scaling className="w-3.5 h-3.5 shrink-0 text-[#0284c7] group-hover:text-white" />
                      <span>Scale</span>
                    </button>
                    {sep}
                    <button
                      type="button"
                      onMouseEnter={() => setCtxSub2('order')}
                      onClick={() => setCtxSub2(ctxSub2 === 'order' ? null : 'order')}
                      className={`${itemBase} ${ctxSub2 === 'order' ? itemActive : ''}`}
                    >
                      <span className="pl-5">Display Order</span>
                      <span className={arrowCls(ctxSub2 === 'order')}>▸</span>
                    </button>
                  </div>
                )}

                {/* Level 3: Display Order cascading submenu */}
                {ctxSub === 'basic' && ctxSub2 === 'order' && ctxMenu.mode === 'edit' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ left: sub2Left, top: clampSubTop(285, 130), width: sub2W }}
                    className={`${panelCls} z-[60] rounded-[3px] font-sans`}
                  >
                    <button type="button" onClick={() => runCtx(bringToFront)} className={subItemCls}>
                      <ArrowUp className="w-3.5 h-3.5 shrink-0 text-[#222] group-hover:text-white" />
                      <span>Bring to Front</span>
                    </button>
                    <button type="button" onClick={() => runCtx(sendToBack)} className={subItemCls}>
                      <ArrowDown className="w-3.5 h-3.5 shrink-0 text-[#222] group-hover:text-white" />
                      <span>Send to Back</span>
                    </button>
                    {sep}
                    <button type="button" onClick={() => runCtx(bringAboveObject)} className={subItemCls}>
                      <Layers className="w-3.5 h-3.5 shrink-0 text-[#222] group-hover:text-white" />
                      <span>Bring Above Object</span>
                    </button>
                    <button type="button" onClick={() => runCtx(sendUnderObject)} className={subItemCls}>
                      <Layers className="w-3.5 h-3.5 shrink-0 text-[#666] group-hover:text-white" />
                      <span>Send Under Object</span>
                    </button>
                  </div>
                )}

                {ctxSub === 'clipboard' && (() => {
                  const hasSel = selectedIds.length > 0;
                  const hasClip = Boolean((liveCadClipboard && liveCadClipboard.entities.length > 0) || hasIdbClip || clipboardEnts.length > 0 || readSavedCadClipboard().entities.length > 0);
                  const clipBtn = (enabled: boolean) =>
                    enabled
                      ? 'group w-full px-2.5 py-[5px] flex items-center justify-between gap-3 text-left text-[12px] leading-tight text-[#1a1a1a] hover:bg-[#0078d7] hover:text-white cursor-pointer transition-none'
                      : 'w-full px-2.5 py-[5px] flex items-center justify-between gap-3 text-left text-[12px] leading-tight text-[#8c8c8c] cursor-default';
                  const shortCls = (enabled: boolean) =>
                    `text-[11px] font-sans whitespace-nowrap ${enabled ? 'text-[#333] group-hover:text-white' : 'text-[#a0a0a0]'}`;
                  return (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onContextMenu={(e) => e.preventDefault()}
                      style={{ left: subLeft, top: clampSubTop(ctxMenu.mode === 'edit' ? 104 : 58, 224), width: 274 }}
                      className={`${panelCls} z-[55] font-sans`}
                    >
                      <button
                        type="button"
                        disabled={!hasSel}
                        onClick={() => { if (hasSel) runCtx(() => copySelectionToClipboard(undefined, true)); }}
                        className={clipBtn(hasSel)}
                      >
                        <span className="flex items-center gap-2"><Scissors className="w-3.5 h-3.5 shrink-0" /><span>Cut</span></span>
                        <span className={shortCls(hasSel)}>Ctrl+X</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasSel}
                        onClick={() => { if (hasSel) runCtx(() => copySelectionToClipboard(undefined, false)); }}
                        className={clipBtn(hasSel)}
                      >
                        <span className="flex items-center gap-2"><ClipboardCopy className="w-3.5 h-3.5 shrink-0" /><span>Copy</span></span>
                        <span className={shortCls(hasSel)}>Ctrl+C</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasSel}
                        onClick={() => { if (hasSel) runCtx(() => copySelectionToClipboard({ x: ctxMenu.wx, y: ctxMenu.wy }, false)); }}
                        className={clipBtn(hasSel)}
                      >
                        <span className="flex items-center gap-2"><Copy className="w-3.5 h-3.5 shrink-0 text-[#0284c7] group-hover:text-white" /><span>Copy with Base Point</span></span>
                        <span className={shortCls(hasSel)}>Ctrl+Shift+C</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasClip}
                        onClick={() => { if (hasClip) runCtx(() => pasteClipboardEntities({ mode: 'offset', targetPt: { x: ctxMenu.wx, y: ctxMenu.wy } })); }}
                        className={clipBtn(hasClip)}
                      >
                        <span className="flex items-center gap-2"><ClipboardPaste className="w-3.5 h-3.5 shrink-0 text-[#a16207] group-hover:text-white" /><span>Paste</span></span>
                        <span className={shortCls(hasClip)}>Ctrl+V</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasClip}
                        onClick={() => { if (hasClip) runCtx(() => pasteClipboardEntities({ mode: 'block', targetPt: { x: ctxMenu.wx, y: ctxMenu.wy } })); }}
                        className={clipBtn(hasClip)}
                      >
                        <span className="flex items-center gap-2"><BoxSelect className="w-3.5 h-3.5 shrink-0 text-[#6d28d9] group-hover:text-white" /><span>Paste as Block</span></span>
                        <span className={shortCls(hasClip)}>Ctrl+Shift+V</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runCtx(() => { void pasteAsHyperlink({ x: ctxMenu.wx, y: ctxMenu.wy }); })}
                        className={clipBtn(true)}
                      >
                        <span className="flex items-center gap-2"><Link2 className="w-3.5 h-3.5 shrink-0 text-[#0284c7] group-hover:text-white" /><span>Paste as Hyperlink</span></span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasClip}
                        onClick={() => { if (hasClip) runCtx(() => pasteClipboardEntities({ mode: 'original' })); }}
                        className={clipBtn(hasClip)}
                      >
                        <span className="flex items-center gap-2"><Crosshair className="w-3.5 h-3.5 shrink-0 text-[#b45309] group-hover:text-white" /><span>Paste to Original Coordinates</span></span>
                        <span className={shortCls(hasClip)}>Ctrl+B</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasClip}
                        onClick={() => {
                          if (!hasClip) return;
                          const target = { x: ctxMenu.wx, y: ctxMenu.wy };
                          setPsX(target.x.toFixed(2));
                          setPsY(target.y.toFixed(2));
                          runCtx(() => setShowPasteSpecial(true));
                        }}
                        className={clipBtn(hasClip)}
                      >
                        <span className="flex items-center gap-2"><SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[#0f766e] group-hover:text-white" /><span>Paste Special...</span></span>
                      </button>
                    </div>
                  );
                })()}

                {ctxSub === 'aec' && ctxMenu.mode === 'edit' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{ left: subLeft, top: clampSubTop(130, 240), width: subW }}
                    className={`${panelCls} z-[55] font-sans`}
                  >
                    <button type="button" onClick={() => runCtx(() => executeCommand('TRIM'))} className={subItemCls}><Scissors className="w-3.5 h-3.5 shrink-0 text-[#333] group-hover:text-white" /><span>Trim</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('EXTEND'))} className={subItemCls}><CornerUpRight className="w-3.5 h-3.5 shrink-0 text-[#333] group-hover:text-white" /><span>Extend</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('FILLET'))} className={subItemCls}><span className="pl-5">Fillet</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('CHAMFER'))} className={subItemCls}><span className="pl-5">Chamfer</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('OFFSET'))} className={subItemCls}><span className="pl-5">Offset</span></button>
                    {sep}
                    <button type="button" onClick={() => runCtx(() => executeCommand('BREAK'))} className={subItemCls}><span className="pl-5">Break</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('JOIN'))} className={subItemCls}><span className="pl-5">Join</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('EXPLODE'))} className={subItemCls}><span className="pl-5">Explode</span></button>
                    <button type="button" onClick={() => runCtx(() => executeCommand('REVERSE'))} className={subItemCls}><span className="pl-5">Reverse</span></button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Object Viewer Modal (triggered from Right-Click -> Object Viewer...) */}
          {showObjectViewer && selectedIds.length > 0 && (() => {
            const selSet = new Set(selectedIds);
            const list = entities.filter((e) => selSet.has(e.id));
            const b = computeBounds(list, { includePaperSpace: true });
            const spanX = Math.max(1e-6, b.maxX - b.minX);
            const spanY = Math.max(1e-6, b.maxY - b.minY);
            const pad = Math.max(spanX, spanY) * 0.14;
            const vbW = spanX + pad * 2;
            const vbH = spanY + pad * 2;
            const minX = b.minX - pad;
            const maxY = b.maxY + pad;
            const sw = Math.max(vbW, vbH) / 140;
            const totLen = list.reduce((s, e) => s + computeEntityLength(e), 0);
            const totArea = list.reduce((s, e) => s + computeEntityArea(e), 0);
            const usedLayers = Array.from(new Set(list.map((e) => e.layer)));
            return (
              <div className="absolute inset-0 z-50 bg-black/75 flex items-center justify-center p-3" onClick={() => setShowObjectViewer(false)}>
                <div className="w-full max-w-lg rounded-2xl bg-[#10141c] border border-[#e2b859]/55 shadow-2xl overflow-hidden text-[#dce2ec]" onClick={(e) => e.stopPropagation()} dir="rtl">
                  <div className="px-4 py-2.5 bg-[#181d27] border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BoxSelect className="w-4 h-4 text-[#e2b859]" />
                      <span className="font-display font-bold text-sm text-[#fae8b2]">Object Viewer · معاينة العنصر ({list.length})</span>
                    </div>
                    <button type="button" onClick={() => setShowObjectViewer(false)} className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-3 bg-[#1e242c] border-b border-white/10 flex items-center justify-center">
                    <svg viewBox={`${minX} 0 ${vbW} ${vbH}`} className="w-full h-64 bg-[#1d232b] rounded-lg border border-white/10">
                      {list.map((e) => {
                        const col = e.color || layerColors[e.layer] || '#f3d78a';
                        if (e.type === 'LINE') return <line key={e.id} x1={e.x1} y1={maxY - e.y1} x2={e.x2} y2={maxY - e.y2} stroke={col} strokeWidth={sw} strokeLinecap="round" />;
                        if (e.type === 'CIRCLE') return <circle key={e.id} cx={e.cx} cy={maxY - e.cy} r={Math.max(sw * 0.4, e.r)} fill="none" stroke={col} strokeWidth={sw} />;
                        if (e.type === 'ARC') {
                          const r = Math.max(sw * 0.4, e.r);
                          const a1 = (e.startAngle * Math.PI) / 180;
                          const a2 = (e.endAngle * Math.PI) / 180;
                          const x1 = e.cx + r * Math.cos(a1);
                          const y1 = maxY - (e.cy + r * Math.sin(a1));
                          const x2 = e.cx + r * Math.cos(a2);
                          const y2 = maxY - (e.cy + r * Math.sin(a2));
                          let sweep = e.endAngle - e.startAngle;
                          while (sweep < 0) sweep += 360;
                          const largeArc = sweep > 180 ? 1 : 0;
                          return <path key={e.id} d={`M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 0 ${x2} ${y2}`} fill="none" stroke={col} strokeWidth={sw} />;
                        }
                        if (e.type === 'POINT') return <circle key={e.id} cx={e.x} cy={maxY - e.y} r={sw * 2} fill={col} />;
                        if (e.type === 'TEXT') return <text key={e.id} x={e.x} y={maxY - e.y} fill={col} fontSize={Math.max(sw * 4, e.h)}>{e.text}</text>;
                        const pts = e.points.map((p) => `${p.x},${maxY - p.y}`).join(' ');
                        const fill = e.fillColor ? e.fillColor : 'none';
                        return e.closed
                          ? <polygon key={e.id} points={pts} fill={fill} fillOpacity={e.fillOpacity ?? 0.35} stroke={e.stroke === false ? 'none' : col} strokeWidth={sw} />
                          : <polyline key={e.id} points={pts} fill="none" stroke={col} strokeWidth={sw} />;
                      })}
                    </svg>
                  </div>
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]" dir="ltr">
                    <div className="p-2 rounded bg-[#181d27] border border-white/10"><div className="text-[#9aa4b4] text-[10px]">Length</div><div className="font-mono font-bold text-[#fae8b2]">{totLen.toFixed(3)}</div></div>
                    <div className="p-2 rounded bg-[#181d27] border border-white/10"><div className="text-[#9aa4b4] text-[10px]">Area</div><div className="font-mono font-bold text-[#4ade80]">{totArea.toFixed(3)}</div></div>
                    <div className="p-2 rounded bg-[#181d27] border border-white/10"><div className="text-[#9aa4b4] text-[10px]">Width (ΔX)</div><div className="font-mono text-white">{(b.maxX - b.minX).toFixed(3)}</div></div>
                    <div className="p-2 rounded bg-[#181d27] border border-white/10"><div className="text-[#9aa4b4] text-[10px]">Height (ΔY)</div><div className="font-mono text-white">{(b.maxY - b.minY).toFixed(3)}</div></div>
                  </div>
                  <div className="px-3 pb-3 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#9aa4b4] truncate">الطبقات: <span className="font-mono text-white">{usedLayers.join(', ')}</span></span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => { fitView(list, null, true); setShowObjectViewer(false); }} className="px-3 py-1.5 rounded-lg bg-[#e2b859] text-[#0a0805] font-display font-bold cursor-pointer">تكبير على العنصر</button>
                      <button type="button" onClick={() => setShowObjectViewer(false)} className="px-3 py-1.5 rounded-lg border border-white/15 text-[#dce2ec] font-display cursor-pointer">إغلاق</button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          {/* Paste Special Modal (triggered from Clipboard -> Paste Special...) */}
          {showPasteSpecial && (() => {
            const clip = getClipboardData();
            return (
              <div className="absolute inset-0 z-50 bg-black/75 flex items-center justify-center p-3" onClick={() => setShowPasteSpecial(false)}>
                <div className="w-full max-w-md rounded-2xl bg-[#10141c] border border-[#e2b859]/55 shadow-2xl overflow-hidden text-[#dce2ec]" onClick={(e) => e.stopPropagation()} dir="rtl">
                  <div className="px-4 py-2.5 bg-[#181d27] border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[#e2b859]" />
                      <span className="font-display font-bold text-sm text-[#fae8b2]">Paste Special · لصق خاص</span>
                    </div>
                    <button type="button" onClick={() => setShowPasteSpecial(false)} className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 space-y-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#181d27] border border-white/10 flex items-center justify-between">
                      <span>العناصر المنسوخة: <strong className="text-[#fae8b2]">{clip.ents.length}</strong></span>
                      <span className="text-[#9aa4b4] font-mono text-[11px] truncate max-w-[180px]" dir="ltr">{clip.file || '—'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([
                        ['original', 'نفس الإحداثيات الأصلية'],
                        ['custom', 'إحداثيات محددة (X, Y)'],
                        ['offset', 'بإزاحة (dX, dY)'],
                        ['block', 'لصق كبلوك (Block)'],
                      ] as const).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPsMode(m)}
                          className={`py-2 px-2 rounded-lg border text-[11px] font-display font-semibold cursor-pointer ${
                            psMode === m ? 'bg-[#e2b859] text-[#0a0805] border-[#fae8b2]' : 'bg-[#181d27] text-[#dce2ec] border-white/15'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {psMode === 'offset' && (
                      <div className="grid grid-cols-2 gap-2" dir="ltr">
                        <label><span className="text-[10px] text-[#9aa4b4]">dX</span><input type="number" step="0.5" value={psDx} onChange={(e) => setPsDx(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                        <label><span className="text-[10px] text-[#9aa4b4]">dY</span><input type="number" step="0.5" value={psDy} onChange={(e) => setPsDy(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                      </div>
                    )}
                    {psMode === 'custom' && (
                      <div className="grid grid-cols-2 gap-2" dir="ltr">
                        <label><span className="text-[10px] text-[#9aa4b4]">Target X</span><input type="number" step="0.5" value={psX} onChange={(e) => setPsX(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                        <label><span className="text-[10px] text-[#9aa4b4]">Target Y</span><input type="number" step="0.5" value={psY} onChange={(e) => setPsY(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <div className="text-[10px] text-[#9aa4b4]">تحويل وحدة اختياري حول نقطة الأصل (0,0) — اتركه 1× لو اللوحتين بنفس الإحداثيات:</div>
                      <div className="flex flex-wrap gap-1" dir="ltr">
                        {([
                          ['1', '1× أصلي', false],
                          ['0.001', '÷1000 (mm→m)', true],
                          ['1000', '×1000 (m→mm)', true],
                          ['0.01', '÷100 (cm→m)', true],
                          ['100', '×100 (m→cm)', true],
                        ] as const).map(([val, lbl, fromOrig]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => { setPsScale(val); setPsScaleFromOrigin(fromOrig); }}
                            className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer ${
                              psScale === val && psScaleFromOrigin === fromOrig
                                ? 'bg-[#e2b859] text-[#0a0805] border-[#fae8b2] font-bold'
                                : 'bg-[#181d27] text-[#dce2ec] border-white/15 hover:bg-white/10'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2" dir="ltr">
                      <label><span className="text-[10px] text-[#9aa4b4]">Scale (×)</span><input type="number" step="0.001" min="0.0001" value={psScale} onChange={(e) => setPsScale(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Rotation (°)</span><input type="number" step="5" value={psRot} onChange={(e) => setPsRot(e.target.value)} className="w-full h-8 px-2 rounded bg-[#181d27] border border-white/15 font-mono text-white" /></label>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                      <input type="checkbox" checked={psActiveLayer} onChange={(e) => setPsActiveLayer(e.target.checked)} className="accent-[#e2b859]" />
                      <span>إجبار اللصق على الطبقة النشطة ({activeLayer})</span>
                    </label>
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          const scale = parseFloat(psScale) || 1;
                          const rot = parseFloat(psRot) || 0;
                          const originSc = psScaleFromOrigin || (Math.abs(scale - 1) > 1e-9 && psMode === 'original');
                          if (psMode === 'original') {
                            pasteClipboardEntities({ mode: scale === 1 && rot === 0 && !psActiveLayer ? 'original' : 'special', dx: 0, dy: 0, scale, rot, useActiveLayer: psActiveLayer, scaleFromOrigin: originSc });
                          } else if (psMode === 'offset') {
                            pasteClipboardEntities({ mode: 'special', dx: parseFloat(psDx) || 0, dy: parseFloat(psDy) || 0, scale, rot, useActiveLayer: psActiveLayer, scaleFromOrigin: originSc });
                          } else if (psMode === 'custom') {
                            pasteClipboardEntities({ mode: 'point', targetPt: { x: parseFloat(psX) || 0, y: parseFloat(psY) || 0 }, scale, rot, useActiveLayer: psActiveLayer, scaleFromOrigin: originSc });
                          } else {
                            pasteClipboardEntities({ mode: 'block', scale, rot, useActiveLayer: psActiveLayer, scaleFromOrigin: originSc });
                          }
                          setShowPasteSpecial(false);
                        }}
                        className="px-4 py-1.5 rounded-lg bg-[#e2b859] text-[#0a0805] font-display font-bold cursor-pointer"
                      >
                        تنفيذ اللصق
                      </button>
                      <button type="button" onClick={() => setShowPasteSpecial(false)} className="px-3 py-1.5 rounded-lg border border-white/15 text-[#dce2ec] font-display cursor-pointer">
                        إلغاء
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right Properties Inspector Panel */}
        {showProps && (
          <aside className="w-64 bg-[#181c26] border-r border-white/10 p-3 flex flex-col gap-3 overflow-y-auto shrink-0">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-display font-bold text-xs text-[#fae8b2]">Properties · الخصائص</span>
              <button type="button" onClick={() => setShowProps(false)} className="text-[#9aa4b4] hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {selectedIds.length > 1 ? (() => {
              const typeCounts: Record<string, number> = {};
              selectedEntities.forEach((e) => { typeCounts[e.type] = (typeCounts[e.type] || 0) + 1; });
              const hasClosedPoly = selectedEntities.some((e) => e.type === 'POLYLINE' && e.closed);
              const hasText = selectedEntities.some((e) => e.type === 'TEXT');
              const applyMoveAll = (dx: number, dy: number) => {
                const s = new Set(selectedIds);
                commitEntities(entities.map((x) => (s.has(x.id) ? translateEntity(x, dx, dy) : x)));
                pushLog(`MOVE ${selectedIds.length} object(s) by (${dx}, ${dy}).`);
              };
              const applyRotAll = (deg: number) => {
                const s = new Set(selectedIds);
                commitEntities(entities.map((x) => (s.has(x.id) ? rotateEntity(x, deg) : x)));
                pushLog(`ROTATE ${selectedIds.length} object(s) by ${deg}°.`);
              };
              const applyScaleAll = (fac: number) => {
                if (!Number.isFinite(fac) || fac <= 0) return;
                const s = new Set(selectedIds);
                commitEntities(entities.map((x) => (s.has(x.id) ? scaleEntity(x, fac) : x)));
                pushLog(`SCALE ${selectedIds.length} object(s) by ${fac}×.`);
              };
              return (
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-[#10141c] border border-[#38bdf8]/40 space-y-1.5">
                  <div className="flex justify-between"><span className="text-[#9aa4b4]">العناصر المحددة</span><span className="font-mono font-bold text-[#38bdf8]">{selectedIds.length}</span></div>
                  <div className="flex justify-between"><span className="text-[#9aa4b4]">مجموع الأطوال</span><span className="font-mono text-[#fae8b2]">{selectedEntities.reduce((s, e) => s + computeEntityLength(e), 0).toFixed(2)} m</span></div>
                  <div className="flex justify-between"><span className="text-[#9aa4b4]">مجموع المساحات</span><span className="font-mono text-[#4ade80]">{selectedEntities.reduce((s, e) => s + computeEntityArea(e), 0).toFixed(2)} m²</span></div>
                  {Object.keys(typeCounts).length > 1 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-white/10">
                      {Object.entries(typeCounts).map(([tp, cnt]) => (
                        <button
                          key={tp}
                          type="button"
                          onClick={() => setSelectedIds(selectedEntities.filter((e) => e.type === tp).map((e) => e.id))}
                          className="px-1.5 py-0.5 rounded bg-[#1d2432] hover:bg-[#0284c7]/40 border border-white/15 font-mono text-[10px] text-[#bae6fd] cursor-pointer"
                          title="قصر التحديد على هذا النوع فقط"
                        >
                          {tp} ({cnt})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <label className="block">
                  <span className="text-[#9aa4b4] block mb-1">نقل الكل لطبقة (Layer):</span>
                  <select
                    onChange={(e) => {
                      const lay = e.target.value;
                      if (!lay) return;
                      applyPropsToIds(selectedIds, { layer: lay });
                    }}
                    defaultValue=""
                    className="w-full h-8 px-2 rounded bg-[#10141c] border border-white/15 font-mono text-white"
                  >
                    <option value="">— اختر طبقة —</option>
                    {layers.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <div className="p-2 rounded-lg bg-[#10141c] border border-[#e2b859]/35 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#fae8b2]">اللون والخطوط (للكل)</span>
                    <button type="button" onClick={() => applyPropsToIds(selectedIds, { clearColor: true, clearLinetype: true, clearLineweight: true })} className="px-2 py-0.5 rounded bg-[#212734] border border-white/15 text-[10px] font-mono text-[#38bdf8] cursor-pointer">ByLayer</button>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {CAD_COLOR_SWATCHES.map((sw) => (
                      <button key={sw.hex} type="button" onClick={() => applyPropsToIds(selectedIds, { color: sw.hex })} title={sw.label} className="w-5 h-5 rounded border border-white/25 hover:scale-110 transition-transform cursor-pointer" style={{ backgroundColor: sw.hex }} />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#dce2ec] cursor-pointer">
                      <span>مخصص:</span>
                      <input type="color" defaultValue="#e2b859" onChange={(e) => applyPropsToIds(selectedIds, { color: e.target.value })} className="w-7 h-6 p-0 rounded border border-white/25 bg-transparent cursor-pointer shrink-0" />
                    </label>
                    <button type="button" onClick={() => applyPropsToIds(selectedIds, { clearColor: true })} className="px-2 py-0.5 rounded border border-white/15 text-[10px] text-[#9aa4b4] cursor-pointer">لون الطبقة</button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10" dir="ltr">
                    <label className="block">
                      <span className="text-[10px] text-[#9aa4b4]">Linetype</span>
                      <select onChange={(e) => { const v = e.target.value; if (!v) return; applyPropsToIds(selectedIds, v === 'ByLayer' ? { clearLinetype: true } : { linetype: v }); }} defaultValue="" className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white">
                        <option value="">— keep —</option>
                        {CAD_LINETYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-[#9aa4b4]">Lineweight</span>
                      <select onChange={(e) => { if (!e.target.value) return; const v = parseInt(e.target.value, 10); applyPropsToIds(selectedIds, v < 0 ? { clearLineweight: true } : { lineweight: v }); }} defaultValue="" className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white">
                        <option value="">— keep —</option>
                        {CAD_LINEWEIGHTS.map((lw) => <option key={lw.val} value={lw.val}>{lw.label}</option>)}
                      </select>
                    </label>
                  </div>
                  {hasClosedPoly && (
                    <div className="pt-1 border-t border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#9aa4b4]">تلوين داخلي (Fill)</span>
                        <div className="flex items-center gap-1.5">
                          <input type="color" defaultValue="#e2b859" onChange={(e) => applyPropsToIds(selectedEntities.filter((x) => x.type === 'POLYLINE' && x.closed).map((x) => x.id), { fillColor: e.target.value, fillOpacity: 0.55 })} className="w-7 h-6 p-0 rounded border border-white/25 bg-transparent cursor-pointer" />
                          <button type="button" onClick={() => applyPropsToIds(selectedEntities.filter((x) => x.type === 'POLYLINE').map((x) => x.id), { clearFill: true })} className="px-1.5 py-0.5 rounded bg-red-900/40 text-red-200 text-[10px] cursor-pointer">إلغاء</button>
                        </div>
                      </div>
                    </div>
                  )}
                  {hasText && (
                    <label className="flex items-center justify-between gap-2 pt-1 border-t border-white/10" dir="ltr">
                      <span className="text-[10px] text-[#9aa4b4]">Text H (all)</span>
                      <input type="number" step="0.1" min="0.05" placeholder="0.5" onChange={(e) => { const h = parseFloat(e.target.value); if (!Number.isFinite(h) || h <= 0.01) return; const s = new Set(selectedIds); commitEntities(entities.map((x) => (s.has(x.id) && x.type === 'TEXT' ? { ...x, h } : x))); }} className="w-20 h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-[#fae8b2]" />
                    </label>
                  )}
                </div>
                <div className="p-2 rounded-lg bg-[#10141c] border border-white/10 space-y-1.5" dir="ltr">
                  <div className="text-[10px] font-bold text-[#9aa4b4] text-right" dir="rtl">تعديل وتحويل جماعي</div>
                  <div className="flex items-center gap-1">
                    <input value={propDx} onChange={(e) => setPropDx(e.target.value)} className="w-12 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="dX" />
                    <input value={propDy} onChange={(e) => setPropDy(e.target.value)} className="w-12 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="dY" />
                    <button type="button" onClick={() => applyMoveAll(parseFloat(propDx) || 0, parseFloat(propDy) || 0)} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">نقل الكل</button>
                  </div>
                  <div className="flex items-center gap-1">
                    <input value={propRot} onChange={(e) => setPropRot(e.target.value)} className="w-14 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="°" />
                    <button type="button" onClick={() => applyRotAll(parseFloat(propRot) || 45)} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">تدوير (°)</button>
                  </div>
                  <div className="flex items-center gap-1">
                    <input value={propScale} onChange={(e) => setPropScale(e.target.value)} className="w-14 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="×" />
                    <button type="button" onClick={() => applyScaleAll(parseFloat(propScale) || 1)} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">تكبير (×)</button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => setTool('move')} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">تحريك بالماوس</button>
                  <button type="button" onClick={() => setTool('copy')} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">نسخ بالماوس</button>
                  <button type="button" onClick={() => { const selSet = new Set(selectedIds); commitEntities([...entities, ...entities.filter((x) => selSet.has(x.id)).map((t) => ({ ...mirrorEntityH(t), id: nextCadId('mr') }))]); pushLog('MIRROR created.'); }} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">عكس Mirror</button>
                  <button type="button" onClick={() => executeCommand('REVERSE')} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">عكس الاتجاه</button>
                  <button type="button" onClick={() => { const selSet = new Set(selectedIds); commitEntities([...entities.filter((e) => !selSet.has(e.id)), ...entities.filter((e) => selSet.has(e.id))]); pushLog('DRAWORDER: Front.'); }} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">للأمام Front</button>
                  <button type="button" onClick={() => { const selSet = new Set(selectedIds); commitEntities([...entities.filter((e) => selSet.has(e.id)), ...entities.filter((e) => !selSet.has(e.id))]); pushLog('DRAWORDER: Back.'); }} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">للخلف Back</button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const selSet = new Set(selectedIds);
                    commitEntities(entities.filter((x) => !selSet.has(x.id)));
                    setSelectedIds([]);
                  }}
                  className="w-full h-8 rounded border border-red-500/40 text-red-300 hover:bg-red-900/30 cursor-pointer"
                >
                  حذف المحدد ({selectedIds.length})
                </button>
              </div>
              );
            })() : selectedEntity ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9aa4b4]">النوع</span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#0284c7]/20 border border-[#38bdf8]/40 font-mono text-[10px] text-[#bae6fd]">{selectedEntity.type}</span>
                    <button
                      type="button"
                      onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id ? { ...x, isPaperSpace: !x.isPaperSpace } : x)))}
                      className="px-1.5 py-0.5 rounded bg-[#212734] border border-white/15 font-mono text-[9px] text-[#e2b859] cursor-pointer"
                      title="التبديل بين مساحة الرسم Model وصفحة الطباعة Paper"
                    >
                      {selectedEntity.isPaperSpace ? 'Paper' : 'Model'}
                    </button>
                  </div>
                </div>
                <label className="block">
                  <span className="text-[#9aa4b4] block mb-1">الطبقة (Layer)</span>
                  <select
                    value={selectedEntity.layer}
                    onChange={(e) => commitEntities(entities.map((x) => (x.id === selectedEntity.id ? { ...x, layer: e.target.value } : x)))}
                    className="w-full h-8 px-2 rounded bg-[#10141c] border border-white/15 font-mono text-white"
                  >
                    {layers.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <div className="p-2 rounded-lg bg-[#10141c] border border-[#e2b859]/35 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#fae8b2]">اللون (Color)</span>
                    <button
                      type="button"
                      onClick={() => applyPropsToIds([selectedEntity.id], { clearColor: true, clearLinetype: true, clearLineweight: true })}
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${!selectedEntity.color && !selectedEntity.linetype && selectedEntity.lineweight === undefined ? 'border-[#e2b859] bg-[#e2b859]/20 text-[#fae8b2]' : 'border-white/15 bg-[#212734] text-[#38bdf8]'}`}
                    >
                      ByLayer
                    </button>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {CAD_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => applyPropsToIds([selectedEntity.id], { color: sw.hex })}
                        title={sw.label}
                        className={`w-5 h-5 rounded border hover:scale-110 transition-transform cursor-pointer ${selectedEntity.color?.toLowerCase() === sw.hex ? 'border-white ring-1 ring-[#e2b859]' : 'border-white/25'}`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#dce2ec] cursor-pointer">
                      <span>مخصص:</span>
                      <input
                        type="color"
                        value={selectedEntity.color || layerColors[selectedEntity.layer] || '#ffffff'}
                        onChange={(e) => applyPropsToIds([selectedEntity.id], { color: e.target.value })}
                        className="w-7 h-6 p-0 rounded border border-white/25 bg-transparent cursor-pointer"
                      />
                    </label>
                    <span className="font-mono text-[10px] text-[#9aa4b4]" dir="ltr">{selectedEntity.color ? selectedEntity.color.toUpperCase() : 'ByLayer'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10" dir="ltr">
                    <label className="block">
                      <span className="text-[10px] text-[#9aa4b4]">Linetype</span>
                      <select
                        value={selectedEntity.linetype || 'ByLayer'}
                        onChange={(e) => applyPropsToIds([selectedEntity.id], e.target.value === 'ByLayer' ? { clearLinetype: true } : { linetype: e.target.value })}
                        className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white"
                      >
                        {CAD_LINETYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-[#9aa4b4]">Lineweight</span>
                      <select
                        value={selectedEntity.lineweight ?? -1}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          applyPropsToIds([selectedEntity.id], v < 0 ? { clearLineweight: true } : { lineweight: v });
                        }}
                        className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white"
                      >
                        {CAD_LINEWEIGHTS.map((lw) => <option key={lw.val} value={lw.val}>{lw.label}</option>)}
                      </select>
                    </label>
                  </div>
                  {selectedEntity.type === 'POLYLINE' && selectedEntity.closed && (
                    <div className="pt-1 border-t border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[#9aa4b4]">تلوين داخلي (Fill)</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selectedEntity.fillColor || selectedEntity.color || layerColors[selectedEntity.layer] || '#e2b859'}
                            onChange={(e) => applyPropsToIds([selectedEntity.id], { fillColor: e.target.value, fillOpacity: selectedEntity.fillOpacity ?? 0.55 })}
                            className="w-7 h-6 p-0 rounded border border-white/25 bg-transparent cursor-pointer"
                          />
                          {selectedEntity.fillColor && (
                            <button type="button" onClick={() => applyPropsToIds([selectedEntity.id], { clearFill: true })} className="px-1.5 py-0.5 rounded bg-red-900/40 text-red-200 text-[10px] cursor-pointer">إلغاء</button>
                          )}
                        </div>
                      </div>
                      {selectedEntity.fillColor && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-[#9aa4b4]">
                            <span>الشفافية: {Math.round((selectedEntity.fillOpacity ?? 0.55) * 100)}%</span>
                            <button
                              type="button"
                              onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POLYLINE' ? { ...x, stroke: x.stroke === false } : x)))}
                              className="px-1.5 py-0.5 rounded bg-[#212734] border border-white/15 text-[10px] text-[#fae8b2] cursor-pointer"
                            >
                              {selectedEntity.stroke === false ? 'إظهار الإطار' : 'إخفاء الإطار'}
                            </button>
                          </div>
                          <input
                            type="range"
                            min="0.05"
                            max="1"
                            step="0.05"
                            value={selectedEntity.fillOpacity ?? 0.55}
                            onChange={(e) => applyPropsToIds([selectedEntity.id], { fillColor: selectedEntity.fillColor!, fillOpacity: parseFloat(e.target.value) })}
                            className="w-full accent-[#e2b859]"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {selectedEntity.type === 'LINE' && (() => {
                  const len = Math.hypot(selectedEntity.x2 - selectedEntity.x1, selectedEntity.y2 - selectedEntity.y1);
                  const ang = ((Math.atan2(selectedEntity.y2 - selectedEntity.y1, selectedEntity.x2 - selectedEntity.x1) * 180) / Math.PI + 360) % 360;
                  const updateLine = (patch: Partial<{ x1: number; y1: number; x2: number; y2: number }>) => {
                    commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'LINE' ? { ...x, ...patch } : x)));
                  };
                  return (
                    <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-2" dir="ltr">
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">Length (m)</span>
                          <input
                            type="number"
                            step="0.1"
                            value={Number(len.toFixed(3))}
                            onChange={(e) => {
                              const nextLen = parseFloat(e.target.value);
                              if (!Number.isFinite(nextLen) || nextLen <= 0.001) return;
                              const rad = (ang * Math.PI) / 180;
                              updateLine({ x2: selectedEntity.x1 + nextLen * Math.cos(rad), y2: selectedEntity.y1 + nextLen * Math.sin(rad) });
                            }}
                            className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[11px] text-[#bae6fd]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">Angle (°)</span>
                          <input
                            type="number"
                            step="1"
                            value={Number(ang.toFixed(1))}
                            onChange={(e) => {
                              const nextAng = parseFloat(e.target.value);
                              if (!Number.isFinite(nextAng)) return;
                              const rad = (nextAng * Math.PI) / 180;
                              updateLine({ x2: selectedEntity.x1 + len * Math.cos(rad), y2: selectedEntity.y1 + len * Math.sin(rad) });
                            }}
                            className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[11px] text-[#fae8b2]"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">X1</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.x1.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateLine({ x1: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">Y1</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.y1.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateLine({ y1: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">X2</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.x2.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateLine({ x2: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-[#9aa4b4]">Y2</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.y2.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateLine({ y2: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#9aa4b4]">
                        <span>ΔX: {(selectedEntity.x2 - selectedEntity.x1).toFixed(2)}</span>
                        <span>ΔY: {(selectedEntity.y2 - selectedEntity.y1).toFixed(2)}</span>
                        <button type="button" onClick={() => updateLine({ x1: selectedEntity.x2, y1: selectedEntity.y2, x2: selectedEntity.x1, y2: selectedEntity.y1 })} className="px-1.5 py-0.5 rounded bg-[#212734] text-[#fae8b2] cursor-pointer">Reverse</button>
                      </div>
                    </div>
                  );
                })()}
                {selectedEntity.type === 'CIRCLE' && (
                  <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-1.5 text-[11px]" dir="ltr">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label><span className="text-[10px] text-[#9aa4b4]">Center X</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.cx.toFixed(3))} onChange={(e) => { const cx = parseFloat(e.target.value); if (Number.isFinite(cx)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'CIRCLE' ? { ...x, cx } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Center Y</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.cy.toFixed(3))} onChange={(e) => { const cy = parseFloat(e.target.value); if (Number.isFinite(cy)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'CIRCLE' ? { ...x, cy } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Radius (m)</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.r.toFixed(3))} onChange={(e) => { const r = parseFloat(e.target.value); if (Number.isFinite(r) && r > 0.001) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'CIRCLE' ? { ...x, r } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[#bae6fd]" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Diameter (m)</span>
                        <input type="number" step="0.1" value={Number((selectedEntity.r * 2).toFixed(3))} onChange={(e) => { const d = parseFloat(e.target.value); if (Number.isFinite(d) && d > 0.002) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'CIRCLE' ? { ...x, r: d / 2 } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[#fae8b2]" />
                      </label>
                    </div>
                    <div className="flex justify-between font-mono text-[#9aa4b4] text-[10px]">
                      <span>Area: {computeEntityArea(selectedEntity).toFixed(2)}m²</span>
                      <span>C: {(selectedEntity.r * 2 * Math.PI).toFixed(2)}m</span>
                    </div>
                  </div>
                )}
                {selectedEntity.type === 'ARC' && (() => {
                  const sweep = ((selectedEntity.endAngle - selectedEntity.startAngle) % 360 + 360) % 360 || 360;
                  const arcLen = selectedEntity.r * (sweep * Math.PI) / 180;
                  const updateArc = (patch: Partial<{ cx: number; cy: number; r: number; startAngle: number; endAngle: number }>) => {
                    commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'ARC' ? { ...x, ...patch } : x)));
                  };
                  return (
                    <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-1.5 text-[11px]" dir="ltr">
                      <div className="grid grid-cols-2 gap-1.5">
                        <label><span className="text-[10px] text-[#9aa4b4]">Center X</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.cx.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateArc({ cx: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                        <label><span className="text-[10px] text-[#9aa4b4]">Center Y</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.cy.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateArc({ cy: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-white" />
                        </label>
                        <label><span className="text-[10px] text-[#9aa4b4]">Radius (m)</span>
                          <input type="number" step="0.1" value={Number(selectedEntity.r.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v > 0.001) updateArc({ r: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[#bae6fd]" />
                        </label>
                        <div><span className="text-[10px] text-[#9aa4b4] block">Arc Len</span><div className="h-7 flex items-center font-mono text-[#4ade80]">{arcLen.toFixed(2)}m</div></div>
                        <label><span className="text-[10px] text-[#9aa4b4]">Start °</span>
                          <input type="number" step="5" value={Number(selectedEntity.startAngle.toFixed(1))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateArc({ startAngle: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-[#fae8b2]" />
                        </label>
                        <label><span className="text-[10px] text-[#9aa4b4]">End °</span>
                          <input type="number" step="5" value={Number(selectedEntity.endAngle.toFixed(1))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) updateArc({ endAngle: v }); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/10 font-mono text-[11px] text-[#fae8b2]" />
                        </label>
                      </div>
                      <div className="text-[10px] font-mono text-[#9aa4b4]">Total Angle: {sweep.toFixed(1)}°</div>
                    </div>
                  );
                })()}
                {selectedEntity.type === 'POINT' && (
                  <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-1.5 text-[11px]" dir="ltr">
                    <div className="grid grid-cols-3 gap-1">
                      <label><span className="text-[9px] text-[#9aa4b4]">X (E)</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.x.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POINT' ? { ...x, x: v } : x))); }} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                      </label>
                      <label><span className="text-[9px] text-[#9aa4b4]">Y (N)</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.y.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POINT' ? { ...x, y: v } : x))); }} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                      </label>
                      <label><span className="text-[9px] text-[#9aa4b4]">Z (Elev)</span>
                        <input type="number" step="0.1" value={Number((selectedEntity.z ?? 0).toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POINT' ? { ...x, z: v } : x))); }} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-[#4ade80]" />
                      </label>
                    </div>
                  </div>
                )}
                {selectedEntity.type === 'POLYLINE' && (
                  <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-1.5 text-[11px]" dir="ltr">
                    <div className="flex justify-between font-mono"><span className="text-[#9aa4b4]">Vertices</span><span>{selectedEntity.points.length}</span></div>
                    <div className="flex justify-between font-mono"><span className="text-[#9aa4b4]">Perimeter</span><span className="text-[#fae8b2]">{computeEntityLength(selectedEntity).toFixed(2)} m</span></div>
                    {selectedEntity.closed && <div className="flex justify-between font-mono"><span className="text-[#9aa4b4]">Area</span><span className="text-[#4ade80]">{computeEntityArea(selectedEntity).toFixed(2)} m²</span></div>}
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      <button type="button" onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POLYLINE' ? { ...x, closed: !x.closed } : x)))} className="h-7 rounded bg-[#212734] text-white text-[10px] cursor-pointer">{selectedEntity.closed ? 'Open' : 'Close'}</button>
                      <button type="button" onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POLYLINE' ? { ...x, points: [...x.points].reverse() } : x)))} className="h-7 rounded bg-[#212734] text-[#fae8b2] text-[10px] cursor-pointer">Reverse</button>
                      <button type="button" onClick={() => { const segs = explodeEntityToLines(selectedEntity); if (segs) { commitEntities([...entities.filter((x) => x.id !== selectedEntity.id), ...segs]); setSelectedIds(segs.map((s) => s.id)); } }} className="h-7 rounded bg-purple-500/25 border border-purple-400/40 text-purple-200 text-[10px] cursor-pointer">Explode</button>
                    </div>
                    {selectedEntity.points.length <= 16 && (
                      <div className="max-h-28 overflow-y-auto pt-1 border-t border-white/10 space-y-1">
                        {selectedEntity.points.map((pt, vi) => (
                          <div key={vi} className="grid grid-cols-[18px_minmax(0,1fr)_minmax(0,1fr)] gap-1 items-center">
                            <span className="font-mono text-[9px] text-[#9aa4b4]">{vi + 1}</span>
                            <input type="number" step="0.1" value={Number(pt.x.toFixed(2))} onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isFinite(v)) return; commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POLYLINE' ? { ...x, points: x.points.map((p, k) => (k === vi ? { ...p, x: v } : p)) } : x))); }} className="w-full min-w-0 h-6 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                            <input type="number" step="0.1" value={Number(pt.y.toFixed(2))} onChange={(e) => { const v = parseFloat(e.target.value); if (!Number.isFinite(v)) return; commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'POLYLINE' ? { ...x, points: x.points.map((p, k) => (k === vi ? { ...p, y: v } : p)) } : x))); }} className="w-full min-w-0 h-6 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {selectedEntity.type === 'TEXT' && (
                  <div className="p-2 rounded-lg bg-[#10141c] border border-[#38bdf8]/30 space-y-1.5">
                    <textarea
                      rows={2}
                      value={selectedEntity.text}
                      onChange={(e) => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, text: e.target.value } : x)))}
                      className="w-full p-1.5 rounded bg-[#181d27] border border-white/15 text-xs text-white resize-y"
                    />
                    <div className="grid grid-cols-2 gap-1.5" dir="ltr">
                      <label><span className="text-[10px] text-[#9aa4b4]">Height</span>
                        <input type="number" step="0.05" value={Number(selectedEntity.h.toFixed(3))} onChange={(e) => { const h = parseFloat(e.target.value); if (Number.isFinite(h) && h > 0.01) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, h } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[11px] text-[#fae8b2]" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Rotation °</span>
                        <input type="number" step="5" value={Number((selectedEntity.rotation ?? 0).toFixed(1))} onChange={(e) => { const rotation = parseFloat(e.target.value); if (Number.isFinite(rotation)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, rotation } : x))); }} className="w-full h-7 px-1.5 rounded bg-[#181d27] border border-white/15 font-mono text-[11px] text-[#bae6fd]" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">H-Align</span>
                        <select value={selectedEntity.hAlign || 'left'} onChange={(e) => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, hAlign: e.target.value as 'left' | 'center' | 'right' } : x)))} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white">
                          <option value="left">left</option>
                          <option value="center">center</option>
                          <option value="right">right</option>
                        </select>
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">V-Align</span>
                        <select value={selectedEntity.vAlign || 'baseline'} onChange={(e) => commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, vAlign: e.target.value as 'top' | 'middle' | 'bottom' | 'baseline' } : x)))} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white">
                          <option value="baseline">baseline</option>
                          <option value="top">top</option>
                          <option value="middle">middle</option>
                          <option value="bottom">bottom</option>
                        </select>
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">X</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.x.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, x: v } : x))); }} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                      </label>
                      <label><span className="text-[10px] text-[#9aa4b4]">Y</span>
                        <input type="number" step="0.1" value={Number(selectedEntity.y.toFixed(3))} onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) commitEntities(entities.map((x) => (x.id === selectedEntity.id && x.type === 'TEXT' ? { ...x, y: v } : x))); }} className="w-full h-7 px-1 rounded bg-[#181d27] border border-white/10 font-mono text-[10px] text-white" />
                      </label>
                    </div>
                  </div>
                )}
                <div className="p-2 rounded-lg bg-[#10141c] border border-white/10 space-y-1.5" dir="ltr">
                  <div className="text-[10px] font-bold text-[#9aa4b4] text-right" dir="rtl">نقل / تدوير / تكبير دقيق</div>
                  <div className="flex items-center gap-1">
                    <input value={propDx} onChange={(e) => setPropDx(e.target.value)} className="w-12 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="dX" />
                    <input value={propDy} onChange={(e) => setPropDy(e.target.value)} className="w-12 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="dY" />
                    <button type="button" onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id ? translateEntity(x, parseFloat(propDx) || 0, parseFloat(propDy) || 0) : x)))} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">نقل</button>
                  </div>
                  <div className="flex items-center gap-1">
                    <input value={propRot} onChange={(e) => setPropRot(e.target.value)} className="w-14 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="°" />
                    <button type="button" onClick={() => commitEntities(entities.map((x) => (x.id === selectedEntity.id ? rotateEntity(x, parseFloat(propRot) || 45) : x)))} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">تدوير (°)</button>
                  </div>
                  <div className="flex items-center gap-1">
                    <input value={propScale} onChange={(e) => setPropScale(e.target.value)} className="w-14 h-7 px-1 rounded bg-[#181d27] border border-white/15 font-mono text-[10px] text-white" placeholder="×" />
                    <button type="button" onClick={() => { const f = parseFloat(propScale); if (Number.isFinite(f) && f > 0) commitEntities(entities.map((x) => (x.id === selectedEntity.id ? scaleEntity(x, f) : x))); }} className="flex-1 h-7 rounded bg-[#212734] hover:bg-[#2d3546] text-[10px] font-display cursor-pointer">تكبير (×)</button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button type="button" onClick={() => commitEntities([...entities, { ...mirrorEntityH(selectedEntity), id: nextCadId('mr') }])} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">عكس Mirror</button>
                  <button type="button" onClick={() => commitEntities([...entities, translateEntity({ ...selectedEntity, id: nextCadId('cp') }, 1, 1)])} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">نسخ</button>
                  <button type="button" onClick={() => { commitEntities([...entities.filter((e) => e.id !== selectedEntity.id), selectedEntity]); pushLog('DRAWORDER: Front.'); }} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">للأمام Front</button>
                  <button type="button" onClick={() => { commitEntities([selectedEntity, ...entities.filter((e) => e.id !== selectedEntity.id)]); pushLog('DRAWORDER: Back.'); }} className="h-8 rounded bg-[#212734] hover:bg-[#2d3546] cursor-pointer">للخلف Back</button>
                </div>
                <button type="button" onClick={() => { commitEntities(entities.filter((x) => x.id !== selectedEntity.id)); setSelectedIds([]); }} className="w-full h-8 rounded border border-red-500/40 text-red-300 hover:bg-red-900/30 cursor-pointer">
                  حذف العنصر
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#9aa4b4] leading-relaxed">اختر أداة «تحديد» أو «نافذة تحديد» (أزرق: كامل بالداخل، أخضر: تقاطع) لعرض وتعديل كل خصائص أي عنصر أو مجموعة عناصر.</p>
            )}

            {cadFiles.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-1.5">
                <p className="text-[11px] font-bold text-[#e2b859]">آخر المخططات المحفوظة</p>
                {cadFiles.slice(0, 5).map((f) => (
                  <button key={f.id} type="button" onClick={() => { if (f.content) loadDxfContent(f.content, f.name); }} className="w-full text-right text-[11px] truncate py-1 hover:text-[#fae8b2] cursor-pointer">
                    {f.name}
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* 4. Classic AutoCAD Docked Command Line (with expandable history!) */}
      <div className="bg-[#0b0e14] border-t border-white/10 px-3 py-1.5 shrink-0" dir="ltr">
        {showCmdHistory && (
          <div className="max-h-24 overflow-y-auto mb-1.5 p-2 rounded bg-[#10141c] border border-white/10 font-mono text-[10px] text-[#9aa4b4] space-y-0.5">
            {cmdLog.slice(-12).map((line, idx) => <div key={idx}>{line}</div>)}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="text-[11px] font-mono text-[#9aa4b4] truncate">{cmdLog[cmdLog.length - 1]}</div>
          <button
            type="button"
            onClick={() => setShowCmdHistory((v) => !v)}
            className="text-[10px] font-mono text-[#e2b859] shrink-0 cursor-pointer hover:underline"
          >
            {showCmdHistory ? 'Hide Log' : 'Log'}
          </button>
        </div>
        <form
          onSubmit={(e) => { e.preventDefault(); executeCommand(cmdInput); }}
          className="flex items-center gap-2 bg-[#141923] border border-white/15 focus-within:border-[#e2b859] rounded-md px-2.5 h-9"
        >
          <Terminal className="w-3.5 h-3.5 text-[#e2b859] shrink-0" />
          <span className="font-mono text-xs text-[#e2b859] shrink-0">Command:</span>
          <input
            ref={cmdRef}
            value={cmdInput}
            onChange={(e) => { setCmdInput(e.target.value); setShowCmdSuggest(Boolean(e.target.value.trim())); }}
            onFocus={() => setShowCmdSuggest(Boolean(cmdInput.trim()))}
            placeholder="L, C, REC, TR, EX, F, H, X, @5,0, @8<45, Z, SAVE, HELP"
            className="flex-1 bg-transparent font-mono text-xs text-white placeholder:text-[#667085] focus:outline-none"
          />
          <button type="submit" className="px-2.5 py-1 rounded bg-[#e2b859]/20 hover:bg-[#e2b859]/35 text-[#fae8b2] text-[11px] font-mono cursor-pointer">
            Enter
          </button>
        </form>
      </div>

      {/* 5. Classic AutoCAD Bottom Status Bar + Model / Layout1 Tabs */}
      <footer className="h-7 px-2 bg-[#090c11] border-t border-white/10 flex items-center justify-between gap-2 text-[10px] font-mono shrink-0 overflow-x-auto" dir="ltr">
        <div className="flex items-center gap-2 text-[#dce2ec] whitespace-nowrap">
          <div className="flex items-center border-r border-white/15 pr-2 gap-0.5">
            <button
              type="button"
              onClick={() => setWorkspaceMode('model')}
              className={`px-2 py-0.5 rounded-t cursor-pointer ${workspaceMode === 'model' ? 'bg-[#1c2330] text-[#fae8b2] font-bold' : 'text-[#667085] hover:text-white'}`}
            >
              Model
            </button>
            <button
              type="button"
              onClick={() => { setWorkspaceMode('layout'); fitView(); }}
              className={`px-2 py-0.5 rounded-t cursor-pointer ${workspaceMode === 'layout' ? 'bg-white text-[#111827] font-bold' : 'text-[#667085] hover:text-white'}`}
            >
              Layout1
            </button>
          </div>
          <span ref={coordsSpanRef} className="text-[#fae8b2]">0.00, 0.00, 0.00</span>
          <span ref={scaleSpanRef} className="text-[#38bdf8] hidden sm:inline">1:111</span>
          <span className="text-[#9aa4b4] hidden md:inline">ENT:{entities.length.toLocaleString()}</span>
          {paperEntityCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const next = spaceFilter === 'model' ? 'all' : 'model';
                setSpaceFilter(next);
                window.setTimeout(() => fitView(entities, underlay, next === 'all'), 20);
              }}
              className="px-1.5 py-0.5 rounded bg-[#e2b859]/20 border border-[#e2b859]/45 text-[#fae8b2] cursor-pointer"
              title="إظهار أو إخفاء عناصر Layout الورقة"
            >
              {spaceFilter === 'model' ? `Model (+${paperEntityCount})` : 'Model+Paper'}
            </button>
          )}
          {measureText && <span className="text-[#4ade80]">{measureText}</span>}
        </div>
        <div className="flex items-center gap-1 whitespace-nowrap">
          <button type="button" onClick={() => setShowGrid((v) => !v)} className={`px-1.5 py-0.5 rounded cursor-pointer ${showGrid ? 'bg-[#0284c7]/40 text-[#7dd3fc]' : 'text-[#667085]'}`}>GRID</button>
          <button type="button" onClick={() => setSnapEnabled((v) => !v)} className={`px-1.5 py-0.5 rounded cursor-pointer ${snapEnabled ? 'bg-[#0284c7]/40 text-[#7dd3fc]' : 'text-[#667085]'}`}>SNAP</button>
          <button type="button" onClick={() => setSnapStep((s) => (s === 0.1 ? 0.5 : s === 0.5 ? 1 : 0.1))} className="px-1 py-0.5 text-[#9aa4b4] cursor-pointer">{snapStep}m</button>
          <button type="button" onClick={() => setOrthoEnabled((v) => !v)} className={`px-1.5 py-0.5 rounded cursor-pointer ${orthoEnabled ? 'bg-[#0284c7]/40 text-[#7dd3fc]' : 'text-[#667085]'}`}>ORTHO</button>
          <button type="button" onClick={() => setPolarEnabled((v) => !v)} className={`px-1.5 py-0.5 rounded cursor-pointer ${polarEnabled ? 'bg-[#16a34a]/35 text-[#86efac]' : 'text-[#667085]'}`}>POLAR</button>
          <button type="button" onClick={() => setOsnapEnabled((v) => !v)} className={`px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer ${osnapEnabled ? 'bg-[#16a34a]/35 text-[#86efac]' : 'text-[#667085]'}`}>
            <Crosshair className="w-3 h-3" />OSNAP
          </button>
          <button type="button" onClick={() => setShowLineweight((v) => !v)} className={`px-1.5 py-0.5 rounded cursor-pointer ${showLineweight ? 'bg-[#e2b859]/25 text-[#fae8b2]' : 'text-[#667085]'}`}>LW</button>
          <button type="button" onClick={() => setRibbonTab('layers')} className="px-1.5 py-0.5 text-[#e2b859] flex items-center gap-0.5 cursor-pointer">
            <Layers className="w-3 h-3" />{layers.length}
          </button>
          <button type="button" onClick={() => setShowGrid((v) => !v)} className="hidden md:inline-flex px-1 text-[#9aa4b4]" aria-label="Grid"><Grid3x3 className="w-3 h-3" /></button>
        </div>
      </footer>

      {/* 6. Universal Export / Save in All Formats Modal */}
      {showExportModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowExportModal(false)}
          dir="rtl"
        >
          <div
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#11151d] border border-[#e2b859]/45 shadow-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#fae8b2]">حفظ ومشاركة اللوحة بجميع الصيغ</h2>
                <p className="text-[11px] text-[#9aa4b4] font-mono mt-0.5 truncate max-w-[260px]" dir="ltr">{fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="w-9 h-9 rounded-lg bg-[#1d2330] hover:bg-[#2a3345] flex items-center justify-center text-white cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#171c26] border border-white/10 p-2.5 text-xs">
              <span className="text-[#e8d9b5] font-display font-semibold">خلفية الصور و PDF / SVG:</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setExportDarkBg(false)}
                  className={`px-3 py-1 rounded-lg font-display font-bold cursor-pointer ${!exportDarkBg ? 'bg-white text-[#111827]' : 'bg-[#0e1117] text-[#9aa4b4]'}`}
                >
                  أبيض للطباعة
                </button>
                <button
                  type="button"
                  onClick={() => setExportDarkBg(true)}
                  className={`px-3 py-1 rounded-lg font-display font-bold cursor-pointer ${exportDarkBg ? 'bg-[#e2b859] text-[#140f05]' : 'bg-[#0e1117] text-[#9aa4b4]'}`}
                >
                  داكن CAD
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {([
                ['dxf', 'DXF', 'ملف أوتوكاد', '#facc15', FileCode2],
                ['pdf', 'PDF', 'لوحة للطباعة', '#f87171', FileText],
                ['svg', 'SVG', 'رسم فيكتور', '#38bdf8', FileCode2],
                ['png', 'PNG', 'صورة عالية الدقة', '#4ade80', ImageIcon],
                ['jpg', 'JPG', 'صورة خفيفة', '#fb923c', ImageIcon],
                ['webp', 'WEBP', 'صورة مضغوطة', '#a78bfa', ImageIcon],
                ['json', 'JSON', 'مشروع للتعديل', '#e879f9', FileJson],
                ['csv', 'CSV', 'جدول إحداثيات', '#34d399', FileSpreadsheet],
                ['txt', 'TXT', 'ملف نقاط نصي', '#cbd5e1', FileText],
              ] as Array<[ExportFormat, string, string, string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>]>).map(
                ([fmt, extLabel, desc, color, IconComp]) => (
                  <div key={fmt} className="rounded-xl bg-[#171c26] border border-white/10 p-2.5 flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <IconComp className="w-4 h-4 shrink-0" style={{ color }} />
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-xs text-white leading-tight">{extLabel}</div>
                        <div className="text-[10px] text-[#9aa4b4] truncate">{desc}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!!exportBusy}
                        onClick={() => void handleExportFormat(fmt, false)}
                        className="flex-1 h-8 rounded-lg bg-[#c99738] hover:bg-[#e2b859] text-[#140f05] text-[11px] font-display font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3" />
                        <span>{exportBusy === fmt ? '...' : 'حفظ'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!!exportBusy}
                        onClick={() => void handleExportFormat(fmt, true)}
                        className="w-8 h-8 rounded-lg bg-[#232a3a] hover:bg-[#313b52] text-[#fae8b2] flex items-center justify-center cursor-pointer disabled:opacity-50"
                        title={`مشاركة ${extLabel} على الهاتف`}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => { saveToAppMemory(); setShowExportModal(false); }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1f2430] hover:bg-[#2b3242] border border-[#e2b859]/35 text-[#fae8b2] text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ داخل ملفاتي بالتطبيق</span>
              </button>
              <button
                type="button"
                onClick={() => { setOpenAsOverlay(false); setShowExportModal(false); fileInputRef.current?.click(); }}
                className="min-h-[44px] px-4 rounded-xl bg-[#1f2430] hover:bg-[#2b3242] text-white text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#e2b859]" />
                <span>فتح لوحة أخرى</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Classic AutoCAD PTYPE / DDPTYPE Point Style Dialog */}
      {showPtypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowPtypeModal(false)}
          dir="rtl"
        >
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#11151d] border border-[#e2b859]/50 shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#fae8b2]">نمط وحجم النقاط (PTYPE)</h2>
                <p className="text-[11px] font-mono text-[#9aa4b4]" dir="ltr">
                  PDMODE={pointStyle.pdmode} · PDSIZE={pointStyle.pdsize}{pointStyle.relative ? '%' : 'm'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPtypeModal(false)}
                className="w-9 h-9 rounded-lg bg-[#1d2330] hover:bg-[#2a3345] flex items-center justify-center text-white cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-7 gap-2" dir="ltr">
              {PTYPE_OPTIONS.map((opt) => {
                const active = pointStyle.pdmode === opt.pdmode;
                const stroke = active ? '#fae8b2' : '#d8dee9';
                const base = opt.pdmode & 0x0f;
                const hasCircle = (opt.pdmode & 32) !== 0;
                const hasSquare = (opt.pdmode & 64) !== 0;
                const r = 11;
                const arm = r * (hasCircle || hasSquare ? 1.35 : 1);
                const d = arm * 0.72;
                return (
                  <button
                    key={opt.pdmode}
                    type="button"
                    onClick={() => setPointStyle((prev) => ({ ...prev, pdmode: opt.pdmode }))}
                    title={opt.label}
                    className={`flex flex-col items-center justify-center p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#d4a64a]/25 border-[#e2b859] text-[#fae8b2]'
                        : 'bg-[#171c26] border-white/10 text-[#cbd5e1] hover:border-[#e2b859]/45'
                    }`}
                  >
                    <svg width="44" height="44" viewBox="0 0 44 44">
                      {hasCircle && <circle cx={22} cy={22} r={r} fill="none" stroke={stroke} strokeWidth={1.5} />}
                      {hasSquare && <rect x={22 - r} y={22 - r} width={r * 2} height={r * 2} fill="none" stroke={stroke} strokeWidth={1.5} />}
                      {base === 2 && (
                        <>
                          <line x1={22 - arm} y1={22} x2={22 + arm} y2={22} stroke={stroke} strokeWidth={1.5} />
                          <line x1={22} y1={22 - arm} x2={22} y2={22 + arm} stroke={stroke} strokeWidth={1.5} />
                        </>
                      )}
                      {base === 3 && (
                        <>
                          <line x1={22 - d} y1={22 - d} x2={22 + d} y2={22 + d} stroke={stroke} strokeWidth={1.5} />
                          <line x1={22 + d} y1={22 - d} x2={22 - d} y2={22 + d} stroke={stroke} strokeWidth={1.5} />
                        </>
                      )}
                      {base === 4 && <line x1={22} y1={22} x2={22} y2={22 - arm} stroke={stroke} strokeWidth={1.5} />}
                      {base === 0 && <circle cx={22} cy={22} r={2.8} fill={stroke} />}
                    </svg>
                    <span className="text-[9px] font-mono mt-0.5">{opt.pdmode}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 rounded-xl bg-[#171c26] border border-white/10 p-3">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-display font-bold text-[#e8d9b5]">
                  حجم النقطة (Point Size):
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  max="50"
                  dir="ltr"
                  value={pointStyle.pdsize}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) setPointStyle((prev) => ({ ...prev, pdsize: Math.min(50, v) }));
                  }}
                  className="w-20 h-8 px-2 rounded-lg bg-[#0e1117] border border-white/15 font-mono text-xs text-[#fae8b2] text-center"
                />
              </div>
              <input
                type="range"
                min="0.5"
                max="15"
                step="0.5"
                value={Math.min(15, pointStyle.pdsize)}
                onChange={(e) => setPointStyle((prev) => ({ ...prev, pdsize: parseFloat(e.target.value) || 3 }))}
                className="w-full accent-[#e2b859] cursor-pointer"
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPointStyle((prev) => ({ ...prev, relative: true }))}
                  className={`h-9 rounded-lg font-display font-bold cursor-pointer border ${
                    pointStyle.relative
                      ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                      : 'bg-[#0e1117] text-[#9aa4b4] border-white/10'
                  }`}
                >
                  نسبة من الشاشة %
                </button>
                <button
                  type="button"
                  onClick={() => setPointStyle((prev) => ({ ...prev, relative: false }))}
                  className={`h-9 rounded-lg font-display font-bold cursor-pointer border ${
                    !pointStyle.relative
                      ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                      : 'bg-[#0e1117] text-[#9aa4b4] border-white/10'
                  }`}
                >
                  وحدات حقيقية (متر)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPointStyle(DEFAULT_POINT_STYLE)}
                className="h-10 px-4 rounded-xl bg-[#1f2430] hover:bg-[#2b3242] text-xs font-display font-bold text-[#cbd5e1] cursor-pointer"
              >
                افتراضي
              </button>
              <button
                type="button"
                onClick={() => {
                  scheduleDraw();
                  setShowPtypeModal(false);
                  pushLog(`PTYPE updated: PDMODE=${pointStyle.pdmode}, PDSIZE=${pointStyle.pdsize}${pointStyle.relative ? '%' : 'm'}`);
                  onToast(`تم تطبيق شكل النقاط (PDMODE=${pointStyle.pdmode} · PDSIZE=${pointStyle.pdsize})`, 'success');
                }}
                className="flex-1 h-10 rounded-xl bg-[#c99738] hover:bg-[#e2b859] text-[#140f05] text-xs font-display font-bold cursor-pointer"
              >
                تطبيق وموافق (OK)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
