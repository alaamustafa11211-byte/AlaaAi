export type ExtraLispCat = 'coords' | 'area' | 'survey' | 'draft' | 'text';

export interface ExtraLispItem {
  id: string;
  name: string;
  command: string;
  fileName: string;
  cat: ExtraLispCat;
  desc: string;
  usage: string;
  code: string;
}

export const EXTRA_LISPS: ExtraLispItem[] = [
  {
    id: 'coorn-table',
    name: 'ترقيم وكتابة إحداثيات نقاط + جدول CSV',
    command: 'COORN',
    fileName: 'COORN_Table.lsp',
    cat: 'coords',
    desc: 'يرقم النقاط تلقائياً (P1, P2...) ويكتب الإحداثيات ويحفظها في ملف CSV بضغطة واحدة.',
    usage: 'اكتب COORN ← أدخل رقم البداية ← انقر على النقاط ← Enter لحفظ CSV.',
    code: `;; COORN_Table.lsp — Alaa AI
(defun c:COORN ( / n p fn f lst)
  (setq n (cond ((getint "\\nStart number <1>: ")) (1)) lst '())
  (while (setq p (getpoint "\\nPick point (Enter to finish): "))
    (command "_.TEXT" p 0.35 0 (strcat "P" (itoa n)))
    (command "_.POINT" p)
    (setq lst (cons (list n (car p) (cadr p) (caddr p)) lst))
    (setq n (1+ n))
  )
  (if (and lst (setq fn (getfiled "Save COORN CSV" "COORN.csv" "csv" 1)))
    (progn
      (setq f (open fn "w"))
      (write-line "PT,E,N,Z" f)
      (foreach r (reverse lst)
        (write-line (strcat "P" (itoa (nth 0 r)) "," (rtos (nth 1 r) 2 3) "," (rtos (nth 2 r) 2 3) "," (rtos (nth 3 r) 2 3)) f)
      )
      (close f)
      (princ "\\nCOORN CSV saved!")
    )
  )
  (princ)
)`,
  },
  {
    id: 'plvert-exp',
    name: 'استخراج جميع إحداثيات رؤوس المضلع (Polyline)',
    command: 'PLVERT',
    fileName: 'Polyline_Vertices_CSV.lsp',
    cat: 'coords',
    desc: 'يصدر كل زوايا ورؤوس أي Polyline (مفتوح أو مغلق) مع الترقيم إلى ملف CSV جاهز للتوقيع.',
    usage: 'اكتب PLVERT ← اختر البولي لاين ← حدد مكان حفظ الملف.',
    code: `;; Polyline_Vertices_CSV.lsp — Alaa AI
(defun c:PLVERT ( / ent obj fn f i n pt)
  (vl-load-com)
  (if (and (setq ent (car (entsel "\\nSelect Polyline: ")))
           (setq fn (getfiled "Save Vertices CSV" "Vertices.csv" "csv" 1)))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            n (fix (vlax-curve-getEndParam obj))
            f (open fn "w")
            i 0)
      (write-line "V,E,N,Z" f)
      (while (<= i n)
        (setq pt (vlax-curve-getPointAtParam obj i))
        (write-line (strcat (itoa (1+ i)) "," (rtos (car pt) 2 4) "," (rtos (cadr pt) 2 4) "," (rtos (caddr pt) 2 4)) f)
        (setq i (1+ i))
      )
      (close f)
      (princ (strcat "\\nExported " (itoa (1+ n)) " vertices."))
    )
  )
  (princ)
)`,
  },
  {
    id: 'pts2pl',
    name: 'توصيل النقاط المختارة إلى 3D Polyline',
    command: 'PTS2PL',
    fileName: 'Points_To_3DPoly.lsp',
    cat: 'survey',
    desc: 'يحوّل مجموعة نقاط مرفوعة (POINT) إلى خط ثلاثي الأبعاد متصل حسب ترتيب الاختيار.',
    usage: 'اكتب PTS2PL ← حدد النقاط المطلوبة ← Enter.',
    code: `;; Points_To_3DPoly.lsp — Alaa AI
(defun c:PTS2PL ( / ss i pt)
  (if (setq ss (ssget '((0 . "POINT"))))
    (progn
      (command "_.3DPOLY")
      (setq i 0)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i)))))
        (command pt)
        (setq i (1+ i))
      )
      (command "")
      (princ "\\n3D Polyline created from points!")
    )
  )
  (princ)
)`,
  },
  {
    id: 'ztxt-pts',
    name: 'تحويل نصوص المناسيب إلى نقاط ثلاثية الأبعاد (Z)',
    command: 'ZTXT',
    fileName: 'Text_To_3DPoint.lsp',
    cat: 'survey',
    desc: 'يقرأ القيمة الرقمية لكل نص منسوب وينشئ نقطة ثلاثية الأبعاد بنفس قيمة المنسوب لـ Civil 3D.',
    usage: 'اكتب ZTXT ← حدد جميع نصوص المناسيب ← Enter.',
    code: `;; Text_To_3DPoint.lsp — Alaa AI
(defun c:ZTXT ( / ss i e pt z)
  (if (setq ss (ssget '((0 . "TEXT,MTEXT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (entget (ssname ss i))
              pt (cdr (assoc 10 e))
              z (atof (cdr (assoc 1 e))))
        (entmake (list '(0 . "POINT") (cons 10 (list (car pt) (cadr pt) z))))
        (setq i (1+ i))
      )
      (princ (strcat "\\nCreated " (itoa i) " 3D points."))
    )
  )
  (princ)
)`,
  },
  {
    id: 'addz-shift',
    name: 'إضافة أو طرح فرق منسوب (±ΔZ) لمجموعة مناسيب',
    command: 'ADDZ',
    fileName: 'Shift_Elevation_DeltaZ.lsp',
    cat: 'survey',
    desc: 'يرفع أو يخفض جميع نصوص المناسيب المحددة أو النقاط بقيمة ثابتة ΔZ دفعة واحدة.',
    usage: 'اكتب ADDZ ← أدخل فرق المنسوب (مثلاً 0.5 أو -1.2) ← حدد العناصر.',
    code: `;; Shift_Elevation_DeltaZ.lsp — Alaa AI
(defun c:ADDZ ( / dz ss i ent e txt v pt)
  (if (and (setq dz (getreal "\\nEnter Delta Z (+/-): "))
           (setq ss (ssget '((0 . "TEXT,POINT")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq ent (ssname ss i) e (entget ent))
        (if (= (cdr (assoc 0 e)) "TEXT")
          (progn
            (setq txt (cdr (assoc 1 e)) v (+ (atof txt) dz))
            (entmod (subst (cons 1 (rtos v 2 3)) (assoc 1 e) e))
          )
          (progn
            (setq pt (cdr (assoc 10 e)))
            (entmod (subst (cons 10 (list (car pt) (cadr pt) (+ (caddr pt) dz))) (assoc 10 e) e))
          )
        )
        (setq i (1+ i))
      )
      (princ "\\nElevation shifted!")
    )
  )
  (princ)
)`,
  },
  {
    id: 'interp-lvl',
    name: 'حساب المنسوب الوسطي (Interpolation) بين نقطتين',
    command: 'INTERP',
    fileName: 'Interpolate_Level.lsp',
    cat: 'survey',
    desc: 'يحسب المنسوب الدقيق لأي نقطة بين منسوبين معلومين ويكتب النتيجة مباشرة على الرسم.',
    usage: 'اكتب INTERP ← اختر النقطة الأولى وأدخل منسوبها ← الثانية ← النقطة الوسطى.',
    code: `;; Interpolate_Level.lsp — Alaa AI
(defun c:INTERP ( / p1 z1 p2 z2 p3 d12 d13 z3)
  (if (and (setq p1 (getpoint "\\nPoint 1: "))
           (setq z1 (getreal "\\nElevation 1: "))
           (setq p2 (getpoint p1 "\\nPoint 2: "))
           (setq z2 (getreal "\\nElevation 2: "))
           (setq p3 (getpoint "\\nTarget point: ")))
    (progn
      (setq d12 (distance p1 p2)
            d13 (distance p1 p3)
            z3 (+ z1 (* (- z2 z1) (/ d13 d12))))
      (command "_.TEXT" p3 0.35 0 (rtos z3 2 3))
      (princ (strcat "\\nInterpolated Z = " (rtos z3 2 3)))
    )
  )
  (princ)
)`,
  },
  {
    id: 'slparrow',
    name: 'رسم سهم ميل % بين منسوبين',
    command: 'SLPARROW',
    fileName: 'Slope_Arrow_Percent.lsp',
    cat: 'survey',
    desc: 'يرسم خط وسهم اتجاه الصرف/الميل بين نقطتين ويحسب نسبة الميل (%) تلقائياً.',
    usage: 'اكتب SLPARROW ← نقطة البداية ومنسوبها ← النهاية ومنسوبها.',
    code: `;; Slope_Arrow_Percent.lsp — Alaa AI
(defun c:SLPARROW ( / p1 z1 p2 z2 dist slp mid)
  (if (and (setq p1 (getpoint "\\nStart point: "))
           (setq z1 (getreal "\\nStart Z: "))
           (setq p2 (getpoint p1 "\\nEnd point: "))
           (setq z2 (getreal "\\nEnd Z: ")))
    (progn
      (setq dist (distance p1 p2)
            slp (* 100.0 (/ (- z2 z1) dist))
            mid (list (/ (+ (car p1) (car p2)) 2.0) (/ (+ (cadr p1) (cadr p2)) 2.0)))
      (command "_.LEADER" p2 p1 "" (strcat (rtos slp 2 2) "%") "")
      (princ (strcat "\\nSlope = " (rtos slp 2 2) "%"))
    )
  )
  (princ)
)`,
  },
  {
    id: 'stations-ch',
    name: 'كتابة المحطات (Chainage / Stations) على مسار طريق',
    command: 'STATIONS',
    fileName: 'Auto_Stations_Chainage.lsp',
    cat: 'survey',
    desc: 'يكتب علامات المحطات (0+000, 0+020, 0+040...) تلقائياً بمسافة ثابتة على طول أي مسار.',
    usage: 'اكتب STATIONS ← اختر Polyline المسار ← أدخل الخطوة (مثلاً 20).',
    code: `;; Auto_Stations_Chainage.lsp — Alaa AI
(defun c:STATIONS ( / ent obj step len d pt lbl)
  (vl-load-com)
  (if (and (setq ent (car (entsel "\\nSelect alignment Polyline: ")))
           (setq step (cond ((getreal "\\nStation interval <20>: ")) (20.0))))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            len (vlax-curve-getDistAtParam obj (vlax-curve-getEndParam obj))
            d 0.0)
      (while (<= d len)
        (setq pt (vlax-curve-getPointAtDist obj d)
              lbl (strcat (itoa (fix (/ d 1000.0))) "+" (rtos (rem d 1000.0) 2 0)))
        (command "_.POINT" pt)
        (command "_.TEXT" (list (car pt) (+ (cadr pt) 0.5)) 0.6 0 lbl)
        (setq d (+ d step))
      )
      (princ "\\nStations placed!")
    )
  )
  (princ)
)`,
  },
  {
    id: 'ptexport-pnez',
    name: 'تصدير نقاط بصيغة Sokkia / Leica (P,N,E,Z)',
    command: 'EXPPNEZ',
    fileName: 'Export_PNEZ_SDR.lsp',
    cat: 'survey',
    desc: 'يصدر جميع النقاط بترتيب المساحة الدولي (رقم، North، East، Z) جاهزة لإدخالها بالأجهزة.',
    usage: 'اكتب EXPPNEZ ← حدد ملف TXT للحفظ.',
    code: `;; Export_PNEZ_SDR.lsp — Alaa AI
(defun c:EXPPNEZ ( / ss i pt fn f)
  (if (and (setq ss (ssget "X" '((0 . "POINT"))))
           (setq fn (getfiled "Save PNEZ TXT" "Sokkia_PNEZ.txt" "txt" 1)))
    (progn
      (setq f (open fn "w") i 0)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i)))))
        (write-line (strcat (itoa (1+ i)) "," (rtos (cadr pt) 2 4) "," (rtos (car pt) 2 4) "," (rtos (caddr pt) 2 4)) f)
        (setq i (1+ i))
      )
      (close f)
      (princ (strcat "\\nExported " (itoa i) " PNEZ points."))
    )
  )
  (princ)
)`,
  },
  {
    id: 'tarea-sum',
    name: 'مجموع مساحات عدة أشكال مغلقة دفعة واحدة',
    command: 'TAREA',
    fileName: 'Total_Area_Sum.lsp',
    cat: 'area',
    desc: 'يحسب إجمالي مساحة عشرات القطع أو الغرف المحددة دفعة واحدة بالمتر المربع.',
    usage: 'اكتب TAREA ← حدد كل الأشكال المغلقة ← Enter.',
    code: `;; Total_Area_Sum.lsp — Alaa AI
(defun c:TAREA ( / ss i tot obj)
  (vl-load-com)
  (if (setq ss (ssget '((0 . "LWPOLYLINE,POLYLINE,CIRCLE,ELLIPSE,HATCH"))))
    (progn
      (setq tot 0.0 i 0)
      (repeat (sslength ss)
        (setq obj (vlax-ename->vla-object (ssname ss i)))
        (if (vlax-property-available-p obj 'Area)
          (setq tot (+ tot (vla-get-Area obj)))
        )
        (setq i (1+ i))
      )
      (alert (strcat "Total Area = " (rtos tot 2 2) " m2"))
    )
  )
  (princ)
)`,
  },
  {
    id: 'feddan-area',
    name: 'حساب المساحة بالمتر والفدان والقيراط والسهم',
    command: 'FEDDAN',
    fileName: 'Area_Feddan_Egypt.lsp',
    cat: 'area',
    desc: 'يختار أي قطعة أرض مغلقة ويكتب مساحتها بالمتر المربع ومعادلها المصري (فدان/قيراط/سهم).',
    usage: 'اكتب FEDDAN ← انقر على حدود قطعة الأرض ← انقر مكان كتابة النتيجة.',
    code: `;; Area_Feddan_Egypt.lsp — Alaa AI
(defun c:FEDDAN ( / ent obj a fed kir shm pt)
  (vl-load-com)
  (if (and (setq ent (car (entsel "\\nSelect closed plot: ")))
           (setq pt (getpoint "\\nPick label point: ")))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            a (vla-get-Area obj)
            fed (fix (/ a 4200.83))
            kir (fix (/ (- a (* fed 4200.83)) 175.035))
            shm (/ (- a (* fed 4200.83) (* kir 175.035)) 7.293))
      (command "_.TEXT" pt 0.55 0 (strcat "Area=" (rtos a 2 2) " m2 | " (itoa fed) "F " (itoa kir) "K " (rtos shm 2 1) "S"))
    )
  )
  (princ)
)`,
  },
  {
    id: 'perim-label',
    name: 'حساب وكتابة محيط الشكل المغلق',
    command: 'PERIM',
    fileName: 'Perimeter_Label.lsp',
    cat: 'area',
    desc: 'يكتب طول المحيط الكلي لأي مضلع مغلق أو دائرة بالمتر الطولي.',
    usage: 'اكتب PERIM ← اختر الشكل ← انقر مكان النص.',
    code: `;; Perimeter_Label.lsp — Alaa AI
(defun c:PERIM ( / ent obj p pt)
  (vl-load-com)
  (if (and (setq ent (car (entsel "\\nSelect closed entity: ")))
           (setq pt (getpoint "\\nLabel location: ")))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            p (vlax-curve-getDistAtParam obj (vlax-curve-getEndParam obj)))
      (command "_.TEXT" pt 0.4 0 (strcat "P = " (rtos p 2 2) " m"))
    )
  )
  (princ)
)`,
  },
  {
    id: 'seglen-auto',
    name: 'كتابة طول كل ضلع تلقائياً على جميع الخطوط',
    command: 'SEGLEN',
    fileName: 'Auto_Segment_Lengths.lsp',
    cat: 'area',
    desc: 'يضع قيمة الطول في منتصف كل خط من الخطوط المحددة دفعة واحدة.',
    usage: 'اكتب SEGLEN ← حدد الخطوط ← Enter.',
    code: `;; Auto_Segment_Lengths.lsp — Alaa AI
(defun c:SEGLEN ( / ss i e p1 p2 d mid)
  (if (setq ss (ssget '((0 . "LINE"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (entget (ssname ss i))
              p1 (cdr (assoc 10 e))
              p2 (cdr (assoc 11 e))
              d (distance p1 p2)
              mid (list (/ (+ (car p1) (car p2)) 2.0) (/ (+ (cadr p1) (cadr p2)) 2.0)))
        (command "_.TEXT" mid 0.35 0 (rtos d 2 2))
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'arclen-lbl',
    name: 'كتابة طول القوس ونصف القطر (Arc Length & R)',
    command: 'ARCLEN',
    fileName: 'Arc_Length_Radius.lsp',
    cat: 'area',
    desc: 'يكتب طول القوس الفعلي ونصف القطر R بضغطة واحدة لخطوط الطرق والكيرفات.',
    usage: 'اكتب ARCLEN ← اختر القوس ← انقر مكان الكتابة.',
    code: `;; Arc_Length_Radius.lsp — Alaa AI
(defun c:ARCLEN ( / ent obj len r pt)
  (vl-load-com)
  (if (and (setq ent (car (entsel "\\nSelect Arc: ")))
           (setq pt (getpoint "\\nLabel location: ")))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            len (vlax-curve-getDistAtParam obj (vlax-curve-getEndParam obj))
            r (vla-get-Radius obj))
      (command "_.TEXT" pt 0.4 0 (strcat "L=" (rtos len 2 2) " R=" (rtos r 2 2)))
    )
  )
  (princ)
)`,
  },
  {
    id: 'offpl-both',
    name: 'عمل Offset مزدوج للخط على الجانبين معاً',
    command: 'OFFBOTH',
    fileName: 'Offset_Both_Sides.lsp',
    cat: 'draft',
    desc: 'ينسخ الخط أو البولي لاين موازياً على اليمين واليسار بنفس المسافة فوراً (ممتاز للمحاور والحوائط).',
    usage: 'اكتب OFFBOTH ← أدخل نصف العرض ← اختر الخط.',
    code: `;; Offset_Both_Sides.lsp — Alaa AI
