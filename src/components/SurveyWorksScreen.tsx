import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Route,
  Building2,
  Landmark,
  Wrench,
  Search,
  CheckCircle2,
  AlertTriangle,
  Calculator,
  ChevronDown,
  ChevronUp,
  Ruler,
} from 'lucide-react';
import { ScreenHeader } from './UiPrimitives';

type WorkId = 'sewage' | 'roads' | 'construction' | 'bridges' | 'steel';

interface WorkStage {
  title: string;
  details: string[];
}

interface WorkDiscipline {
  id: WorkId;
  title: string;
  shortTitle: string;
  subtitle: string;
  icon: React.ReactNode;
  instruments: string[];
  stages: WorkStage[];
  formulas: Array<{ label: string; eq: string; note: string }>;
  tolerances: Array<{ item: string; limit: string }>;
  mistakes: string[];
  tips: string[];
}

const SURVEY_WORKS: WorkDiscipline[] = [
  {
    id: 'sewage',
    title: 'أعمال مساحة الصرف الصحي والمياه',
    shortTitle: 'الصرف',
    subtitle: 'المطابق (Manholes)، الميول، مناسيب قاع الماسورة (IL)، الفرشات واختبارات الخطوط والرفع النهائي',
    icon: <Droplets className="w-5 h-5" />,
    instruments: ['Total Station', 'ميزان قامة / Laser Level', 'ليزر مواسير (Pipe Laser)', 'شريط قياس صلب', 'GPS RTK'],
    stages: [
      {
        title: '1. تثبيت الروبيرات (BM) ومراجعة لوحة البروفايل (Profile)',
        details: [
          'انقل واستوثق من روبيرين ثابتين (BM1, BM2) خارج نطاق الحفر وأغلق الميزانية بينهما بدقة ≤ ±5 مم√ك.',
          'راجع جميع بيانات كل مطبق (Manhole): رقم المطبق، الإحداثيات (E, N)، منسوب الأرض الطبيعية (NGL)، منسوب الغطاء التصميمي (CL / Rim Level)، منسوب القاع (IL In / IL Out)، قطر الماسورة، ونوعها (UPVC / HDPE / GRP / خرسانة مسلحة).',
          'تحقق من اتجاه الجريان (Flow Direction) ومن وجود فرق السقوط (Drop) بين ماسورة الدخول والخروج عند اختلاف المناسيب أو القطر (Crown-to-Crown).',
        ],
      },
      {
        title: '2. توقيع مسار الخط ومراكز المطابق (Layout & Offsets)',
        details: [
          'وقّع مركز كل مطبق بدقة بالتوتال ستيشن وضع 4 أوتاد خارجية (Offset Stakes) على جانبي الخط بمسافة ثابتة (مثلاً 2.0 م أو 3.0 م يمين ويسار) حتى لا تضيع النقطة أثناء الحفر.',
          'ارسم عرض الحفر المطلوب (Trench Width = قطر الماسورة + 2 × 0.30 م كحد أدنى حسب المواصفات والميول الجانبية أو السند Shoring).',
          'استلم أماكن تقاطعات المرافق القائمة (كهرباء، غاز، اتصالات، مياه) ووثق مناسيبها الفعلية قبل تعميق الحفر.',
        ],
      },
      {
        title: '3. استلام منسوب قاع الحفر والفرشة الرملية/الحصوية (Bedding)',
        details: [
          'احسب منسوب قاع الحفر = منسوب قاع الماسورة الخارجي (IL - سمك جدار الماسورة) - سمك الفرشة (عادة 15 إلى 20 سم رمل نظيف أو سن/زلط مدرج).',
          'تأكد من قراءة سطح الميزان (HI) واحسب قراءة القامة المطلوبة (Target Staff Reading = HI - المنسوب المطلوب) مع أخذ قراءة كل 5 إلى 10 أمتار.',
          'بعد فرد ودك الفرشة (95% دك)، استلم منسوب سطح الفرشة الفعلي ليكون مطابقاً تماماً لأسفل الماسورة الخارجي مع عمل تجويف للراس (Bell Hole) حتى ترتكز الماسورة بكامل طولها.',
        ],
      },
      {
        title: '4. تركيب المواسير وضبط الميل (Pipe Laying & Pipe Laser)',
        details: [
          'انصب جهاز Pipe Laser داخل المطبق السفلي موجهاً نحو المطبق العلوي وأدخل قيمة الميل بدقة (Slope % أو 1:X) وتحقق من اتجاه الانحراف بالمنظار أو التوتال ستيشن.',
          'عند عدم توفر Pipe Laser استخدم طريقة الشواخص والخيوط (Sight Rails / Boning Rods) أو ميزان القامة على بداية ومنتصف ونهاية كل ماسورة.',
          'استلم منسوب قاع الماسورة الداخلي (Invert Level) فعلياً بعد وضع كل ماسورة أو كل 6 أمتار ومراجعتها قبل الردم الجزئي (Haunching).',
        ],
      },
      {
        title: '5. تنفيذ واستلام المطابق والغطاء (Manholes & As-Built)',
        details: [
          'استلم قاع المطبق (Benching / Channeling) بزاوية وانسيابية مطابقة لدخول وخروج المواسير، وتأكد من استقامة حوائط المطبق أو الحلقات الخرسانية الجاهزة.',
          'اضبط منسوب الشنبر والغطاء (Cover / Frame Level) ليكون مطابقاً تماماً لمنسوب الأسفلت أو الرصف النهائي (FRL) مع ميل الشارع العرضي.',
          'بعد اختبار التسرب (Water / Air Test) والردم على طبقات 25–30 سم، نفّذ رفعاً مساحياً نهائياً (As-Built Survey) لكل مطبق ووصلة منزلية وسلّمه بصيغة DXF/SDR/CSV.',
        ],
      },
    ],
    formulas: [
      { label: 'حساب منسوب القاع عند مسافة d', eq: 'IL(d) = IL_start - (Slope% / 100) × d', note: 'النزول في اتجاه الجريان (بالسالب)' },
      { label: 'حساب نسبة الميل (%)', eq: 'Slope% = ((IL_in - IL_out) / L) × 100', note: 'L هي المسافة الأفقية بين مركزي المطبقين' },
      { label: 'قراءة القامة المطلوبة', eq: 'FS = HI - Target Level', note: 'HI = BM + BS (قراءة المؤخرة)' },
      { label: 'عمق الحفر الكلي', eq: 'Depth = NGL - (IL - t_wall - t_bedding)', note: 'للحصر وحساب كميات الحفر والردم' },
    ],
    tolerances: [
      { item: 'منسوب قاع الماسورة (Invert Level)', limit: '±3 مم إلى ±5 مم (حسب القطر)' },
      { item: 'استقامة الخط الأفقية (Alignment)', limit: '±10 مم إلى ±15 مم' },
      { item: 'منسوب غطاء المطبق مع الأسفلت (CL)', limit: '±3 مم (بدون تدرج أو هبوط)' },
      { item: 'إقفال الميزانية على الروبيرات', limit: '≤ ±5√K مم (K بالكيلومتر)' },
    ],
    mistakes: [
      'الخلط بين المنسوب الداخلي لقاع الماسورة (IL) ومنسوب أسفل الماسورة الخارجي (Bottom of Pipe) — يسبب خطأ بمقدار سمك الجدار!',
      'عدم خصم سمك الفرشة الرملية (15–20 سم) عند استلام منسوب قاع الحفر.',
      'وضع أوتاد المحور داخل منطقة الحفر فتضيع مع أول كباش حفار (دائماً اعمل Offsets خارج الحفر).',
      'تركيب المواسير في الاتجاه العكسي للميل أو نسيان فرق الهبوط (Drop) عند اتصال فرع عميق بخط رئيسي.',
    ],
    tips: [
      'تحقق من قراءة الميزان بضربة تحقق (Check Shot) على روبير معلوم في بداية كل وردية ومنتصفها.',
      'سجّل كل نقطة رفع (As-Built) بكود واضح مثل: MH، INV_IN، INV_OUT، CL، WM، لتسهيل التصدير لـ SDR وAutoCAD.',
    ],
  },
  {
    id: 'roads',
    title: 'أعمال مساحة الطرق والأسفلت',
    shortTitle: 'الطرق',
    subtitle: 'المحاور، المحطات (Chainage)، القطاعات العرضية، الميول العرضية، طبقات التأسيس والأسفلت والبردورات',
    icon: <Route className="w-5 h-5" />,
    instruments: ['Total Station', 'GPS RTK', 'ميزان قامة / Digital Level', 'عجلة قياس', 'أوتاد وخيوط شد'],
    stages: [
      {
        title: '1. دراسة التصميم وتوقيع المحور والمحطات (Alignment & Stations)',
        details: [
          'استخرج جدول المحاور (Centerline E, N)، عناصر المنحنيات الأفقية (PC, PT, PI, R, Lc, Spiral)، والبروفايل الطولي (PVI, PVC, PVT, K-Value).',
          'ثبت شبكة ثوابت أرضية (Control Points / Traverse) كل 250–500 متر على جانبي الطريق خارج حدود الحفر والردم وصححها بدقة.',
          'وقّع محور الطريق (CL) وحدود الحفر والردم (Catch Points / Slope Stakes) كل 20 أو 25 متراً في الأجزاء المستقيمة، وكل 10 أمتار في المنحنيات الضيقة.',
        ],
      },
      {
        title: '2. رفع الأرض الطبيعية (NGL) وحساب كميات الحفر والردم',
        details: [
          'ارفع قطاعات عرضية للأرض الطبيعية (NGL Cross-Sections) على يمين ويسار المحور بعرض يتجاوز حرم الطريق بـ 5–10 أمتار، كل 20 أو 25 متراً.',
          'أدخل البيانات في Civil 3D أو برنامج المساحة لعمل سطح (EG Surface) ومقارنته بسطح التصميم (FG Surface) لحساب كميات القطع (Cut) والردم (Fill).',
          'وقّع نقاط حدود الميول الجانبية (Toe / Crest of Slope) مع كتابة قيمة القطع أو الردم (C=1.45 / F=0.82) على كل وتد.',
        ],
      },
      {
        title: '3. طبقات الجسم الترابي (Subgrade, Subbase & Basecourse)',
        details: [
          'استلم قاع التربة الطبيعية (Formation / Subgrade) على 5 نقاط بكل قطاع: المحور (CL)، منتصف الحارة يمين ويسار، وحافة الطريق يمين ويسار.',
          'تأكد من الميل العرضي (Crown / Normal Camber عادة -2% إلى -2.5% أو Superelevation بالمنحنيات حتى 6–8%).',
          'انزل بأوتاد المناسيب (Blue Tops / Grade Stakes) لكل طبقة: تأسيس (Subgrade)، ثم طبقة أساس مساعد (Subbase، طبقات ≤ 20–25 سم)، ثم طبقة الأساس (Basecourse / السن).',
          'نفذ اختبارات الدمك (FDT / Sand Cone / Nuclear Gauge) ومراجعة السماكة الفعلية لكل طبقة بطرح منسوب السطح السفلي من العلوي.',
        ],
      },
      {
        title: '4. البردورات والجزر الوسطية وأعمال الصرف السطحي',
        details: [
          'وقّع خط البردورة (Kerbstone Offset) وحافة الأسفلت مع وضع مناسيب كل 10 أمتار في المستقيم وكل 5 أمتار في الدورانات (Radii).',
          'تحقق من استمرارية الميل الطولي للبردورة (≥ 0.3% - 0.5%) وتوجيه المياه نحو مصافي الأمطار (Gully Traps / Catch Basins).',
        ],
      },
      {
        title: '5. الرش والطبقات الأسفلتية (Prime Coat, Binder & Wearing)',
        details: [
          'قبل رش طبقة التشريب (MC-1 Prime Coat) تأكد من استلام مناسيب وسماكة طبقة الأساس بالكامل وتنظيف السطح من الأتربة.',
          'حدد ارتفاعات الأسلاك أو علامات الرصف (Stringline / Paver Sensor) لطبقة الرابط (Binder Course مثلاً 6–8 سم) ثم الطبقة السطحية (Wearing Course مثلاً 4–5 سم).',
          'ارفع As-Built للطبقة السطحية النهائية وميولها العرضية (Cross-Fall) للتحقق من عدم وجود أي تجمعات مياه (Ponding).',
        ],
      },
    ],
    formulas: [
      { label: 'منسوب حافة الطريق (Camber)', eq: 'RL_edge = RL_CL - (W / 2) × (Camber% / 100)', note: 'للميل الطبيعي للخارج (Crown)' },
      { label: 'منسوب منحدرات القطع والردم', eq: 'Catch Offset = d + H × (1 / slope)', note: 'مثال: ميل 2H:1V يعني ضرب الارتفاع H × 2' },
      { label: 'حساب سمك الطبقة المنفذة', eq: 'Thickness = RL_top - RL_bottom', note: 'في نفس النقطة (Station + Offset)' },
      { label: 'كمية الحفر/الردم بين قطاعين', eq: 'V = ((A₁ + A₂) / 2) × L', note: 'طريقة متوسط المساحات (End Area)' },
    ],
    tolerances: [
      { item: 'منسوب طبقة التأسيس (Subgrade)', limit: '±20 مم إلى ±25 مم' },
      { item: 'منسوب طبقة الأساس المساعد (Subbase)', limit: '±15 مم إلى ±20 مم' },
      { item: 'منسوب طبقة الأساس (Basecourse)', limit: '±10 مم إلى ±15 مم' },
      { item: 'منسوب الطبقة السطحية (Wearing Course)', limit: '±5 مم إلى ±6 مم' },
      { item: 'الميل العرضي (Cross-Slope)', limit: '±0.2% من التصميم' },
    ],
    mistakes: [
      'إهمال رفع الأرض الطبيعية (NGL) قبل بدء الحفر، مما يضيع حقوق المقاول أو الاستشاري في حصر الكميات.',
      'عدم تطبيق الرفع الجانبي (Superelevation) أو تطبيقه بالاتجاه المعاكس داخل المنحنيات الأفقية.',
      'استلام نقطة واحدة فقط على المحور وإهمال حواف الطريق ومناطق تصريف المياه.',
    ],
    tips: [
      'ارفع منسوب كل نقطة بنفس الإحداثيات (Station & Offset) في جميع الطبقات لتقارن السماكات أوتوماتيكياً بملف إكسل.',
      'استخدم أوتاد خشبية مدهونة بألوان مختلفة لكل طبقة لتجنب خلط الفنيين في الموقع.',
    ],
  },
  {
    id: 'construction',
    title: 'أعمال مساحة الإنشاءات والمباني',
    shortTitle: 'الإنشاءات',
    subtitle: 'الروبير والخنزيرة، المحاور، القواعد العادية والمسلحة، شاقولية الأعمدة، الأسقف، المصاعد والواجهات',
    icon: <Building2 className="w-5 h-5" />,
    instruments: ['Total Station', 'ميزان قامة', 'ليزر خطي (Cross-Line Laser)', 'بلبل شاقولي', 'شريط قياس معاير'],
    stages: [
      {
        title: '1. تسليم الموقع وإنشاء الروبيرات وشبكة الثوابت',
        details: [
          'استلم حدود الأرض (Plot Corners) من المالك أو الجهاز ووقّعها فعلياً وقارن الأطوال والأوتار والزوايا باللوحة المساحية.',
          'أنشئ روبيرين دائمين (BM1, BM2) على منشآت ثابتة قريبة أو قواعد خرسانية عميقة خارج نطاق الحفر وانقل المنسوب الصفر المعماري (±0.00).',
          'ثبت نقطتين أو أكثر كـ Control Points للتوتال ستيشن بحيث ترى كامل المشروع بوضوح.',
        ],
      },
      {
        title: '2. الخنزيرة (الريجة) وتوقيع المحاور والحفر',
        details: [
          'ارسم حدود الحفر مع زيادة رفرفة (مثلاً 1.0 م من كل جانب) لحركة النجارين وأعمال العزل، ثم استلم منسوب قاع الحفر على شبكة 5×5 م.',
          'شدّ الخنزيرة (الريجة) على ارتفاع أفقي موحد أعلى من منسوب الميدات/القواعد وأبعدها عن الحفر بمسافة 1.5 إلى 2.0 م.',
          'وقّع جميع المحاور الأفقية والرأسية (A, B, C / 1, 2, 3) بالتوتال ستيشن وتأكد من صحة الزوايا القائمة باستخدام الأوتار (فيثاغورث: 3-4-5 أو الوترين المتساويين).',
        ],
      },
      {
        title: '3. القواعد العادية (PC) والمسلحة (RC) والميدات',
        details: [
          'وقّع أركان القواعد العادية واستلم منسوب ظهرها (Top of PC) باستخدام الميزان بدقة ±5 مم قبل الصب.',
          'بعد صب العادية، وقّع أركان القواعد المسلحة ومراكز الأعمدة (Column Centers / Starters) باستخدام علامات ثابتة ودقيقة أو مسامير صلب.',
          'تحقق من منسوب ظهر القاعدة المسلحة ومنسوب ظهر الميدات (Tie Beams) وفتحات الصرف والميكانيكا المارة بها.',
        ],
      },
      {
        title: '4. شاقولية الأعمدة والحوائط الخرسانية (Plumbness)',
        details: [
          'بعد تقوية نجارة الأعمدة (الشدة)، قِس إحداثيات وجه العمود من أسفل وأعلى (أو نقطتين متعاكستين) بالتوتال ستيشن بدون عاكس (Reflectorless) للتأكد من الشاقولية.',
          'اكتب مقاس الانحراف لكل عمود (dE, dN) بوحدة المليمتر واضبط الشدات قبل الصب مباشرة ثم أعد التحقق أثناء أو بعد الصب.',
          'لمناطق المصاعد والسلالم، انقل نقطتين مرجعيتين ثابتتين (Offset Box / Floor Opening Transfer) من الدور الأرضي للأدوار العليا لمنع تراكم الخطأ.',
        ],
      },
      {
        title: '5. الأسقف والكمرات والتشطيبات والواجهات',
        details: [
          'انقل منسوب الشرب (1.00 م فوق منسوب التشطيب FFL) على كل الأعمدة الداخلية والخارجية بدقة ميزان القامة أو الليزر.',
          'استلم منسوب قاع شدة السقف والكمرات (Soffit Level) مع مراجعة سقوط الحمامات والبلكونات ومنسوب ظهر البلاطة النهائي (Top of Slab).',
          'في الواجهات المعمارية (Curtain Wall / Cladding) وقّع محاور التثبيت الرأسية والأفقية من الثوابت الرئيسية لكل واجهة.',
        ],
      },
    ],
    formulas: [
      { label: 'تحقيق الزاوية القائمة (الوتر)', eq: 'Diagonal = √(L² + W²)', note: 'يجب تساوي القطرين تماماً في المستطيل' },
      { label: 'منسوب الشرب على الأعمدة', eq: 'Meter Mark = FFL + 1.000 m', note: 'مرجع موحد لجميع التشطيبات والأبواب' },
      { label: 'سماكة السقف الخرساني', eq: 'Slab Thickness = TOS - Soffit Level', note: 'TOS: ظهر الخرسانة، Soffit: أسفل البلاطة' },
    ],
    tolerances: [
      { item: 'موقع محور العمود في الخطة (X, Y)', limit: '±5 مم (أو ±3 مم بالهياكل الدقيقة)' },
      { item: 'شاقولية العمود لكل دور (Plumbness)', limit: '≤ 5 مم (أو H/1000 أيهما أقل)' },
      { item: 'منسوب قاع/ظهر القواعد والأسقف', limit: '±5 مم إلى ±10 مم' },
      { item: 'شاقولية بئر المصعد على كامل الارتفاع', limit: '≤ ±10 مم إلى ±15 مم' },
    ],
    mistakes: [
      'الاعتماد على نقل المحاور بالخيط فقط من دور لدور — يؤدي إلى تراكم خطأ (Drift) قد يصل إلى عدة سنتيمترات في الأدوار العليا!',
      'عدم أخذ مسمار مرجعي على العادية لمراجعة الحداد بعد وضع الحديد وقبل تقفيل النجارة.',
      'تجاهل فرق منسوب التشطيب (FFL) عن الخرسانة (SSL) عادة 10–15 سم عند تأسيس السباكة والكهرباء والأبواب.',
    ],
    tips: [
      'ثبت نقطتين مرجعيتين معكوستين في فتحات السقف (Laser/Optical Transfer) عند كل دور لنقل نفس المحاور بدقة الأرضي.',
      'راجع أبعاد جميع الغرف والفتحات الكبرى (المناور، المصاعد، السلالم) مباشرة بعد فك الشدة.',
    ],
  },
  {
    id: 'bridges',
    title: 'أعمال مساحة الكباري والأنفاق',
    shortTitle: 'الكباري',
    subtitle: 'الخوازيق (Piles)، القواعد والوسائد، الأعمدة (Piers)، كراسي التحميل (Bearings)، الكمرات، التحدب (Camber) وفواصل التمدد',
    icon: <Landmark className="w-5 h-5" />,
    instruments: ['Total Station (دقة 1″–2″)', 'Digital Level (ميزان إلكتروني)', 'GPS RTK / Static', 'عاكس ميني (Mini Prism)'],
    stages: [
      {
        title: '1. إنشاء شبكة تحكم جيوديسية خاصة بالكوبري (Bridge Control Network)',
        details: [
          'أنشئ شبكة مغلقة (Primary Traverse / GPS Static) من 4 إلى 6 نقاط خرسانية محمية على ضفتي الكوبري أو جانبيه، بدقة نسبية عالية جداً.',
          'اربط كل نقاط الشبكة بميزانية دقيقة مغلقة (Precise Leveling) باستخدام ميزان إلكتروني وقامة إنفار/باركود.',
          'تحقق من معامل المقياس (Combined Scale Factor) بين الإحداثيات الشبكية (Grid) والمسافات الأرضية الحقيقية (Ground) — مهم جداً في الكباري الطويلة!',
        ],
      },
      {
        title: '2. الخوازيق (Piles) وهامات الخوازيق (Pile Caps)',
        details: [
          'وقّع مركز كل خازوق وأوتاد مساعدة خارجية (Offset Pins) قبل وقوف ماكينة الحفر (CFA / Rotary).',
          'تحقق من شاقولية الكيسنج (Casing) وموقع الخازوق الفعلي أثناء التنفيذ، وبعد التكسير ارفع As-Built لكل خازوق لحساب أي ترحيل (Eccentricity).',
          'استلم حدود ومنسوب ظهر هامة الخازوق (Pile Cap) بعد صب العادية وتأكد من ربطها مع محاور الكوبري.',
        ],
      },
      {
        title: '3. الأعمدة (Piers) والأكتاف (Abutments) والكراسي (Bearing Pedestals)',
        details: [
          'استلم نجارة العمود والكاب (Pier Cap) بالتوتال ستيشن بدقة مليمترية (شاقولية واستقامة رأسية على محور الكوبري).',
          'المرحلة الأكثر حساسية: استلم مناسيب ومواقع كراسي التحميل (Pedestals / Bearing Seats) ومسامير التثبيت بدقة فائقة (±1 إلى ±2 مم) ومراجعة الميل العرضي والطولي لسطح المقعد.',
          'تأكد من منسوب الجراوت غير القابل للانكماش (Non-Shrink Grout) أسفل ركائز التحميل (Elastomeric / Pot Bearings).',
        ],
      },
      {
        title: '4. الكمرات (Girders) وبلاطة الكوبري والتحدب (Camber)',
        details: [
          'وقّع محاور ومحطات الكمرات مسبقة الصب أو المعدنية (Precast / Steel Box Girders) على الركائز وتأكد من المسافات الصافية بينها.',
          'ارفع البروفايل الفعلي لظهر كل كمرة قبل وبعد الصب لمطابقة قيمة التحدب التصميمي (Camber) المتوقعة نتيجة الأحمال الميتة (Dead Load Deflection).',
          'استلم منسوب حافة الكوبري (Deck Edge)، الميول العرضية، ومكان فواصل التمدد (Expansion Joints) حسب درجة الحرارة وقت التركيب.',
        ],
      },
      {
        title: '5. الرصد الإنشائي واختبار التحميل (Load Test & Settlement)',
        details: [
          'ركب أهداف قياس عاكسة (Reflective Targets / Prisms) في منتصف كل بحر (Mid-Span) وعلى الأعمدة لمراقبة الهبوط (Deflection & Settlement).',
          'خذ قراءات الصفر (Base Reading) قبل التحميل ثم أثناء التحميل الكامل وبعد رفع الأحمال للتأكد من عودة المنشأ لوضعه المرن المسموح.',
        ],
      },
    ],
    formulas: [
      { label: 'تحويل مسافة الشبكة للأرضية', eq: 'Ground Dist = Grid Dist / CSF', note: 'CSF = معامل المقياس المركب (Scale × Elevation)' },
      { label: 'منسوب قاع/ظهر البلاطة بالتحدب', eq: 'RL_form = RL_design + Camber - Defl', note: 'يتم ضبط الشدة على المنسوب مضافاً له التحدب' },
      { label: 'إزاحة فاصل التمدد الحراري', eq: 'ΔL = α × L × ΔT', note: 'للخرسانة α ≈ 10×10⁻⁶ ، للحديد α ≈ 12×10⁻⁶ /°م' },
    ],
    tolerances: [
      { item: 'موقع مركز الخازوق المنفذ (Pile Deviation)', limit: '≤ 50–75 مم (حسب القطر والكود)' },
      { item: 'منسوب وسائد التحميل (Bearing Pedestal)', limit: '±1 مم إلى ±2 مم' },
      { item: 'المسافة الأفقية بين ركائز الكوبري', limit: '±2 مم إلى ±3 مم' },
      { item: 'منسوب ظهر البلاطة النهائي (Deck Slab)', limit: '±5 مم إلى ±8 مم' },
      { item: 'استقامة وميل فواصل التمدد', limit: '±2 مم' },
    ],
    mistakes: [
      'إهمال معامل المقياس (Scale Factor) في الكباري الممتدة لمئات الأمتار — ينتج فرقاً واضحاً في أطوال الكمرات الجاهزة!',
      'عدم تعديل فتحة فاصل التمدد (Expansion Joint Gap) طبقاً لدرجة حرارة الهواء وقت التثبيت.',
      'الاعتماد على عاكس قياسي كبير بدلاً من عاكس ميني (Mini Prism) عند ضبط وسائد التحميل الدقيقة.',
    ],
    tips: [
      'نفّذ أرصاد الضبط الحرجة (Pedestals, Girders, Expansion Joints) في الصباح الباكر قبل تمدد الشمس الحراري.',
      'احتفظ بملف رصد مرجعي دوري لكل عمود وكمرة لتوثيق أي حركة أو هبوط لحظياً.',
    ],
  },
  {
    id: 'steel',
    title: 'أعمال مساحة المنشآت المعدنية (الستيل)',
    shortTitle: 'الستيل',
    subtitle: 'جوايط التثبيت (Anchor Bolts)، القواعد المعدنية (Base Plates)، شاقولية الأعمدة، الجمالونات (Rafters) ومجاري الكرينات',
    icon: <Wrench className="w-5 h-5" />,
    instruments: ['Total Station (دقة 1″–2″)', 'Digital / Optical Level', 'Mini Prism & Magnetic Target', 'ميزان مياه رقمي', 'شريط صلب معاير'],
    stages: [
      {
        title: '1. ضبط وتثبيت جوايط التثبيت (Anchor Bolts & Templates)',
        details: [
          'استلم أماكن الجوايط باستخدام شبلونة حديدية (Steel Template) مثبتة جيداً في الشدة الخشبية — لا تعتمد على التثبيت العشوائي في الحديد.',
          'اضبط محور ومقاسات كل مجموعة جوايط بدقة عالية (الخطأ المسموح بين جوايط القاعدة الواحدة ≤ ±1–2 مم).',
          'تحقق من منسوب قمة كل جاويط وطول الجزء البارز (Projection) وأفقية المسامير قبل صب الخرسانة مباشرة وأثناء الصب.',
        ],
      },
      {
        title: '2. الرفع المساحي بعد الصب وضبط الصواميل (Leveling Nuts & Grout)',
        details: [
          'بعد فك الخرسانة ارفع إحداثيات ومناسيب كل جاويط فعلياً (As-Built) وطابقها مع فتحات الـ Base Plate بالمصنع قبل وصول الشحنة إن أمكن!',
          'ارسم منسوب الجراوت (Grout Top Level) بدقة واضبط منسوب الصواميل السفلية (Leveling Nuts) أو الشيمز (Shims) أسفل القاعدة المعدنية بدقة ±1 مم.',
        ],
      },
      {
        title: '3. تركيب وضبط شاقولية الأعمدة والكمرات (Columns & Rafters)',
        details: [
          'بعد تركيب الفريم الأول وتثبيت الشدادات (Bracing)، اضبط شاقولية كل عمود في اتجاهين متعامدين (X و Y) باستخدام جهازين توتال ستيشن أو من موضعين متعامدين.',
          'راقب انضباط المحاور الطولية للمنشأ بالكامل (Grid Alignment) في نقطة الصفر وأعلى العمود (Eave / Corbel Level).',
          'اضبط ارتفاع وميل الرافترز (Rafters) والتحدب التصميمي في منتصف البحر (Ridge / Apex) قبل تشديد المسامير النهائي (Final Torque).',
        ],
      },
      {
        title: '4. ضبط مجاري الكرينات (Crane Runway Beams & Rails)',
        details: [
          'من أدق أعمال المساحة على الإطلاق! قِس المسافة الصافية بين محوري القضيبين (Rail Span) في كل عمود على طول الهنجر.',
          'تحقق من الاستقامة الأفقية (Straightness) ومنسوب أعلى القضيب (Top of Rail Level) وفرق المنسوب بين القضيبين المقابلين في نفس المحور.',
          'تأكد من تطابق محور القضيب مع محور الكوربيل/العمود (Eccentricity) لمنع انحراف أو احتكاك عجلات الونش العلوي.',
        ],
      },
      {
        title: '5. الفحص النهائي بعد الشد والتوثيق (Final Torque & As-Built)',
        details: [
          'بعد إتمام جميع أعمال اللحام والشد النهائي للمسامير (High-Strength Bolts) والشدادات، أعد قياس شاقولية الأعمدة وارتفاع الرافترز.',
          'سجل القيم النهائية في تقرير فحص هندسي (Alignment Sheet) موضحاً به رمز العمود والانحراف الفعلي بالملليمتر في اتجاهي X و Y.',
        ],
      },
    ],
    formulas: [
      { label: 'سماحية شاقولية العمود المعدني', eq: 'Δ_allow = H / 500 إلى H / 1000', note: 'حسب مواصفات AISC / المشروع (عادة ≤ 6–10 مم)' },
      { label: 'طول بروز الجاويط فوق الخرسانة', eq: 'Proj = t_grout + t_baseplate + t_washer + t_nut + 10mm', note: 'يُضاف 2–3 سنات ظاهرة أعلى الصامولة' },
      { label: 'تمدد قضيب الكرين بالحرارة', eq: 'ΔL = 0.000012 × L × ΔT', note: 'أمر حاسم في الهناجر الطويلة (> 100 م)' },
    ],
    tolerances: [
      { item: 'المسافة بين الجوايط في نفس القاعدة', limit: '±1.5 مم إلى ±2 مم' },
      { item: 'مركز مجموعة الجوايط عن المحور', limit: '±3 مم' },
      { item: 'منسوب أعلى الجاويط (Projection)', limit: '±3 مم (الأفضل +5 / 0 مم)' },
      { item: 'شاقولية العمود (H = ارتفاع العمود)', limit: '≤ H/500 (كحد أقصى 10–12 مم)' },
      { item: 'مسافة ومنسوب قضبان الكرين (Crane Rail)', limit: '±2 مم إلى ±3 مم' },
    ],
    mistakes: [
      'الاعتماد على شريط القماش أو قياس يدوي بين القواعد — يؤدي لعدم تطابق فتحات الـ Base Plates وقت التركيب!',
      'أخذ القراءة من وجه العمود المعدني بدلاً من المحور الفعلي مع إهمال سماكة الفلانشة أو الميل الحراري.',
      'شد الونش والبراسنج بعد فك التوتال ستيشن بدون إعادة مراجعة الشاقولية والـ Crane Rail.',
    ],
    tips: [
      'استخدم ليزر/عاكس مغناطيسي (Magnetic Mini Prism) على جوانب الكمرات الفولاذية والقضبان لسرعة ودقة ممتازة.',
      'اعمل جدول مقارنة Excel/SDR لمحاور الجوايط قبل وبعد الصب وأبلغ مهندس التركيب فوراً بأي فرق > 2 مم.',
    ],
  },
];

