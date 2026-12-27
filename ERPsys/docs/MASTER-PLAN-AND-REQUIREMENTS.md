# الخطة الشاملة والهيكلة المعمارية ومتطلبات بناء منظومة ERPsys للمقاولات والموردين

**المرجع الأساسي المستند إليه:** `D:\ERP sys` (تقرير التدقيق `ERP-SYS-AUDIT-AND-REBUILD-PLAN.md`، مخطط `schema.prisma` ذو الـ 31 نموذجاً، محركات الحساب في `server/*.py` و`packages/shared`، ومصنفات البيانات المرجعية `*.xlsx`)  
**مساحة العمل المستهدفة:** `d:\code\ERPSYSTEM\ERPsys` (Next.js 16.5 TypeScript + PostgreSQL 16 + Prisma ORM + Docker)

---

## 1. الرؤية ونطاق المشروع (Project Scope)

بناء منظومة **ERP متمحورة حول المشروع (Project-Centric Construction ERP)** لإدارة شركات المقاولات والإنشاءات وسلاسل الإمداد والموردين وفق المعايير الهندسية والمالية:
- **المعايير المعتمدة:** FIDIC (عقود وأوامر تغيير ومطالبات)، PMI EVM (ضبط التكلفة والقيمة المكتسبة)، CPM (المسار الحرج)، وZATCA (ضريبة القيمة المضافة 15% والفوترة الإلكترونية).
- **السلسلة العلائقية الأساسية (بدون جداول معزولة):**
  `Tenant → OrganizationUnit → Project → WbsNode → BoqItem → RateAnalysis → Supplier/Subcontractor (Party) → Contract / PO → GRN → StockMove → IPC / ApInvoice → Payment → CostLedger / Cashflow`

---

## 2. ما نستفيد منه من `D:\ERP sys` وما نتجنبه

| المصدر في `D:\ERP sys` | القرار | السبب |
|---|---|---|
| `apps/api/prisma/schema.prisma` (31 نموذجاً) + `rls_policies.sql` | **اعتماد وتطوير** | يغطي التعددية (Multi-tenancy)، الصلاحيات، WBS/BOQ، العقود، المستخلصات، المشتريات، المخزون، والتشغيل الميداني. |
| `server/calculations.py`, `commercial.py`, `procurement.py`, `planning_evm.py` | **استخراج المعادلات كمرجع ذهبي (Golden Suite)** | منطق `Decimal ROUND_HALF_UP`، وزن الحديد `d^2/162`، الهالك، المطابقة الثلاثية (3-Way Match)، ومنع الرصيد السالب. |
| `Construction-ERP-Data.xlsx`, `ERP_Master_Database.xlsx`, `Suppliers-Master.xlsx`, `Contractors-Master.xlsx` | **مصدر بيانات تأسيسية (Master Data)** | بعد تنقيتها والتحقق من خلوها من البيانات الوهمية. |
| `docs/modules/04-*.md` إلى `26-*.md` | **مرجع المتطلبات الوظيفية** | توصيف تفصيلي لـ 23 تخصصاً هندسياً ومالياً. |
| `assets/js/evm-calculator.js` و`packages/shared/src/calculations.ts` (floating point) | **تجنب تام** | الأول يختلق قيماً افتراضية (`BAC*0.75` و`CPI=1.0`) عند نقص البيانات، والثاني يستخدم `number` العشري المعرض للانحراف المالي. |
| `source-documents/` (Villa 2A) | **تجميد كبيانات تعاقدية** | مسودات غير موقعة ومخططات متعارضة؛ تصلح للاختبار فقط وليس كبيانات إنتاجية. |

---

## 3. الهيكلة المعمارية المستهدفة في `d:\code\ERPSYSTEM\ERPsys`

نعتمد معمارية **Modular Monolith** داخل Next.js (App Router) + Prisma + PostgreSQL 16 + Redis (اختياري لاحقاً للـ Rate Limiting وQueues):

### هيكل المجلدات القياسي المقترح في `d:\code\ERPSYSTEM\ERPsys`:
- `prisma/` — `schema.prisma` (50 نموذجاً تغطي النواة، المشاريع، المقايسات، الدليل التجاري، التقدير الكمي، المشتريات، المخزون، العقود والمستخلصات، والتشغيل الميداني)، `rls_policies.sql`، `migrations/`، `seed.ts`، وسكربتات الترحيل من Excel.
- `src/lib/math/` — محرك الحسابات الدقيق باستخدام `decimal.js` (`ROUND_HALF_UP`) مطابق 100% لـ `server/calculations.py`.
- `src/lib/auth/` — المصادقة (JWT / Session)، الصلاحيات من قاعدة البيانات (`RolePermission`)، وتمرير `app.current_tenant_id` عبر `set_config` المعاملاتي الآمن.
- `src/modules/` — فصل منطق كل وحدة (Services + Validators + Types):
  1. `core` (المستأجرين، الفروع، المستخدمين، الصلاحيات، سجل التدقيق `AuditLog`).
  2. `projects` (المشاريع، `WbsNode`، `BoqItem`، `RateAnalysis`).
  3. `procurement` (`Party` الموردين والمقاولين، طلبات الشراء `PR`، عروض الأسعار `RFQ`، أوامر الشراء `PO/PoLine`، سندات الاستلام `GRN`).
  4. `inventory` (`Material`، حركات المخزون `StockMove`، منع الرصيد السالب، المتوسط المرجح المتحرك).
  5. `commercial` (`Contract`، أوامر التغيير `VariationOrder`، المستخلصات `Ipc/IpcLine`، المطابقة الثلاثية `ApInvoice`).
  6. `cost-planning` (`CostLedger`، `Cashflow`، محرك `EVM` بدون اختلاق بيانات، ومحرك `CPM` يدعم المعالم الصفرية `0-day`).
  7. `field-compliance` (`DailyReport`, `Rfi`, `Ncr`, `HseIncident`, `Document`, `ZATCA TLV + UBL`).

