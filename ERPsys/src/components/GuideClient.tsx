"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Search,
  Printer,
  ArrowUpLeft,
  CheckCircle2,
  Circle,
  Building2,
  CalendarClock,
  Users,
  Tags,
  Ruler,
  Calculator,
  Layers,
  ShoppingCart,
  FileSpreadsheet,
  HardHat,
  GitBranch,
  ShieldCheck,
  Landmark,
  LayoutDashboard,
} from "lucide-react";

interface GuideActionLink {
  label: string;
  href: string;
}

interface GuideStep {
  id: string;
  title: string;
  details: string[];
  tip?: string;
}

interface GuideSection {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  iconName: string;
  links: GuideActionLink[];
  steps: GuideStep[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "start",
    number: "0",
    title: "التشغيل، البحث الشامل، وتسجيل الدخول والصلاحيات",
    subtitle: "تهيئة بيئة العمل، الوصول السريع لأي سجل، والدخول الآمن حسب الدور الوظيفي",
    iconName: "ShieldCheck",
    links: [
      { label: "لوحة التحكم", href: "/" },
      { label: "صفحة تسجيل الدخول", href: "/login" },
    ],
    steps: [
      {
        id: "start-1",
        title: "التشغيل السريع عبر start-erpsys.bat",
        details: [
          "اضغط ضغطاً مزدوجاً على ملف start-erpsys.bat لتشغيل Docker وPostgreSQL وبذر البيانات الأساسية والكتالوج وتشغيل خادم النظام تلقائياً.",
          "يفتح التطبيق على http://localhost:3000 وإدارة قاعدة البيانات (Adminer) على http://localhost:8080.",
        ],
      },
      {
        id: "start-2",
        title: "استخدام البحث الشامل في كل النظام",
        details: [
          "يظهر شريط البحث الشامل أعلى كل صفحة؛ اكتب حرفين على الأقل للبحث الفوري في المنتجات، مواد الموقع، المواصفات، التصنيفات، العلامات التجارية، المشاريع، بنود BOQ، الموردين، المقاولين، المصنعيات، وأوامر الشراء.",
          "اضغط على أي نتيجة للانتقال مباشرة إلى الشاشة الخاصة بها.",
        ],
      },
      {
        id: "start-3",
        title: "تسجيل الدخول والصلاحيات والفصل بين المهام (RBAC)",
        details: [
          "في بيئة التطوير المحلية: رمز الشركة mimar-default، البريد admin@erpsys.local.",
          "مهندس الموقع (SiteEngineer) يملك صلاحية القراءة وإدخال الحصر والمخزون والتقارير الميدانية؛ المشتريات (Procurement) تدير الطلبات والاستلام؛ والاعتماد المالي للمستخلصات وأوامر التغيير يتطلب ProjectManager أو Accountant أو SystemAdmin.",
        ],
      },
    ],
  },
  {
    id: "project",
    number: "1",
    title: "إضافة مشروع جديد وهيكل تجزئة العمل (WBS)",
    subtitle: "الوظيفة المرادة: تعريف بيانات المشروع التعاقدية وبناء شجرة الأعمال ومراكز التكلفة",
    iconName: "Building2",
    links: [{ label: "المشاريع و WBS", href: "/projects" }],
    steps: [
      {
        id: "prj-1",
        title: "إنشاء المشروع وتعديل بياناته",
        details: [
          "من القائمة الجانبية افتح المشاريع و WBS (/projects) واضغط زر «مشروع جديد».",
          "أدخل كود المشروع (مثل PRJ-2026-003)، اسم المشروع، العميل، الموقع، الميزانية التعاقدية، وتاريخ البدء والانتهاء ثم اضغط «حفظ المشروع» (ويمكنك تعديل البيانات لاحقاً في أي وقت).",
        ],
      },
      {
        id: "prj-2",
        title: "بناء شجرة WBS داخل المشروع",
        details: [
          "افتح صفحة تفاصيل المشروع (/projects/[id]) وأضف عناصر WBS (مثل: 01 الحفر والأساسات، 02 الهيكل الخرساني، 03 التشطيبات، 04 الكهروميكانيك).",
          "تُستخدم شجرة WBS لربط بنود المقايسة والجدول الزمني ومراكز التكلفة.",
        ],
      },
    ],
  },
  {
    id: "schedule",
    number: "2",
    title: "إضافة الخطة الزمنية (CPM + Gantt + EVM)",
    subtitle: "الوظيفة المرادة: جدولة الأنشطة، كشف المسار الحرج، تنبيهات التوريد، والقيمة المكتسبة",
    iconName: "CalendarClock",
    links: [{ label: "الجدول الزمني CPM و EVM", href: "/schedule" }],
    steps: [
      {
        id: "sch-1",
        title: "إضافة الأنشطة والمعالم الصفرية",
        details: [
          "افتح (/schedule) واختر المشروع من القائمة العلوية.",
          "أدخل كود النشاط، الاسم، والمدة بالأيام (ضع 0 للمعالم الصفرية 0-day Milestones مثل توقيع العقد أو التسليم الابتدائي).",
          "أدخل التكلفة المخططة (plannedCost) لحساب القيمة المخططة PV والمكتسبة EV.",
        ],
      },
      {
        id: "sch-2",
        title: "الاعتماديات وتنبيهات التوريد المبكر",
        details: [
          "حدد النشاط السابق (Predecessor) لربط الأنشطة؛ ويرفض النظام أي اعتمادية دائرية (Circular Dependency) تلقائياً.",
          "أدخل مدة التوريد (leadTimeAlertDays): ينبهك النظام تلقائياً إذا كان موعد البدء المبكر للنشاط أقل من مدة وصول المواد (ES < leadTimeAlertDays).",
        ],
      },
      {
        id: "sch-3",
        title: "متابعة مخطط جانت ومؤشرات EVM",
        details: [
          "يظهر المسار الحرج باللون الأحمر (Total Float = 0) على مخطط جانت.",
          "حدّث نسبة الإنجاز % مع تقدم الموقع ليُعاد حساب BAC, PV, EV, AC, CPI, SPI (ويظهر NO_DATA عند نقص البيانات دون اختلاق أرقام).",
        ],
      },
    ],
  },
  {
    id: "suppliers",
    number: "3",
    title: "الموردون ومقاولو الباطن وأسعار المصنعيات",
    subtitle: "الوظيفة المرادة: بناء قاعدة بيانات الموردين ومقاولي الباطن ومعدلات المصنعيات والإنتاجية",
    iconName: "Users",
    links: [{ label: "الموردين ومقاولي الباطن", href: "/suppliers" }],
    steps: [
      {
        id: "sup-1",
        title: "تسجيل الموردين ومقاولي الباطن ومؤجري المعدات",
        details: [
          "افتح (/suppliers) واضغط «إضافة مورد / مقاول».",
          "اختر النوع بدقة: مورد مواد (MATERIAL_SUPPLIER) للخامات، مقاول باطن (SUBCONTRACTOR) للمصنعيات والمقاولات، أو تأجير معدات (EQUIPMENT_RENTAL).",
        ],
      },
      {
        id: "sup-2",
        title: "إضافة العمالة وأسعار المصنعيات للمقاولين حسب البند",
        details: [
          "من (/suppliers) اضغط «إضافة سعر مصنعية».",
          "اختر المقاول وحدد التخصص، وصف النشاط، الوحدة، سعر المصنعية للوحدة، ومعدل الإنتاجية اليومي، وهل يشمل المواد أم مصنعية فقط؛ لتظهر تلقائياً للاستيراد السريع في استوديو التسعير.",
        ],
      },
    ],
  },
  {
    id: "catalog",
    number: "4",
    title: "دليل المواد والأسعار ومقارنة عروض الموردين",
    subtitle: "الوظيفة المرادة: توحيد توصيف مواد الإنشاءات ومقارنة العروض بالتكلفة الواصلة للموقع",
    iconName: "Tags",
    links: [{ label: "دليل المواد والأسعار", href: "/catalog" }],
    steps: [
      {
        id: "cat-1",
        title: "استعراض 11 تصنيفاً إنشائياً وهيكلة المواد",
        details: [
          "يضم الدليل 11 تصنيفاً أساسياً (الإنشاءات، الحديد، الأسمنت والخرسانة، التشطيبات، الدهانات، السيراميك والرخام، الجبس والأسقف، السباكة، الكهرباء، التكييف، والعزل) و11 علامة تجارية.",
          "التسلسل المعتمد: التصنيف ← المواصفة العامة (بالوحدة الأساسية مثل كجم/لتر) ← العلامة التجارية ← المنتج التجاري (محدداً محتوى العبوة مثل برميل = 18 لتر أو كيس = 50 كجم).",
        ],
      },
      {
        id: "cat-2",
        title: "إضافة عروض الموردين ومقارنة Landed Cost",
        details: [
          "أضف عرض سعر المورد بتاريخ البداية والانتهاء، الضريبة، ومصاريف التوصيل؛ ويقارن النظام العروض على الوحدة الأساسية أو بالتكلفة الواصلة (Landed Cost).",
          "يستبعد النظام تلقائياً العروض المنتهية الصلاحية أو غير المعتمدة أو غير المطابقة للمواصفات الفنية، مع إمكانية البحث الفوري في التصنيفات والمواصفات.",
        ],
      },
    ],
  },
  {
    id: "takeoff",
    number: "5",
    title: "حصر الكميات (معماري، إنشائي، حديد BBS، ومقايسة BOQ)",
    subtitle: "الوظيفة المرادة: حساب الكميات الهندسية الدقيقة ومقارنتها مع المقايسة التعاقدية",
    iconName: "Ruler",
    links: [
      { label: "حاسبة الكميات والفراغات", href: "/estimation" },
      { label: "تفريد الحديد (BBS)", href: "/pricing" },
      { label: "المقايسات و JMS", href: "/boq" },
    ],
    steps: [
      {
        id: "tk-1",
        title: "الحصر المعماري والتشطيبات (/estimation)",
        details: [
          "أدخل أبعاد الفراغ (الطول × العرض × الارتفاع) والفتحات (أبواب وشبابيك) ليحسب النظام الصافي ويرفض القيم السالبة أو التعارضات الهندسية.",
          "اختر نظام التشطيب (FinishSystem) لحساب الكمية النظرية + الهالك + عدد العبوات مقرباً لأعلى (ceil)، ثم اضغط «اعتماد» (يمنع النظام الاعتماد عند نقص البيانات الفنية INCOMPLETE_DATA).",
        ],
      },
      {
        id: "tk-2",
        title: "الحصر الإنشائي للخرسانة والشدة (/estimation)",
        details: [
          "من تبويب «حصر العناصر الإنشائية» أضف القواعد (FOOTING)، الأعمدة (COLUMN)، الكمرات (BEAM) مع خيار البطنية، والبلاطات (SLAB) مع خصم الفتحات.",
          "يحسب النظام فوراً إجمالي حجم الخرسانة (م³) ومساحة الشدة الخشبية (م²).",
        ],
      },
      {
        id: "tk-3",
        title: "تفريد حديد التسليح BBS (/pricing)",
        details: [
          "من تبويب «تفريد حديد التسليح (BBS)» أدخل القطر (Ø8 إلى Ø32 مم)، الطول، العدد، التكرار، والهالك.",
          "يحسب النظام الوزن بمعادلة d²/162 كجم/م ويعرض الإجمالي بالطن لكل قطر.",
        ],
      },
      {
        id: "tk-4",
        title: "المقايسة وإصداراتها ومحاضر القياس الموقعي (/boq)",
        details: [
          "أضف البنود يدوياً أو استوردها من Excel مع المعاينة، وأنشئ إصدارات مرجعية (Rev 1, Rev 2) وقارن الفروقات المالية.",
          "سجّل محاضر القياس الموقعي (JMS) بصيغ رياضية؛ وينبهك النظام تلقائياً عند تجاوز الكمية التعاقدية لإصدار أمر تغيير (VO).",
        ],
      },
    ],
  },
  {
    id: "pricing",
    number: "6",
    title: "تسعير البنود وتحليل التكلفة والربحية (/pricing)",
    subtitle: "الوظيفة المرادة: حساب تكلفة الوحدة من الخامات والعمالة والمعدات حتى إجمالي المشروع",
    iconName: "Calculator",
    links: [
      { label: "استوديو التسعير (Pricing)", href: "/pricing" },
      { label: "المقايسات (BOQ)", href: "/boq" },
    ],
    steps: [
      {
        id: "prc-1",
        title: "تحليل تكلفة الوحدة واستيراد أسعار السوق",
        details: [
          "افتح (/pricing) واختر المشروع ثم بند المقايسة (أو استخدم قوالب البنود القياسية).",
          "اضغط على أي عرض مورد معتمد أو سعر مصنعية مقاول من «استيراد سريع من أسعار السوق والمصنعيات المعتمدة»، ثم أدخل الكمية لكل وحدة ونسبة الهالك واضغط «إضافة».",
        ],
      },
      {
        id: "prc-2",
        title: "ضبط المصاريف غير المباشرة والربح واعتماد السعر",
        details: [
          "حدد نسبة المصاريف غير المباشرة (Overhead %) وهامش الربح المستهدف (Profit %).",
          "اضغط «اعتماد السعر المقترح» لتحديث سعر الوحدة وإجمالي البند في المقايسة بدقة Decimal.js، ليظهر الإجمالي الكلي للمشروع في (/boq) ولوحة التحكم (/).",
        ],
      },
    ],
  },
  {
    id: "procurement",
    number: "7",
    title: "المشتريات والمخزون والمطابقة الثلاثية",
    subtitle: "الوظيفة المرادة: ضبط التوريدات ومنع الفواتير المكررة والصرف الزائد من المخزن",
    iconName: "ShoppingCart",
    links: [
      { label: "المشتريات والمخزون", href: "/procurement" },
      { label: "مطابقة الحصر والمخزن", href: "/estimation" },
    ],
    steps: [
      {
        id: "proc-1",
        title: "أمر الشراء (PO) وسند الاستلام (GRN)",
        details: [
          "أنشئ أمر الشراء للمورد من (/procurement) محدداً الكميات والأسعار.",
          "سجّل سند الاستلام (GRN) عند وصول المواد؛ ويمنع النظام استلام كمية أكبر من المتبقي في أمر الشراء مع دعم الاستلام الجزئي.",
        ],
      },
      {
        id: "proc-2",
        title: "فاتورة المورد (3-Way Match) وصرف المخزون",
        details: [
          "تحفظ فاتورة المورد ببنودها التفصيلية وتُشتق الإجماليات والضريبة منها مع منع تكرار رقم الفاتورة والمطابقة الثلاثية مع PO وGRN.",
          "عند صرف المواد للموقع (StockMove OUT) يفحص النظام الرصيد ذرياً لمنع الرصيد السالب، كما يمكنك مقارنة المنصرف الفعلي مع الحصر النظري في (/estimation).",
        ],
      },
    ],
  },
  {
    id: "subcontracts",
    number: "8",
    title: "عقود الباطن والمستخلصات وأوامر التغيير",
    subtitle: "الوظيفة المرادة: حوكمة المستخلصات والضمانات والدفعات المقدمة ومسار الاعتماد",
    iconName: "FileSpreadsheet",
    links: [{ label: "عقود الباطن والمستخلصات", href: "/subcontracts" }],
    steps: [
      {
        id: "sub-1",
        title: "إنشاء عقد الباطن والمستخلصات (IPC + ZATCA QR)",
        details: [
          "أنشئ عقد الباطن محدداً القيمة، الدفعة المقدمة، ونسبة ضمان الأعمال (Retention).",
          "أنشئ المستخلص (IPC) مع توليد رمز QR الضريبي تلقائياً.",
        ],
      },
      {
        id: "sub-2",
        title: "مسار الاعتماد المنضبط للمستخلصات وأوامر التغيير (VO)",
        details: [
          "لا يُعتمد المستخلص أو أمر التغيير بمجرد الإنشاء؛ بل يمر بمسار (تقديم ← مراجعة ← اعتماد ← تسجيل الصرف) مع توثيق المستخدم والوقت.",
          "لا يدخل المستخلص في التدفق النقدي الفعلي إلا بعد تسجيل الصرف الفعلي.",
        ],
      },
    ],
  },
  {
    id: "finance",
    number: "9",
    title: "المالية ودفتر التكاليف والتدفق النقدي (/finance)",
    subtitle: "الوظيفة المرادة: مراقبة التكاليف الفعلية والتدفق النقدي المخطط مقابل الفعلي وسجل التدقيق",
    iconName: "Landmark",
    links: [{ label: "المالية والتدفق النقدي", href: "/finance" }],
    steps: [
      {
        id: "fin-1",
        title: "متابعة دفتر التكاليف والتدفق النقدي",
        details: [
          "اعرض قيود دفتر التكاليف (CostLedger) لكل مشروع، وقارن التدفق النقدي الخارج المخطط مقابل الفعلي والتدفق الداخل المحصل.",
          "يفصل النظام بوضوح بين المعتمد/المستحق وبين المدفوع/المحصل فعلياً.",
        ],
      },
      {
        id: "fin-2",
        title: "مراجعة سجل التدقيق (AuditLog)",
        details: [
          "تتبع آخر العمليات الحساسة لمعرفة من أنشأ أو اعتمد أو عدّل أي معاملة وتوقيتها الدقيق.",
        ],
      },
    ],
  },
  {
    id: "field-lifecycle",
    number: "10",
    title: "العمليات الميدانية والجودة والسلامة وبوابات الإغلاق",
    subtitle: "الوظيفة المرادة: توثيق الموقع يومياً وضمان عدم إغلاق المشروع قبل إغلاق ملاحظات الجودة",
    iconName: "HardHat",
    links: [
      { label: "العمليات الميدانية", href: "/field" },
      { label: "دورة حياة المشروع", href: "/lifecycle" },
    ],
    steps: [
      {
        id: "fld-1",
        title: "التقارير اليومية وRFI وNCR وHSE وCDE (/field)",
        details: [
          "سجّل التقارير اليومية للموقع (الطقس، العمالة، المعدات، الأعمال، العوائق)، طلبات الاستفسار (RFI)، تقارير عدم المطابقة (NCR)، حوادث السلامة (HSE)، والوثائق والمخططات (CDE).",
        ],
      },
      {
        id: "fld-2",
        title: "متابعة المراحل الثماني وبوابة الإغلاق (/lifecycle)",
        details: [
          "تابع جاهزية المشروع عبر 8 مراحل من المناقصة حتى التسليم النهائي.",
          "يمنع النظام انتقال المشروع لمرحلة الإغلاق تلقائياً إذا وُجدت تقارير NCR مفتوحة لم تُغلق بعد.",
        ],
      },
    ],
  },
];

