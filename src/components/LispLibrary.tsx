import React, { useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Download,
  Code2,
  Check,
  Terminal,
  Package,
  ChevronDown,
  ChevronUp,
  Compass,
  Building2,
  ExternalLink,
} from 'lucide-react';
import { downloadTextFile } from '../utils/storage';
import { EXTRA_LISPS } from '../data/extraLisps';
import { SABER_SURVEY_LISPS, YQARCH_CHEATSHEET, YQARCH_LISPS } from '../data/proSuitesLisps';
import { ScreenHeader } from './UiPrimitives';

type LispCat = 'all' | 'saber' | 'yqarch' | 'coords' | 'area' | 'survey' | 'draft' | 'text';

interface LispItem {
  id: string;
  name: string;
  command: string;
  fileName: string;
  cat: Exclude<LispCat, 'all'>;
  desc: string;
  usage: string;
  code: string;
}

const LISP_LIBRARY: LispItem[] = [
  {
    id: 'xy-coord',
    name: 'كتابة الإحداثيات (E, N) على الرسم',
    command: 'XY',
    fileName: 'XY_Coordinates.lsp',
    cat: 'coords',
    desc: 'يضع سهماً (Leader) ويكتب إحداثيات East و North لأي نقطة تنقر عليها بدقة 3 أرقام عشرية.',
    usage: 'اكتب XY ثم انقر مكان النقطة ثم مكان كتابة النص.',
    code: `;; XY_Coordinates.lsp — Alaa AI Arabic Genius
(defun c:XY ( / p txtPt e n str)
  (setq p (getpoint "\\nPick point for coordinates: "))
  (if p
    (progn
      (setq txtPt (getpoint p "\\nPick text placement point: "))
      (setq e (rtos (car p) 2 3)
            n (rtos (cadr p) 2 3)
            str (strcat "E=" e "\\PN=" n))
      (if txtPt
        (command "_.LEADER" p txtPt "" str "")
        (command "_.MTEXT" p "_H" 0.4 "_J" "_TL" "_W" 4 str "")
      )
    )
  )
  (princ)
)
(princ "\\nLoaded XY command. Type XY to label coordinates.")(princ)`,
  },
  {
    id: 'imp-xyz',
    name: 'استيراد ملف نقاط CSV/TXT (P,E,N,Z,D)',
    command: 'IMPXYZ',
    fileName: 'Import_XYZ.lsp',
    cat: 'survey',
    desc: 'يقرأ ملف إحداثيات مفصول بفاصلة ويرسم النقاط مع أرقامها ومناسيبها داخل طبقات منفصلة.',
    usage: 'اكتب IMPXYZ ثم اختر ملف CSV أو TXT بصيغة: P,E,N,Z,Code.',
    code: `;; Import_XYZ.lsp — Alaa AI Arabic Genius
(defun c:IMPXYZ ( / fn f line parts pt e n z pnum code)
  (setq fn (getfiled "Select XYZ/CSV File" "" "csv;txt" 4))
  (if fn
    (progn
      (setq f (open fn "r"))
      (while (setq line (read-line f))
        (setq parts (read (strcat "(\\"" (vl-string-translate "," "\\" \\"" line) "\\")")))
        (if (>= (length parts) 3)
          (progn
            (setq pnum (nth 0 parts)
                  e (atof (nth 1 parts))
                  n (atof (nth 2 parts))
                  z (if (>= (length parts) 4) (atof (nth 3 parts)) 0.0)
                  code (if (>= (length parts) 5) (nth 4 parts) "")
                  pt (list e n z))
            (command "_.POINT" pt)
            (command "_.TEXT" (list (+ e 0.25) (+ n 0.25) z) 0.35 0 (strcat pnum " " code))
            (command "_.TEXT" (list (+ e 0.25) (- n 0.35) z) 0.30 0 (rtos z 2 3))
          )
        )
      )
      (close f)
      (command "_.ZOOM" "_E")
      (princ "\\nPoints imported successfully!")
    )
  )
  (princ)
)
(princ "\\nLoaded IMPXYZ command.")(princ)`,
  },
  {
    id: 'exp-xyz',
    name: 'تصدير جميع النقاط إلى ملف CSV',
    command: 'EXPXYZ',
    fileName: 'Export_XYZ.lsp',
    cat: 'survey',
    desc: 'يجمع جميع عناصر POINT من اللوحة ويصدرها إلى ملف CSV جاهز للإكسل والتوتال ستيشن.',
    usage: 'اكتب EXPXYZ وحدد مسار حفظ ملف CSV.',
    code: `;; Export_XYZ.lsp — Alaa AI Arabic Genius
(defun c:EXPXYZ ( / ss i ent pt fn f)
  (setq ss (ssget "X" '((0 . "POINT"))))
  (if ss
    (progn
      (setq fn (getfiled "Save Points CSV" "Points.csv" "csv" 1))
      (if fn
        (progn
          (setq f (open fn "w"))
          (write-line "PT,E,N,Z" f)
          (setq i 0)
          (repeat (sslength ss)
            (setq ent (entget (ssname ss i))
                  pt (cdr (assoc 10 ent)))
            (write-line
              (strcat (itoa (1+ i)) ","
                      (rtos (car pt) 2 4) ","
                      (rtos (cadr pt) 2 4) ","
                      (rtos (caddr pt) 2 4))
              f)
            (setq i (1+ i))
          )
          (close f)
          (princ (strcat "\\nExported " (itoa i) " points to " fn))
        )
      )
    )
    (princ "\\nNo POINT objects found.")
  )
  (princ)
)
(princ "\\nLoaded EXPXYZ command.")(princ)`,
  },
  {
    id: 'area-label',
    name: 'كتابة مساحة أي مضلع مغلق تلقائياً',
    command: 'ARLB',
    fileName: 'Area_Label.lsp',
    cat: 'area',
    desc: 'يحسب مساحة أي Polyline مغلق أو Circle ويكتبها بالمتر المربع داخل الشكل مع المجموع الكلي.',
    usage: 'اكتب ARLB ثم اختر الأشكال المغلقة واضغط Enter.',
    code: `;; Area_Label.lsp — Alaa AI Arabic Genius
(vl-load-com)
(defun c:ARLB ( / ss i obj ar tot minPt maxPt cx cy)
  (setq ss (ssget '((0 . "LWPOLYLINE,POLYLINE,CIRCLE"))) tot 0.0 i 0)
  (if ss
    (progn
      (repeat (sslength ss)
        (setq obj (vlax-ename->vla-object (ssname ss i))
              ar (vlax-get-property obj 'Area)
              tot (+ tot ar))
        (vla-getboundingbox obj 'minPt 'maxPt)
        (setq minPt (vlax-safearray->list minPt)
              maxPt (vlax-safearray->list maxPt)
              cx (/ (+ (car minPt) (car maxPt)) 2.0)
              cy (/ (+ (cadr minPt) (cadr maxPt)) 2.0))
        (command "_.TEXT" "_J" "_MC" (list cx cy) 0.5 0 (strcat (rtos ar 2 2) " m2"))
        (setq i (1+ i))
      )
      (princ (strcat "\\nTotal Area = " (rtos tot 2 3) " m2"))
    )
  )
  (princ)
)
(princ "\\nLoaded ARLB command.")(princ)`,
  },
  {
    id: 'total-len',
    name: 'جمع أطوال الخطوط والمواسير والكابلات',
    command: 'TLEN',
    fileName: 'Total_Length.lsp',
    cat: 'area',
    desc: 'يجمع الطول الكلي لجميع العناصر المحددة (Line, Polyline, Arc, Circle, Spline) بدقة فائقة.',
    usage: 'اكتب TLEN ثم حدد الخطوط أو الشبكات واضغط Enter.',
    code: `;; Total_Length.lsp — Alaa AI Arabic Genius
(vl-load-com)
(defun c:TLEN ( / ss i ent obj tot)
  (setq ss (ssget '((0 . "LINE,LWPOLYLINE,POLYLINE,ARC,CIRCLE,SPLINE"))) tot 0.0 i 0)
  (if ss
    (progn
      (repeat (sslength ss)
        (setq ent (ssname ss i)
              obj (vlax-ename->vla-object ent)
              tot (+ tot (vlax-curve-getDistAtParam obj (vlax-curve-getEndParam obj)))
              i (1+ i))
      )
      (alert (strcat "Selected Objects: " (itoa i) "\\nTotal Length = " (rtos tot 2 3) " m"))
    )
  )
  (princ)
)
(princ "\\nLoaded TLEN command.")(princ)`,
  },
  {
    id: 'auto-num',
    name: 'ترقيم تلقائي تسلسلي (PT1, PT2, ...)',
    command: 'AUTONUM',
    fileName: 'Auto_Number.lsp',
    cat: 'coords',
    desc: 'يرقم النقاط أو الخوازيق أو الأعمدة تلقائياً مع بادئة اختيارية (مثل C1 أو P1 أو B1).',
    usage: 'اكتب AUTONUM، أدخل البادئة ورقم البداية، ثم انقر تباعاً.',
    code: `;; Auto_Number.lsp — Alaa AI Arabic Genius
(defun c:AUTONUM ( / pfx num h pt)
  (setq pfx (getstring "\\nPrefix (e.g. P, C, BM): ")
        num (cond ((getint "\\nStart number <1>: ")) (1))
        h (cond ((getreal "\\nText height <0.5>: ")) (0.5)))
  (while (setq pt (getpoint "\\nClick position (Esc to finish): "))
    (command "_.TEXT" "_J" "_MC" pt h 0 (strcat pfx (itoa num)))
    (setq num (1+ num))
  )
  (princ)
)
(princ "\\nLoaded AUTONUM command.")(princ)`,
  },
  {
    id: 'grid-gen',
    name: 'إنشاء شبكة إحداثيات (Coordinate Grid)',
    command: 'CGRID',
    fileName: 'Coord_Grid.lsp',
    cat: 'survey',
    desc: 'يرسم شبكة خطوط إحداثيات منتظمة مع كتابة أرقام E و N على الحواف جاهزة للطباعة.',
    usage: 'اكتب CGRID ثم حدد ركني المنطقة والمسافة بين الخطوط (Spacing).',
    code: `;; Coord_Grid.lsp — Alaa AI Arabic Genius
(defun c:CGRID ( / p1 p2 sp x0 y0 x1 y1 x y)
  (setq p1 (getpoint "\\nLower-left corner: ")
        p2 (getcorner p1 "\\nUpper-right corner: ")
        sp (cond ((getreal "\\nGrid spacing <10>: ")) (10.0)))
  (if (and p1 p2 (> sp 0))
    (progn
      (setq x0 (* (fix (/ (car p1) sp)) sp)
            y0 (* (fix (/ (cadr p1) sp)) sp)
            x1 (car p2) y1 (cadr p2)
            x x0)
      (while (<= x x1)
        (command "_.LINE" (list x y0) (list x y1) "")
        (command "_.TEXT" (list x (- y0 (* sp 0.08))) (* sp 0.04) 90 (rtos x 2 0))
        (setq x (+ x sp))
      )
      (setq y y0)
      (while (<= y y1)
        (command "_.LINE" (list x0 y) (list x1 y) "")
        (command "_.TEXT" (list (- x0 (* sp 0.15)) y) (* sp 0.04) 0 (rtos y 2 0))
        (setq y (+ y sp))
      )
    )
  )
  (princ)
)
(princ "\\nLoaded CGRID command.")(princ)`,
  },
  {
    id: 'poly-table',
    name: 'جدول إحداثيات أركان مضلع (Coordinates Table)',
    command: 'PTBL',
    fileName: 'Poly_Table.lsp',
    cat: 'coords',
    desc: 'يستخرج كل رؤوس الـ Polyline ويكتب جدولاً منسقاً بالأرقام و East و North داخل اللوحة.',
    usage: 'اكتب PTBL ثم اختر المضلع ومكان رسم الجدول.',
    code: `;; Poly_Table.lsp — Alaa AI Arabic Genius
(defun c:PTBL ( / ent data ins i y rh pt)
  (setq ent (car (entsel "\\nSelect Polyline: "))
        ins (getpoint "\\nPick table top-left point: ")
        rh 0.9 i 0)
  (if (and ent ins)
    (progn
      (setq data (entget ent) y (cadr ins))
      (command "_.TEXT" ins 0.45 0 "NO     EASTING        NORTHING")
      (setq y (- y rh))
      (foreach item data
        (if (= (car item) 10)
          (progn
            (setq pt (cdr item) i (1+ i))
            (command "_.TEXT" (list (car ins) y) 0.35 0
              (strcat (itoa i) "      " (rtos (car pt) 2 3) "      " (rtos (cadr pt) 2 3)))
            (setq y (- y rh))
          )
        )
      )
    )
  )
  (princ)
)
(princ "\\nLoaded PTBL command.")(princ)`,
  },
  {
    id: 'level-sym',
    name: 'رسم رمز المنسوب (Elevation Marker ±0.00)',
    command: 'LVL',
    fileName: 'Level_Symbol.lsp',
    cat: 'draft',
    desc: 'يرسم مثلث المنسوب المعماري القياسي مع قيمة الـ Z أو قيمة منسوب تدخلها يدوياً.',
    usage: 'اكتب LVL ثم انقر مكان المنسوب وأدخل القيمة.',
    code: `;; Level_Symbol.lsp — Alaa AI Arabic Genius
(defun c:LVL ( / p val)
  (while (setq p (getpoint "\\nPick level point: "))
    (setq val (getstring "\\nElevation value (e.g. +12.45): "))
    (command "_.PLINE" p (list (- (car p) 0.3) (+ (cadr p) 0.35))
             (list (+ (car p) 0.3) (+ (cadr p) 0.35)) "_C")
    (command "_.LINE" (list (- (car p) 0.3) (+ (cadr p) 0.35))
             (list (+ (car p) 1.6) (+ (cadr p) 0.35)) "")
    (command "_.TEXT" (list (+ (car p) 0.35) (+ (cadr p) 0.45)) 0.35 0 val)
  )
  (princ)
)
(princ "\\nLoaded LVL command.")(princ)`,
  },
  {
    id: 'slope-arrow',
    name: 'حساب وكتابة الميل بين نقطتين (Slope %)',
    command: 'SLP',
    fileName: 'Slope_Percent.lsp',
    cat: 'survey',
    desc: 'يحسب فرق المنسوب والنسبة المئوية للميل (Slope %) بين نقطتين ويكتب النتيجة مع اتجاه السهم.',
    usage: 'اكتب SLP ثم اختر النقطة الأولى والثانية وأدخل منسوب كل منهما.',
    code: `;; Slope_Percent.lsp — Alaa AI Arabic Genius
(defun c:SLP ( / p1 p2 z1 z2 hd sl mid ang)
  (setq p1 (getpoint "\\nPick Start Point: ")
        z1 (getreal "\\nElevation Z1: ")
        p2 (getpoint p1 "\\nPick End Point: ")
        z2 (getreal "\\nElevation Z2: "))
  (if (and p1 p2 z1 z2)
    (progn
      (setq hd (distance (list (car p1) (cadr p1)) (list (car p2) (cadr p2)))
            sl (* (/ (- z2 z1) hd) 100.0)
            mid (list (/ (+ (car p1) (car p2)) 2.0) (/ (+ (cadr p1) (cadr p2)) 2.0))
            ang (* (/ (angle p1 p2) pi) 180.0))
      (command "_.LINE" p1 p2 "")
      (command "_.TEXT" "_J" "_BC" mid 0.35 ang (strcat (rtos sl 2 2) "%  (dZ=" (rtos (- z2 z1) 2 2) "m)"))
    )
  )
  (princ)
)
(princ "\\nLoaded SLP command.")(princ)`,
  },
  {
    id: 'flatten-z',
    name: 'تصفير منسوب جميع العناصر إلى Z=0 (Flatten)',
    command: 'FLATZ',
    fileName: 'Flatten_Zero.lsp',
    cat: 'draft',
    desc: 'يحول جميع العناصر في اللوحة إلى المستوى ثنائي الأبعاد Z=0 لحل مشاكل عدم التقاطع و Trim و Fillet.',
    usage: 'اكتب FLATZ ليتم تصفير جميع الارتفاعات Z فوراً.',
    code: `;; Flatten_Zero.lsp — Alaa AI Arabic Genius
(defun c:FLATZ ()
  (command "_.MOVE" "_ALL" "" '(0 0 0) '(0 0 1e99))
  (command "_.MOVE" "_ALL" "" '(0 0 0) '(0 0 -1e99))
  (princ "\\nAll entities flattened to Z = 0.")
  (princ)
)
(princ "\\nLoaded FLATZ command.")(princ)`,
  },
  {
    id: 'text-case',
    name: 'توحيد ارتفاع ومحاذاة النصوص المختارة',
    command: 'TXTH',
    fileName: 'Text_Height.lsp',
    cat: 'text',
    desc: 'يغيّر ارتفاع جميع النصوص (TEXT & MTEXT) المختارة دفعة واحدة إلى الارتفاع المطلوب.',
    usage: 'اكتب TXTH، أدخل الارتفاع الجديد، ثم حدد النصوص.',
    code: `;; Text_Height.lsp — Alaa AI Arabic Genius
(defun c:TXTH ( / h ss i ent ed)
  (setq h (getreal "\\nNew text height: ")
        ss (ssget '((0 . "TEXT,MTEXT"))) i 0)
  (if (and h ss)
    (progn
      (repeat (sslength ss)
        (setq ent (ssname ss i)
              ed (entget ent)
              ed (subst (cons 40 h) (assoc 40 ed) ed))
        (entmod ed)
        (setq i (1+ i))
      )
      (princ (strcat "\\nUpdated " (itoa i) " text objects."))
    )
  )
  (princ)
)
(princ "\\nLoaded TXTH command.")(princ)`,
  },
  {
    id: 'double-offset',
    name: 'عمل موازي مزدوج للحوائط (Wall Center Offset)',
    command: 'DWALL',
    fileName: 'Double_Wall.lsp',
    cat: 'draft',
    desc: 'ينشئ خطين متوازيين على جانبي محور الحائط (يمين ويسار) بنصف سماكة الحائط دفعة واحدة.',
    usage: 'اكتب DWALL، أدخل سماكة الحائط (مثلاً 0.20)، ثم اختر المحور.',
    code: `;; Double_Wall.lsp — Alaa AI Arabic Genius
(defun c:DWALL ( / w half ent p1 p2 ang nx ny)
  (setq w (cond ((getreal "\\nWall thickness <0.20>: ")) (0.20))
        half (/ w 2.0))
  (while (setq ent (car (entsel "\\nSelect centerline (Esc to stop): ")))
    (setq p1 (cdr (assoc 10 (entget ent)))
          p2 (cdr (assoc 11 (entget ent)))
          ang (+ (angle p1 p2) (/ pi 2.0))
          nx (* half (cos ang))
          ny (* half (sin ang)))
    (command "_.LINE" (list (+ (car p1) nx) (+ (cadr p1) ny))
                      (list (+ (car p2) nx) (+ (cadr p2) ny)) "")
    (command "_.LINE" (list (- (car p1) nx) (- (cadr p1) ny))
                      (list (- (car p2) nx) (- (cadr p2) ny)) "")
  )
  (princ)
)
(princ "\\nLoaded DWALL command.")(princ)`,
  },
  {
    id: 'bbox-rect',
    name: 'رسم مستطيل محيط بأي عناصر مختارة (BBox)',
    command: 'BBOX',
    fileName: 'Bounding_Box.lsp',
    cat: 'draft',
    desc: 'يرسم إطاراً مستطيلاً يحيط بدقة بجميع العناصر المحددة (مفيد لقص الخرائط وتحديد الإطارات).',
    usage: 'اكتب BBOX ثم حدد العناصر واضغط Enter.',
    code: `;; Bounding_Box.lsp — Alaa AI Arabic Genius
(vl-load-com)
(defun c:BBOX ( / ss i obj mn mx x0 y0 x1 y1 p1 p2)
  (setq ss (ssget) i 0)
  (if ss
    (progn
      (repeat (sslength ss)
        (setq obj (vlax-ename->vla-object (ssname ss i)))
        (vla-getboundingbox obj 'mn 'mx)
        (setq p1 (vlax-safearray->list mn) p2 (vlax-safearray->list mx))
        (if (= i 0)
          (setq x0 (car p1) y0 (cadr p1) x1 (car p2) y1 (cadr p2))
          (setq x0 (min x0 (car p1)) y0 (min y0 (cadr p1))
                x1 (max x1 (car p2)) y1 (max y1 (cadr p2)))
        )
        (setq i (1+ i))
      )
      (command "_.RECTANG" (list x0 y0) (list x1 y1))
    )
  )
  (princ)
)
(princ "\\nLoaded BBOX command.")(princ)`,
  },
];