export function SurveyWorksScreen({ onBack }: { onBack: () => void }) {
  const [activeId, setActiveId] = useState<WorkId>('sewage');
  const [query, setQuery] = useState('');
  const [openStageIdx, setOpenStageIdx] = useState<number>(0);

  const activeWork = useMemo(
    () => SURVEY_WORKS.find((w) => w.id === activeId) ?? SURVEY_WORKS[0],
    [activeId]
  );

  const filteredStages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeWork.stages;
    return activeWork.stages.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.details.some((d) => d.toLowerCase().includes(q))
    );
  }, [activeWork, query]);

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="أعمال مساحة"
        subtitle="دليل ميداني مفصل: الصرف، الطرق، الإنشاءات، الكباري، والمنشآت المعدنية (الستيل)"
        onBack={onBack}
      />

      {/* 5 Discipline Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {SURVEY_WORKS.map((w) => {
          const isActive = w.id === activeId;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                setActiveId(w.id);
                setOpenStageIdx(0);
                setQuery('');
              }}
              className={`min-h-[48px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-display font-bold cursor-pointer transition-all ${
                isActive
                  ? 'gold-btn'
                  : 'gold-outline-btn'
              }`}
            >
              {w.icon}
              <span>{w.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Discipline Header + Instruments */}
      <div className="gold-card rounded-2xl p-5 space-y-3 border-[#e2b859]/40">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#e2b859]/15 border border-[#e2b859]/40 flex items-center justify-center text-[#fae8b2] shrink-0">
            {activeWork.icon}
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-lg sm:text-xl gold-text-gradient">
              {activeWork.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#e8d9b5] mt-1 leading-relaxed">
              {activeWork.subtitle}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-[#e2b859]/15 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-[#e2b859] font-display font-bold ml-1 flex items-center gap-1">
            <Ruler className="w-3.5 h-3.5" />
            الأجهزة المستخدمة:
          </span>
          {activeWork.instruments.map((inst) => (
            <span
              key={inst}
              className="px-2.5 py-0.5 rounded-md bg-[#120f0a] border border-[#e2b859]/25 text-[#fae8b2] font-mono"
            >
              {inst}
            </span>
          ))}
        </div>

        <div className="relative pt-1">
          <Search className="w-4 h-4 text-[#e2b859] absolute right-3.5 top-1/2 -translate-y-1/2 mt-0.5 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`ابحث داخل شرح ${activeWork.shortTitle}...`}
            className="surface-input w-full h-10 pr-10 pl-3 rounded-xl text-xs sm:text-sm"
          />
        </div>
      </div>

      {/* Step-by-Step Stages Accordion */}
      <div className="space-y-2.5">
        {filteredStages.map((stage, idx) => {
          const isOpen = query.trim().length > 0 || openStageIdx === idx;
          return (
            <article key={stage.title} className="gold-card rounded-2xl overflow-hidden border-[#e2b859]/30">
              <button
                type="button"
                onClick={() => setOpenStageIdx(isOpen && !query.trim() ? -1 : idx)}
                className="w-full p-4 flex items-center justify-between gap-3 text-right cursor-pointer"
              >
                <span className="font-display font-bold text-sm sm:text-base text-[#fae8b2]">
                  {stage.title}
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#e2b859] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#e2b859] shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-[#e2b859]/15 space-y-2">
                  {stage.details.map((line, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#ece1c6] leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-[#e2b859] shrink-0 mt-1" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Formulas & Calculations */}
      <div className="gold-card rounded-2xl p-5 space-y-3 border-[#e2b859]/35">
        <h3 className="font-display font-bold text-base text-[#fae8b2] flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#e2b859]" />
          <span>أهم القوانين والحسابات الميدانية</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeWork.formulas.map((f) => (
            <div key={f.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3 space-y-1">
              <p className="font-display font-bold text-xs text-[#e2b859]">{f.label}</p>
              <p className="font-mono text-xs sm:text-sm text-[#7dd3fc] font-bold" dir="ltr">{f.eq}</p>
              <p className="text-[11px] text-[#bfb191]">{f.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tolerances Table */}
      <div className="gold-card rounded-2xl overflow-hidden border-[#e2b859]/35">
        <div className="p-4 border-b border-[#e2b859]/20">
          <h3 className="font-display font-bold text-base text-[#fae8b2]">
            السماحيات الهندسية القياسية (Tolerances)
          </h3>
        </div>
        <div className="divide-y divide-[#e2b859]/12 text-xs sm:text-sm">
          {activeWork.tolerances.map((t) => (
            <div key={t.item} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#ece1c6] font-display">{t.item}</span>
              <span className="font-mono font-bold text-[#86efac] bg-emerald-950/35 border border-emerald-500/25 px-2.5 py-0.5 rounded-md">
                {t.limit}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Mistakes & Golden Tips */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="rounded-2xl bg-red-950/20 border border-red-500/30 p-4 space-y-2">
          <h3 className="font-display font-bold text-sm text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>أخطاء شائعة يجب تجنبها بالموقع</span>
          </h3>
          <ul className="space-y-1.5 text-xs text-red-100/90 leading-relaxed">
            {activeWork.mistakes.map((m, i) => (
              <li key={i}>• {m}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-emerald-950/20 border border-emerald-500/30 p-4 space-y-2">
          <h3 className="font-display font-bold text-sm text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>نصائح ذهبية لمهندس المساحة</span>
          </h3>
          <ul className="space-y-1.5 text-xs text-emerald-100/90 leading-relaxed">
            {activeWork.tips.map((t, i) => (
              <li key={i}>• {t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