function SectionIcon({ name }: { name: string }) {
  const cls = "w-5 h-5 text-amber-600 shrink-0";
  switch (name) {
    case "ShieldCheck":
      return <ShieldCheck className={cls} />;
    case "Building2":
      return <Building2 className={cls} />;
    case "CalendarClock":
      return <CalendarClock className={cls} />;
    case "Users":
      return <Users className={cls} />;
    case "Ruler":
      return <Ruler className={cls} />;
    case "Calculator":
      return <Calculator className={cls} />;
    case "Tags":
      return <Tags className={cls} />;
    case "ShoppingCart":
      return <ShoppingCart className={cls} />;
    case "FileSpreadsheet":
      return <FileSpreadsheet className={cls} />;
    case "Landmark":
      return <Landmark className={cls} />;
    default:
      return <HardHat className={cls} />;
  }
}

const GLOSSARY_ITEMS: Array<{
  symbol: string;
  name: string;
  category: string;
  meaning: string;
}> = [
  // التخطيط والجدولة الزمنية
  { symbol: "WBS", name: "هيكل تجزئة العمل (Work Breakdown Structure)", category: "الجدولة", meaning: "تقسيم المشروع إلى حزم أعمال رئيسية وفرعية (23 حزمة قياسية) لربط المقايسة والجدول والتكلفة." },
  { symbol: "CPM", name: "طريقة المسار الحرج (Critical Path Method)", category: "الجدولة", meaning: "حساب أطول سلسلة أنشطة تحدد المدة الكلية للمشروع وأي نشاط يتأخر فيها يؤخر تسليم المشروع." },
  { symbol: "ES / EF", name: "البداية المبكرة / النهاية المبكرة", category: "الجدولة", meaning: "أبكر يوم يمكن أن يبدأ فيه النشاط (ES) أو ينتهي فيه (EF) حسب العلاقات السابقة." },
  { symbol: "LS / LF", name: "البداية المتأخرة / النهاية المتأخرة", category: "الجدولة", meaning: "أآخر يوم يمكن أن يبدأ فيه النشاط (LS) أو ينتهي فيه (LF) دون تأخير نهاية المشروع." },
  { symbol: "TF", name: "الفائض الكلي (Total Float)", category: "الجدولة", meaning: "المدة المسموح بها لتأخير النشاط دون تأخير نهاية المشروع. إذا كان 0 فالنشاط حرج." },
  { symbol: "FF (Float)", name: "الفائض الحر (Free Float)", category: "الجدولة", meaning: "المدة المسموح بها لتأخير النشاط دون تأخير البداية المبكرة للنشاط التالي." },
  { symbol: "FS", name: "نهاية لبداية (Finish-to-Start)", category: "العلاقات", meaning: "لا يبدأ النشاط التالي إلا بعد انتهاء النشاط السابق (أكثر علاقة استخداماً)." },
  { symbol: "SS", name: "بداية لبداية (Start-to-Start)", category: "العلاقات", meaning: "يمكن أن يبدأ النشاط التالي بالتوازي بعد بدء النشاط السابق (مثل الكهرباء مع المباني)." },
  { symbol: "FF (علاقة)", name: "نهاية لنهاية (Finish-to-Finish)", category: "العلاقات", meaning: "لا ينتهي النشاط التالي إلا بعد انتهاء النشاط السابق." },
  { symbol: "SF", name: "بداية لنهاية (Start-to-Finish)", category: "العلاقات", meaning: "لا ينتهي النشاط التالي إلا بعد بدء النشاط السابق (مثل فك الخدمات المؤقتة بعد بدء الدائمة)." },
  { symbol: "Lag / Lead", name: "فترة انتظار أو تقديم", category: "العلاقات", meaning: "إضافة أيام موجبة (انتظار مثل فك الشدات بعد الصب) أو سالبة (تقديم وتداخل)." },
  { symbol: "XER", name: "ملف Primavera P6 القياسي", category: "الجدولة", meaning: "صيغة التبادل المباشر مع برنامج Oracle Primavera P6 لنقل WBS والأنشطة والعلاقات." },
  // القيمة المكتسبة والتكلفة
  { symbol: "EVM", name: "إدارة القيمة المكتسبة (Earned Value Management)", category: "التكلفة", meaning: "نظام قياس أداء المشروع المالي والزمني بمقارنة المخطط والمنجز والفعلي." },
  { symbol: "BAC", name: "الميزانية عند الاكتمال (Budget at Completion)", category: "التكلفة", meaning: "إجمالي التكلفة المخططة للمشروع بالكامل." },
  { symbol: "PV", name: "القيمة المخططة (Planned Value)", category: "التكلفة", meaning: "قيمة الأعمال التي كان يُفترض إنجازها حتى اليوم حسب الجدول الزمني." },
  { symbol: "EV", name: "القيمة المكتسبة (Earned Value)", category: "التكلفة", meaning: "القيمة الفعلية للأعمال التي أُنجزت على أرض الواقع (النسبة × التكلفة المخططة)." },
  { symbol: "AC", name: "التكلفة الفعلية (Actual Cost)", category: "التكلفة", meaning: "إجمالي ما تم صرفه فعلياً في دفتر التكاليف حتى الآن." },
  { symbol: "CV", name: "انحراف التكلفة (EV − AC)", category: "التكلفة", meaning: "موجب = وفر في الميزانية، سالب = تجاوز في التكلفة." },
  { symbol: "SV", name: "انحراف الجدول (EV − PV)", category: "التكلفة", meaning: "موجب = متقدم زمنياً، سالب = متأخر عن الجدول." },
  { symbol: "CPI", name: "مؤشر أداء التكلفة (EV ÷ AC)", category: "التكلفة", meaning: "≥ 1 يعني الصرف ضمن الميزانية أو أفضل، أقل من 1 يعني تجاوز تكلفة." },
  { symbol: "SPI", name: "مؤشر أداء الجدول (EV ÷ PV)", category: "التكلفة", meaning: "≥ 1 يعني الإنجاز أسرع أو مطابق للخطة، أقل من 1 يعني تأخراً زمنياً." },
  { symbol: "EAC", name: "التكلفة المقدرة عند الاكتمال", category: "التكلفة", meaning: "التوقع المالي النهائي لتكلفة المشروع بناءً على معدل الأداء الحالي (BAC ÷ CPI)." },
  // الكميات والتسعير
  { symbol: "BOQ", name: "جدول الكميات والمقايسات (Bill of Quantities)", category: "الكميات", meaning: "قائمة بنود الأعمال ووحداتها وكمياتها وأسعارها التعاقدية." },
  { symbol: "JMS", name: "شهادة الحصر المشترك (Joint Measurement Sheet)", category: "الكميات", meaning: "مستند حصر فعلي موقّع بين المقاول والاستشاري لإثبات الكميات المنفذة." },
  { symbol: "BBS", name: "جدول تفريد الحديد (Bar Bending Schedule)", category: "الكميات", meaning: "حساب أطوال وأوزان حديد التسليح تلقائياً باستخدام معادلة (القطر² ÷ 162)." },
  { symbol: "MEP", name: "الأعمال الكهروميكانيكية", category: "الكميات", meaning: "اختصار أعمال الكهرباء والسباكة والتكييف والتيار الخفيف." },
  // العقود والمشتريات والفوترة
  { symbol: "IPC", name: "مستخلص الأعمال (Interim Payment Certificate)", category: "الفوترة", meaning: "مطالبة مالية دورية تشمل الأعمال المنجزة واسترداد الدفعة المقدمة وضمان الأعمال والضريبة." },
  { symbol: "VO", name: "أمر تغيير (Variation Order)", category: "العقود", meaning: "تعديل رسمي معتمد على نطاق العمل أو قيمته في العقد." },
  { symbol: "PO", name: "أمر شراء (Purchase Order)", category: "المشتريات", meaning: "مستند رسمي موجه للمورد لتوريد كميات محددة بأسعار متفق عليها." },
  { symbol: "GRN", name: "إشعار استلام بضاعة (Goods Receipt Note)", category: "المشتريات", meaning: "إثبات استلام المواد فعلياً في المستودع أو الموقع ومطابقتها للطلب." },
  { symbol: "3-Way Match", name: "المطابقة الثلاثية", category: "المشتريات", meaning: "مقارنة أمر الشراء (PO) بإشعار الاستلام (GRN) وفاتورة المورد لمنع الصرف بالزيادة." },
  { symbol: "AP Invoice", name: "فاتورة مورد (Accounts Payable)", category: "الفوترة", meaning: "فاتورة مستحقة للمورد بعد نجاح المطابقة الثلاثية." },
  { symbol: "ZATCA / TLV", name: "الفوترة الإلكترونية السعودية", category: "الفوترة", meaning: "تشفير بيانات الفاتورة (الاسم، الرقم الضريبي، التاريخ، الإجمالي، الضريبة) في رمز QR وUBL XML." },
  // الميدان والجودة والأمان
  { symbol: "RFI", name: "طلب معلومات فنية (Request for Information)", category: "الميدان", meaning: "استفسار رسمي للاستشاري أو المصمم لتوضيح مخطط أو مواصفة فنية." },
  { symbol: "NCR", name: "تقرير عدم مطابقة (Non-Conformance Report)", category: "الميدان", meaning: "توثيق عيب جودة أو مخالفة مواصفات؛ يمنع إغلاق بوابات التسليم قبل معالجته." },
  { symbol: "HSE", name: "الصحة والسلامة والبيئة", category: "الميدان", meaning: "تسجيل حوادث السلامة والإجراءات التصحيحية بالموقع." },
  { symbol: "CDE", name: "بيئة البيانات المشتركة (Common Data Environment)", category: "الميدان", meaning: "إدارة إصدارات المخططات والوثائق وحالتها (WIP / Shared / Approved)." },
  { symbol: "RLS / RBAC", name: "عزل البيانات والصلاحيات", category: "الأمان", meaning: "RLS يعزل بيانات كل شركة في قاعدة البيانات، وRBAC يحدد صلاحيات كل دور وظيفي." },
  { symbol: "SKU", name: "رمز الصنف التجاري", category: "المشتريات", meaning: "كود فريد يميّز كل مادة أو منتج في المستودع والكتالوج." },
];