(defun c:OFFBOTH ( / d ent obj)
  (vl-load-com)
  (if (and (setq d (getdist "\\nHalf-width offset distance: "))
           (setq ent (car (entsel "\\nSelect line/polyline: "))))
    (progn
      (setq obj (vlax-ename->vla-object ent))
      (vla-Offset obj d)
      (vla-Offset obj (- d))
      (princ "\\nOffset created on both sides!")
    )
  )
  (princ)
)`,
  },
  {
    id: 'midline-2',
    name: 'رسم خط السنتر (Centerline) بين خطين متوازيين',
    command: 'MIDLINE',
    fileName: 'Centerline_Between_Lines.lsp',
    cat: 'draft',
    desc: 'ينشئ خط محور دقيق في منتصف المسافة تماماً بين خطين (ممتاز للطرق والمواسير).',
    usage: 'اكتب MIDLINE ← اختر الخط الأول ← اختر الخط الثاني.',
    code: `;; Centerline_Between_Lines.lsp — Alaa AI
(defun c:MIDLINE ( / e1 e2 a1 a2 b1 b2 m1 m2)
  (if (and (setq e1 (entget (car (entsel "\\nFirst line: "))))
           (setq e2 (entget (car (entsel "\\nSecond line: ")))))
    (progn
      (setq a1 (cdr (assoc 10 e1)) a2 (cdr (assoc 11 e1))
            b1 (cdr (assoc 10 e2)) b2 (cdr (assoc 11 e2))
            m1 (list (/ (+ (car a1) (car b1)) 2.0) (/ (+ (cadr a1) (cadr b1)) 2.0))
            m2 (list (/ (+ (car a2) (car b2)) 2.0) (/ (+ (cadr a2) (cadr b2)) 2.0)))
      (command "_.LINE" m1 m2 "")
    )
  )
  (princ)
)`,
  },
  {
    id: 'clean-dwg',
    name: 'تنظيف شامل وسريع للوحة (Audit + Purge + Zoom)',
    command: 'CLEAN',
    fileName: 'Clean_Drawing_All.lsp',
    cat: 'draft',
    desc: 'يصلح أخطاء الملف ويحذف الطبقات والبلوكات غير المستخدمة ويجعل الرسم خفيفاً جداً.',
    usage: 'اكتب CLEAN واضغط Enter.',
    code: `;; Clean_Drawing_All.lsp — Alaa AI
