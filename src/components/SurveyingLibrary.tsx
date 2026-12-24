import React, { useMemo, useState } from 'react';
import {
  Search,
  BookOpen,
  Compass,
  Radio,
  Ruler,
  Crosshair,
  Plane,
  AlertTriangle,
  CheckCircle2,
  Calculator,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react';
import { ScreenHeader } from './UiPrimitives';

type LibCategory = 'all' | 'total' | 'gps' | 'level' | 'theodolite' | 'laser' | 'drone' | 'math';

interface GuideCard {
  id: string;
  cat: Exclude<LibCategory, 'all'>;
  device: string;
  title: string;
  summary: string;
  badge: string;
  brands?: string;
  steps: string[];
  formulas?: Array<{ label: string; eq: string }>;
  tips: string[];
  errors?: string[];
}

const SURVEY_GUIDES: GuideCard[] = [
  {
    id: 'ts-setup',
    cat: 'total',
    device: 'Total Station',
    title: 'ضبط وتسامت التوتال ستيشن (Setup & Leveling)',
    summary: 'الطريقة الصحيحة لتنصيب الجهاز فوق النقطة المساحية وضبط التسامت والأفقية بدقة مليمترية.',
    badge: 'أساسي · ميداني',
    brands: 'Sokkia · Leica · Topcon · Trimble · Ruide',
    steps: [
      'افتح أرجل الحامل الثلاثي (Tripod) فوق النقطة المساحية على ارتفاع مريح للصدر وتأكد من ثبات القاعدة تماماً بالأرض.',
      'ثبت الجهاز جيداً بمسمار التثبيت المركزي (Central Screw) وانظر من منظار التسامت (Optical / Laser Plummet).',
      'حرك أرجل الحامل للداخل أو للخارج حتى يقع مركز النقطة الأرضية بالضبط في دائرة التسامت (دقة الضبط التقريبي).',
      'اضبط الفقاعة الدائرية (Circular Bubble) بتقصير أو إطالة أرجل الحامل فقط — لا تستخدم مسامير التسوية في هذه المرحلة.',
      'اضبط الفقاعة الطولية / الإلكترونية (Plate Level) بوضع الجهاز موازياً لمسمارين وتدويرهما للداخل أو الخارج معاً، ثم در 90° واضبط المسمار الثالث.',
      'راجع نقطة التسامت مرة أخرى؛ إذا انحرفت فحرك الجهاز أفقياً بحرص فوق رأس الحامل ثم أعد ضبط الفقاعة الطولية.',
      'أدخل درجة الحرارة والضغط الجوي وثابت العاكس (Prism Constant: غالباً 0 أو -30mm أو -34.4mm حسب نوع العاكس) قبل بدء الرفع.',
    ],
    tips: [
      'في الأجهزة الحديثة (Leica / Sokkia FX) تحقق من شاشتي X و Y حتى تكون القراءة أقل من ±5 ثواني قوسية.',
      'لا تلمس أرجل الحامل أو تضغط عليها بيدك أثناء الرصد لتجنب ضياع الربط.',
    ],
    errors: [
      'خطأ ثابت العاكس (Prism Constant): يسبب فرق مسافة ثابت 30مم أو 34.4مم في كل النقاط!',
      'إدخال ارتفاع الجهاز (HI) أو ارتفاع العاكس (HR) خطأ: يرحل جميع المناسيب Z بنفس المقدار.',
    ],
  },
  {
    id: 'ts-resection',
    cat: 'total',
    device: 'Total Station',
    title: 'الربط بالربط الخلفي والتقاطع العكسي (Backsight & Resection)',
    summary: 'الفرق بين الربط من نقطة معلومة (Occupied/Backsight) والربط الحر بنقطتين أو ثلاث (Resection / Free Station).',
    badge: 'احترافي · دقة',
    brands: 'Sokkia · Leica · Topcon',
    steps: [
      'في الربط العادي (Occupied + Backsight): أدخل إحداثيات نقطة الوقوف (E, N, Z) وارتفاع الجهاز (HI).',
      'أدخل إحداثيات نقطة الربط الخلفية (BS) وارتفاع العاكس، ثم وجّه على مركز العاكس واضغط REC / YES وراجع فرق المسافة (dHD).',
      'لا تبدأ العمل أبداً قبل التأكد من أن فرق المسافة والمنسوب (Check BS) ضمن السماحية (غالباً ≤ 5 مم).',
      'في التوقيع بالتقاطع العكسي (Resection / Free Station): انصب الجهاز في مكان كاشف للعمل بدون الحاجة لنقطة معلومة تحته.',
      'ارصد نقطتين معلومتين على الأقل (والأفضل 3 نقاط بزاوية تقاطع قريبة من 60° إلى 120° لتقليل الخطأ الهندسي).',
      'راجع قيم الخطأ (Residuals: dE, dN, dZ) قبل الضغط على Set / Calculate لحفظ إحداثيات نقطة الوقوف الجديدة.',
    ],
    formulas: [
      { label: 'تحقق المسافة الأفقية', eq: 'HD = √((E₂ - E₁)² + (N₂ - N₁)²)' },
      { label: 'حساب الانحراف (Azimuth)', eq: 'Az = atan2(E₂ - E₁, N₂ - N₁)' },
      { label: 'منسوب الهدف', eq: 'Z_pt = Z_inst + HI + VD - HR' },
    ],
    tips: [
      'تجنب أن تكون نقطتا الـ Resection على خط واحد مع الجهاز أو بزاوية حادة أقل من 30° أو منفرجة فوق 150°.',
      'دائماً ارصد نقطة ثالثة للتحقق (Check Point) بعد كل ربط لتضمن دقة المشروع.',
    ],
    errors: [
      'تبادل الـ East (E) والـ North (N) عند إدخال النقاط يقلب المحاور ويعطي فرق مسافات كبيراً.',
      'عدم تطابق ارتفاع العاكس (HR) عند رصد النقطة الخلفية.',
    ],
  },
  {
    id: 'ts-stakeout',
    cat: 'total',
    device: 'Total Station',
    title: 'التوقيع المساحي والرفع وتصدير SDR (Stakeout & Topo)',
    summary: 'خطوات توقيع القواعد والمحاور والخوازيق، والرفع المساحي وتصدير الملفات بصيغة SDR33 / CSV.',
    badge: 'تنفيذ · توقيع',
    brands: 'Sokkia SDR · Leica GSI · Topcon',
    steps: [
      'بعد إتمام الربط والتحقق، اختر قائمة S-O (Stakeout) أو SO Data من شاشة الجهاز.',
      'اختر النقطة المطلوب توقيعها (أو أدخل E, N, Z يدوياً).',
      'وجّه الجهاز أفقياً حتى تصل قيمة الزاوية dHA إلى 0°00′00″ ثم اربط حركة الجهاز الأفقية.',
      'وجّه حامل العاكس على نفس الخط وأرصد؛ اقرأ dHD: إذا كانت موجبة (+) يتحرك للخارج/للأمام، وإذا سالبة (-) يقترب من الجهاز.',
      'استمر حتى تصل إلى dHD ≤ ±2 مم ودق المسمار أو الخابور وأكد بـ Check.',
      'للرفع الطبوغرافي: ادخل Topo / Coord → Observe وسجّل النقطة مع الكود الصحيح (مثل: RD طريق، BL مبنى، MH غرفة تفتيش، BM روبير).',
      'لتصدير الملف: Memory / Job → Output → اختر صيغة SDR33 أو CSV/TXT → يمكنك فتح الملف مباشرة في محول GPS/SDR داخل هذا التطبيق.',
    ],
    tips: [
      'فعّل وضع التتبع السريع (Tracking) لتوجيه حامل العاكس بسرعة، ثم اضغط Fine Measure للدقة النهائية عند التثبيت.',
      'استخدم أكواد موحدة في كل المشروع لتسهيل رسم المخططات تلقائياً في الأوتوكاد و Civil 3D.',
    ],
  },
  {
    id: 'ts-traverse',
    cat: 'total',
    device: 'Total Station',
    title: 'المضلع المساحي (Traverse) وحساب خطأ القفل',
    summary: 'إنشاء شبكة ثوابت مساحية مغلقة أو موصلة وحساب خطأ القفل الزاوي والخطي وتصحيحه بطريقة Bowditch.',
    badge: 'شبكات ثوابت',
    brands: 'جميع أجهزة التوتال ستيشن',
    steps: [
      'ابدأ من نقطتي ربط معلومتين (A, B) وانتقل متسلسلاً عبر نقاط المضلع (P1, P2, P3…) حتى تعود للنقطة (A) في المضلع المغلق.',
      'في كل نقطة خذ قراءة في الوجه الأيسر (FL) والوجه الأيمن (FR) ثم احسب المتوسط لإزالة أخطاء المحاور.',
      'احسب خطأ القفل الزاوي وقارنه بالسماحية (مثلاً ±20″ × √n أو ±10″ × √n للأعمال الدقيقة).',
      'احسب المركبات ΔE و ΔN لكل ضلع ومجموع الخطأ الخطي fE و fN.',
      'إذا كانت الدقة النسبية أفضل من 1:10000، وزّع التصحيح على كل ضلع بنسبة طوله إلى محيط المضلع (Bowditch Rule).',
    ],
    formulas: [
      { label: 'خطأ القفل الخطي', eq: 'e = √((ΣΔE)² + (ΣΔN)²)' },
      { label: 'الدقة النسبية', eq: 'Precision = e / ΣL (يفضل ≤ 1:10000)' },
      { label: 'تصحيح Bowditch', eq: 'cEᵢ = -(Lᵢ / ΣL) × ΣΔE' },
    ],
    tips: [
      'استخدم نفس العاكس والحامل الثلاثي (Traversing Kit) للحصول على أعلى دقة ممكنة.',
    ],
  },
  {
    id: 'gps-rtk',
    cat: 'gps',
    device: 'GPS RTK / GNSS',
    title: 'العمل بجهاز GPS RTK (القاعدة والروفر و NTRIP)',
    summary: 'ضبط نظام الإحداثيات WGS84/UTM وربط القاعدة (Base) والروفر (Rover) والوصول لحالة Fixed بدقة سنتيمترية.',
    badge: 'أقمار صناعية',
    brands: 'Trimble · Leica GS · Sokkia GCX · CHCNAV · South · Stonex · Hi-Target',
    steps: [
      'انصب القاعدة (Base) في مكان مكشوف تماماً للسماء بعيداً عن الأشجار والمباني العالية وأسلاك الضغط العالي.',
      'قِس ارتفاع الانتينا بدقة (Slant Height أو Vertical Height) وتأكد من اختيار نفس نمط القياس داخل الكنترولر.',
      'أنشئ مشروعاً جديداً واضبط نظام الإحداثيات المحلي (مثل UTM Zone 36N للـ مصر، 37N/38N/39N للسعودية والخليج، WGS84).',
      'أوصل القاعدة بالراديو الداخلي/الخارجي (UHF) أو عبر الإنترنت (NTRIP/CORS) واستقبل التصحيحات على الروفر.',
      'تأكد من تحول حالة الروفر من Single → DGPS → Float إلى FIXED قبل رفع أو توقيع أي نقطة.',
      'تحقق من أن الدقة الرأسية والأفقية (HRMS / VRMS) أقل من 0.02م - 0.03م، وأن قيمة PDOP أقل من 3.0.',
      'قم بعمل Localization / Site Calibration إذا كان للمشروع نقاط ثوابت محلية سابقة.',
    ],
    formulas: [
      { label: 'التحقق من زون UTM', eq: 'Zone = floor((Lon + 180) / 6) + 1' },
      { label: 'حساب عامل القياس التقريبي', eq: 'CSF = CSF_proj × (R / (R + h))' },
    ],
    tips: [
      'في العمل داخل المدن أو قرب الأسوار خذ متوسط قراءتين بعكس اتجاه العصا (Tilt Compensation off) للتحقق.',
      'لا تعتمد على نقاط Float أبداً في توقيع الخرسانة أو المحاور.',
    ],
    errors: [
      'اختيار UTM Zone خاطئ أو Ellipsoid خاطئ يرحل المشروع عشرات الكيلومترات أو عشرات الأمتار!',
      'عدم تفعيل نموذج الجيويد (EGM96 / EGM2008) يعطي فرقاً كبيراً بين المنسوب الإهليلجي والمساحي.',
    ],
  },
  {
    id: 'level-basics',
    cat: 'level',
    device: 'Auto Level',
    title: 'ميزان القامة والميزانية الطولية والشبكية (HI & Rise/Fall)',
    summary: 'استخدام ميزان القامة الأوتوماتيكي لتعيين المناسيب، تنفيذ الصب والتسويات، وحساب الميزانية بدون أخطاء.',
    badge: 'أساسي · مناسيب',
    brands: 'Sokkia B40A · Leica NA720 · Bosch · Topcon AT-B',
    steps: [
      'افتح الحامل واضبط الفقاعة الدائرية باستخدام مسامير التسوية الثلاثة حتى تستقر بالمنتصف تماماً.',
      'تأكد من وضوح الشعيرات (Crosshair Focus) أولاً ثم اضبط وضوح القامة (Objective Focus) لإزالة خطأ Parallax.',
      'وجّه على نقطة الروبير المعلوم منسوبها (BM) وخذ قراءة المؤخرة (BS - Backsight).',
      'احسب منسوب سطح الميزان: HI = منسوب الروبير + قراءة المؤخرة (BS).',
      'خذ القراءات المتوسطة (IS) أو المقدمة (FS) على النقاط المطلوبة واطرحها من HI للحصول على منسوب كل نقطة.',
      'عند تغيير وضع الجهاز خذ قراءة FS على نقطة دوران ثابتة (CP)، انقل الجهاز وخذ BS على نفس النقطة لحساب HI الجديد.',
      'لا تنسَ تحقيق الميزانية في النهاية بالعودة للروبير الأصلي ومقارنة خطأ القفل بالسماحية (±12√K مم للميزانية العادية).',
    ],
    formulas: [
      { label: 'منسوب سطح الميزان', eq: 'HI = BM + BS' },
      { label: 'منسوب أي نقطة', eq: 'RL = HI - IS (أو FS)' },
      { label: 'التحقيق الحسابي', eq: 'ΣBS - ΣFS = Last RL - First RL' },
      { label: 'القراءة المطلوبة لتوقيع منسوب', eq: 'Target Reading = HI - Design RL' },
    ],
    tips: [
      'اجعل مسافة المؤخرة مساوية تقريباً لمسافة المقدمة لتلاشي خطأ كروية الأرض وانحناء المحور البصري.',
      'امسك القامة عمودياً تماماً (استخدم فقاعة القامة) لأن ميلها يعطي قراءة أكبر من الحقيقية.',
    ],
  },
  {
    id: 'theodolite-guide',
    cat: 'theodolite',
    device: 'Digital Theodolite',
    title: 'الثيودوليت الرقمي وضبط الرأسية والمحاور',
    summary: 'قياس الزوايا الأفقية والرأسية، نقل المحاور، وضبط رأسية الأعمدة والأبراج بدقة عالية.',
    badge: 'زوايا ومحاور',
    brands: 'Sokkia DT · Topcon DT · Leica Builder',
    steps: [
      'انصب الجهاز فوق النقطة المرجعية واضبط التسامت والأفقية كما في التوتال ستيشن.',
      'اضبط الصفر الأفقي (0°SET) نحو نقطة التوجيه الأولى لتصفير الزاوية الأفقية.',
      'لف الجهاز أفقياً للهدف الثاني واقرأ الزاوية HZ بدقة، ويمكنك استخدام R/L لتبديل اتجاه الزيادة.',
      'لضبط رأسية عمود: قف بعيداً بمسافة لا تقل عن ارتفاع العمود، صفّر الزاوية على أسفل العمود ثم ارفع المنظار لأعلاه وشاهد الانحراف.',
      'لقياس المسافة بالثيودوليت (Stadia) اقرأ الشعرة العليا (U) والسفلى (L) واضرب الفرق في ثابت الجهاز (100).',
    ],
    formulas: [
      { label: 'حساب المسافة بالشعيرات (Stadia)', eq: 'D = 100 × (U - L) × cos²(V)' },
      { label: 'الفرق الرأسي بالشعيرات', eq: 'ΔH = 50 × (U - L) × sin(2V)' },
    ],
    tips: [
      'لا تضغط على زر Hold إلا عند الرغبة في تثبيت الزاوية ونقلها لاتجاه آخر.',
    ],
  },
  {
    id: 'laser-meter',
    cat: 'laser',
    device: 'Laser Distance Meter',
    title: 'الميزان الليزري ومتر الليزر (Disto / Cross Laser)',
    summary: 'أسرع طرق قياس الأطوال والمساحات والأحجام والارتفاعات غير المباشرة بنظرية فيثاغورس داخل الموقع.',
    badge: 'سريع · تشطيبات',
    brands: 'Leica Disto · Bosch GLM · Hilti',
    steps: [
      'تأكد من اختيار نقطة المرجع الصحيحة لقياس الجهاز (من المقدمة، الخلفية، قاعدة الحامل، أو الزاوية).',
      'لقياس الارتفاعات (فيثاغورس): خذ القراءة المائلة لقمة الجدار ثم القراءة الأفقية العمودية لتحصل على الارتفاع تلقائياً.',
      'لحساب المساحة أو الحجم في الغرف: فعّل وضع m² أو m³ وارصد الطول ثم العرض (ثم الارتفاع).',
      'مع الليزر الدوار (Rotary Laser): ثبته على حامل واضبط المنسوب من الروبير واستخدم حساس الاستقبال (Receiver) لضبط الصب.',
    ],
    tips: [
      'في الشمس القوية أو المسافات فوق 20م استخدم لوحة هدف عاكسة (Laser Target Plate) لتحصل على قراءة دقيقة.',
    ],
  },
  {
    id: 'drone-survey',
    cat: 'drone',
    device: 'Drone / Photogrammetry',
    title: 'المساحة الجوية بالدرون ونقاط التحكم الأرضية (GCPs)',
    summary: 'تخطيط مسارات الطيران المساحي، توزيع نقاط GCP، وإنتاج الخرائط الكنتورية ونماذج DEM و Orthomosaic.',
    badge: 'متقدم · حديث',
    brands: 'DJI Matrice / Mavic 3E · Pix4D · Agisoft',
    steps: [
      'وزّع نقاط تحكم أرضية (GCPs) واضحة على الأرض (4 في الأركان + 1 أو أكثر في المنتصف) وارصدها بجهاز GPS RTK.',
      'خطط مسار الطيران بتداخل أمامي (Front Overlap ≥ 80%) وجانبي (Side Overlap ≥ 70%).',
      'تأكد من ثبات سرعة الطيران وظروف الإضاءة وتجنب الرياح القوية فوق الحد المسموح.',
      'بعد معالجة الصور اربطها بنقاط GCP وتأكد من انخفاض خطأ RMS لأقل من 3-5 سم.',
      'صدّر Orthomosaic (GeoTIFF)، نموذج الارتفاعات (DSM/DTM)، والكنتور بصيغة DXF/SHP للعمل على Civil 3D.',
    ],
    tips: [
      'احفظ نسخة احتياطية من نقاط التحقق (Check Points) مستقلة عن GCP لقياس دقة الخريطة الحقيقية.',
    ],
  },
  {
    id: 'math-formulas',
    cat: 'math',
    device: 'المعادلات المساحية',
    title: 'ملخص القوانين المساحية الأساسية للمهندس في الموقع',
    summary: 'جميع معادلات المسافات والانحرافات والميل والمنحنيات والأوتار والمساحات في مرجع واحد سريع.',
    badge: 'مرجع شامل',
    steps: [
      'مساحة أي مضلع مغلق تُحسب بدقة من الإحداثيات بطريقة Shoelace (مطبقة تلقائياً داخل أداة حساب المساحة بالتطبيق).',
      'نسبة الميل (Slope %) = (فرق المنسوب ÷ المسافة الأفقية) × 100، بينما 1:n تعني ارتفاع 1م لكل n متر أفقي.',
      'للتدقيق السريع في تربيع الغرف والقواعد استخدم قاعدة 3 - 4 - 5 أو تساوي القطرين (d₁ = d₂).',
      'عند توقيع منحنى دائري أفقي بسيط احسب طول المماس T وطول المنحنى L وطول الوتر الكلي C من نصف القطر R والزاوية المركزية Δ.',
    ],
    formulas: [
      { label: 'المسافة الأفقية', eq: 'HD = √(ΔE² + ΔN²)' },
      { label: 'الميل كنسبة مئوية', eq: 'Slope% = (ΔZ / HD) × 100' },
      { label: 'طول المماس للمنحنى', eq: 'T = R × tan(Δ / 2)' },
      { label: 'طول المنحنى الدائري', eq: 'L = (π × R × Δ°) / 180' },
      { label: 'مساحة Shoelace', eq: 'A = ½ |Σ(Eᵢ·Nᵢ₊₁ - Eᵢ₊₁·Nᵢ)|' },
      { label: 'قطر المستطيل للتربيع', eq: 'd = √(L² + W²)' },
    ],
    tips: [
      'استخدم أداة «حساب مساحة» و«مناسيب» و«Civil Tools» في التطبيق لتطبيق هذه القوانين مباشرة وتصدير تقارير PDF.',
    ],
  },
];

const CATEGORIES: Array<{ id: LibCategory; label: string; icon: React.ReactNode }> = [
  { id: 'all', label: 'الكل', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'total', label: 'توتال ستيشن', icon: <Crosshair className="w-3.5 h-3.5" /> },
  { id: 'gps', label: 'GPS RTK', icon: <Radio className="w-3.5 h-3.5" /> },
  { id: 'level', label: 'ميزان القامة', icon: <Ruler className="w-3.5 h-3.5" /> },
  { id: 'theodolite', label: 'ثيودوليت', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'laser', label: 'الليزر', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'drone', label: 'الدرون', icon: <Plane className="w-3.5 h-3.5" /> },
  { id: 'math', label: 'القوانين', icon: <Calculator className="w-3.5 h-3.5" /> },
];

export function SurveyingLibraryScreen({ onBack }: { onBack: () => void }) {
  const [cat, setCat] = useState<LibCategory>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>('ts-setup');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SURVEY_GUIDES.filter((g) => {
      if (cat !== 'all' && g.cat !== cat) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.device.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        (g.brands?.toLowerCase().includes(q) ?? false) ||
        g.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [cat, query]);

  return (
    <div className="animate-panel space-y-5 max-w-4xl mx-auto">
      <ScreenHeader
        title="مكتبة تعليم المساحة والأجهزة"
        subtitle="دليل ميداني شامل لكل أجهزة المساحة والخطوات العملية والقوانين"
        onBack={onBack}
      />

      {/* Search & Category Filter */}
      <div className="gold-card rounded-2xl p-4 space-y-3 border-[#e2b859]/35">
        <div className="relative">
          <Search className="w-4 h-4 text-[#e2b859] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن جهاز أو عملية (مثل: توتال، Resection، RTK، ميزان القامة، Bowditch)..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[#0d0b08] border border-[#e2b859]/30 text-sm text-[#faf4e6] placeholder:text-[#8f8266] focus:border-[#e2b859] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`h-9 px-3 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#e2b859] text-[#140f05]'
                    : 'bg-[#15120c] border border-[#e2b859]/25 text-[#e8d9b5] hover:border-[#e2b859]/60'
                }`}
              >
                {c.icon}
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-[#bfb191] px-1">
        <span>عدد الدروس المعروضة: <strong className="text-[#fae8b2]">{filtered.length}</strong></span>
        <span>اضغط على أي درس لفتح الشرح التفصيلي والخطوات</span>
      </div>

      {/* Guide Accordion List */}
      <div className="space-y-3">
        {filtered.map((g) => {
          const isOpen = openId === g.id;
          return (
            <article key={g.id} className="gold-card rounded-2xl overflow-hidden border-[#e2b859]/30">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : g.id)}
                className="w-full p-4 sm:p-5 flex items-start justify-between gap-3 text-right cursor-pointer hover:bg-[#17130c]/60 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono font-bold text-[#fae8b2] bg-[#e2b859]/18 border border-[#e2b859]/35 px-2 py-0.5 rounded-md">
                      {g.device}
                    </span>
                    <span className="text-[11px] text-[#4ade80] font-display">{g.badge}</span>
                  </div>
                  <h2 className="font-display font-extrabold text-base sm:text-lg text-[#faf4e6]">
                    {g.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#cbb88c] leading-relaxed">{g.summary}</p>
                  {g.brands && (
                    <p className="text-[11px] font-mono text-[#96896d] pt-0.5" dir="ltr">
                      {g.brands}
                    </p>
                  )}
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#0d0b08] border border-[#e2b859]/25 text-[#e2b859] flex items-center justify-center shrink-0 mt-1">
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>

              {isOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-[#e2b859]/15 space-y-4">
                  {/* Steps */}
                  <div className="space-y-2 pt-2">
                    <h3 className="font-display font-bold text-sm text-[#fae8b2]">الخطوات العملية الميدانية:</h3>
                    <ol className="space-y-2">
                      {g.steps.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-[#f3ead6] leading-relaxed">
                          <span className="w-6 h-6 rounded-lg bg-[#e2b859]/20 border border-[#e2b859]/40 text-[#fae8b2] font-mono font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Formulas */}
                  {g.formulas && g.formulas.length > 0 && (
                    <div className="rounded-xl bg-[#0b0a07] border border-[#38bdf8]/30 p-3.5 space-y-2">
                      <h3 className="font-display font-bold text-xs text-[#7dd3fc] flex items-center gap-1.5">
                        <Calculator className="w-3.5 h-3.5" />
                        القوانين والمعادلات:
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {g.formulas.map((f, idx) => (
                          <div key={idx} className="rounded-lg bg-[#141821] border border-white/10 p-2.5">
                            <p className="text-[11px] text-[#cbb88c]">{f.label}</p>
                            <p className="font-mono text-xs sm:text-sm text-[#bae6fd] mt-1 font-bold" dir="ltr">
                              {f.eq}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Field Tips */}
                  <div className="rounded-xl bg-[#0d1710] border border-[#22c55e]/30 p-3.5 space-y-1.5">
                    <h3 className="font-display font-bold text-xs text-[#86efac] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      نصائح مهمة في الموقع:
                    </h3>
                    {g.tips.map((t, idx) => (
                      <p key={idx} className="text-xs sm:text-sm text-[#dcfce7] leading-relaxed">• {t}</p>
                    ))}
                  </div>

                  {/* Common Mistakes */}
                  {g.errors && g.errors.length > 0 && (
                    <div className="rounded-xl bg-[#1a0e0e] border border-[#ef4444]/35 p-3.5 space-y-1.5">
                      <h3 className="font-display font-bold text-xs text-[#fca5a5] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        أخطاء شائعة يجب تجنبها:
                      </h3>
                      {g.errors.map((err, idx) => (
                        <p key={idx} className="text-xs sm:text-sm text-[#fee2e2] leading-relaxed">• {err}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="gold-card rounded-2xl p-8 text-center text-sm text-[#bfb191]">
            لا توجد نتائج مطابقة للبحث. جرّب كلمات أخرى مثل: توتال، GPS، ميزان، ليزر.
          </div>
        )}
      </div>
    </div>
  );
}