export function GuideClient() {
  const [query, setQuery] = useState("");
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState<string>("ALL");

  function toggleStep(stepId: string) {
    setCompletedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  }

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSections = GUIDE_SECTIONS.filter((sec) => {
    if (activeFilter !== "ALL" && sec.id !== activeFilter) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      sec.title,
      sec.subtitle,
      ...sec.steps.flatMap((s) => [s.title, ...s.details]),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const totalSteps = GUIDE_SECTIONS.reduce((sum, s) => sum + s.steps.length, 0);
  const doneSteps = Object.values(completedSteps).filter(Boolean).length;
  const pct = Math.round((doneSteps / totalSteps) * 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">
              دليل المهندس المدني الشامل لاستخدام ERPsys
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              دليل تفاعلي خطوة بخطوة لإدارة المشروع، الجدول الزمني، الموردين، الحصر، والتسعير حتى الإغلاق
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الدليل</span>
          </button>
        </div>
      </div>

      {/* Search + Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الدليل (مثال: حديد، BBS، أوامر التغيير، مخزن، CPM، مورد)..."
            className="w-full text-sm outline-none text-slate-800 placeholder:text-slate-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              مسح
            </button>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
          <div className="text-xs">
            <div className="text-slate-500">تقدمك في الخطوات التطبيقية</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {doneSteps} من {totalSteps} خطوة ({pct}%)
            </div>
          </div>
          <div className="w-24 h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ width: `${pct}%` }}
              className="h-full bg-emerald-500 transition-all"
            />
          </div>
        </div>
      </div>

      {/* Quick Filter Pills */}
      <div className="flex flex-wrap gap-2 text-xs print:hidden">
        <button
          type="button"
          onClick={() => setActiveFilter("ALL")}
          className={`px-3 py-1.5 rounded-full border font-medium cursor-pointer ${
            activeFilter === "ALL"
              ? "bg-amber-500 text-slate-950 border-amber-500"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          }`}
        >
          كل المراحل ({GUIDE_SECTIONS.length})
        </button>
        {GUIDE_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveFilter(s.id)}
            className={`px-3 py-1.5 rounded-full border font-medium cursor-pointer ${
              activeFilter === s.id
                ? "bg-amber-500 text-slate-950 border-amber-500"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {s.number}. {s.title.split(":")[0].split("(")[0].trim()}
          </button>
        ))}
      </div>

      {/* Sections */}
      <div className="space-y-5">
        {filteredSections.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            لا توجد نتائج مطابقة لبحثك «{query}».
          </div>
        ) : (
          filteredSections.map((section) => (
            <section
              key={section.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                    <SectionIcon name={section.iconName} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-amber-700">
                      المرحلة {section.number}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {section.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{section.subtitle}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 print:hidden">
                  {section.links.map((lnk) => (
                    <Link
                      key={lnk.href + lnk.label}
                      href={lnk.href}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
                    >
                      <span>{lnk.label}</span>
                      <ArrowUpLeft className="w-3.5 h-3.5" />
                    </Link>
                  ))}
                </div>
              </div>

              <div className="p-5 space-y-3">
                {section.steps.map((step) => {
                  const checked = Boolean(completedSteps[step.id]);
                  return (
                    <div
                      key={step.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        checked
                          ? "bg-emerald-50/40 border-emerald-200"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleStep(step.id)}
                        className="w-full flex items-center gap-2.5 text-right cursor-pointer"
                      >
                        {checked ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                        )}
                        <span
                          className={`font-bold text-sm ${
                            checked ? "text-emerald-900 line-through" : "text-slate-900"
                          }`}
                        >
                          {step.title}
                        </span>
                      </button>
                      <ul className="mt-2.5 mr-7 space-y-1.5 text-xs text-slate-600 list-disc">
                        {step.details.map((d, i) => (
                          <li key={i} className="leading-relaxed">
                            {d}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Glossary Table: Symbols & Terms */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            قاموس الرموز والمصطلحات الهندسية والمالية في ERPsys
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            مرجع سريع يوضح كل رمز ومسمّاه والوظيفة العملية التي تفهمها منه داخل النظام
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">الرمز</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">المسمّى</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">التصنيف</th>
                <th className="py-3 px-4 font-semibold">الوظيفة وما تفهمه منه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {GLOSSARY_ITEMS.map((item) => (
                <tr key={item.symbol} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono font-bold text-amber-800 whitespace-nowrap" dir="ltr">
                    {item.symbol}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    {item.name}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px]">
                      {item.category}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 leading-relaxed">
                    {item.meaning}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quick Module Shortcuts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 print:hidden">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          روابط سريعة لشاشات النظام
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
          {[
            { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
            { href: "/lifecycle", label: "دورة حياة المشروع", icon: GitBranch },
            { href: "/projects", label: "المشاريع و WBS", icon: Building2 },
            { href: "/schedule", label: "الجدول الزمني", icon: CalendarClock },
            { href: "/boq", label: "المقايسات و JMS", icon: Layers },
            { href: "/pricing", label: "التسعير و BBS", icon: Calculator },
            { href: "/catalog", label: "دليل المواد والعروض", icon: Tags },
            { href: "/estimation", label: "الحصر والكميات", icon: Ruler },
            { href: "/suppliers", label: "الموردون والمقاولون", icon: Users },
            { href: "/subcontracts", label: "العقود والمستخلصات", icon: FileSpreadsheet },
            { href: "/finance", label: "المالية والتدفق النقدي", icon: Landmark },
            { href: "/procurement", label: "المشتريات والمخزن", icon: ShoppingCart },
            { href: "/field", label: "العمليات الميدانية", icon: HardHat },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 text-slate-700 font-medium"
              >
                <Icon className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