---

## 4. المتطلبات الوظيفية (Functional Requirements)

### أ. النواة والأمان (Core & IAM)
- **عزل المستأجرين (Multi-Tenancy + RLS):** ربط كل جدول تشغيلي بـ `tenantId` وتفعيل سياسات PostgreSQL RLS عبر `SELECT set_config('app.current_tenant_id', $1, true)` داخل Transaction.
- **الأدوار والصلاحيات (RBAC):** 5 أدوار أساسية قابلة للتوسعة (`SystemAdmin`, `ProjectManager`, `SiteEngineer`, `Procurement`, `Accountant`) مخزنة في جداول `Role` و`Permission` و`RolePermission`.
- **سجل التدقيق (Audit Trail):** تسجيل كل عملية في `AuditLog` مع القيم قبل وبعد التعديل، واستخدام `version` (Optimistic Locking) لمنع تضارب التعديلات المتزامنة.

### ب. المشاريع والكميات (Projects, WBS & BOQ)
- شجرة هيكل تجزئة العمل (`WbsNode`) متعددة المستويات مرتبطة بالمشروع.
- جدول الكميات (`BoqItem`) مرتبط بالـ WBS، مع دعم استيراد المقايسات من Excel بدقة الهللة.
- تحليل الأسعار (`RateAnalysis`) لحساب تكلفة الوحدة (مواد + عمالة + معدات + نسبة هالك تُطبّق مرة واحدة + هامش ربح)، وحساب وزن حديد التسليح (`d^2 / 162`).

### ج. الموردين والمشتريات والمخزون (P2P & Inventory)
- سجل موحد للأطراف (`Party`: مورد مواد، مقاول باطن، مؤجر معدات، عميل) مع الرقم الضريبي (15 رقماً) والتقييم والحد الائتماني.
- دورة الشراء الكاملة: `طلب مواد (MR) → طلب تسعير (RFQ) → مقارنة عروض → أمر شراء (PO) → إشعار استلام (GRN) → فاتورة مورد (APInvoice) → سداد`.
- **المطابقة الثلاثية (3-Way Matching) سطراً بسطر:** حظر الدفع تلقائياً (`422`) إذا تجاوزت الكمية أو السعر في الفاتورة نسبة التسامح المعتمدة (مثلاً `2%`) مقارنةً بـ `PO_Line` و`GRN`.
- **حوكمة المخزون:** منع الصرف بالرصيد السالب برمجياً وعلى مستوى قاعدة البيانات، وحساب التكلفة بالمتوسط المرجح المتحرك (Moving Weighted Average).

### د. العقود والمستخلصات (Commercial & IPC)
- إدارة عقود الباطن والعقود الرئيسية مع نسبة الدفعة المقدمة (Advance Payment) ونسبة ضمان الأعمال (Retention) وغرامات التأخير (LD).
- إصدار المستخلصات (`IPC`) آلياً من بنود الـ BOQ أو العقد مع استرداد الدفعة المقدمة بسقف المتبقي، خصم الضمان والجزاءات، ربط كل أمر تغيير (`VariationOrder`) معتمد برقم المستخلص، وتطبيق ضريبة القيمة المضافة 15% المعتمدة من ZATCA.

### هـ. ضبط التكاليف والجدولة والميدان (EVM, CPM & Site Ops)
- **ضبط التكاليف (EVM):** حساب `CV, SV, CPI, SPI, EAC, VAC` بدقة `Decimal` وإرجاع `NO_DATA` صراحةً عند غياب البيانات.
- **الجدولة (CPM):** دعم علاقات `FS/SS/FF/SF` و`Lag`، المعالم الصفرية (`0` يوم)، وتقويم العطلات، مع كشف الدورات (`Cycle Detection`).
- **العمليات الميدانية والجودة:** تقارير الموقع اليومية (`DailyReport`)، طلبات المعلومات (`RFI`)، تقارير عدم المطابقة (`NCR`)، حوادث السلامة (`HSE`)، وإدارة الوثائق (`CDE`).

---

## 5. خارطة التنفيذ المرحلية (Implementation Roadmap)

1. **المرحلة 1 — النواة والهوية والأمان:** بناء `schema.prisma` (50 نموذجاً حالياً) + RLS + نظام الصلاحيات (`RBAC`) + `AuditLog` + محرك `decimal.js`.
2. **المرحلة 2 — المشاريع والمقايسات والجدولة:** إدارة المشاريع، `WBS`، `BOQ` (استيراد/تصدير Excel آمن)، `RateAnalysis`، ومحرك `CPM`.
3. **المرحلة 3 — الموردين والمشتريات والمخزون:** إدارة `Parties`، دورة `PR → PO → GRN → APInvoice`، المطابقة الثلاثية سطراً بسطر، وحركات المخزون.
4. **المرحلة 4 — العقود والمستخلصات والمالية:** العقود، أوامر التغيير (`VOs`)، المستخلصات (`IPC`)، `CostLedger`، `Cashflow`، ومخرجات ZATCA.
5. **المرحلة 5 — الميدان والرقابة والتقارير:** `DailyReport`, `RFI`, `NCR`, `HSE`, `CDE` (مرفقات S3/MinIO)، ولوحة `EVM` التنفيذية.
6. **المرحلة 6 — ترحيل البيانات والانطلاق:** بناء سكربت ترحيل فعلي من مصنفات Excel (`Suppliers-Master`, `Contractors-Master`, `ERP_Master_Database`) مع مطابقة صفرية (`0.00`).