(defun c:CLEAN ()
  (command "_.AUDIT" "_Y")
  (command "_.-PURGE" "_ALL" "*" "_N")
  (command "_.-PURGE" "_R" "*" "_N")
  (command "_.ZOOM" "_E")
  (princ "\\nDrawing cleaned & purged!")
  (princ)
)`,
  },
  {
    id: 'layall-on',
    name: 'إظهار وفك قفل جميع الطبقات فوراً',
    command: 'LAYALL',
    fileName: 'Layers_All_On_Unlock.lsp',
    cat: 'draft',
    desc: 'يعيد تشغيل وفك تجميد وفك قفل كل طبقات اللوحة بضغطة واحدة.',
    usage: 'اكتب LAYALL واضغط Enter.',
    code: `;; Layers_All_On_Unlock.lsp — Alaa AI
(defun c:LAYALL ()
  (command "_.-LAYER" "_ON" "*" "_THAW" "*" "_UNLOCK" "*" "")
  (princ "\\nAll layers ON, Thawed, Unlocked!")
  (princ)
)`,
  },
  {
    id: 'layfrz-pick',
    name: 'تجميد وإخفاء طبقة العنصر بضغطة واحدة',
    command: 'LF',
    fileName: 'Quick_Layer_Freeze.lsp',
    cat: 'draft',
    desc: 'انقر على أي عنصر في اللوحة لإخفاء طبقته فوراً دون فتح مدير الطبقات.',
    usage: 'اكتب LF ← انقر على أي عنصر في الطبقة المراد إخفاؤها.',
    code: `;; Quick_Layer_Freeze.lsp — Alaa AI
