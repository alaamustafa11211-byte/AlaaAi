// Saber Survey (صابر سيرفاي) & YQArch AutoLISP Suites + Command References

export type ProSuiteCat = 'saber' | 'yqarch';

export interface ProLispItem {
  id: string;
  name: string;
  command: string;
  fileName: string;
  cat: ProSuiteCat;
  desc: string;
  usage: string;
  code: string;
}

export const SABER_SURVEY_LISPS: ProLispItem[] = [
  {
    id: 'saber-sapl',
    name: 'صابر سيرفاي: استخراج إحداثيات رؤوس المضلع لملف CSV/Excel',
    command: 'SAPL',
    fileName: 'Saber_SAPL_Polyline_CSV.lsp',
    cat: 'saber',
    desc: 'يستخرج إحداثيات جميع رؤوس أي Polyline أو Polygon مغلق أو مفتوح ويصدرها مباشرة إلى ملف CSV جاهز للإكسل والتوتال ستيشن.',
    usage: 'اكتب SAPL ← اختر المضلع (Polyline) ← حدد مكان حفظ ملف CSV.',
    code: `;; Saber Survey Style — SAPL (Polyline Vertices to CSV)
(vl-load-com)
(defun c:SAPL ( / ent obj fn f n i pt)
  (if (and (setq ent (car (entsel "\\n[SAPL] Select Polyline/Polygon: ")))
           (setq fn (getfiled "Save SAPL Coordinates" "SAPL_Coords.csv" "csv" 1)))
    (progn
      (setq obj (vlax-ename->vla-object ent)
            n (fix (vlax-curve-getEndParam obj))
            f (open fn "w")
            i 0)
      (write-line "PT,Easting,Northing,Elevation" f)
      (while (<= i n)
        (setq pt (vlax-curve-getPointAtParam obj i))
        (write-line
          (strcat "P" (itoa (1+ i)) ","
                  (rtos (car pt) 2 4) ","
                  (rtos (cadr pt) 2 4) ","
                  (rtos (caddr pt) 2 4))
          f)
        (setq i (1+ i))
      )
      (close f)
      (princ (strcat "\\n[SAPL] Exported " (itoa (1+ n)) " vertices to " fn))
    )
    (princ "\\n[SAPL] Cancelled or invalid selection.")
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SAPL].")(princ)`,
  },
  {
    id: 'saber-sapp',
    name: 'صابر سيرفاي: التقاط نقاط متتالية وتصدير إحداثياتها',
    command: 'SAPP',
    fileName: 'Saber_SAPP_Pick_Points.lsp',
    cat: 'saber',
    desc: 'يرقم أي نقطة تنقر عليها في اللوحة (P1, P2...) ويرسمها ثم يصدر كل النقاط الملتقطة دفعة واحدة إلى CSV.',
    usage: 'اكتب SAPP ← أدخل رقم البداية ← انقر على النقاط ← Enter للحفظ.',
    code: `;; Saber Survey Style — SAPP (Pick Points & Export CSV)
(defun c:SAPP ( / pfx n h p lst fn f)
  (setq pfx (cond ((getstring "\\n[SAPP] Prefix <P>: ")) ("P"))
        n (cond ((getint "\\n[SAPP] Start Number <1>: ")) (1))
        h (cond ((getreal "\\n[SAPP] Text Height <0.4>: ")) (0.4))
        lst '())
  (if (= pfx "") (setq pfx "P"))
  (while (setq p (getpoint "\\n[SAPP] Pick point (Enter to export): "))
    (command "_.POINT" p)
    (command "_.TEXT" (list (+ (car p) 0.25) (+ (cadr p) 0.25)) h 0 (strcat pfx (itoa n)))
    (setq lst (cons (list (strcat pfx (itoa n)) (car p) (cadr p) (caddr p)) lst))
    (setq n (1+ n))
  )
  (if (and lst (setq fn (getfiled "Save SAPP CSV" "SAPP_Points.csv" "csv" 1)))
    (progn
      (setq f (open fn "w"))
      (write-line "PT,Easting,Northing,Elevation" f)
      (foreach r (reverse lst)
        (write-line
          (strcat (nth 0 r) ","
                  (rtos (nth 1 r) 2 4) ","
                  (rtos (nth 2 r) 2 4) ","
                  (rtos (nth 3 r) 2 4))
          f)
      )
      (close f)
      (princ (strcat "\\n[SAPP] Exported " (itoa (length lst)) " points."))
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SAPP].")(princ)`,
  },
  {
    id: 'saber-sapo',
    name: 'صابر سيرفاي: تصدير مجموعة نقاط POINT محددة دفعة واحدة',
    command: 'SAPO',
    fileName: 'Saber_SAPO_Points_Batch.lsp',
    cat: 'saber',
    desc: 'يجمع إحداثيات E, N, Z لجميع عناصر POINT التي تحددها ويصدرها مرتبة إلى ملف CSV جاهز للأجهزة المساحية.',
    usage: 'اكتب SAPO ← حدد النقاط المطلوبة ← اختر مسار حفظ ملف CSV.',
    code: `;; Saber Survey Style — SAPO (Export Selected POINTs)
(defun c:SAPO ( / ss i pt fn f)
  (if (and (setq ss (ssget '((0 . "POINT"))))
           (setq fn (getfiled "Save SAPO Points CSV" "SAPO_Points.csv" "csv" 1)))
    (progn
      (setq f (open fn "w") i 0)
      (write-line "PT,Easting,Northing,Elevation" f)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i)))))
        (write-line
          (strcat "PT" (itoa (1+ i)) ","
                  (rtos (car pt) 2 4) ","
                  (rtos (cadr pt) 2 4) ","
                  (rtos (caddr pt) 2 4))
          f)
        (setq i (1+ i))
      )
      (close f)
      (princ (strcat "\\n[SAPO] Exported " (itoa i) " POINT entities."))
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SAPO].")(princ)`,
  },
  {
    id: 'saber-sabl',
    name: 'صابر سيرفاي: استخراج إحداثيات البلوكات (Civil 3D / Blocks)',
    command: 'SABL',
    fileName: 'Saber_SABL_Blocks_CSV.lsp',
    cat: 'saber',
    desc: 'يستخرج إحداثيات نقاط الإدراج واسم كل بلوك (أعمدة، مناهيل، نقاط Civil 3D) إلى ملف CSV منسق.',
    usage: 'اكتب SABL ← حدد البلوكات المطلوبة ← احفظ ملف CSV.',
    code: `;; Saber Survey Style — SABL (Export Selected Blocks to CSV)
(defun c:SABL ( / ss i ed bname pt fn f)
  (if (and (setq ss (ssget '((0 . "INSERT"))))
           (setq fn (getfiled "Save SABL Blocks CSV" "SABL_Blocks.csv" "csv" 1)))
    (progn
      (setq f (open fn "w") i 0)
      (write-line "NO,BlockName,Easting,Northing,Elevation" f)
      (repeat (sslength ss)
        (setq ed (entget (ssname ss i))
              bname (cdr (assoc 2 ed))
              pt (cdr (assoc 10 ed)))
        (write-line
          (strcat (itoa (1+ i)) ","
                  bname ","
                  (rtos (car pt) 2 4) ","
                  (rtos (cadr pt) 2 4) ","
                  (rtos (caddr pt) 2 4))
          f)
        (setq i (1+ i))
      )
      (close f)
      (princ (strcat "\\n[SABL] Exported " (itoa i) " blocks."))
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SABL].")(princ)`,
  },
  {
    id: 'saber-sabr',
    name: 'صابر سيرفاي: رسم الحدود الخارجية لمجموعة نقاط مختارة',
    command: 'SABR',
    fileName: 'Saber_SABR_Points_Boundary.lsp',
    cat: 'saber',
    desc: 'يرسم مستطيل/حد خارجي محيط بجميع النقاط المختارة بسرعة لحصر حدود الرفع المساحي أو تقسيم اللوحات.',
    usage: 'اكتب SABR ← حدد النقاط أو العناصر ← يتم رسم الحد الخارجي تلقائياً.',
    code: `;; Saber Survey Style — SABR (Outer Boundary around Points/Objects)
(vl-load-com)
(defun c:SABR ( / ss i obj mn mx p1 p2 x0 y0 x1 y1 pad)
  (if (setq ss (ssget))
    (progn
      (setq pad (cond ((getreal "\\n[SABR] Boundary margin <1.0>: ")) (1.0))
            i 0)
      (repeat (sslength ss)
        (setq obj (vlax-ename->vla-object (ssname ss i)))
        (vla-getboundingbox obj 'mn 'mx)
        (setq p1 (vlax-safearray->list mn)
              p2 (vlax-safearray->list mx))
        (if (= i 0)
          (setq x0 (car p1) y0 (cadr p1) x1 (car p2) y1 (cadr p2))
          (setq x0 (min x0 (car p1)) y0 (min y0 (cadr p1))
                x1 (max x1 (car p2)) y1 (max y1 (cadr p2)))
        )
        (setq i (1+ i))
      )
      (command "_.RECTANG" (list (- x0 pad) (- y0 pad)) (list (+ x1 pad) (+ y1 pad)))
      (princ "\\n[SABR] Outer boundary created.")
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SABR].")(princ)`,
  },
  {
    id: 'saber-saenz',
    name: 'صابر سيرفاي: كتابة الإحداثيات والمناسيب (E, N, Z) للنقاط تلقائياً',
    command: 'SAENZ',
    fileName: 'Saber_SAENZ_Label_ENZ.lsp',
    cat: 'saber',
    desc: 'يكتب إحداثيات Easting و Northing والمنسوب Z بجانب كل نقطة POINT مختارة بتنسيق منظم وواضح للطباعة.',
    usage: 'اكتب SAENZ ← أدخل ارتفاع النص ← حدد النقاط المطلوبة.',
    code: `;; Saber Survey Style — SAENZ (Auto-Label E, N, Z on POINTs)
(defun c:SAENZ ( / h ss i pt str)
  (setq h (cond ((getreal "\\n[SAENZ] Text height <0.35>: ")) (0.35)))
  (if (setq ss (ssget '((0 . "POINT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i))))
              str (strcat "E=" (rtos (car pt) 2 3)
                          "\\PN=" (rtos (cadr pt) 2 3)
                          "\\PZ=" (rtos (caddr pt) 2 3)))
        (command "_.MTEXT" (list (+ (car pt) (* h 0.7)) (+ (cadr pt) (* h 0.7)))
                 "_H" h "_J" "_TL" "_W" (* h 14) str "")
        (setq i (1+ i))
      )
      (princ (strcat "\\n[SAENZ] Labeled " (itoa i) " points."))
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SAENZ].")(princ)`,
  },
  {
    id: 'saber-salb',
    name: 'صابر سيرفاي: كتابة المنسوب Z فقط بجانب مجموعة نقاط',
    command: 'SALB',
    fileName: 'Saber_SALB_Label_Z.lsp',
    cat: 'saber',
    desc: 'يكتب قيمة المنسوب (Elevation Z) فقط لكل نقطة 3D مختارة بشكل سريع ونظيف للخرائط المساحية والشبكية.',
    usage: 'اكتب SALB ← أدخل ارتفاع النص ← حدد النقاط.',
    code: `;; Saber Survey Style — SALB (Quick Elevation Z Labels)
(defun c:SALB ( / h ss i pt)
  (setq h (cond ((getreal "\\n[SALB] Text height <0.35>: ")) (0.35)))
  (if (setq ss (ssget '((0 . "POINT"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq pt (cdr (assoc 10 (entget (ssname ss i)))))
        (command "_.TEXT" (list (+ (car pt) (* h 0.5)) (+ (cadr pt) (* h 0.3))) h 0 (rtos (caddr pt) 2 3))
        (setq i (1+ i))
      )
      (princ (strcat "\\n[SALB] Placed " (itoa i) " elevation labels."))
    )
  )
  (princ)
)
(princ "\\nLoaded Saber Survey [SALB].")(princ)`,
  },
];