const ALL_LISPS: LispItem[] = [
  ...SABER_SURVEY_LISPS,
  ...YQARCH_LISPS,
  ...LISP_LIBRARY,
  ...EXTRA_LISPS,
];

const LISP_CATS: Array<{ id: LispCat; label: string }> = [
  { id: 'all', label: `الكل (${ALL_LISPS.length})` },
  { id: 'saber', label: `صابر سيرفاي (${SABER_SURVEY_LISPS.length})` },
  { id: 'yqarch', label: `YQArch (${YQARCH_LISPS.length})` },
  { id: 'coords', label: 'الإحداثيات والترقيم' },
  { id: 'survey', label: 'المساحة والاستيراد' },
  { id: 'area', label: 'المساحات والأطوال' },
  { id: 'draft', label: 'الرسم والطبقات' },
  { id: 'text', label: 'النصوص والحسابات' },
];

export function LispLibraryScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [cat, setCat] = useState<LispCat>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>('saber-sapl');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSaberGuide, setShowSaberGuide] = useState(false);
  const [showYqGuide, setShowYqGuide] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_LISPS.filter((l) => {
      if (cat !== 'all' && l.cat !== cat) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.command.toLowerCase().includes(q) ||
        l.desc.toLowerCase().includes(q) ||
        l.fileName.toLowerCase().includes(q)
      );
    });
  }, [cat, query]);

  const copyCode = async (item: LispItem) => {
    try {
      await navigator.clipboard.writeText(item.code);
      setCopiedId(item.id);
      onToast(`تم نسخ كود الليسب ${item.command} للحافظة.`, 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onToast('تعذر النسخ التلقائي — يمكنك تحميل الملف .lsp مباشرة.', 'error');
    }
  };

  const downloadSingle = (item: LispItem) => {
    downloadTextFile(item.fileName, item.code, 'text/plain;charset=utf-8');
    onToast(`تم تحميل ${item.fileName}`, 'success');
  };

  const downloadSuitePack = (suite: 'saber' | 'yqarch') => {
    const items = suite === 'saber' ? SABER_SURVEY_LISPS : YQARCH_LISPS;
    const label = suite === 'saber' ? 'Saber Survey Tools' : 'YQArch Essentials';
    const fileName = suite === 'saber' ? 'Alaa-SaberSurvey-Pack.lsp' : 'Alaa-YQArch-Essentials.lsp';
    const combined =
      ';; =====================================================\n' +
      `;; Alaa AI - ${label} (${items.length} Commands)\n` +
      ';; Load via APPLOAD in AutoCAD / Civil 3D / ZWCAD\n' +
      ';; =====================================================\n\n' +
      items.map((item) => item.code).join('\n\n');
    downloadTextFile(fileName, combined, 'text/plain;charset=utf-8');
    onToast(`تم تحميل حزمة ${label} (${items.length} أمر) في ملف ${fileName}!`, 'success');
  };

  const downloadBundle = () => {
    const combined =
      ';; =====================================================\n' +
      `;; Alaa AI - Arabic Genius Complete AutoLISP Suite (${ALL_LISPS.length})\n` +
      ';; Includes Saber Survey + YQArch Quick Pack\n' +
      ';; Load via APPLOAD in AutoCAD / Civil 3D / ZWCAD\n' +
      ';; =====================================================\n\n' +
      ALL_LISPS.map((item) => item.code).join('\n\n');
    downloadTextFile('Alaa-AI-AutoLISP-Pack.lsp', combined, 'text/plain;charset=utf-8');
    onToast(`تم تحميل حزمة جميع الليسبات (${ALL_LISPS.length} أمر) في ملف واحد!`, 'success');
  };

  return (
    <div className="animate-panel space-y-5 max-w-4xl mx-auto">
      <ScreenHeader
        title="مكتبة الليسبات الهندسية (AutoLISP)"
        subtitle="ليسبات أصلية جاهزة للتحميل المباشر لـ AutoCAD و Civil 3D و ZWCAD"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={downloadBundle}
            className="gold-btn h-10 px-3.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Package className="w-4 h-4" />
            <span>تحميل الكل (.lsp)</span>
          </button>
        }
      />

      {/* How to load guide */}
      <div className="gold-card rounded-2xl p-4 border-[#e2b859]/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="font-display font-bold text-sm text-[#fae8b2] flex items-center gap-1.5">
            <Terminal className="w-4 h-4" />
            طريقة تحميل أي ليسب داخل الأوتوكاد (3 ثواني):
          </p>
          <p className="text-xs text-[#e8d9b5] leading-relaxed">
            اكتب <span className="font-mono text-[#7dd3fc] bg-[#141821] px-1.5 py-0.5 rounded">APPLOAD</span> أو{' '}
            <span className="font-mono text-[#7dd3fc] bg-[#141821] px-1.5 py-0.5 rounded">AP</span> داخل AutoCAD ← اختر ملف{' '}
            <span className="font-mono text-[#fae8b2]">.lsp</span> ← اضغط Load (أو أضفه في Startup Suite ليشتغل تلقائياً).
          </p>
        </div>
      </div>

      {/* Featured Pro Suites: Saber Survey & YQArch */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Saber Survey Card */}
        <div className="gold-card rounded-2xl p-4 border-[#e2b859]/45 space-y-3 bg-gradient-to-b from-[#171209] to-[#0b0906]">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/45 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-[#fae8b2]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-[#fae8b2]">أداة صابر سيرفاي (Saber Survey)</h2>
              <p className="text-xs text-[#cbb88c] leading-relaxed mt-0.5">
                أهم 7 أوامر مساحية بأسلوب Saber Survey جاهزة للتحميل المباشر (<span className="font-mono text-[#7dd3fc]" dir="ltr">SAPL, SAPP, SAPO, SABL, SABR, SAENZ, SALB</span>).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadSuitePack('saber')}
              className="gold-btn h-9 px-3 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل حزمة .lsp</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCat('saber');
                setOpenId('saber-sapl');
              }}
              className="gold-outline-btn h-9 px-3 rounded-xl text-xs font-display font-bold cursor-pointer"
            >
              عرض الأوامر (7)
            </button>
            <button
              type="button"
              onClick={() => setShowSaberGuide((v) => !v)}
              className="h-9 px-3 rounded-xl bg-[#15120c] border border-[#e2b859]/25 text-[#e8d9b5] text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>مسار التثبيت</span>
              {showSaberGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showSaberGuide && (
            <div className="rounded-xl bg-[#090c11] border border-[#e2b859]/20 p-3 space-y-1.5 text-[11px] text-[#e8d9b5]">
              <p className="font-bold text-[#fae8b2]">طريقتان لتشغيل أداة صابر سيرفاي داخل الأوتوكاد:</p>
              <p>1) الطريقة السريعة: حمّل ملف <span className="font-mono text-[#7dd3fc]">Alaa-SaberSurvey-Pack.lsp</span> بالأمر <span className="font-mono text-[#fae8b2]">APPLOAD</span>.</p>
              <p>2) لتثبيت الإضافة الكاملة (إن كانت لديك ملفاتها):</p>
              <code className="block font-mono text-[10px] text-[#86efac] bg-black/50 rounded p-2 overflow-x-auto" dir="ltr">
                C:\ProgramData\Autodesk\ApplicationPlugins
              </code>
            </div>
          )}
        </div>

        {/* YQArch Card */}
        <div className="gold-card rounded-2xl p-4 border-[#e2b859]/45 space-y-3 bg-gradient-to-b from-[#171209] to-[#0b0906]">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/45 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#fae8b2]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-[#fae8b2]">أداة YQArch المعمارية</h2>
              <p className="text-xs text-[#cbb88c] leading-relaxed mt-0.5">
                حزمة أوامر YQArch الأساسية كملف <span className="font-mono text-[#7dd3fc]">.lsp</span> فوري (<span className="font-mono text-[#7dd3fc]" dir="ltr">WW, AD, AW, MJ, ZB, ZZ, TW</span>) + رابط الموقع الرسمي ودليل الاختصارات.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadSuitePack('yqarch')}
              className="gold-btn h-9 px-3 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل بديل .lsp</span>
            </button>
            <a
              href="http://www.yqarch.cn"
              target="_blank"
              rel="noopener noreferrer"
              className="gold-outline-btn h-9 px-3 rounded-xl text-xs font-display font-bold flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>الموقع الرسمي</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setCat('yqarch');
                setOpenId('yq-ww');
              }}
              className="gold-outline-btn h-9 px-3 rounded-xl text-xs font-display font-bold cursor-pointer"
            >
              الأوامر (7)
            </button>
            <button
              type="button"
              onClick={() => setShowYqGuide((v) => !v)}
              className="h-9 px-3 rounded-xl bg-[#15120c] border border-[#e2b859]/25 text-[#e8d9b5] text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>دليل الاختصارات</span>
              {showYqGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showYqGuide && (
            <div className="rounded-xl bg-[#090c11] border border-[#e2b859]/20 p-3 space-y-2 text-[11px]">
              <p className="text-[#86efac]">
                لتغيير لغة إضافة YQArch الأصلية من الصينية إلى الإنجليزية اكتب داخل الأوتوكاد:{' '}
                <span className="font-mono font-bold text-[#fae8b2] bg-black/50 px-1.5 py-0.5 rounded" dir="ltr">yq_lang</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                {YQARCH_CHEATSHEET.map((item) => (
                  <div key={item.cmd} className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-2 py-1">
                    <span className="font-mono font-bold text-[#e2b859] shrink-0 min-w-[54px]" dir="ltr">{item.cmd}</span>
                    <span className="text-[#e8d9b5] leading-snug">{item.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Search + Category Pills */}
      <div className="gold-card rounded-2xl p-4 space-y-3 border-[#e2b859]/30">
        <div className="relative">
          <Search className="w-4 h-4 text-[#e2b859] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث باسم الليسب أو الأمر (XY, IMPXYZ, ARLB, TLEN, CGRID, FLATZ)..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[#0d0b08] border border-[#e2b859]/30 text-sm text-[#faf4e6] placeholder:text-[#8f8266] focus:border-[#e2b859] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {LISP_CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`h-8 px-3 rounded-xl text-xs font-display font-bold shrink-0 cursor-pointer ${
                cat === c.id
                  ? 'bg-[#e2b859] text-[#140f05]'
                  : 'bg-[#15120c] border border-[#e2b859]/25 text-[#e8d9b5]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* LISP Cards */}
      <div className="space-y-3">
        {filtered.map((item) => {
          const isOpen = openId === item.id;
          return (
            <article key={item.id} className="gold-card rounded-2xl overflow-hidden border-[#e2b859]/30">
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? '' : item.id)}
                  className="flex-1 text-right cursor-pointer min-w-0"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-mono font-extrabold text-xs text-[#140f05] bg-[#e2b859] px-2.5 py-0.5 rounded-md">
                      {item.command}
                    </span>
                    <span className="font-mono text-[11px] text-[#7dd3fc]" dir="ltr">{item.fileName}</span>
                  </div>
                  <h2 className="font-display font-bold text-base text-[#faf4e6]">{item.name}</h2>
                  <p className="text-xs text-[#cbb88c] mt-0.5 leading-relaxed">{item.desc}</p>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyCode(item)}
                    className="h-9 px-3 rounded-xl bg-[#15120c] border border-[#e2b859]/30 hover:border-[#e2b859] text-[#fae8b2] text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-[#4ade80]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>نسخ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSingle(item)}
                    className="h-9 px-3 rounded-xl bg-[#c99738] hover:bg-[#e2b859] text-[#140f05] text-xs font-display font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل .lsp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? '' : item.id)}
                    className="w-9 h-9 rounded-xl bg-[#0d0b08] border border-white/10 text-[#e2b859] flex items-center justify-center cursor-pointer"
                    aria-label="عرض الكود"
                  >
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-4 pb-4 space-y-2 border-t border-[#e2b859]/15 pt-3">
                  <p className="text-xs text-[#86efac]">
                    <strong>طريقة التشغيل:</strong> {item.usage}
                  </p>
                  <div className="rounded-xl bg-[#090c11] border border-white/10 p-3 overflow-x-auto" dir="ltr">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#e2b859] mb-2">
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{item.fileName}</span>
                    </div>
                    <pre className="font-mono text-[11px] leading-relaxed text-[#e2e8f0] whitespace-pre">
                      {item.code}
                    </pre>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