(defun c:LF ( / ent lay)
  (if (setq ent (car (entsel "\\nPick object to freeze its layer: ")))
    (progn
      (setq lay (cdr (assoc 8 (entget ent))))
      (command "_.-LAYER" "_OFF" lay "")
      (princ (strcat "\\nLayer turned off: " lay))
    )
  )
  (princ)
)`,
  },
  {
    id: 'blkcount',
    name: 'حصر وعدّ جميع البلوكات داخل اللوحة',
    command: 'BLKCOUNT',
    fileName: 'Block_Counter.lsp',
    cat: 'draft',
    desc: 'يحصي عدد مرات تكرار كل Block في المشروع (أبواب، أعمدة، كشافات، منهولات).',
    usage: 'اكتب BLKCOUNT ← حدد اللوحة أو الكل ← شاهد التقرير في سطر الأوامر.',
    code: `;; Block_Counter.lsp — Alaa AI
(defun c:BLKCOUNT ( / ss i name lst pair)
  (if (setq ss (ssget "X" '((0 . "INSERT"))))
    (progn
      (setq lst '() i 0)
      (repeat (sslength ss)
        (setq name (cdr (assoc 2 (entget (ssname ss i)))))
        (if (setq pair (assoc name lst))
          (setq lst (subst (cons name (1+ (cdr pair))) pair lst))
          (setq lst (cons (cons name 1) lst))
        )
        (setq i (1+ i))
      )
      (foreach p lst (princ (strcat "\\n" (car p) " : " (itoa (cdr p)))))
    )
  )
  (princ)
)`,
  },
  {
    id: 'stair-draw',
    name: 'رسم درجات السلم المعماري تلقائياً',
    command: 'STAIR',
    fileName: 'Auto_Stair_Plan.lsp',
    cat: 'draft',
    desc: 'يرسم خطوات السلم بالتساوي بين نقطتين حسب عدد الدرجات والعرض المطلوب.',
    usage: 'اكتب STAIR ← بداية السلم ← النهاية ← عدد الدرجات ← العرض.',
    code: `;; Auto_Stair_Plan.lsp — Alaa AI
(defun c:STAIR ( / p1 p2 n w i dx dy ang px py pA pB)
  (if (and (setq p1 (getpoint "\\nStair start: "))
           (setq p2 (getpoint p1 "\\nStair end: "))
           (setq n (cond ((getint "\\nSteps <10>: ")) (10)))
           (setq w (cond ((getreal "\\nWidth <1.2>: ")) (1.2))))
    (progn
      (setq ang (+ (angle p1 p2) (/ pi 2.0))
            dx (/ (- (car p2) (car p1)) n)
            dy (/ (- (cadr p2) (cadr p1)) n)
            i 0)
      (while (<= i n)
        (setq px (+ (car p1) (* dx i))
              py (+ (cadr p1) (* dy i))
              pA (list px py)
              pB (polar pA ang w))
        (command "_.LINE" pA pB "")
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'break-int',
    name: 'كسر خط عند نقطة تقاطع محددة',
    command: 'BRK',
    fileName: 'Break_At_Point.lsp',
    cat: 'draft',
    desc: 'يقسم أي خط أو بولي لاين إلى قطعتين منفصلتين عند النقطة التي تختارها بدقة.',
    usage: 'اكتب BRK ← اختر الخط ← انقر نقطة الكسر.',
    code: `;; Break_At_Point.lsp — Alaa AI
(defun c:BRK ( / ent p)
  (if (and (setq ent (car (entsel "\\nSelect line/polyline: ")))
           (setq p (getpoint "\\nBreak point: ")))
    (command "_.BREAK" ent "_F" p p)
  )
  (princ)
)`,
  },
  {
    id: 'numinc-pre',
    name: 'ترقيم تلقائي ببادئة مخصصة (C-1, C-2, P-1...)',
    command: 'NUMINC',
    fileName: 'Auto_Number_Prefix.lsp',
    cat: 'text',
    desc: 'يكتب تسلسل أرقام متزايدة مع بادئة ثابتة للأعمدة أو القواعد أو غرف التفتيش.',
    usage: 'اكتب NUMINC ← البادئة (مثل C-) ← رقم البداية ← انقر المواقع.',
    code: `;; Auto_Number_Prefix.lsp — Alaa AI
(defun c:NUMINC ( / pre n h p)
  (setq pre (cond ((getstring "\\nPrefix <P->: ")) ("P-"))
        n (cond ((getint "\\nStart <1>: ")) (1))
        h (cond ((getreal "\\nText height <0.45>: ")) (0.45)))
  (while (setq p (getpoint "\\nPick point (Enter to stop): "))
    (command "_.TEXT" p h 0 (strcat pre (itoa n)))
    (setq n (1+ n))
  )
  (princ)
)`,
  },
  {
    id: 'txt-prefix',
    name: 'إضافة بادئة أو لاحقة لمجموعة نصوص دفعة واحدة',
    command: 'TXTPRE',
    fileName: 'Text_Prefix_Suffix.lsp',
    cat: 'text',
    desc: 'يضيف رمزاً قبل أو بعد كل النصوص المحددة مثل (BM- أو m² أو +).',
    usage: 'اكتب TXTPRE ← البادئة ← اللاحقة ← حدد النصوص.',
    code: `;; Text_Prefix_Suffix.lsp — Alaa AI
(defun c:TXTPRE ( / pre suf ss i e)
  (setq pre (getstring T "\\nPrefix (Enter for none): ")
        suf (getstring T "\\nSuffix (Enter for none): "))
  (if (setq ss (ssget '((0 . "TEXT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (entget (ssname ss i)))
        (entmod (subst (cons 1 (strcat pre (cdr (assoc 1 e)) suf)) (assoc 1 e) e))
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'txt-sum',
    name: 'جمع جميع الأرقام والنصوص الرقمية بالرسم',
    command: 'TXTSUM',
    fileName: 'Sum_Numbers_Text.lsp',
    cat: 'text',
    desc: 'يجمع أي مجموعة نصوص رقمية (كميات، أطوال، مناسيب) ويعرض المجموع الدقيق فوراً.',
    usage: 'اكتب TXTSUM ← حدد الأرقام ← Enter.',
    code: `;; Sum_Numbers_Text.lsp — Alaa AI
(defun c:TXTSUM ( / ss i tot)
  (if (setq ss (ssget '((0 . "TEXT,MTEXT"))))
    (progn
      (setq tot 0.0 i 0)
      (repeat (sslength ss)
        (setq tot (+ tot (atof (cdr (assoc 1 (entget (ssname ss i)))))))
        (setq i (1+ i))
      )
      (alert (strcat "Count = " (itoa i) "\\nTotal Sum = " (rtos tot 2 3)))
    )
  )
  (princ)
)`,
  },
  {
    id: 'txt-upcase',
    name: 'تحويل جميع النصوص الإنجليزية إلى أحرف كبيرة (UPPER)',
    command: 'UPCASE',
    fileName: 'Text_Uppercase.lsp',
    cat: 'text',
    desc: 'يوحّد تنسيق جميع النصوص الإنجليزية في المخططات إلى أحرف كبيرة UPPERCASE.',
    usage: 'اكتب UPCASE ← حدد النصوص ← Enter.',
    code: `;; Text_Uppercase.lsp — Alaa AI
(defun c:UPCASE ( / ss i e)
  (if (setq ss (ssget '((0 . "TEXT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (entget (ssname ss i)))
        (entmod (subst (cons 1 (strcase (cdr (assoc 1 e)))) (assoc 1 e) e))
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'txt-orient',
    name: 'مواءمة زاوية دوران النص مع اتجاه خط',
    command: 'TXTOR',
    fileName: 'Text_Align_To_Line.lsp',
    cat: 'text',
    desc: 'يدور أي نص ليصبح موازياً تماماً لميل الشارع أو الجدار المختار.',
    usage: 'اكتب TXTOR ← اختر النص ← اختر الخط المرجعي.',
    code: `;; Text_Align_To_Line.lsp — Alaa AI
(defun c:TXTOR ( / et el ang)
  (if (and (setq et (entget (car (entsel "\\nSelect TEXT: "))))
           (setq el (entget (car (entsel "\\nSelect reference LINE: ")))))
    (progn
      (setq ang (angle (cdr (assoc 10 el)) (cdr (assoc 11 el))))
      (entmod (subst (cons 50 ang) (assoc 50 et) et))
    )
  )
  (princ)
)`,
  },
  {
    id: 'mirrtext0',
    name: 'إصلاح قراءة النصوص بعد أمر Mirror',
    command: 'MTX0',
    fileName: 'Fix_Mirror_Text.lsp',
    cat: 'text',
    desc: 'يضبط متغير MIRRTEXT إلى 0 حتى لا تنقلب النصوص عند عمل Mirror لأي مخطط.',
    usage: 'اكتب MTX0 واضغط Enter.',
    code: `;; Fix_Mirror_Text.lsp — Alaa AI
(defun c:MTX0 ()
  (setvar "MIRRTEXT" 0)
  (princ "\\nMIRRTEXT set to 0. Mirrored text stays readable!")
  (princ)
)`,
  },
  {
    id: 'findrep-num',
    name: 'زيادة أو إنقاص رقم ثابت لمجموعة أرقام مكتوبة',
    command: 'ADDNUM',
    fileName: 'Add_Number_To_Texts.lsp',
    cat: 'text',
    desc: 'يضيف أو يطرح رقماً صحيحاً على جميع أرقام الغرف أو المحاور أو القواعد المحددة.',
    usage: 'اكتب ADDNUM ← أدخل الرقم (+/-) ← حدد النصوص.',
    code: `;; Add_Number_To_Texts.lsp — Alaa AI
(defun c:ADDNUM ( / k ss i e)
  (if (and (setq k (getint "\\nAdd integer (+/-): "))
           (setq ss (ssget '((0 . "TEXT")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (entget (ssname ss i)))
        (entmod (subst (cons 1 (itoa (+ (atoi (cdr (assoc 1 e))) k))) (assoc 1 e) e))
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'xy-grid-labels',
    name: 'شبكة إحداثيات كاملة مع كتابة القيم حول قطعة الأرض',
    command: 'GRIDLBL',
    fileName: 'Coordinate_Grid_Labels.lsp',
    cat: 'coords',
    desc: 'يرسم شبكة تقاطعات Easting/Northing منتظمة ويكتب إحداثي كل خط على الحدود.',
    usage: 'اكتب GRIDLBL ← ركن أول ← ركن ثاني ← المسافة بين الخطوط.',
    code: `;; Coordinate_Grid_Labels.lsp — Alaa AI
(defun c:GRIDLBL ( / p1 p2 sp x0 y0 x1 y1 x y)
  (if (and (setq p1 (getpoint "\\nBottom-Left corner: "))
           (setq p2 (getpoint p1 "\\nTop-Right corner: "))
           (setq sp (cond ((getreal "\\nGrid spacing <10>: ")) (10.0))))
    (progn
      (setq x0 (* sp (fix (/ (min (car p1) (car p2)) sp)))
            y0 (* sp (fix (/ (min (cadr p1) (cadr p2)) sp)))
            x1 (max (car p1) (car p2))
            y1 (max (cadr p1) (cadr p2))
            x x0)
      (while (<= x x1)
        (command "_.LINE" (list x y0) (list x y1) "")
        (command "_.TEXT" (list x (- y0 0.8)) 0.45 0 (strcat "E" (rtos x 2 0)))
        (setq x (+ x sp))
      )
      (setq y y0)
      (while (<= y y1)
        (command "_.LINE" (list x0 y) (list x1 y) "")
        (command "_.TEXT" (list (- x0 2.0) y) 0.45 0 (strcat "N" (rtos y 2 0)))
        (setq y (+ y sp))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'pt-elev-batch',
    name: 'كتابة منسوب كل نقطة Z بجوارها دفعة واحدة',
    command: 'PTZ',
    fileName: 'Label_Point_Elevation_Z.lsp',
    cat: 'survey',
    desc: 'يقرأ إحداثي Z الفعلي لكل نقطة 3D POINT ويكتبه كنص منسوب بجانبها تلقائياً.',
    usage: 'اكتب PTZ ← حدد النقاط ← Enter.',
    code: `;; Label_Point_Elevation_Z.lsp — Alaa AI
(defun c:PTZ ( / ss i pt)
  (if (setq ss (ssget '((0 . "POINT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i)))))
        (command "_.TEXT" (list (+ (car pt) 0.2) (+ (cadr pt) 0.2)) 0.35 0 (rtos (caddr pt) 2 3))
        (setq i (1+ i))
      )
    )
  )
  (princ)
)`,
  },
  {
    id: 'rect-rot',
    name: 'رسم مستطيل مائل من ضلع وعرض',
    command: 'RECTROT',
    fileName: 'Rotated_Rectangle.lsp',
    cat: 'draft',
    desc: 'يرسم مستطيلاً أو قاعدة مائلة بزاوية أي خط بسهولة بتحديد نقطتي الضلع ثم العرض.',
    usage: 'اكتب RECTROT ← نقطة 1 ← نقطة 2 ← العرض.',
    code: `;; Rotated_Rectangle.lsp — Alaa AI
(defun c:RECTROT ( / p1 p2 w ang p3 p4)
  (if (and (setq p1 (getpoint "\\nEdge point 1: "))
           (setq p2 (getpoint p1 "\\nEdge point 2: "))
           (setq w (getdist "\\nWidth: ")))
    (progn
      (setq ang (+ (angle p1 p2) (/ pi 2.0))
            p3 (polar p2 ang w)
            p4 (polar p1 ang w))
      (command "_.PLINE" p1 p2 p3 p4 "_C")
    )
  )
  (princ)
)`,
  },
];