export const YQARCH_LISPS: ProLispItem[] = [
  {
    id: 'yq-ww',
    name: 'YQArch: رسم حوائط معمارية مزدوجة سريعة (WW)',
    command: 'WW',
    fileName: 'YQArch_WW_Wall.lsp',
    cat: 'yqarch',
    desc: 'بديل فوري لأمر WW في YQArch: يرسم حائطاً مزدوجاً بسماكة قابلة للتحديد مع سنتر متناسق على طبقة A-WALL.',
    usage: 'اكتب WW ← أدخل سماكة الحائط (مثلاً 0.20) ← انقر بداية ونهاية الحائط.',
    code: `;; YQArch Style — WW (Quick Double-Line Wall)
(defun c:WW ( / w half p1 p2 ang nx ny)
  (setq w (cond ((getreal "\\n[WW] Wall thickness <0.20>: ")) (0.20))
        half (/ w 2.0))
  (if (setq p1 (getpoint "\\n[WW] Wall start point: "))
    (while (setq p2 (getpoint p1 "\\n[WW] Next corner (Enter to finish): "))
      (setq ang (+ (angle p1 p2) (/ pi 2.0))
            nx (* half (cos ang))
            ny (* half (sin ang)))
      (command "_.LINE" (list (+ (car p1) nx) (+ (cadr p1) ny))
                        (list (+ (car p2) nx) (+ (cadr p2) ny)) "")
      (command "_.LINE" (list (- (car p1) nx) (- (cadr p1) ny))
                        (list (- (car p2) nx) (- (cadr p2) ny)) "")
      (setq p1 p2)
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [WW].")(princ)`,
  },
  {
    id: 'yq-ad',
    name: 'YQArch: رسم باب معماري بقوس فتح (AD)',
    command: 'AD',
    fileName: 'YQArch_AD_Door.lsp',
    cat: 'yqarch',
    desc: 'بديل سريع لأمر AD: يرسم ضلفة باب وقوس فتح بزاوية 90° حسب العرض واتجاه الفتح المطلوب.',
    usage: 'اكتب AD ← حدد مفصلة الباب ← حدد اتجاه الفتح ← أدخل العرض (مثلاً 0.90).',
    code: `;; YQArch Style — AD (Quick Architectural Door Symbol)
(defun c:AD ( / p1 p2 w ang pEnd pLeaf)
  (if (and (setq p1 (getpoint "\\n[AD] Door hinge point: "))
           (setq p2 (getpoint p1 "\\n[AD] Door direction: "))
           (setq w (cond ((getreal "\\n[AD] Door width <0.90>: ")) (0.90))))
    (progn
      (setq ang (angle p1 p2)
            pEnd (polar p1 ang w)
            pLeaf (polar p1 (+ ang (/ pi 2.0)) w))
      (command "_.LINE" p1 pLeaf "")
      (command "_.ARC" "_C" p1 pEnd pLeaf)
      (princ "\\n[AD] Door symbol drawn.")
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [AD].")(princ)`,
  },
  {
    id: 'yq-aw',
    name: 'YQArch: رسم شباك معماري قياسي (AW)',
    command: 'AW',
    fileName: 'YQArch_AW_Window.lsp',
    cat: 'yqarch',
    desc: 'بديل سريع لأمر AW: يرسم رمز الشباك المعماري بإطاره وخطي الزجاج بين نقطتين على الحائط.',
    usage: 'اكتب AW ← نقطة بداية الشباك ← نقطة النهاية ← سماكة الحائط.',
    code: `;; YQArch Style — AW (Quick Architectural Window Symbol)
(defun c:AW ( / p1 p2 w half ang nx ny)
  (if (and (setq p1 (getpoint "\\n[AW] Window start: "))
           (setq p2 (getpoint p1 "\\n[AW] Window end: "))
           (setq w (cond ((getreal "\\n[AW] Wall thickness <0.20>: ")) (0.20))))
    (progn
      (setq half (/ w 2.0)
            ang (+ (angle p1 p2) (/ pi 2.0))
            nx (* half (cos ang))
            ny (* half (sin ang)))
      (command "_.LINE" (list (+ (car p1) nx) (+ (cadr p1) ny))
                        (list (+ (car p2) nx) (+ (cadr p2) ny)) "")
      (command "_.LINE" (list (- (car p1) nx) (- (cadr p1) ny))
                        (list (- (car p2) nx) (- (cadr p2) ny)) "")
      (command "_.LINE" (list (+ (car p1) (* nx 0.2)) (+ (cadr p1) (* ny 0.2)))
                        (list (+ (car p2) (* nx 0.2)) (+ (cadr p2) (* ny 0.2))) "")
      (command "_.LINE" (list (- (car p1) (* nx 0.2)) (- (cadr p1) (* ny 0.2)))
                        (list (- (car p2) (* nx 0.2)) (- (cadr p2) (* ny 0.2))) "")
      (command "_.LINE" (list (+ (car p1) nx) (+ (cadr p1) ny))
                        (list (- (car p1) nx) (- (cadr p1) ny)) "")
      (command "_.LINE" (list (+ (car p2) nx) (+ (cadr p2) ny))
                        (list (- (car p2) nx) (- (cadr p2) ny)) "")
      (princ "\\n[AW] Window symbol drawn.")
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [AW].")(princ)`,
  },
  {
    id: 'yq-mj',
    name: 'YQArch: حساب وكتابة المساحة التراكمية للغرف (MJ)',
    command: 'MJ',
    fileName: 'YQArch_MJ_Area_Label.lsp',
    cat: 'yqarch',
    desc: 'أشهر أمر في YQArch: يحسب مساحة الأشكال المغلقة (غرف، قطع أراضٍ) ويكتب المساحة بالمتر المربع في منتصف كل شكل مع الإجمالي.',
    usage: 'اكتب MJ ← حدد البولي لاين المغلقة أو الدوائر ← Enter.',
    code: `;; YQArch Style — MJ (Accumulate Area & Place Label)
(vl-load-com)
(defun c:MJ ( / h ss i obj ar tot mn mx p1 p2 cx cy)
  (setq h (cond ((getreal "\\n[MJ] Label text height <0.45>: ")) (0.45))
        tot 0.0 i 0)
  (if (setq ss (ssget '((0 . "LWPOLYLINE,POLYLINE,CIRCLE"))))
    (progn
      (repeat (sslength ss)
        (setq obj (vlax-ename->vla-object (ssname ss i))
              ar (vlax-get-property obj 'Area)
              tot (+ tot ar))
        (vla-getboundingbox obj 'mn 'mx)
        (setq p1 (vlax-safearray->list mn)
              p2 (vlax-safearray->list mx)
              cx (/ (+ (car p1) (car p2)) 2.0)
              cy (/ (+ (cadr p1) (cadr p2)) 2.0))
        (command "_.TEXT" "_J" "_MC" (list cx cy) h 0 (strcat (rtos ar 2 2) " m2"))
        (setq i (1+ i))
      )
      (alert (strcat "[MJ] Count: " (itoa i) "\\nTotal Area = " (rtos tot 2 3) " m2"))
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [MJ].")(princ)`,
  },
  {
    id: 'yq-zb',
    name: 'YQArch: كتابة إحداثيات الموقع بسهم قياسي (ZB)',
    command: 'ZB',
    fileName: 'YQArch_ZB_Coordinates.lsp',
    cat: 'yqarch',
    desc: 'بديل سريع لأمر ZB في YQArch: يضع سهماً ويكتب إحداثيات X / Y (E / N) عند أي نقطة تنقر عليها.',
    usage: 'اكتب ZB ← انقر على النقطة ← انقر مكان النص.',
    code: `;; YQArch Style — ZB (Quick Site Coordinate Leader)
(defun c:ZB ( / p tp str)
  (while (setq p (getpoint "\\n[ZB] Pick coordinate point (Enter to stop): "))
    (setq tp (getpoint p "\\n[ZB] Label location: ")
          str (strcat "X=" (rtos (car p) 2 3) "\\PY=" (rtos (cadr p) 2 3)))
    (if tp
      (command "_.LEADER" p tp "" str "")
      (command "_.MTEXT" p "_H" 0.35 "_J" "_TL" "_W" 4 str "")
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [ZB].")(princ)`,
  },
  {
    id: 'yq-zz',
    name: 'YQArch: عمل قناع إخفاء سريع Wipeout (ZZ)',
    command: 'ZZ',
    fileName: 'YQArch_ZZ_QuickWipeout.lsp',
    cat: 'yqarch',
    desc: 'ينشئ قناع Wipeout لإخفاء الخطوط أسفل النصوص أو الرموز المعمارية بضغطة واحدة.',
    usage: 'اكتب ZZ ← حدد ركني المنطقة ← Enter.',
    code: `;; YQArch Style — ZZ (Quick Rectangular Wipeout Mask)
(defun c:ZZ ( / p1 p2)
  (if (and (setq p1 (getpoint "\\n[ZZ] First corner: "))
           (setq p2 (getcorner p1 "\\n[ZZ] Opposite corner: ")))
    (progn
      (command "_.WIPEOUT"
        (list (car p1) (cadr p1))
        (list (car p2) (cadr p1))
        (list (car p2) (cadr p2))
        (list (car p1) (cadr p2))
        "")
      (princ "\\n[ZZ] Wipeout mask created.")
    )
  )
  (princ)
)
(princ "\\nLoaded YQArch Quick [ZZ].")(princ)`,
  },
  {
    id: 'yq-tw',
    name: 'YQArch: قص وتنظيف تقاطعات الحوائط (TW)',
    command: 'TW',
    fileName: 'YQArch_TW_TrimWall.lsp',
    cat: 'yqarch',
    desc: 'اختصار فوري لأمر Trim مع تحديد الكل لتنظيف تقاطعات الحوائط والخطوط بضغطة واحدة.',
    usage: 'اكتب TW ثم انقر على أجزاء الحوائط الزائدة لقصها.',
    code: `;; YQArch Style — TW (Quick Wall Trim All)
(defun c:TW ()
  (command "_.TRIM" "")
  (princ)
)
(princ "\\nLoaded YQArch Quick [TW].")(princ)`,
  },
];

export const YQARCH_CHEATSHEET: Array<{ cmd: string; desc: string }> = [
  { cmd: 'yq_lang', desc: 'تغيير لغة الإضافة الأصلية إلى الإنجليزية (English)' },
  { cmd: 'WW', desc: 'رسم الحوائط المعمارية المزدوجة تلقائياً' },
  { cmd: 'TW', desc: 'تنظيف وقص تقاطعات الحوائط' },
  { cmd: 'AD', desc: 'فتح وإدراج باب داخل الحائط تلقائياً' },
  { cmd: 'AW', desc: 'فتح وإدراج شباك داخل الحائط تلقائياً' },
  { cmd: 'MJ', desc: 'حساب وكتابة مساحة الغرف التراكمية (m²)' },
  { cmd: 'ZB', desc: 'كتابة إحداثيات الموقع X / Y بضغطة واحدة' },
  { cmd: 'ZZ', desc: 'إضافة قناع Wipeout لإخفاء الخطوط بالخلفية' },
  { cmd: 'DD', desc: 'كتابة أبعاد معمارية سريعة ومتسلسلة' },
  { cmd: 'EQ', desc: 'توزيع وتقسيم خطوط أو عناصر بمسافات متساوية' },
];
