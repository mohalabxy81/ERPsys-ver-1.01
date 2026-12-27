# ERPsys — وثيقة البحث الرئيسي ومخطط تطوير منصة المقاولات المؤسسية (Enterprise Master Research & Blueprint)

**اسم المشروع:** `ERPsys` (+ المنصة المعزولة للمورّد `ERPsys-Platform`)  
**الإصدار المرجعي للتحليل:** `2026-12-28`  
**المسار الفعلي الحالي للمشروع:** `D:\code\ERPSYSTEM\ERPsys` و `D:\code\ERPSYSTEM\ERPsys-Platform` *(ملاحظة: ورد المسار القديم `D:\code\ERPsys` والريبو القديم في نص الطلب قبل عملية النقل؛ الريبو الخاص المعتمد حالياً هو `https://github.com/mohalabxy81/ERPsys-ver-1.01` — `Private`)*  
**التصنيف التنفيذي الحالي:** **`CONDITIONALLY READY`** (انظر القسم 24 والمخاطر التشغيلية المفتوحة)  
**سياسة البحث:** تم الفصل الصارم في كل قسم بين:
- **[حقيقة موثقة — Verified Fact]** مبنية على قراءة الكود الفعلي أو مصدر عام منشور برابط رسمي.
- **[استنتاج تقني معقول — Technical Inference]** مستنبط منطقياً من المعطيات التقنية المنشورة.
- **[توصية مقترحة — Proposed Improvement]** مقترح تطويري لـ `ERPsys` وليس ميزة موجودة حالياً.
- **ملاحظة التنفيذ:** هذه الوثيقة **مرجع بحثي ومعماري فقط** (لم يتم تنفيذ ميزات خارطة الطريق أو أي نشر تلقائي خلال إعدادها).

---

## فهرس الأقسام (28 قسماً)

| # | القسم | # | القسم |
|---|---|---|---|
| 01 | الملخص التنفيذي | 15 | معمارية الـ API |
| 02 | الوضع الحالي لـ ERPsys (تدقيق فعلي) | 16 | استراتيجية التكاملات |
| 03 | بحث المنافسين الأساسيين (3 مواقع) | 17 | فرص الذكاء الاصطناعي والأتمتة |
| 04 | المنافسون الإضافيون (عالمياً وإقليمياً) | 18 | التقييم الأمني والامتثال الإقليمي |
| 05 | مصفوفة مقارنة الميزات (35 فئة) | 19 | استراتيجية البنية التحتية وDevOps |
| 06 | مقارنة التقنيات (Tech Stack) | 20 | الاستراتيجية التجارية والمنتجية |
| 07 | تحليل المعمارية المؤسسية | 21 | تحليل الفجوات (P0–P3) |
| 08 | معمارية تعدد المستأجرين (Multi-Tenancy) | 22 | خارطة الطريق التطويرية (Phases A–H) |
| 09 | معمارية الاشتراكات والفوترة | 23 | قائمة التنفيذ (Implementation Backlog) |
| 10 | تحليل وحدات ERP الإنشائية (A–L) | 24 | سجل المخاطر (Risk Register) |
| 11 | دورات العمل الإنشائية (Workflows) | 25 | استراتيجية الاختبارات (Testing Strategy) |
| 12 | معمارية قاعدة البيانات | 26 | استراتيجية النشر والإصدارات |
| 13 | نظام التصميم وتجربة المستخدم (UI/UX) | 27 | التوسع المستقبلي |
| 14 | جرد الشاشات (Screen Inventory) | 28 | المصادر والمراجع |

---

## 01. الملخص التنفيذي (Executive Summary)

يمتلك **`ERPsys`** بالفعل نواة هندسية وتجارية متقدمة جداً مقارنة بالأنظمة الناشئة في المنطقة؛ فقد أثبت الفحص الفعلي للكود المصدري عبر محلل AST وجود **175 ملف TS/TSX** في `src/`، **20 صفحة App Router** (منها 18 صفحة للمستأجر، `/login`، وصفحة تطوير معزولة `/dev/architecture`)، **78 مسار API**، **58 نموذج Prisma** منها **56 جدولاً محمياً بـ `ENABLE + FORCE ROW LEVEL SECURITY`**، إضافة إلى منصة إدارة مورّد معزولة بالكامل (**`ERPsys-Platform`**) تضم **23 نموذج بيانات منفصلاً** و**44 نقطة نهاية** دون أي اختلاط ببيانات العملاء.

**لماذا نحتاج هذه الوثيقة؟** لتحويل `ERPsys` من منتج جاهز هندسياً ومشروط تشغيلياً (`CONDITIONALLY READY`) إلى **منصة Enterprise Construction ERP SaaS** تنافس عالمياً (`CMiC`, `Procore`, `Acumatica`, `ERPNext`) وإقليمياً (`CorporateStack`, `BuildaPay`, `FirstBit`, `Namra`, `Odoo` مع إضافات محلية) في أسواق **السعودية ومصر والإمارات**.

### أبرز 5 خلاصات استراتيجية
1. **ميزة تنافسية حقيقية حالية:** عزل بيانات المستأجرين على مستوى محرك قاعدة البيانات (`PostgreSQL FORCE RLS` + `erpsys_app` `NOBYPASSRLS`)، حسابات دقيقة عبر `Decimal.js`، دورة مقاولات عربية RTL من **8 مراحل**، محرك `CPM + Primavera XER`، حاسبة كميات وفراغات وتشطيبات + تسليح حديد `BBS`، توقيع تراخيص `Ed25519`، ونسخ احتياطي مشفّر بـ `AES-256-GCM + KMS Envelope` — كل ذلك بدون تبعيات سحابية باهظة.
2. **أكبر الفجوات الوظيفية أمام المنافسين:** غياب وحدات **المحاسبة العامة الكاملة (GL / Chart of Accounts / Journal Entries / Bank Reconciliation / AR)**، **الموارد البشرية والرواتب (`HR / Payroll / WPS / GOSI / SSI`)**، **إدارة المعدات والآليات (`Equipment / Fleet / Fuel`)**، **CRM وإدارة الفرص والمناقصات الكاملة**، **بوابات الموردين ومقاولي الباطن والعملاء**، و**تطبيق ميداني متوافق مع العمل دون اتصال (Offline-First PWA/Mobile)**.
3. **أكبر الفجوات التنظيمية (السعودية ومصر والإمارات):** الكود الحالي يولّد `ZATCA TLV QR` و`UBL 2.1 XML` أساسياً لكنه **لا يطبّق بعد دورة Fatoora Phase 2 الكاملة** (`ECDSA CSID`, `ICV`, `PIH`, `Clearance/Reporting APIs`)، كما لا يطبّق تكامل **مصلحة الضرائب المصرية (`ETA E-Invoice / e-Seal / GS1-EGS`)** ولا **نموذج Peppol 5-corner في الإمارات**.
4. **أكبر الفجوات المعمارية والتشغيلية (`P0/P1`):**
   - `GET /api/search` يطبّق العزل لكل شركة (`withTenant`) لكنه **لا يصفّي نتائج البحث حسب صلاحية الدور لكل كيان**.
   - الصفحات الخادمية (`Server Components`) تفرض تسجيل الدخول (`requirePageSession`) دون فرض صلاحية الدور على مستوى الصفحة قبل العرض.
   - عدم وجود **محرك فوترة واشتراكات آلي** متصل ببوابات دفع إقليمية (`Moyasar`, `Tap`, `HyperPay`, `Paymob`, `Fawry`, `Stripe UAE`).
   - غياب **طابور مهام خلفية دائم** (Worker/Queue) لمعالجة الاستيراد الضخم، الفوترة الدورية، الإشعارات، ومزامنة الضرائب.
   - عدم وجود بيئة Staging حية موثقة بـ `S3/MinIO + External KMS + ClamAV + Redis`.
5. **الاتجاه المعماري الموصى به:** الإبقاء على **Modular Monolith (لـ `ERPsys`) + منصة مورّد منفصلة تماماً (`ERPsys-Platform`)** مع إضافة `Outbox Pattern` و`Background Worker` (باستخدام PostgreSQL/Redis القائمين) — دون الانتقال المبكر إلى Microservices مكلفة ومعقدة.

---

## 02. الوضع الحالي لـ ERPsys (تدقيق فعلي موثق من الكود)

### 2.1 بنية المستودعين والملفات الفعلية
> **[حقيقة موثقة]** تم رصد القيم التالية مباشرة من فحص المستودع المحلي (`D:\code\ERPSYSTEM`) وملف `ERPsys/docs/architecture/architecture-graph.json`.

| المكوّن | `ERPsys` (تطبيق العملاء) | `ERPsys-Platform` (منصة المورّد المعزولة) |
|---|---|---|
| **الإطار وبيئة التشغيل** | Next.js `16.5.0` (Turbopack), React `19.3.1`, TypeScript `5`, Tailwind v4 | Node.js `>=22.12.0` ESM (`node --test`), `pg ^8.23.1` |
| **ORM / قاعدة البيانات** | Prisma `6.19.3` + PostgreSQL 16 (`erpsys_db`) | Schema منفصل (`erpsys_platform_db`) + `pg-store.ts` |
| **ملفات `src/`** | **175** ملف TS/TSX (**583** علاقة `import` داخلية) | 5 ملفات خادم/تخزين (`licensing-api`, `update-service`, `vendor-admin`) |
| **الصفحات (UI)** | **20** (`18` للمستأجر + `/login` + `/dev/architecture`) | `vendor-admin` UI/BFF منفصل |
| **مسارات الـ API** | **78** ملف `route.ts` (`77` للنظام + `1` dev-only) | **44** نقطة نهاية فريدة (مرصودة في `server.ts`) |
| **المكونات (Components)** | **30** مكوناً (`0` غير مستخدم) | ملفات واجهة `vendor-admin` مستقلة |
| **المكتبات (`src/lib/`)** | **39** ملف مكتبة | منطق التوقيع والتخزين والـ rate limiting مدمج |
| **جداول قاعدة البيانات** | **58** نموذجاً (**56** جدولاً محمياً بـ `FORCE RLS`) | **23** نموذجاً (صفر بيانات مشاريع/مالية للعملاء) |
| **الاعتمادات الحرجة** | `@prisma/client`, `decimal.js`, `exceljs`, `jose`, `lucide-react`, `sharp` | `pg` فقط (سطح هجوم خفيف جداً) |
| **الاختبارات الآلية** | ملف موحد واحد: `tests/all.test.ts` (**70 اختباراً**) | ملف موحد واحد: `tests/all.test.ts` (**9 اختبارات**) |
| **حالة جودة الكود** | **0** circular deps, **0** orphan pages, **0** broken links, **0** broken API calls, **0** unsafe raw SQL | `tsc`/runtime tests: `9/9` ناجحة (اختبارا Live Redis/PG مشروطان بمتغيرات البيئة) |

### 2.2 الوحدات القائمة فعلياً في `ERPsys` (بعد فحص `src/app` و`src/lib`)

| الوحدة | حالة التنفيذ الفعلي | الدليل المصدري |
|---|---|---|
| لوحة التحكم والذكاء التنفيذي (`Insights`) | **مكتملة** (KPIs + Health Score + `aggregate`/`groupBy` + `loading.tsx`) | `src/app/page.tsx`, `src/lib/insights/engine.ts`, `src/app/api/insights/route.ts` |
| دورة حياة المشروع (8 مراحل) | **مكتملة** | `src/app/lifecycle/page.tsx`, `src/lib/math/lifecycle.ts`, `src/app/api/projects/[id]/lifecycle/route.ts` |
| المشاريع و WBS | **مكتملة** (CRUD + تفاصيل + WBS tree) | `src/app/projects/page.tsx`, `src/app/projects/[id]/page.tsx`, `src/app/api/projects/**` |
| الجدول الزمني `CPM + EVM + Primavera XER` | **مكتملة جزئياً** (CPM & XER export موجود؛ استيراد XER/XML الكامل و`MS Project` غير موجود) | `src/app/schedule/page.tsx`, `src/lib/math/cpm.ts`, `src/lib/schedule/primavera.ts`, `src/lib/schedule/villa-blueprint.ts` |
| المقايسات (`BOQ`) | **مكتملة** (Revisions, Templates, Import Preview/Commit via `createMany`, Copy via topological `createMany`, Compare, Measurement Sheets, Rate Analysis) | `src/app/boq/page.tsx`, `src/app/api/boq/**`, `src/lib/math/boq.ts` |
| حاسبة الكميات والفراغات والتشطيبات | **مكتملة جزئياً** (Spaces/Openings/Estimates/Reconciliation تعمل؛ `/api/estimation/finish-systems` جاهز بدون واجهة CRUD متكاملة) | `src/app/estimation/page.tsx`, `src/app/api/estimation/**`, `src/lib/math/estimation.ts`, `src/lib/math/takeoff.ts` |
| التسعير والحديد (`BBS`) | **مكتملة** | `src/app/pricing/page.tsx`, `src/lib/math/pricing.ts` |
| دليل المواد والأسعار (`Catalog`) | **مكتملة جزئياً** (Categories, Brands, Specs, Products, Offers, Compare تعمل؛ `/api/catalog/import-preview` بدون زر استيراد بالواجهة) | `src/app/catalog/page.tsx`, `src/app/api/catalog/**`, `src/lib/math/offers.ts` |
| الموردون والمقاولون (`Parties` + `WorkRates`) | **مكتملة** | `src/app/suppliers/page.tsx`, `src/app/api/suppliers/route.ts`, `src/app/api/contractors/work-rates/route.ts` |
| المشتريات والمخزون (`PO → GRN → StockMove → AP`) | **مكتملة** (قفل صف `FOR UPDATE` على `PoLine` و`pg_advisory_xact_lock` على حركات المخزون + طباعة فاتورة AP) | `src/app/procurement/page.tsx`, `src/app/api/purchase-orders/route.ts`, `src/app/api/procurement/**` |
| عقود الباطن والمستخلصات (`Contracts / VO / IPC`) | **مكتملة + ZATCA جزئي** (دورات اعتماد + طباعة IPC + `TLV QR` و`UBL 2.1 XML` بدون إرسال Fatoora Phase 2 حي) | `src/app/subcontracts/page.tsx`, `src/app/api/commercial/**`, `src/lib/zatca/tlv.ts`, `src/lib/zatca/ubl.ts` |
| المالية والتدفق النقدي (`CostLedger` + `Cashflow`) | **مبدئية** (سجل تكاليف `ACTUAL/COMMITTED/BUDGET` وتدفقات نقدية وتصدير CSV آمن — **لا يوجد GL/CoA/AR/Bank Rec**) | `src/app/finance/page.tsx`, `src/app/api/finance/cost-ledger/route.ts`, `src/lib/excel/safe-csv.ts` |
| العمليات الميدانية والوثائق (`Field & CDE`) | **مكتملة جزئياً** (Daily/RFI/NCR/HSE/CDE تعمل؛ **API المرفقات** `WebP + Thumb + ClamAV` جاهز بدون واجهة معرض صور) | `src/app/field/page.tsx`, `src/app/api/field/**`, `src/lib/documents/storage.ts`, `src/lib/documents/image-optimize.ts` |
| المصادقة والأمان والـ Governance | **متقدمة** (HS256 JWT, TOTP MFA, Recovery Codes, Distributed Redis Rate Limit, CSRF/Origin Proxy, AuditLog, Ed25519 License Guard, AES-256-GCM + KMS Backup/Restore مع ميزانية 10MB للمرفقات، Signed Update Manager) | `src/proxy.ts`, `src/lib/auth/**`, `src/lib/security/**`, `src/lib/licensing/guard.ts`, `src/lib/backup/**`, `src/lib/updates/manager.ts` |
| مستكشف المعمارية (`Dev-Only`) | **مكتمل** (`NODE_ENV=development` + localhost + `SystemAdmin`) | `src/app/dev/architecture/page.tsx`, `src/app/api/dev/architecture/route.ts`, `src/components/dev/ArchitectureExplorerClient.tsx` |

### 2.3 تحسينات الأداء الأخيرة المطبقة فعلياً
- **[حقيقة موثقة]** تمت إضافة هجرة فهارس غير تدميرية `prisma/migrations/20261227_perf_indexes_and_trgm/migration.sql` (**49 index**: `pg_trgm`, فهارس RLS، 25 مفتاح أجنبي، فهارس keyset مركبة) + `ERPsys-Platform/prisma/migrations/20261227_perf_fk_indexes/migration.sql` (**19 FK index**).
- تطبيق `cursor pagination` عبر `src/lib/pagination.ts` (افتراضي 50، حد أقصى 100) مع الحفاظ على توافق مصفوفات الاستجابة وتمرير `X-Page-Limit`, `X-Has-More`, `X-Next-Cursor`.
- تحويل حلقات `create()` في الاستيراد والنسخ (`boq/copy`, `boq/import-preview`, `catalog/import-preview`) إلى `createMany()` (إنهاء N+1 عند الكتابة).
- تحسين صور المرفقات عبر `sharp` (`WebP <=1920px q80` + `thumb <=320px q72`) + إعفاء مسار التنزيل فقط في `src/proxy.ts` ليعمل `ETag / 304`.
- إضافة `src/components/ui/skeletons.tsx` و`loading.tsx` لـ `/field`, `/finance`, `/procurement` و`<Suspense>` في 10 صفحات رئيسية.
- **عائق تشغيلي محلي:** لم تُطبّق هجرة `20261227_perf_indexes_and_trgm` حياً أو يُشغّل `npm test` الكامل لـ 70 اختباراً بعد بسبب توقف `Docker Desktop` خلال الجلسة الأخيرة.

### 2.4 العيوب والديون التقنية المؤكدة في الكود الحالي
1. **`GET /api/search` (`src/app/api/search/route.ts`):** يبحث في 14 جدولاً باستخدام `getSessionContext()` داخل `withTenant(tenantId)` فقط — معزول لكل شركة لكنه **لا يتحقق من صلاحية RBAC لكل نوع كيان** (خطر اطلاع `SiteEngineer` على عناوين عقود/مستخلصات).
2. **حراس الصفحات (`src/app/**/page.tsx`):** جميع الصفحات تفحص الجلسة (`requirePageSession`)، ولا تفحص الدور (`roleName` / permission) قبل تصيير بيانات القراءة في `Server Component`.
3. **8 مسارات API بلا واجهة UI مباشرة:** `/api/audit`, `/api/auth/mfa/reset`, `/api/catalog/import-preview`, `/api/estimation/finish-systems`, `/api/field/documents/[id]/attachments*` (3 مسارات), `/api/projects/[id]/boq/import`.
4. **17 تحذير Turbopack غير حاجب** حول `dynamic filesystem access` في `primavera/launch`, `backup/engine.ts`, `backup/storage.ts`.
5. **7 ثغرات غير مباشرة (`npm audit --omit=dev`)** في تبعيات `ERPsys` (`0` critical، `6` high، `1` moderate) — موثقة في `REMAINING-RISKS.md` (`RSK-07`)، بينما `ERPsys-Platform` لديه `0` ثغرات.
6. **عزل المستودعات وCI:** لا تزال ملفات `ci.yml` في المجلدات الفرعية بدل جذر `ERPsys-ver-1.01`، وبعض روابط `origin` المحلية ما زالت تشير إلى الريبو القديم المحذوف.

---

## 03. بحث المنافسين الأساسيين (المواقع الثلاثة المطلوبة)

### 3.1 `eresourceerp.com` — **eresource Nfra**
- **المصدر:** `https://www.eresourceerp.com/` (وصفحات Nfra / Mobile App / Pricing المرتبطة بها)
- **[حقيقة موثقة]:**
  - نظام ERP موجّه خصيصاً لقطاع المقاولات والبنية التحتية والهندسة (`eresource Nfra`) وليس نظاماً عاماً معدلاً.
  - يغطي دورة المشروع الكاملة: **Tendering & Bid Management**، **Estimation & BOQ** (تحليل أسعار، نسخ، هوامش)، **Scheduling/Gantt/EVM**، **Budgeting & Variance Alerts**، **Material Indent & Purchase**، **Multi-location Site Store Inventory**، **Subcontractor Management** (Work orders, Measurement sheets, RA bills, Retention)، **Labor & DPR/Attendance**، **Plant & Equipment** (ساعات تشغيل، وقود، صيانة، تأجير)، **Financials/GL/AP/AR** مع امتثال ضريبي (GST/TDS للهند وVAT للإمارات).
  - يوفر **تطبيق جوال (`eresource Nfra Mobile App`)** لفرق الموقع: إدخال DPR، طلبات المواد، استلامات المخزن، والموافقات.
  - **النشر:** Web-based Cloud / SaaS متعدد المواقع.
  - **التسعير:** مخصص حسب عدد المستخدمين والوحدات ونوع النشر (لا توجد شرائح أسعار رقمية علنية ثابتة).
- **[استنتاج تقني معقول]:**
  - تصميمه موجّه لفرق تنفيذ ومخازن مواقع متعددة بقاعدة بيانات مترابطة تمنع تكرار الإدخال بين التسعير والمشتريات والمحاسبة، لكنه لا يركّز علناً على امتثال `ZATCA Phase 2` أو `ETA` المصري كمنتج أصلي موثق.
  - **معلومات غير متاحة علناً:** تفاصيل البنية البرمجية الداخلية، مخطط قاعدة البيانات، توثيق API المفتوح الكامل، وقوائم الأسعار الرسمية.
- **[توصية مقترحة لـ `ERPsys`]:**
  - التفوّق عليه عبر **تطبيق ميداني PWA خفيف يعمل دون اتصال** + **أتمتة الامتثال السعودي/المصري/الإماراتي الأصلي** + **إضافة وحدتَي المعدات والعمالة اليومية (`DPR Labor`)**.

### 3.2 `cmicglobal.ae` — **CMiC Construction ERP (Global / UAE)**
- **المصدر:** `https://www.cmicglobal.ae/` / `https://www.cmicglobal.com/`
- **[حقيقة موثقة]:**
  - نظام **True Construction ERP** مبني على **"Single Database Platform™"** يوحّد ركيزتَين: **CMiC Financials** (`GL`, `AP`, `AR`, `Job Costing`, `WIP`, `Construction Payroll/HCM`, `Equipment & Inventory`, `Opportunity CRM`) و**CMiC Project Management** (`Bidding`, `Subcontracts`, `RFIs`, `Submittals`, `Drawings`, `Daily Logs`, `Change Management`).
  - الميزة المعمارية الأساسية: أي أمر تغيير معتمد في الميدان يحدّث تكاليف المشروع والأستاذ العام (`GL`) لحظياً داخل نفس قاعدة البيانات.
  - يضم طبقة ذكاء اصطناعي وكيلة (**`Nexus`**): استعلامات لغة طبيعية، رفع وتنظيم المخططات والمواصفات، مطابقة بنكية، ولوحة تنبؤ مخاطر (`Project Pulse`).
  - يدعم العمل الميداني على الأجهزة اللوحية والهواتف وتكاملات BIM/نقاط خارجية.
  - **التسعير:** تعاقد مؤسسي بعرض سعر مخصص (`Quote-based`) — تشير مقارنات السوق العامة إلى شريحة مؤسسية عليا (`$50K–$200K+ / سنة` مع خدمات تطبيق ضخمة).
- **[استنتاج تقني معقول]:**
  - يسيطر `CMiC` على المقاولين الكبار جداً الذين يحتاجون GL ثقيل وPayroll معقد، لكن تكلفة الملكية المرتفعة وزمن التنفيذ الطويل يجعلان منه خياراً غير مناسب لشركات المقاولات الصغيرة والمتوسطة (`100–1000` مستخدم أولي) في السعودية ومصر.
  - **معلومات غير متاحة علناً:** أسعار الشرائح الرسمية الدقيقة، عقود SLA المحددة في الإمارات، وتفاصيل البنية السحابية الداخلية.
- **[توصية مقترحة لـ `ERPsys`]:**
  - استنساخ **مبدأ "قاعدة البيانات الموحّدة" (`Single Source of Truth`)** الموجود جزئياً لدينا عبر `withTenant()` وربطه **بأستاذ عام خفيف (`GL`)** بحيث يرحّل كل `IPC` و`AP Invoice` و`VO` و`GRN` قيداً محاسبياً ذرياً تلقائياً — **مع تقديم واجهة أسرع وأبسط وسعر يناسب السوق العربي المتوسط (`SME/Mid-Market`)**.

### 3.3 `devmanue.com` — **devManue Engineering Studio**
- **المصدر:** `https://devmanue.com/`
- **[حقيقة موثقة]:**
  - **ليس بائع SaaS جاهزاً للمقاولات**، بل هو **استوديو هندسة أنظمة ومعمارية برمجيات مخصصة (Founder-led Full-Stack Architecture Studio)** يقوده Manue Towett.
  - يبرز في قدرات هندسية قابلة للاستلهام: **Domain-Driven Architecture**، نماذج بيانات عالية التزامن، أنظمة متخصصة للصناعات الثقيلة والمدنية (تتبع ضمان جودة وgenealogy لأغشية HDPE واختبارات NDT)، **ETL/Data Pipelines** (`Python/FastAPI/Pandas`) + **OCR لمعالجة المستندات**، **Cloud/DevOps Docker/CI-CD**، و**وكلاء Voice AI بزمن استجابة منخفض (`<800ms`)** ينفّذون Tool Calls على Backend APIs.
  - **التسعير:** مشاريع مخصصة (`Custom Proposals / RFP`)؛ لا توجد باقات SaaS أو وحدات Construction ERP قياسية جاهزة.
- **[استنتاج تقني معقول]:**
  - القيمة المرجعية من `devManue` لـ `ERPsys` ليست في المنافسة المباشرة على سوق ERP، بل في **أنماط الهندسة العملية**: تتبّع سجل الجودة الميداني الدقيق (QA traceability)، خطوط استيعاب OCR للفواتير والمقايسات، و**مساعد صوتي/نصي ميداني (`Voice-to-Daily-Report`)** يملي منه مهندس الموقع تقريره اليومي فيتحول تلقائياً إلى سجل منظم في `DailyReport` / `NCR`.
- **[توصية مقترحة لـ `ERPsys`]:**
  - تبنّي ميزة **`Voice/Text-to-DPR`** و**`QA Material Traceability`** ضمن مراحل التميز (Phases F/G) لا سيما لمهندسي الموقع العرب.

---

## 04. المنافسون الإضافيون (عالمياً وإقليمياً)

| المنصة | الفئة والسوق المستهدف | التخصص الإنشائي | نموذج SaaS والتعدد | شفافية التسعير (موثق) | النظام البيئي والجوال | الجاهزية المؤسسية |
|---|---|---|---|---|---|---|
| **Procore** | مقاولون عامون وتخصصيون (Mid→Enterprise) | عالٍ جداً (PM/Field/Financials) | Multi-tenant SaaS | غير علني ثابت؛ مبني على **ACV** مع **مستخدمين غير محدودين** | أكبر App Marketplace + جوال ممتاز | عالية جداً (ضعف GL مستقل؛ يرتبط بمحاسبة خارجية) |
| **Autodesk Construction Cloud (ACC)** | BIM-Heavy / Design-Build / استشاريون | عالٍ جداً (Docs/Takeoff/Build/BIM) | Multi-tenant SaaS | **Per-seat** (~$700–$1,700+/مستخدم/سنة تقديرياً حسب الحزمة) | أقوى تكامل Revit/CAD/APS + جوال | عالية جداً (محاسبة خفيفة نسبياً) |
| **Oracle Primavera (P6 EPPM / Cloud)** | المشاريع العملاقة (`NEOM`, بنية تحتية) | تخصصي في **CPM & Risk** | Cloud / On-Prem | عروض أسعار مؤسسية per named user | REST/XML/XER + تكامل SAP/Oracle | قصوى للجدولة (ليس ERP محاسبي) |
| **SAP S/4HANA** | شركات عالمية/فئة أولى ($250M+) | متوسط→عالٍ عبر وحدات PS/MM/FI | Public/Private Cloud | ~`$295–$403`/مستخدم/شهر (GROW أساسي) + تنفيذ `$150K–$600K+` | واسع جداً + Joule AI | قصوى (تحتاج إضافات محلية لـ ZATCA/ETA) |
| **Microsoft Dynamics 365** | متوسط→كبير يعتمد منظومة Microsoft | عالٍ عبر **Project Ops + ISVs** | Multi-tenant Cloud | ~`$135–$210+`/مستخدم/شهر لكل تطبيق | Teams / Power BI / Copilot | عالية جداً |
| **Trimble Viewpoint (Vista/Spectrum)** | مقاولون عامون وثقيلون (أمريكا/عالمي) | عالٍ جداً (True Construction ERP) | Hosted / Cloud / On-Prem | مخصص حسب الوحدات وحجم الأعمال | Trimble Construction One + جوال | عالية جداً |
| **Acumatica Construction** | متوسط→كبير ($10M–$500M) | عالٍ جداً (Job Cost + Compliance) | **True Multi-tenant SaaS** | مبني على **الاستهلاك/المعاملات** (~$1K–$2K+/شهر أساساً) | API قوي + جوال | عالية جداً |
| **Sage Construction (300 CRE / Intacct)** | مقاولون متوسطون وكبار | عالٍ جداً (أقوى Job Cost/Payroll) | Cloud (Intacct) / Hybrid | ~$75–$200+/مستخدم متزامن + تنفيذ كبير | تكامل واسع | عالية جداً |
| **Odoo** | SMEs ومقاولات مرنة (واسع جداً في مصر والسعودية) | متوسط (عبر شركاء وتطبيقات) | SaaS (Online) + Dedicated (Odoo.sh) | ~$25–$75/مستخدم/شهر + تنفيذ `$5K–$45K+` | ضخم + استوديو تخصيص | متوسطة→عالية (ZATCA/ETA عبر إضافات شركاء) |
| **ERPNext** | SMEs / EPC (مفتوح المصدر) | جيد (Budgets/Site Warehouses/PO) | Multi-tenant (Frappe Cloud) أو Self-hosted | الكود مجاني؛ الاستضافة ~$25–$125+/شهر + تنفيذ | مرن + REST API | متوسطة→عالية |
| **Buildertrend** | مقاولات سكنية وتجديدات (Residential) | تخصصي سكني (بوابة عميل ممتازة) | Multi-tenant SaaS | اقتباسات مخصصة حسب الحجم | جوال ممتاز | عالية للسكن (ليست GL ERP كامل) |
| **Zoho (Projects/Books/Inventory)** | مقاولات صغيرة وناشئة | خفيف (تجميع وحدات) | Multi-tenant SaaS | شفاف ومنخفض التكلفة | Zia AI + تكاملات جيدة | مناسبة لـ SME الصغير فقط |
| **منافسون إقليميون (السعودية/مصر/الإمارات)** | `BuildaPay` (مصر)، `CorporateStack` (UAE/KSA/EG)، `FirstBit` (KSA)، `Namra`/`Maqder` | متوسط→عالٍ في المقايسات والمستخلصات والاستقطاع | Cloud SaaS إقليمي | مخصص أو شرائح SME إقليمية | عربي RTL أصيل + دعم ZATCA/ETA محلي | نامية وقوية في الامتثال المحلي |

---

## 05. مصفوفة مقارنة الميزات الشاملة (35 فئة)

**المفاتيح:** `✅` مدعوم أصلياً · `🟡` جزئي أو يتطلب إضافة/شريك · `❌` غير متوفر · *(عمود `ERPsys` مبني على تدقيق الكود الفعلي فقط؛ القيم المقارَنة للمنافسين مستندة إلى الوثائق والمصادر العامة)*

| # | الفئة | CMiC | Procore | ACC | Primavera | Odoo | ERPNext | eresource | **ERPsys (الفعلي)** | التوصية لـ ERPsys | القيمة | التعقيد | الأولوية |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Project Management | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | **✅** (`/projects`, WBS, Lifecycle) | إضافة Phases/Milestones/Baselines | عالية | منخفض | P2 |
| 2 | Construction Management | ✅ | ✅ | ✅ | 🟡 | 🟡 | 🟡 | ✅ | **🟡** (Daily/RFI/NCR/HSE/CDE) | إضافة Submittals & Checklists & Mobilization | عالية | متوسط | P1 |
| 3 | Financial Management | ✅ | 🟡 | 🟡 | ❌ | ✅ | ✅ | ✅ | **🟡** (`CostLedger` + `Cashflow` فقط) | إضافة Job Cost WIP + CTC + EAC | قصوى | عالٍ | P1 |
| 4 | Accounting (GL/CoA/AR) | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ | **❌** (لا يوجد شجرة حسابات/قيود يومية/بنوك) | بناء Double-Entry GL + AR + Bank Rec | قصوى | عالٍ | P1 |
| 5 | Procurement | ✅ | ✅ | 🟡 | ❌ | ✅ | ✅ | ✅ | **✅** (PO/GRN/AP 3-Way Match) | إضافة RFQ + Bid Comparison + MR | عالية | متوسط | P1 |
| 6 | Inventory | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ | **🟡** (`Material`, `StockMove`, GRN) | إضافة تعدد المستودعات والتحويلات والحجز والتقييم | عالية | متوسط | P1 |
| 7 | Supplier Management | ✅ | ✅ | 🟡 | ❌ | ✅ | ✅ | ✅ | **✅** (`/suppliers`, `/catalog`, Offers) | إضافة بوابة المورد وتقييم الأداء الآلي | عالية | متوسط | P2 |
| 8 | Subcontractor Management | ✅ | ✅ | 🟡 | ❌ | 🟡 | 🟡 | ✅ | **✅** (Contracts, VO, IPC, Retention, LD) | إضافة بوابة المقاول + Final Account | قصوى | متوسط | P1 |
| 9 | Human Resources | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ | 🟡 | **❌** | بناء Employees, Attendance, Leave, Site Allocation | عالية | عالٍ | P2 |
| 10 | Payroll | ✅ | 🟡 | ❌ | ❌ | ✅ | ✅ | 🟡 | **❌** | بناء Payroll + WPS/GOSI (KSA) & SSI (EG) | عالية | عالٍ | P2 |
| 11 | Equipment Management | ✅ | 🟡 | ❌ | 🟡 | 🟡 | 🟡 | ✅ | **❌** | بناء سجل معدات + صيانة + وقود + إيجار + تكلفة ساعة | متوسطة-عالية | متوسط | P2 |
| 12 | Document Management | ✅ | ✅ | ✅ | 🟡 | 🟡 | 🟡 | 🟡 | **🟡** (CDE + API مرفقات WebP/ClamAV جاهز) | ربط واجهة المرفقات + Markup + Versioning | عالية | منخفض | P1 |
| 13 | CRM | ✅ | 🟡 | ❌ | ❌ | ✅ | ✅ | 🟡 | **❌** | بناء Opportunities + Tendering Pipeline | متوسطة | متوسط | P2 |
| 14 | Sales / Bidding | ✅ | ✅ | 🟡 | ❌ | ✅ | ✅ | ✅ | **🟡** (BOQ تقديري فقط) | بناء دورة المناقصات والترسية (Tender → Project) | عالية | متوسط | P2 |
| 15 | Contract Management | ✅ | ✅ | 🟡 | ❌ | 🟡 | 🟡 | ✅ | **✅** (`Contract`, `VO`, `IPC`) | إضافة SLA/Insurance/Bonds/Expiry Alerts | عالية | منخفض | P1 |
| 16 | Estimation | 🟡 | ✅ | 🟡 | ❌ | ❌ | ❌ | ✅ | **✅** (`/estimation`, Spaces, FinishSystems) | ربط واجهة `finish-systems` + قوالب معيارية | عالية | منخفض | P1 |
| 17 | Quantity Surveying | 🟡 | 🟡 | ✅ | ❌ | ❌ | ❌ | ✅ | **✅** (Takeoff, JMS, BBS `/pricing`) | إضافة Export تقارير استشاري PDF/Excel | عالية | منخفض | P2 |
| 18 | BOQ Management | 🟡 | 🟡 | 🟡 | ❌ | 🟡 | 🟡 | ✅ | **✅** (Hierarchy, Rev, Copy, Import, Compare) | ممتاز حالياً — إضافة `import-preview` لقوالب الموردين | عالية | منخفض | P2 |
| 19 | Cost Control | ✅ | ✅ | ✅ | 🟡 | 🟡 | 🟡 | ✅ | **🟡** (`CostLedger` + Variance في Insights) | إضافة Forecast / Cost-to-Complete / EAC | عالية | متوسط | P1 |
| 20 | Budget Management | ✅ | ✅ | ✅ | 🟡 | 🟡 | ✅ | ✅ | **🟡** (`contractValue` + `BOQ totals`) | إضافة Budget Baseline + Hard/Soft Commitment Control | عالية | متوسط | P1 |
| 21 | Planning & Scheduling | 🟡 | 🟡 | 🟡 | ✅ | 🟡 | 🟡 | ✅ | **✅** (`CPM + EVM` + Villa Blueprint) | إضافة Resource Leveling + Baseline Comparison | عالية | متوسط | P2 |
| 22 | Primavera Integration | 🟡 | 🟡 | 🟡 | ✅ | ❌ | ❌ | ❌ | **🟡** (`XER export` + launcher) | إضافة **استيراد XER/XML** ومزامنة التقدم ثنائية الاتجاه | عالية | متوسط | P2 |
| 23 | BIM Integration | 🟡 | 🟡 | ✅ | ❌ | ❌ | ❌ | ❌ | **❌** | ربط `Autodesk APS Viewer SDK` (IFC/RVT) لاحقاً | متوسطة | عالٍ | P3 |
| 24 | Quality Management | ✅ | ✅ | ✅ | ❌ | 🟡 | 🟡 | 🟡 | **🟡** (`NCR` + `RFI` موجود) | إضافة ITP/Checklists/Inspections/CAPA + Traceability | عالية | متوسط | P1 |
| 25 | Safety Management (HSE) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | 🟡 | **🟡** (`HseIncident` فقط) | إضافة Risk Register, PTW, Toolbox Talks | متوسطة-عالية | متوسط | P2 |
| 26 | Workflow Automation | ✅ | ✅ | ✅ | 🟡 | ✅ | ✅ | ✅ | **🟡** (حالات اعتماد ثابتة) | بناء محرك موافقات قابل للتهيئة (Rules/Thresholds) | عالية | متوسط | P1 |
| 27 | Reporting | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | **🟡** (طباعة IPC/AP + CSV `cost-ledger`) | بناء PDF Report Engine + جدولة التقارير | عالية | متوسط | P1 |
| 28 | Business Intelligence | ✅ | ✅ | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | **🟡** (لوحة تحكم + Health Score) | لوحات مقارنة مشاريع + تصدير Power BI / Metabase | متوسطة-عالية | متوسط | P2 |
| 29 | AI Features | ✅ (`Nexus`) | 🟡 | 🟡 | 🟡 | 🟡 | ❌ | ❌ | **❌** (قواعد منطقية في `insights/engine.ts`) | RAG آمن محلي/سحابي + OCR فواتير + Voice-to-DPR | عالية (تميّز) | عالٍ | P3 |
| 30 | Mobile Applications | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | ✅ | **❌** (Responsive Web فقط) | بناء **Offline-First PWA** للموقع أولاً ثم Native إن لزم | قصوى | متوسط-عالٍ | P1 |
| 31 | Subscription Management | ❌ (Enterprise) | ❌ (Sales) | 🟡 | ❌ | ✅ | ✅ | ❌ | **🟡** (Ed25519 License State + Vendor Admin بدون Billing آلي) | إضافة Plans/Trials/Coupons/Webhooks/Dunning | قصوى | متوسط | P1 |
| 32 | Multi-Tenancy | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 | **✅** (`PostgreSQL FORCE RLS` + معزول Vendor DB) | إضافة Onboarding Wizard + Custom Domains + Branding | قصوى | متوسط | P1 |
| 33 | API Integrations | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 | **🟡** (`78` Route داخلي بدون OpenAPI/Webhooks) | توثيق OpenAPI 3.1 + Webhooks + API Keys لكل مستأجر | عالية | متوسط | P2 |
| 34 | Security | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 | **✅** (JWT/MFA/RLS/KMS/ClamAV/CSRF/RateLimit) | سد فجوة `/api/search` وPage RBAC + `MFA_REQUIRED` | قصوى | منخفض | P0 |
| 35 | Localization (AR/EN + Tax) | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 | **🟡** (عربي RTL ممتاز + `ZATCA TLV/UBL` أساسي؛ **EN ناقص**) | إضافة **i18n EN/LTR كامل** + **ZATCA Ph2 + ETA + UAE Peppol** | قصوى | متوسط-عالٍ | P1 |

---

## 06. مقارنة التقنيات (Technology Stack Comparison)

| البعد | `ERPsys` الحالي | الأنظمة المؤسسية (`CMiC`/`SAP`) | أنظمة SaaS الحديثة (`Procore`/`Odoo`/`ERPNext`) | التقييم الفني |
|---|---|---|---|---|
| **Frontend** | Next.js `16.5.0` (App Router + Turbopack + Partial Prerender) + React `19.3.1` + Tailwind v4 | UI مؤسسي ثقيل/Oracle/Angular قديم جزئياً | React/TS أو OWL (Odoo) أو Frappe JS | **ممتاز — حديث وسريع** |
| **Backend** | Next.js Route Handlers (TS) + Node.js (`ERPsys-Platform`) | Java / ABAP / .NET / Oracle DB PL/SQL | Ruby/Rails/Go/Node أو Python (Odoo/ERPNext) | **ممتاز لسرعة التطوير**؛ ينقصه `Worker` منفصل |
| **Database** | PostgreSQL `16` + Prisma `6.19.3` + `FORCE RLS` + `pg_trgm` | Oracle DB / SQL Server | PostgreSQL / MariaDB | **أفضل خيار** (مجاني، قوي، RLS أصلي، يدعم `pgvector` مستقبلاً) |
| **Precision Math** | `decimal.js` | Fixed-point DB | Decimal/Numeric | **ممتاز** (لا أخطاء floating-point في الأموال) |
| **Cache / Rate Limit** | Redis 7 (لـ rate limiting مع memory fallback) | Enterprise Grid | Redis / Memcached | **متوازن**؛ أضف BullMQ/pg-boss فقط عند بناء Jobs |
| **Object Storage** | SigV4 S3/MinIO + External Local Adapter | Cloud Blob / S3 | S3 / GCS | **ممتاز**؛ يلزم ربط حي في Staging/Prod |
| **Imaging & Files** | `sharp` (WebP + Thumb) + ClamAV TCP | Services منفصلة | CDN Transforms | **ممتاز لحجم S+/M** بدون تكلفة CDN مدفوع |
| **Security Crypto** | `jose` (HS256 JWT), `Ed25519` licenses, `AES-256-GCM + KMS Envelope`, TOTP MFA | HSM / Enterprise Vault | OAuth2 / OIDC / SAML | **قوي جداً**؛ يُنصح بإضافة `OIDC/SSO` لاحقاً للعملاء الكبار |

---

## 07. تحليل المعمارية المؤسسية (Enterprise Architecture Analysis)

### 7.1 مقارنة الأنماط المعمارية لـ `ERPsys`

| النمط | المزايا | العيوب / المخاطر | الحكم لـ `ERPsys` |
|---|---|---|---|
| **Modular Monolith (موصى به)** | سرعة تطوير عالية، معاملات `ACID` عبر الوحدات (`IPC` + `CostLedger` + `GL`)، تشغيل بسيط (`1 Docker container`)، صفر تكلفة شبكة داخلية | يحتاج انضباط حدود الوحدات حتى لا يتضخم الترابط | **✅ الخيار المثالي الآن (Tier S+/M)** |
| **Microservices** | نشر وتوسيع مستقل لكل خدمة | يعقّد المعاملات المالية، يضاعف تكلفة DevOps، يبطئ الفريق الصغير بـ 5–10× | **❌ مرفوض حالياً** (مناسب لـ Tier L فقط) |
| **SOA** | إعادة استخدام خدمات مؤسسية | طبقة ESB ثقيلة وموروثة | **❌ غير مناسب** |
| **Event-Driven (مع Outbox)** | يفصل الآثار الجانبية (إشعارات، إرسال ZATCA/ETA، فهرسة RAG، webhooks، فوترة) | اتساق نهائي (`Eventual Consistency`) يتطلب Idempotency | **✅ يُضاف جزئياً داخل Monolith عبر Transactional Outbox** |
| **DDD / Clean / Hexagonal** | يعزل القواعد المالية والهندسية في `src/lib/domain/*` بعيداً عن Next.js | يضيف طبقات boilerplate إن طُبّق بحرفية على CRUD بسيط | **✅ تطبيق عملي (Pragmatic Hexagonal)** في الوحدات الحساسة (Finance, Tax, Billing, Licensing, Storage) |

### 7.2 المعمارية المستهدفة (Hybrid Modular Monolith + Isolated Vendor Platform)

```mermaid
flowchart TB
  subgraph EDGE["Edge & Security Layer"]
    CDN["TLS Termination / Reverse Proxy / CDN (WAF)"]
  end

  subgraph ERP["ERPsys Customer App (Modular Monolith — Next.js 16)"]
    PROXY["src/proxy.ts (CSRF, Distributed Rate Limit, Security Headers)"]
    UI["App Router UI (RTL AR / LTR EN + PWA Field)"]
    API["Domain API Layer (OpenAPI 3.1, RBAC, ABAC, License Guard)"]
    DOM["Domain Modules (src/lib/modules/*): Projects, BOQ, GL, Procurement, Subcontracts, HR, Fleet, Tax, AI"]
    OUTBOX["Transactional Outbox Table (in PostgreSQL)"]
  end

  subgraph WORKER["ERPsys Background Worker (Separate Process, Same Repo)"]
    JOB["Jobs: ZATCA/ETA Sync, Billing Webhooks, Notifications (Email/WA/SMS), Heavy Imports, Backups, RAG Indexing"]
  end

  subgraph DATA["Customer Data Plane"]
    PG[("PostgreSQL 16 (erpsys_db) — FORCE RLS + pg_trgm + pgvector")]
    REDIS[("Redis 7 — Rate Limit + Locks + Short Cache")]
    S3[("S3 / MinIO Object Store — Encrypted Backups + Attachments")]
    CLAM["ClamAV Daemon"]
  end

  subgraph PLATFORM["ERPsys-Platform (COMPLETELY ISOLATED Vendor Control Plane)"]
    VA["vendor-admin UI / BFF"]
    LA["licensing-api (Ed25519 Signing + Billing Engine)"]
    US["update-service (Signed Releases + HTTP Range 206)"]
    VPG[("PostgreSQL 16 (erpsys_platform_db) — ZERO Customer Business Data")]
  end

  CDN --> PROXY --> UI --> API --> DOM
  DOM --> PG
  DOM --> OUTBOX
  WORKER --> OUTBOX
  WORKER --> PG
  WORKER --> S3
  DOM --> S3
  DOM --> CLAM
  PROXY --> REDIS
  VA --> LA --> VPG
  VA --> US --> VPG
  API -. "HTTPS: License Activation / Update Manifest / Billing Sync" .-> LA
  WORKER -. "Signed Package Downloads" .-> US
```

---

## 08. معمارية تعدد المستأجرين (Multi-Tenant SaaS Architecture)

### 8.1 تقييم استراتيجيات العزل

| الاستراتيجية | العزل الأمني | التكلفة التشغيلية | سهولة الترحيل والنسخ | القرار |
|---|---|---|---|---|
| **Shared DB + Shared Schema + `FORCE RLS` (الحالي)** | عالٍ جداً (مشروط بـ `erpsys_app` `NOBYPASSRLS`) | **الأقل** | عالية جداً (تصدير/استيراد `tenantId` واحد) | **✅ المعتمد لباقات Cloud SaaS (SME/Mid)** |
| **Shared DB + Separate Schema** | عالٍ | متوسطة (تضخم Migrations لـ 1000 schema) | متوسطة | ❌ تعقيد migrations بلا عائد كافٍ الآن |
| **Database-per-Tenant / Dedicated Instance** | **أقصى عزل** (سيادة بيانات) | مرتفعة | ممتازة للعملاء الكبار | **✅ اختياري كـ Enterprise / Self-Hosted Add-on** (نفس الكود يعمل بالفعل!) |
| **Hybrid (الموصى به تجارياً)** | ممتاز | متوازنة | ممتاز | **✅ Shared+RLS لـ Starter/Pro + Dedicated DB/Self-Hosted لـ Enterprise** |

### 8.2 مصفوفة الأدوار الـ 12 المستهدفة وفصل المنصات

| الطبقة | الدور | التطبيق والنطاق | قاعدة البيانات |
|---|---|---|---|
| **Vendor Control Plane** | 1. Platform Owner | `ERPsys-Platform / vendor-admin` فقط | `erpsys_platform_db` |
| **Vendor Control Plane** | 2. Super Administrator | `ERPsys-Platform / vendor-admin` فقط (MFA إلزامي + Dual Approval) | `erpsys_platform_db` |
| **Tenant ERP Plane** | 3. Tenant Administrator / 4. Company Admin | `ERPsys` (`SystemAdmin`, `admin:manage`) | `erpsys_db` (RLS) |
| **Tenant ERP Plane** | 5. Department Managers | `ERPsys` (`ProjectManager`, نطاق أقسام/مشاريع via ABAC) | `erpsys_db` (RLS) |
| **Tenant ERP Plane** | 6. Employees / 7. PM / 8. Engineers / 9. Accountants | `ERPsys` (أدوار مخصصة + `ProjectMember` scoping) | `erpsys_db` (RLS) |
| **External Portal Plane (مقترح)** | 10. Suppliers / 11. Subcontractors / 12. External Clients | بوابة خارجية خفيفة `/portal/*` منفصلة بصلاحيات محدودة جداً وموثقة بـ `partyId` + RLS | `erpsys_db` (RLS + Party policy) |

### 8.3 دورة حياة المستأجر (Tenant Lifecycle)
- **Provisioning & Onboarding:** إنشاء `Tenant` + أدوار افتراضية + `chart of accounts` مبدئي + `CustomerLicenseState` تجريبي + معالج إعداد أولي (البلد، العملة، الضريبة، الشعار، دعوة الفريق).
- **Custom Domains & Branding:** جدول `TenantDomain` مع تحقق TXT وربط `Host` header بحل `tenantId` (قبل الدخول فقط) مع شعار وألوان المستأجر.
- **Feature Flags & Limits:** فرض `maxUsers` و`maxProjects` و`storageQuotaBytes` و`enabledModules` على الخادم داخل `assertTenantEntitlement(tenantId, feature)`.
- **Suspension / Deletion / Export:** تعليق الكتابة فقط (`READ_ONLY`) مع بقاء التصدير والنسخ الاحتياطي مسموحَين دائماً (التزام ملكية بيانات العميل الموجود فعلاً في `licensing/guard.ts`).

---

## 09. معمارية الاشتراكات والفوترة (Subscriptions & Billing Architecture)

### 9.1 دورة حياة الاشتراك (Subscription State Machine)

```mermaid
stateDiagram-v2
  [*] --> TRIALING
  TRIALING --> ACTIVE: Payment Succeeded
  TRIALING --> EXPIRED_READ_ONLY: Trial Ended (No Card)
  ACTIVE --> PAST_DUE: Renewal Failed
  PAST_DUE --> GRACE_PERIOD: Dunning Retry Started (7d)
  GRACE_PERIOD --> ACTIVE: Payment Recovered
  GRACE_PERIOD --> EXPIRED_READ_ONLY: Grace Expired
  ACTIVE --> SUSPENDED: Admin Hold / Chargeback
  ACTIVE --> CANCELLED: Cancel at Period End
  EXPIRED_READ_ONLY --> ACTIVE: Reactivated / License Renewed
  CANCELLED --> ACTIVE: Resubscribed
```

### 9.2 قواعد الاستحقاق والـ Billing Engine (`ERPsys-Platform`)
- **النماذج المدعومة:** Free Trial (14–30 يوماً)، شهري، سنوي (خصم 15–20%)، Enterprise مخصص/Perpetual Self-Hosted، تسعير بالوحدات (Add-ons: HR, Fleet, AI, Portal)، تسعير بالمستخدمين أو حجم المشاريع (`maxProjects` / `storageGB`)، كوبونات وخصومات، ترقية/تخفيض مع `Proration`.
- **معالجة الـ Webhooks بأمان:** التحقق من توقيع HMAC لبوابة الدفع، **مفتاح `Idempotency-Key`** على جدول `BillingWebhookEvent`، معالجة عبر Worker، وتجديد مظروف الترخيص الموقّع بـ `Ed25519` تلقائياً.
- **ملاحظة الفصل الأمني:** الفوترة وتحصيل رسوم SaaS وإصدار التراخيص تقع حصرياً في **`ERPsys-Platform` (`erpsys_platform_db`)**؛ تطبيق العميل يستقبل مظروف ترخيص موقّع فقط.

### 9.3 تقييم بوابات الدفع الإقليمية (حقائق موثقة 2025/2026)

| البوابة | السعودية (KSA) | مصر (Egypt) | الإمارات (UAE) | دعم الاشتراكات المتكررة (Tokenization) | ملاحظات امتثال وتشغيل |
|---|---|---|---|---|---|
| **Moyasar** | ✅ أساسي (سجل سعودي) | ❌ | محدود | ✅ بطاقات + Apple Pay + dunning | مثالي لـ SaaS السعودي (يتطلب CR/رخصة عمل حر وحساب سعودي) |
| **Tap Payments** | ✅ واسع | 🟡 تحقق محلي | ✅ واسع | ✅ يدعم **mada recurring عبر Apple Pay** | خيار قوي جداً لتغطية الخليج الموحدة |
| **HyperPay** | ✅ مؤسسي | 🟡 | ✅ واسع | ✅ Tokenization & recurring (mada/Visa/MC/Apple Pay) | مناسب لباقات Enterprise (قد يربط مع محرك dunning مثل SubscriptionFlow) |
| **Paymob** | ✅ يعمل | ✅ **المهيمن في مصر** | ✅ ترخيص الفئة 3 (CBUAE) | ✅ Recurring APIs & Card Tokenization | **أفضل بوابة إقليمية واحدة لمصر + KSA + UAE معاً** |
| **Fawry (Accept)** | ❌ | ✅ واسع جداً | ❌ | 🟡 متاح لبطاقات؛ الدفع النقدي برقم مرجعي لا يناسب التجديد الآلي | مناسب كخيار ثانوي لفواتير التحويل/النقد السنوية في مصر |
| **Stripe** | ❌ **غير مدعوم محلياً** | ❌ **غير مدعوم محلياً** | ✅ **مدعوم محلياً بالكامل** | ✅ الأفضل عالمياً (`Stripe Billing`) | يتطلب كياناً إماراتياً أو أمريكياً (لا يدعم `mada` محلياً بدون acquiring محلي) |

> **[توصية معمارية]:** بناء واجهة تجريد `PaymentGatewayAdapter` في `ERPsys-Platform` تدعم: **`Tap/Moyasar` (KSA)**، **`Paymob` (Egypt + KSA + UAE)**، و**`Stripe` (UAE & International)**، مع التحويل البنكي اليدوي لفواتير Enterprise السنوية.

---

## 10. تحليل وحدات ERP الإنشائية (Modules A–L)

| الرمز والوحدة | الغرض والأدوار | الكيانات الأساسية (موجود ✓ / مقترح +) | الشاشات والـ APIs | الموافقات والتقارير | معايير القبول |
|---|---|---|---|---|---|
| **A. Project Management** | إدارة المشاريع والـ WBS والمعالم والجدولة | ✓ `Project`, `WbsNode`, `ScheduleActivity` / + `ProjectBaseline`, `ProjectMember`, `Milestone` | `/projects`, `/schedule`, `/api/projects/**` | اعتماد Baseline؛ تقارير S-Curve & SPI/CPI | مقارنة خط الأساس بالفعلي + فرض `ProjectMember` scope |
| **B. Engineering Management** | المخططات، RFI، Submittals، تعليمات الموقع | ✓ `Document`, `DocumentAttachment`, `Rfi` / + `Submittal`, `SiteInstruction`, `Transmittal` | `/field`, `/api/field/documents/**` | دورة WIP→SHARED→PUBLISHED→ARCHIVED | رفع PDF/DWG/صور (WebP+ClamAV) مع إصدارات كاملة |
| **C. Construction Execution** | التعبئة، الحفر، الخرسانة، MEP، التشطيبات، التسليم | ✓ `DailyReport` / + `DailyLaborLog`, `WorkInspection`, `SnagList`, `HandoverCert` | `/field`, `/lifecycle` | اعتماد يومي من مدير الموقع والاستشاري | ربط تقدم `DailyReport` تلقائياً بـ `ScheduleActivity` |
| **D. Quantity Surveying** | المقايسات، الحصر، JMS، أوامر التغيير، المستخلصات | ✓ `BoqItem`, `BoqRevision`, `MeasurementSheet`, `VariationOrder`, `Ipc`, `IpcLine` / + `FinalAccount` | `/boq`, `/estimation`, `/pricing`, `/subcontracts` | سلسلة إعداد→مراجعة→اعتماد (`SoD`) | منع اعتماد نفس المستخدم + دقة `Decimal` |
| **E. Cost Control** | مراكز التكلفة، الميزانيات، الالتزامات، التوقعات | ✓ `CostLedger`, `Cashflow` / + `CostBudgetBaseline`, `CostForecast` | `/finance`, `/api/finance/**` | تنبيهات تجاوز الميزانية (`>90%`, `>100%`) | مطابقة `BAC / EAC / ETC / CPI / VAC` مع `CostLedger` |
| **F. Procurement** | MR، RFQ، مقارنات العروض، PO، GRN، فواتير الموردين | ✓ `PurchaseOrder`, `PoLine`, `GoodsReceipt`, `ApInvoice` / + `MaterialRequest`, `Rfq`, `BidComparison` | `/procurement`, `/catalog`, `/suppliers` | مصفوفة صلاحيات اعتماد مالي حسب القيمة | منع الصرف المزدوج عبر 3-Way Match و`FOR UPDATE` |
| **G. Subcontractor Mgmt** | عقود الباطن، النطاق، المستخلصات، الاستبقاء، الضمان | ✓ `Contract`, `VariationOrder`, `Ipc`, `ContractorWorkRate` / + `ContractBond`, `SubcontractorEval` | `/subcontracts`, `/suppliers`, `/portal/subcontractor` | مراجعة هندسية ثم اعتماد مالي | حساب `Advance Recovery`, `Retention`, `LD`, `VAT` آلياً |
| **H. Inventory** | مستودعات متعددة، تحويلات، حجز، جرد، تقييم | ✓ `Material`, `StockMove` / + `Warehouse`, `StockTransfer`, `StockReservation`, `StockCount` | `/procurement` (تبويب المخزون) | إذن صرف/تحويل/تسوية جرد | تقييم FIFO أو Weighted Average + منع الرصيد السالب بقفل |
| **I. Equipment & Fleet** | سجل المعدات، الصيانة، الوقود، الإيجار، الإنتاجية | + `Equipment`, `EquipmentUsageLog`, `FuelLog`, `MaintenanceOrder`, `RentalContract` | `/equipment`, `/api/equipment/**` | اعتماد ساعات التشغيل وتكلفة المشروع | ترحيل تكلفة المعدة مباشرة على `CostLedger` للمشروع |
| **J. Quality & Safety (QA/QC & HSE)** | الفحوصات، قوائم التحقق، NCR، المخاطر، الحوادث | ✓ `Ncr`, `HseIncident` / + `InspectionChecklist`, `ItpItem`, `PermitToWork`, `RiskRegister` | `/field` + `/qhse` | إغلاق NCR بدليل مصوّر واعتماد استشاري | تتبّع جذر المشكلة (`CAPA`) ومؤشرات `TRIR/LTIFR` |
| **K. Financial Mgmt (GL)** | شجرة الحسابات، القيود اليومية، AP/AR، البنوك، الضرائب | + `ChartOfAccount`, `FiscalPeriod`, `JournalEntry`, `JournalLine`, `ArInvoice`, `BankAccount`, `BankRec`, `TaxSubmission` | `/finance` + `/accounting` | إقفال فترة مالية + مراجعة محاسبية | ميزان مراجعة متوازن (`sum(DR) == sum(CR)`) + ترحيل آلي من IPC/AP/GRN |
| **L. HR & Payroll** | الموظفون، الحضور، Timesheets، الإجازات، الرواتب | + `Employee`, `Attendance`, `Timesheet`, `LeaveRequest`, `PayrollRun`, `Payslip` | `/hr`, `/api/hr/**` | اعتماد مدير المشروع ثم HR ثم المالية | توليد ملف **WPS (مدد/قوى)** + GOSI (KSA) / تأمينات (EG) |

---

## 11. دورات العمل الإنشائية (Construction Workflows)

### 11.1 دورة المقايسة ← المشتريات ← الصرف ← القيد المحاسبي (المستهدفة)

```mermaid
flowchart LR
  MR["Material Request (Site)"] --> RFQ["RFQ & Bid Comparison"]
  RFQ --> PO["Purchase Order (Committed Cost)"]
  PO --> GRN["Goods Receipt (FOR UPDATE lock)"]
  GRN --> STK["StockMove IN (Warehouse)"]
  GRN --> AP["AP Invoice (3-Way Match)"]
  AP --> LED["CostLedger ACTUAL + GL Journal Entry"]
  AP --> TAX["Tax Clearance (ZATCA Ph2 / ETA / Peppol)"]
```

### 11.2 دورة المستخلص وأمر التغيير (`VO` + `IPC` مع فصل المهام `SoD`)

```mermaid
sequenceDiagram
  actor SE as Site Engineer / QS
  actor PM as Project Manager
  actor ACC as Accountant
  participant SYS as ERPsys API + RLS + GL

  SE->>SYS: Create MeasurementSheet (JMS) & Submit IPC
  Note over SYS: Status = SUBMITTED (createdBy = SE)
  PM->>SYS: Review Quantities vs BOQ + Approved VO
  Note over SYS: SoD check: reviewer != creator
  PM->>SYS: Mark REVIEWED
  ACC->>SYS: Approve IPC (calc Gross, Advance, Retention, LD, VAT, Net)
  Note over SYS: SoD check: approver != creator
  SYS->>SYS: Update BoqItem.certifiedQty + Insert CostLedger + (Target) GL Entry
  SYS->>SYS: Queue ZATCA/ETA Invoice Signing & Clearance
```

---

## 12. معمارية قاعدة البيانات (Database Architecture)

> **[حقيقة موثقة]** المخطط التفصيلي الكامل لجميع الـ **58 جدولاً** للعميل و**23 جدولاً** للمنصة موثّق في [database-erd.md](../architecture/database-erd.md).

### 12.1 ملخص المخطط القائم
- **58 نموذجاً في `erpsys_db`:** `Tenant` و`Permission` عالميان، و`56` جدولاً محمياً بـ `ENABLE + FORCE ROW LEVEL SECURITY` (`54` جدولاً عبر `tenantId` + جدولان غير مباشرين: `RefreshToken` عبر `User` و`RolePermission` عبر `Role`).
- **فهارس الأداء المضافة (`20261227_perf_indexes_and_trgm`):** `49` فهرساً (`pg_trgm` للبحث الجزئي `ILIKE`, فهارس RLS، 25 FK، فهارس keyset مركبة) + `19` فهرس FK في `erpsys_platform_db`.
- **الحذف الآمن (`Soft Delete`):** مطبق على الكيانات الأساسية (`Project`, `Party`, `BoqItem`, `Contract`, `User`, `WbsNode`, `Tenant`).

### 12.2 الإضافات الموصى بها (Additive Non-Destructive Migrations Only)
1. **المحاسبة (`GL`):** `ChartOfAccount`, `FiscalPeriod`, `JournalEntry` (immutable بعد الترحيل), `JournalLine` (مع `CHECK` توازن)، `BankAccount`, `BankTransaction`, `ArInvoice`, `TaxSubmission` (لتخزين `UUID`, `ICV`, `PIH`, `ECDSA CSID` ومطابقة ZATCA/ETA).
2. **طابور المهام (`Outbox`):** `OutboxEvent (tenantId, eventType, payloadJson, status, attempts, nextRunAt, idempotencyKey)`.
3. **نطاق المشاريع (`ABAC`):** `ProjectMember (tenantId, projectId, userId, projectRole)`.
4. **بوابات الدفع في `ERPsys-Platform`:** `BillingWebhookEvent (provider, externalEventId UNIQUE, payloadHash, processedAt)`, `Coupon`, `UsageSnapshot`.
5. **الذكاء الاصطناعي (`pgvector`):** `KnowledgeChunk (tenantId, entityType, entityId, permissionCode, content, embedding halfvec(1024))` محمي بـ `FORCE RLS`!
6. **سياسة الهجرة والأرشفة والنسخ:** يُحظر أي `DROP COLUMN` أو `DROP TABLE` قبل: (أ) أخذ نسخة مشفرة موثقة، (ب) تطبيق هجرة توسّعية (`Expand-and-Contract`)، (ج) إرفاق ملف `rollback.sql` مجرَّب، و(د) استخدام `CREATE INDEX CONCURRENTLY` على الجداول الإنتاجية الكبيرة.

---

## 13. نظام التصميم وتجربة المستخدم (UI/UX Design System)

- **الوضع الحالي (`src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/`):** عربي أولاً (`RTL`)، خط `IBM Plex Sans Arabic`، تصميم Obsidian Slate + Amber، مكونات أساسية نظيفة (`primitives.tsx`, `skeletons.tsx`).
- **ما يلزم للوصول لمستوى Enterprise:**
  1. **دعم ثنائي اللغة كامل (`next-intl` أو i18n dictionary):** تبديل ديناميكي `dir="rtl"` (AR) ↔ `dir="ltr"` (EN) مع تنسيق أرقام/تواريخ/عملات محلي.
  2. **الوضع الليلي (`Dark Mode`):** متغيرات CSS Tokens دلالية (`--surface`, `--border`, `--text-primary`) متباينة بمعيار `WCAG 2.1 AA`.
  3. **فصل 7 بوابات/واجهات مستقلة:** (1) `vendor-admin` (معزول كلياً في `ERPsys-Platform`)، (2) `SystemAdmin Settings`، (3) `Executive & Office Staff`، (4) `Field Mobile PWA`، (5) `Supplier Portal`، (6) `Subcontractor Portal`، (7) `External Client Portal`.
  4. **مكونات تفاعلية ناقصة:** DataTable متقدم (Column resize, server pagination, bulk actions)، ConfirmDialog مخصص (بدل `confirm()` المتصفح)، Toast notifications، Kanban (لـ NCR/RFI/Tenders)، ومعرض صور/مرفقات مع Lightbox و`?variant=thumb`.

---

## 14. جرد الشاشات (Screen Inventory — الفعلي + المستهدف)

> **[حقيقة موثقة]** جرد الـ 20 صفحة الحالية مع التفاصيل الكاملة متاح في [routes.md](../architecture/routes.md).

### 14.1 الشاشات الحالية الفعلية (20 صفحة)
- `/` (لوحة التحكم الذكية), `/lifecycle` (8 مراحل), `/projects`, `/projects/[id]`, `/schedule`, `/boq`, `/estimation`, `/pricing`, `/catalog`, `/suppliers`, `/procurement`, `/procurement/invoices/[id]/print`, `/subcontracts`, `/subcontracts/ipcs/[id]/print`, `/finance`, `/field`, `/guide`, `/settings`, `/login` (Public), `/dev/architecture` (Dev-Only — **404 في الإنتاج**).

### 14.2 الشاشات المستهدفة الجديدة (Roadmap Screens)

| المسار المقترح | الغرض | الصلاحية | المصدر / الملاحظات |
|---|---|---|---|
| `/accounting` | شجرة الحسابات، القيود، ميزان المراجعة، تسوية البنوك | `finance:read/write` | وحدة GL الجديدة (Phase D) |
| `/procurement/rfq` | طلبات المواد، طلبات الأسعار، مصفوفة مقارنة العروض | `procurement:read/write` | Phase D |
| `/inventory/warehouses` | تعدد المستودعات، التحويلات، الجرد والتقييم | `inventory:read/write` | Phase D |
| `/equipment` | سجل المعدات، الوقود، الصيانة، الإيجار | `equipment:read/write` | Phase D |
| `/hr` & `/hr/payroll` | الموظفون، الحضور، Timesheets، مسيرات الرواتب وWPS | `hr:read/write` | Phase D |
| `/crm/tenders` | الفرص، المناقصات، الترسية والتحويل إلى مشروع | `crm:read/write` | Phase D |
| `/qhse` | فحوصات الجودة ITP/Checklists، تصاريح العمل PTW، سجل المخاطر | `projects:read/write` | Phase D |
| `/portal/supplier` | عروض أسعار الموردين، أوامر الشراء، رفع الفواتير | `portal:supplier` (Party-scoped) | Phase D/H |
| `/portal/subcontractor` | العقود، طلبات الصرف، رفع المستخلصات والمستندات | `portal:subcontractor` | Phase D/H |
| `/portal/client` | متابعة التقدم، الصور المعتمدة، اعتماد أوامر التغيير | `portal:client` | Phase H |
| `/ai` | المساعد الذكي (RAG معزول)، OCR الفواتير، تحليل المخاطر | `ai:use` + entitlement | Phase G |
| `/onboarding` | معالج تهيئة شركة جديدة (ضريبة، عملة، شعار، مستخدمون) | `admin:manage` | Phase B |
| `/billing` | استعراض الباقة والفواتير والترقية داخل تطبيق العميل (عبر API موقّع) | `admin:manage` | Phase C |

---

## 15. معمارية الـ API (API Architecture)

> **[حقيقة موثقة]** يضم `ERPsys` حالياً **78 ملف `route.ts`** (موثقة بالكامل في [api-map.md](../architecture/api-map.md)) وتضم `ERPsys-Platform` **44 نقطة نهاية** موثقة في [routes.md](../architecture/routes.md).

### 15.1 القواعد القياسية الحالية
- **المصادقة:** `requirePermission(code)` (401/403) داخل `withTenant(tenantId)` مع `FORCE RLS`.
- **حماية الكتابة بالترخيص:** `assertTenantLicenseWritable(tenantId)` على أكثر من 40 مسار عمل تعديلي (قراءة/تصدير/نسخ احتياطي مفتوحة دائماً).
- **الترقيم (Pagination):** `src/lib/pagination.ts` (cursor UUID + limit افتراضي `50` وأقصى `100`) مع هيدرز `X-Page-Limit`, `X-Has-More`, `X-Next-Cursor` للحفاظ على توافق الواجهات القائمة.
- **الأخطاء:** `src/lib/api-error.ts` (ترجمة أخطاء Prisma/Auth/Validation إلى رسائل عربية واضحة دون تسريب stack trace).
- **الحماية الحافة (`src/proxy.ts`):** CSRF/Origin للمعاملات المعدّلة + Rate Limiting موزع (`Redis` مع fallback للذاكرة) + `X-Content-Type-Options: nosniff` + `Cache-Control: no-store, private` (باستثناء `/api/health` وتنزيل المرفقات/المصغّرات).

### 15.2 ما يلزم للوصول لمعيار Enterprise API
1. **توثيق `OpenAPI 3.1` + Swagger UI (Dev-Only / Customer Docs):** توليد المخطط تلقائياً من تعريفات `Zod`.
2. **Versioned External API (`/api/v1/*`):** للمتكاملين الخارجيين مع `TenantApiKey` (hashed SHA-256 + scopes + rotation + rate limit مستقل).
3. **Outbound Webhooks:** أحداث `ipc.approved`, `po.issued`, `grn.received`, `invoice.cleared`, `ncr.opened` موقّعة بـ `HMAC-SHA256` مع إعادة محاولة أسّية (`Outbox Worker`).
4. **Idempotency Keys:** دعم ترويسة `Idempotency-Key` على جميع عمليات الإنشاء المالية (`PO`, `GRN`, `AP Invoice`, `IPC`, `JournalEntry`).

---

## 16. استراتيجية التكاملات (Integration Strategy)

| التكامل | الاستخدام التجاري | API / البروتوكول الرسمي | المصادقة | المزامنة ومعالجة الأخطاء | الأمان / الترخيص | التعقيد |
|---|---|---|---|---|---|---|
| **ZATCA Fatoora Phase 2 (KSA)** | اعتماد وإبلاغ الفواتير الضريبية الإلكترونية (`B2B Clearance` / `B2C Reporting`) | UBL 2.1 XML + Fatoora REST API (`developer-portal.zatca.gov.sa`) | ECDSA Keypair + CSR → **CCSID → PCSID** (OTP) | B2B متزامن مع fallback queue؛ B2C خلال 24 ساعة؛ تسلسل `ICV` + `PIH` غير قابل للكسر | حفظ المفاتيح في KMS؛ حظر تعديل/حذف الفاتورة (إشعار دائن/مدين فقط) | **عالٍ** |
| **Egypt ETA (e-Invoice / e-Receipt)** | الامتثال الضريبي في مصر | ETA REST API + JSON/XML + **GS1 / EGS** item codes | OAuth2 + **e-Seal** (USB/Cloud Token) | التحقق لحظي للـ B2B و24 ساعة للـ B2C | توقيع إلكتروني مرخّص من هيئة تنمية صناعة تكنولوجيا المعلومات | **عالٍ** |
| **UAE FTA Peppol (5-Corner)** | الفوترة الإلكترونية B2B/B2G بالإمارات | شبكة **Peppol** عبر مزوّد خدمة معتمد (ASP) | شهادات Peppol + AS4 | غير متزامن عبر ASP webhooks | التعاقد مع ASP معتمد | متوسط–عالٍ |
| **Oracle Primavera P6** | استيراد/تصدير الجداول الزمنية العملاقة | **XER / XML** + Oracle Primavera Cloud REST API | OAuth2 / Token | Jobs خلفية للاستيراد/التصدير (`P6 -> WBS/Activities -> Progress`) | لا يحلّ محل ترخيص Oracle P6 | متوسط |
| **Microsoft Project** | تبادل `.mpp` / `MSPDI XML` | MSPDI XML (مفتوح) + Graph / Project API | OAuth2 (اختياري) | رفع/تنزيل ملف XML عبر Worker | مجاني عبر XML | منخفض–متوسط |
| **Autodesk Platform Services (APS / ACC)** | عارض BIM 2D/3D (Revit/AutoCAD/IFC) + مزامنة Docs/Issues | APS Data Mgmt, Viewer SDK, AEC Data Model API | OAuth2 (2-legged / 3-legged) | استعلام عناصر النموذج وربطها ببنود `BOQ` | رسوم استهلاك APS Tokens | **عالٍ** |
| **WhatsApp Business Cloud API** | تنبيهات الموافقات الفورية وتأخير التوريد وروابط المستخلصات | Meta Graph API (`/{PHONE_NUMBER_ID}/messages`) + Webhooks | Bearer System User Token | غير متزامن عبر Outbox + قوالب معتمدة مسبقاً | رسوم محادثات Meta + موافقة العميل | منخفض–متوسط |
| **Email / SMS** | OTP, فواتير، تنبيهات SLA | SES / Resend / SMTP (Email)، Unifonic/Twilio (SMS GCC/EG) | API Key في KMS | Outbox مع retry وbounce tracking | عدم تسريب PII في السجلات | منخفض |
| **Cloud Storage & Backup** | تخزين المرفقات والنسخ المشفرة | S3-compatible (AWS S3 `me-central-1` / MinIO / GCS) | SigV4 (مطبّق فعلاً في `storage.ts`!) | Retries + SHA-256 verification | Object Lock (WORM) للنسخ | منخفض (جاهز!) |
| **Maps & Geolocation** | توقيع حضور الموقع وصور DPR جغرافياً | Leaflet + OpenStreetMap أو Google Maps | API Key (إن استُخدم Google) | إحداثيات `(lat, lng)` على `DailyReport` | اختياري ومراعي للخصوصية | منخفض |
| **E-Signature** | توقيع العقود والمستخلصات وأوامر التغيير | DocuSign / Adobe Sign أو توقيع محلي معتمد (Nafath/e-Sign) | OAuth2 + Webhooks | حفظ نسخة PDF موقعة + SHA-256 | تحقق قانوني حسب الدولة | متوسط |
| **BI Platforms** | تقارير تنفيذية ومقارنات محافظ | Read-only SQL View (RLS) / OData / REST / Metabase | OAuth2 / API Key | View مجمّع / Materialized View | عزل `tenantId` صارم | منخفض–متوسط |

---

## 17. فرص الذكاء الاصطناعي والأتمتة (AI & Automation)

### 17.1 مقارنة خيارات التشغيل (خصوصية البيانات أولاً!)

| الخيار | التكلفة | خصوصية بيانات العملاء (PDPL) | ملاءمة اللغة العربية | التوصية |
|---|---|---|---|---|
| **Local Self-Hosted (`Ollama` + `Qwen 3 / 2.5 14B–32B` + `bge-m3` + `pgvector halfvec`)** | تكلفة GPU ثابتة فقط (بدون فاتورة توكن) | **قصوى (لا تخرج البيانات خارج الدولة أو الخادم)** | ممتازة في `Qwen 2.5/3` | **✅ الخيار الأول للعملاء المؤسسيين وذوي الحساسية السيادية** |
| **Cloud APIs (`Gemini / OpenAI / Anthropic` بمناطق إقليمية + Zero Data Retention)** | حسب الاستهلاك | متوسطة–عالية (بشرط موافقة المستأجر وإزالة PII) | ممتازة | **✅ خيار إضافي (Opt-in per Tenant) لسرعة وجودة OCR/Extraction** |

### 17.2 معمارية RAG الآمنة والمعزولة لكل مستأجر

```mermaid
flowchart LR
  SRC["ERP Records & PDFs (Docs, Contracts, BOQ, Invoices, NCRs)"] --> SYNC["Outbox Trigger (on Create/Update)"]
  SYNC --> REDACT["PII Redaction & Permission Tagging"]
  REDACT --> EMB["Local Embedding (bge-m3 via Ollama)"]
  EMB --> PGV[("PostgreSQL + pgvector (halfvec + HNSW)\\nFORCE RLS (tenantId) + permissionCode filter")]
  Q["User Question"] --> RLS_Q["Vector Search inside withTenant() + Role Filter"]
  PGV --> RLS_Q --> LLM["Qwen 3 (Ollama) or Approved Regional Cloud LLM\\nStrip <think> tags, temp=0.1"]
  LLM --> ANS["Grounded Arabic/English Answer + Source Citations"]
```

### 17.3 أعلى 8 حالات استخدام ذات عائد حقيقي (`ROI`)
1. **OCR واستخراج الفواتير وعروض الموردين:** تحويل PDF/صور إلى مسودات `ApInvoice` أو `SupplierOffer` للمراجعة البشرية (بدون اعتماد تلقائي!).
2. **المساعد الصوتي/النصي للموقع (`Voice-to-DPR`):** مستلهم من نمط `devManue` — مهندس الموقع يسجل ملاحظة صوتية عربية فتُحوَّل إلى مسودة `DailyReport` + `NCR` منظمة.
3. **تحليل ومقارنة المقايسات (`BOQ Anomaly Check`):** اكتشاف البنود ذات الأسعار الشاذة أو الوحدات غير المتطابقة مقارنة بقاعدة `SupplierOffer`.
4. **كشف مخاطر الجدول الزمني والتوريد المبكر:** ترقية قواعد `insights/engine.ts` الحالية بنموذج تنبؤ بتأخير البنود الحرجة ذات `leadTimeAlertDays`.
5. **البحث الدلالي في العقود والمواصفات (`Contract Search`):** استخراج بنود الغرامات والاستبقاء وشروط الدفع من مرفقات العقود مع ذكر رقم الصفحة.
6. **تنبؤ التكلفة عند الإنجاز (`EAC Forecasting`):** مقارنة وتيرة الحرق الحالية بالجدول الزمني ونسبة الإنجاز الفعلي.
7. **تقييم أداء الموردين والمقاولين:** تجميع نسب التأخير والمرتجعات و`NCR` المرتبطة بكل طرف.
8. **تقارير لغة طبيعية آمنة:** استعلامات قراءة محصورة بـ `Views` معتمدة وصلاحية المستخدم (ممنوع توليد SQL خام عشوائي وتنفيذه مباشرة!).

---

## 18. التقييم الأمني والامتثال الإقليمي (Security & Compliance)

### 18.1 الحالة الأمنية الفعلية في الكود
- **[حقيقة موثقة] نقاط القوة القائمة:** `HS256 JWT` (`jose`), `TOTP MFA + Recovery Codes + Step-up`, `PostgreSQL FORCE RLS` على `56/56` جدول بيانات مستأجرين, `erpsys_app` (`NOBYPASSRLS`), `Proxy CSRF/Origin + Distributed Redis Rate Limit`, `Ed25519` licensing, `AES-256-GCM + KMS Envelope` backups, `Magic Bytes + PE/ELF/Shebang block + ClamAV TCP INSTREAM`, `0` unsafe raw SQL, `Safe CSV formula sanitization`, `AuditLog` شامل.
- **[حقيقة موثقة] ثغرات/ملاحظات مفتوحة يجب إغلاقها (`P0/P1`):**
  1. `/api/search` يحتاج تصفية نتائج حسب صلاحيات الكيان (لا يسرّب بين الشركات لكن قد يسرّب بين الأدوار داخل نفس الشركة).
  2. صفحات `Server Components` تحتاج فحص صلاحية الدور قبل تصيير البيانات.
  3. تفعيل `MFA_REQUIRED_FOR_HIGH_RISK=true` وإلزام MFA لـ `SystemAdmin` وموظفي `ERPsys-Platform` في الإنتاج.
  4. معالجة الثغرات الـ 7 غير المباشرة (`npm audit --omit=dev`: `0 critical`, `6 high`, `1 moderate`) في تبعيات `ERPsys` (`exceljs`/`prisma`).
  5. إزالة تحذيرات `dynamic fs` بوضع `/*turbopackIgnore: true*/` أو حصر المسارات، وفصل `primavera/launch` المحلي تماماً عن حاويات السحابة (أمان ضد تنفيذ عمليات على خادم Cloud!).

### 18.2 الامتثال القانوني مقابل الممارسات الهندسية (السعودية، مصر، الإمارات)

| الدولة واللائحة | **المتطلب القانوني الإلزامي (Legal Requirement)** | **الممارسة الهندسية الموصى بها (Engineering Practice)** | أثرها على `ERPsys` |
|---|---|---|---|
| **السعودية — PDPL (SDAIA) + NCA (ECC-2 / CCC-2)** | ضوابط مشددة لنقل البيانات الشخصية عبر الحدود، حقوق أصحاب البيانات (DSR)، سجل معالجة (`RoPA` المادة 30)، وإبقاء البيانات الحساسة داخل المملكة لجهات معينة | الاستضافة في مناطق سحابية داخل السعودية (`Riyadh`/`Jeddah`/`Dammam`)، مفاتيح KMS محلية، تشفير أثناء النقل والسكون، تقييد إرسال PII لأدوات AI عالمية | إتاحة خيار Deployment Region = `KSA` + حقل موافقة AI لكل مستأجر + أداة تصدير/حذف بيانات موظف |
| **السعودية — ZATCA Phase 2** | `UBL 2.1 XML`, `ECDSA CSID`, `ICV`, `PIH`, `UUID`, `QR`, **Clearance (B2B)** / **Reporting (B2C ≤24h)** وعدم قابلية تعديل الفاتورة الصادرة | Outbox Worker + قفل تسلسل `ICV` لكل وحدة EGS + أرشفة XML الموقّع | تطوير `src/lib/zatca/` من Phase 1/أساسي إلى Phase 2 كامل |
| **مصر — قانون حماية البيانات 151/2020 (PDPC)** | حماية البيانات الشخصية والمالية والرواتب؛ نقلها عبر الحدود يتطلب تراخيص/موافقات من المركز وتوفر حماية مكافئة | استضافة محلية/إقليمية مرخّصة، فصل بيانات HR/Payroll، سياسات احتفاظ واضحة | لا تقم بنسخ قواعد بيانات عملاء مصر افتراضياً لمناطق غير مرخصة |
| **مصر — ETA (e-Invoice / e-Receipt)** | توقيع إلكتروني (`e-Seal`) + ترميز `GS1/EGS` + إرسال لحظي لبوابة الضرائب | محوّل `EgyptEtaAdapter` مستقل عن ZATCA | **لا يُنسخ** منطق ZATCA لمصر؛ لكل دولة adapter مستقل |
| **الإمارات — Federal PDPL + DIFC/ADGM + FTA Peppol** | حوكمة نقل البيانات (`SCCs` أو دول ذات حماية مكافئة) + الانتقال لنموذج **Peppol 5-corner** عبر مزوّد خدمة معتمد (`ASP`) | استضافة `UAE` (`me-central-1`) + تكامل ASP | محوّل `UaePeppolAdapter` |

---

## 19. استراتيجية البنية التحتية وDevOps

### 19.1 بيئات التشغيل الثلاث
- **Development (محلي):** Docker Compose (`PostgreSQL 16`, `Redis 7`, `MinIO`, `ClamAV` اختياري) + `/dev/architecture` مفعّل فقط هنا.
- **Staging (إلزامي قبل GA):** مطابقة للإنتاج مع TLS + `erpsys_app` (`NOBYPASSRLS`) + `S3/MinIO Object Lock` + `Vault/KMS` + `ClamAV` + `ERPsys-Platform` في شبكة وDB منفصلَين تماماً.
- **Production:**
  - *Cloud SaaS:* Containers خلف Reverse Proxy/TLS (Caddy/Nginx/ALB) + Managed PG16 (PITR + Daily Backups) + Redis 7 + S3 + Worker container.
  - *Self-Hosted Enterprise:* Docker Compose مصلَّب (`non-root user`, `read-only` rootfs حيثما أمكن، `no vendor code`, `no private keys`) + external backup mount/S3.

### 19.2 مقارنة خيارات الاستضافة (دون انحياز لمزوّد واحد)

| الخيار | ملاءمة مناطق الخليج/مصر | التكلفة الشهرية التقديرية (بداية `100–1000` مستخدم) | ملاحظة القرار |
|---|---|---|---|
| **AWS (`me-central-1` UAE / KSA) أو GCP (Dammam) أو Oracle Cloud (Riyadh/Jeddah)** | **الأفضل للامتثال السيادي** (PDPL/NCA) | متوسطة→عالية (`$250–$900+/mo`) | الأفضل لعملاء السعودية والإمارات المؤسسيين |
| **Azure (UAE North / Qatar)** | ممتاز لعملاء Dynamics/M365 | متوسطة→عالية | ممتاز للعملاء ذوي عقود Microsoft |
| **VPS مخصص / Hetzner / DigitalOcean (Dev/Staging أو SME خارج متطلب الإقامة)** | منخفضة لمتطلبات السعودية الحساسة | **منخفضة (`$40–$180/mo`)** | ممتاز للـ Staging واختبارات الحمل أو أسواق مرنة |

### 19.3 المراقبة والرصد (`Observability`) والـ CI/CD
- **Structured Logging (JSON):** `requestId`, `tenantId`, `userId`, `route`, `durationMs`, `status` (مع إخفاء كامل لأي أسرار أو tokens).
- **Metrics & Errors:** OpenTelemetry / Sentry / Prometheus+Grafana لمراقبة زمن الاستجابة `p95`, أخطاء DB, امتلاء طابور `Outbox`, وصحة النسخ الاحتياطي.
- **CI/CD (`GitHub Actions`):** نقل workflows إلى جذر `.github/workflows/` في الريبو الخاص المعتمد (`ERPsys-ver-1.01`) مع تشغيل `npm run db:seed` قبل `npm test` (حل فشل الـ CI السابق في `phase1/6/10`) + `docker build` + فحص عزل الحاويات (`test ! -d /app/apps/vendor-admin`).

---

## 20. الاستراتيجية التجارية والمنتجية (Commercial & Product Strategy)

### 20.1 شرائح العملاء المستهدفة (`ICP`)
1. **المقاولون الصغار والمتوسطون (`SME Contractors`, 10–100 مستخدم)** — الشريحة الأسرع تبنياً في السعودية ومصر والإمارات (حاسبة الكميات + BOQ + المستخلصات + المشتريات + امتثال ضريبي جاهز بدون تعقيد SAP/CMiC).
2. **شركات التشطيبات والديكور والمقاولات المتخصصة** — ميزة تنافسية فورية لدينا بفضل `/estimation` (الفراغات والفتحات والتشطيبات) و`/pricing` (`BBS` للحديد) و`/catalog`.
3. **المقاولون الكبار (Enterprise Self-Hosted)** — يشترون **ترخيصاً دائماً أو سنوياً (`Perpetual/Annual`)** على خوادمهم الخاصة للامتثال لسيادة البيانات.

### 20.2 نقاط التميّز الحقيقية لـ `ERPsys`
- **عربي RTL أصلي + دورة مقاولات من 8 مراحل** جاهزة من اليوم الأول.
- **تسعير مرن ومنصف** (لا يفرض `$100K+` مثل CMiC/SAP ولا يفرض رسوماً على كل مقاول باطن محدود).
- **ملكية كاملة لبيانات العميل** (التزام صريح في الكود: القراءة والتصدير والنسخ الاحتياطي المشفر لا تُغلق أبداً حتى عند انتهاء الاشتراك!).
- **أمن وسيادة بيانات جاهزان** (`FORCE RLS` + خيار `Self-Hosted` + ذكاء اصطناعي محلي مستقبلاً عبر `Ollama/Qwen`).

### 20.3 مقترح هيكلة الباقات *(تقدير تجاري مبدئي للتجربة)*
| الباقة | المستخدمون | أبرز الوحدات | نموذج النشر |
|---|---|---|---|
| **Starter (الأساسية)** | حتى 10 | مشاريع، BOQ، موردون، مشتريات، تقارير ميدانية | Cloud SaaS |
| **Growth / Pro (المتقدمة)** | حتى 50 | + CPM/Primavera، تقدير كميات/BBS، مستخلصات/عقود باطن، ZATCA/ETA، مرفقات | Cloud SaaS |
| **Enterprise** | غير محدود / مخصص | + GL، HR/Payroll/WPS، معدات، بوابات خارجية، AI محلي، KMS مخصص، SLA | Cloud مخصص أو **Self-Hosted** |

- **إعادة توجيه النمو:** Trial ذاتي لمدة 14 يوماً مع **مشروع فيلا جاهز تجريبي (`villa-blueprint.ts` موجود فعلاً!)** ليلمس العميل القيمة في أول 5 دقائق + مركز مساعدة مدمج يمتد من `/guide` الحالي.

---

## 21. تحليل الفجوات (Gap Analysis — P0 إلى P3)

| Gap ID | الفئة | الوضع الحالي (دليل) | الوضع المستهدف | الأثر التجاري/الأمني | التعقيد | الأولوية | الحل الموصى به |
|---|---|---|---|---|---|---|---|
| **GAP-01** | Security / AuthZ | `GET /api/search` يفحص `getSessionContext()` فقط (`src/app/api/search/route.ts`) | تصفية نتائج كل كيان حسب `hasPermission()` | منع اطلاع غير المصرح لهم على عناوين العقود/المستخلصات | منخفض | **P0** | تمرير صلاحيات المستخدم وتصفية استعلامات البحث بالـ role |
| **GAP-02** | Security / AuthZ | الصفحات (`src/app/**/page.tsx`) تفحص الجلسة لا الدور | فحص الصلاحية على مستوى كل صفحة (`requirePagePermission`) | حماية قراءة `/finance`, `/settings`, `/suppliers` من الأدوار غير المخوّلة | منخفض | **P0** | إنشاء helper `requirePagePermission()` وتطبيقه على الصفحات الحساسة |
| **GAP-03** | Security / Runtime | `primavera/launch/route.ts` ينفّذ `child_process.spawn` على النظام | تقييد `launch` بوضع `SELF_HOSTED_DESKTOP` / `development` فقط | منع محاولات تنفيذ أوامر غير مقصودة في بيئة Cloud SaaS | منخفض | **P0** | تعطيل route بـ `404` عندما `DEPLOYMENT_MODE=CLOUD` |
| **GAP-04** | Infrastructure / GA | غياب Staging حي بـ S3 + KMS + ClamAV + Redis + CI root (`REMAINING-RISKS.md`) | بيئة Staging مكتملة واجتياز اختبارات DR + MFA + Docker build | شرط حرج لترقية النظام من `CONDITIONALLY READY` إلى `READY` | متوسط | **P0** | تجهيز Staging + إصلاح مسار `.github/workflows/` + `db:seed` |
| **GAP-05** | Security / Deps | 7 ثغرات غير مباشرة (`npm audit --omit=dev`) + `MFA_REQUIRED_FOR_HIGH_RISK=false` | `0` ثغرات high وتفعيل MFA إلزامي للإداريين | خفض سطح الهجوم والامتثال | منخفض–متوسط | **P0** | ترقية متدرجة لـ `exceljs`/`prisma` مع تشغيل `tests/all.test.ts` |
| **GAP-06** | Compliance (KSA/EG/UAE) | `ZATCA TLV/UBL` أساسي فقط (`src/lib/zatca/`) | `ZATCA Ph2` + `Egypt ETA` + `UAE Peppol` عبر adapters منفصلة | شرط قانوني للبيع التجاري في الأسواق الثلاثة | عالٍ | **P1** | بناء `TaxComplianceAdapter` + `TaxSubmission` + Outbox |
| **GAP-07** | Accounting (GL) | `CostLedger` + `Cashflow` فقط (`/finance`) | Double-Entry GL (`CoA`, `Journal`, `AR`, `Bank Rec`, `Periods`) | شرط أساسي لمنافسة `CMiC` و`ERPNext` و`Odoo` كـ True ERP | عالٍ | **P1** | بناء وحدة GL وترحيل ذري تلقائي من IPC/AP/GRN |
| **GAP-08** | Commercial / Billing | تراخيص `Ed25519` يدوية في `ERPsys-Platform` بدون بوابات دفع | Subscriptions + Trials + Dunning + `Paymob/Tap/Moyasar/Stripe` | أتمتة الإيرادات والاشتراكات SaaS | متوسط | **P1** | بناء `BillingWebhookEvent` و`PaymentGatewayAdapter` في المنصة |
| **GAP-09** | Async Architecture | لا يوجد Background Worker / Outbox دائم | `OutboxEvent` في PG + Worker منفصل | منع timeout عند الاستيراد الضخم، الضرائب، الإشعارات، AI | متوسط | **P1** | إضافة `Outbox` + Worker (مثل `pg-boss` أو cron loop آمن) |
| **GAP-10** | UI Completeness | 8 APIs بلا واجهة (المرفقات، `finish-systems`، `catalog/import-preview`، `mfa/reset`) | واجهات كاملة خاصة معرض صور المرفقات (`?variant=thumb`) | استثمار الميزات المبنية فعلياً في الخلفية | منخفض | **P1** | إضافة الأزرار والمعارض وربط الـ APIs الجاهزة |
| **GAP-11** | Field Mobile UX | Responsive Web فقط (يتوقف عند انقطاع شبكة الموقع) | **Offline-First PWA** لتقارير `DailyReport`, `NCR`, `RFI`, `Photos` | مضاعفة التبنّي الميداني لمهندسي الموقع | متوسط–عالٍ | **P1** | Service Worker + IndexedDB queue + conflict resolution |
| **GAP-12** | Procurement / Inventory | PO/GRN/StockMove/AP بدون MR/RFQ وتعدد مستودعات | MR + RFQ + Bid Matrix + Warehouses + Transfers + Valuation | إكمال دورة المشتريات والمخزون للمقاولين المتوسطين والكبار | متوسط | **P1** | إضافة جداول وشاشات MR/RFQ وWarehouses |
| **GAP-13** | Localization (EN/LTR) | واجهة عربية RTL فقط تقريباً | i18n كامل **AR (RTL) / EN (LTR)** + Dark Mode | فتح سوق المقاولين الدوليين والإماراتيين متعددي اللغات | متوسط | **P1** | إدخال قاموس ترجمة وإدارة `dir` ديناميكياً |
| **GAP-14** | HR / Payroll / Fleet | غير موجودة حالياً | HR + Timesheets + Payroll/WPS + Equipment/Fleet | تغطية جميع بنود التكلفة المباشرة بالمشروع | عالٍ | **P2** | بناء وحدتَي `/hr` و`/equipment` وربطهما بـ `CostLedger` |
| **GAP-15** | CRM / Tenders / External Portals | غير موجودة حالياً | Pipeline مناقصات + بوابات المورد/المقاول/العميل | رفع القيمة التنافسية ومنافسة `Procore`/`Buildertrend` | متوسط–عالٍ | **P2** | إضافة `/crm/tenders` وبوابات `/portal/*` مع Party RLS |
| **GAP-16** | Integrations & API | لا يوجد OpenAPI 3.1 أو Webhooks أو استيراد XER كامل | OpenAPI + API Keys + Webhooks + Primavera XER/XML import | قابلية التكامل المؤسسي | متوسط | **P2** | `Zod` → OpenAPI + `Outbox` Webhooks + محلل XER |
| **GAP-17** | AI & BIM | قواعد منطقية فقط (`insights/engine.ts`) | RAG محلي (`Ollama/Qwen + pgvector`) + OCR + `Voice-to-DPR` + `APS BIM` | تميّز سوقي قوي للمنافسة مع `CMiC Nexus` | عالٍ | **P3** | تنفيذ معزول RLS وOpt-in per tenant |

---

## 22. خارطة الطريق التطويرية (Development Roadmap — Phases A–H)

> *ملاحظة: جميع التقديرات الزمنية هي **تقديرات تخطيطية (`Estimates`)** تفترض فريقاً من 2–3 مهندسين متفرغين أو تطويراً مسرَّعاً بوكلاء البرمجة.*

| المرحلة | المهام الرئيسية (`Task IDs`) | الاعتمادات | الملفات / قواعد البيانات المتأثرة | معيار القبول | التقدير |
|---|---|---|---|---|---|
| **Phase A: الأسس الأمنية والمعمارية** | `A1` تصفية `/api/search` حسب RBAC · `A2` `requirePagePermission()` · `A3` تعطيل `primavera/launch` في السحابة · `A4` تطبيق `20261227_perf_indexes_and_trgm` حياً + تشغيل 70 اختباراً · `A5` ترقية تبعيات `npm audit` + `MFA_REQUIRED_FOR_HIGH_RISK=true` · `A6` توحيد CI في جذر `ERPsys-ver-1.01` مع `db:seed` | Docker حي | `src/app/api/search/route.ts`, `src/lib/tenant.ts`, `src/app/**/page.tsx`, `.github/workflows/ci.yml` | 0 ثغرات P0، 70/70 اختبار أخضر + CI أخضر | 1–2 أسبوع |
| **Phase B: أساس تعدد المستأجرين SaaS** | `B1` واجهات المرفقات (`?variant=thumb` + معرض صور) و`finish-systems` و`catalog/import-preview` و`mfa/reset` · `B2` معالج `/onboarding` مع بيانات `villa-blueprint` تجريبية · `B3` `TenantDomain` وBranding و`assertTenantEntitlement()` · `B4` `ProjectMember` ABAC | Phase A | `src/app/onboarding/`, `src/components/`, `prisma/schema.prisma` | شركة جديدة تبدأ العمل خلال <5 دقائق ومعزولة بالكامل | 2–3 أسابيع |
| **Phase C: الاشتراكات والفوترة** | `C1` `BillingWebhookEvent` + `PaymentGatewayAdapter` في `ERPsys-Platform` · `C2` ربط `Paymob` (EG/KSA/UAE) + `Tap`/`Moyasar` (KSA) + `Stripe` (UAE) · `C3` Coupon/Trial/Dunning/Proration · `C4` صفحة `/billing` داخل العميل | Phase B | `ERPsys-Platform/apps/licensing-api/`, `ERPsys/src/app/billing/` | دورة Trial→Paid→PastDue→Grace→ReadOnly→Active آلية بـ Idempotency | 3–4 أسابيع |
| **Phase D: الوحدات الإنشائية الأساسية الناقصة** | `D1` **GL / Accounting** (`CoA`, `JournalEntry`, `AR`, `BankRec`) · `D2` **MR / RFQ / Warehouses / Valuation** · `D3` **Equipment & Fleet** · `D4` **HR / Attendance / Payroll / WPS** · `D5` **QHSE** (`ITP/Checklists/PTW/Risk`) · `D6` **CRM & Tenders** | Phase A/B | نماذج Prisma جديدة + migrations غير تدميرية + APIs + صفحات `/accounting`, `/equipment`, `/hr`, `/qhse`, `/crm` | ترحيل قيود متوازنة تلقائياً من IPC/AP/GRN؛ تكلفة المعدات والرواتب تنعكس في `CostLedger` | 8–12 أسبوعاً |
| **Phase E: التكاملات المالية والتشغيلية** | `E1` `OutboxEvent` + Background Worker · `E2` **ZATCA Phase 2** (`CCSID/PCSID`, `ICV`, `PIH`, Clearance/Reporting) · `E3` **Egypt ETA** (`e-Seal`, `GS1/EGS`) · `E4` **UAE Peppol ASP** · `E5` **WhatsApp/Email/SMS** · `E6` **Primavera XER/XML import** + `OpenAPI 3.1` + Webhooks | Phase C/D | `src/lib/zatca/`, `src/lib/tax/eta.ts`, `src/lib/worker/`, `src/lib/integrations/` | اجتياز اختبارات Sandbox لـ ZATCA وETA، ونجاح إشعارات Outbox مع إعادة المحاولة | 6–8 أسابيع |
| **Phase F: التقارير المتقدمة والواجهة الدولية** | `F1` محرك تقارير PDF رسمية ثنائية اللغة · `F2` لوحات BI مقارنة بين المشاريع (`EAC/VAC/CPI/SPI`) · `F3` **i18n EN/LTR كامل + Dark Mode** · `F4` **Offline-First PWA** للموقع | Phase D/E | `src/app/`, `src/components/ui/`, `public/manifest.json`, Service Worker | تقارير PDF موثقة + تبديل فوري AR/EN + حفظ `DailyReport` دون إنترنت | 4–6 أسابيع |
| **Phase G: الذكاء الاصطناعي والأتمتة** | `G1` `pgvector (halfvec)` + `FORCE RLS` knowledge index · `G2` `Ollama + Qwen 3 + bge-m3` محلي (مع خيار Cloud Opt-in) · `G3` OCR الفواتير وعروض الموردين · `G4` `Voice-to-DPR` · `G5` تنبؤ تأخيرات وتجاوزات الميزانية | Phase E | `src/lib/ai/`, Worker RAG indexer, `/ai` UI | صفر تسريب بين المستأجرين أو الأدوار؛ إجابات موثّقة بالمصدر | 4–6 أسابيع |
| **Phase H: الأداء والتوسّع والمؤسسية** | `H1` بوابات `/portal/supplier`, `/portal/subcontractor`, `/portal/client` · `H2` `Autodesk APS BIM Viewer` · `H3` اختبارات حمل (`k6` لـ 1000+ مستخدم و100k+ صف) · `H4` `SSO / OIDC / SAML` · `H5` تشغيل Staging/Prod DR drill وتحويل الحالة إلى **`READY`** | Phase D–F | `src/app/portal/`, `tests/all.test.ts`, Terraform/IaC | زمن استجابة `p95 < 300ms` لقوائم keyset + اجتياز اختبار استعادة كارثة كامل | 4–6 أسابيع |

---

## 23. قائمة التنفيذ الفورية (Sprint-Ready Backlog لوكلاء البرمجة)

| الترتيب | Task ID | المهمة التنفيذية المحددة | الملفات المستهدفة | التحقق |
|---:|---|---|---|---|
| 1 | `BL-01` | تشغيل Docker Desktop وتطبيق `20261227_perf_indexes_and_trgm/migration.sql` وتشغيل `npm test` الكامل (70/70) + فحص `EXPLAIN ANALYZE` | `prisma/migrations/20261227_perf_indexes_and_trgm/`, `tests/all.test.ts` | `npm test` أخضر + `pg_indexes` يؤكد 49 فهرساً |
| 2 | `BL-02` | تصفية نتائج `GET /api/search` حسب صلاحيات المستخدم (`commercial:read`, `procurement:read`, `parties:read`, `boq:read`, `projects:read`) | `src/app/api/search/route.ts` | اختبار تكامل لـ `SiteEngineer` في `tests/all.test.ts` |
| 3 | `BL-03` | إنشاء `requirePagePermission()` وتفعيله على `/finance`, `/settings`, `/suppliers`, `/procurement`, `/subcontracts` | `src/lib/tenant.ts`, `src/app/**/page.tsx` | منع تصيير صفحات حساسة للأدوار غير المخوّلة |
| 4 | `BL-04` | تعطيل `/api/projects/[id]/schedule/primavera/launch` عندما `DEPLOYMENT_MODE === "CLOUD"` | `src/app/api/projects/[id]/schedule/primavera/launch/route.ts` | يرجع `404` في وضع السحابة |
| 5 | `BL-05` | بناء واجهة معرض المرفقات (رفع، تحميل، مصغّرات `?variant=thumb` مع `loading="lazy"` وwidth/height، حذف) في `/field` | `src/components/`, `src/app/field/page.tsx` | اختبار رفع PNG→WebP + thumb + تنزيل 304 |
| 6 | `BL-06` | إضافة واجهات `finish-systems` و`catalog/import-preview` وزر `admin MFA reset` في `/settings` | `src/components/CatalogFormsClient.tsx`, `src/components/SettingsStudioClient.tsx` | جميع المسارات الخلفية الـ 8 لها UI أو موثقة |
| 7 | `BL-07` | نقل `.github/workflows/ci.yml` إلى جذر `ERPsys-ver-1.01` مع تشغيل `npm run db:seed` قبل `npm test` وتنظيف `origin` القديمة | `.github/workflows/` | نجاح CI + `docker build` + فحص العزل |
| 8 | `BL-08` | تصميم وإضافة `OutboxEvent` + `Background Worker` (أساس ZATCA Ph2 / ETA / Billing / Notifications) | `prisma/schema.prisma`, `src/lib/worker/` | معالجة مهام بـ `Idempotency-Key` وretry |

---

## 24. سجل المخاطر (Risk Register)

| ID | الخطر | الاحتمال | الأثر | الحالة / التخفيف |
|---|---|---|---|---|
| **RSK-01..11** | المخاطر التشغيلية الـ 11 الموثقة في [REMAINING-RISKS.md](../architecture/REMAINING-RISKS.md) (غياب S3/KMS/ClamAV الحية محلياً، `docker build` غير منفّذ محلياً، `ERPsys-Platform` بدون ريبو خاص منفصل، `MFA_REQUIRED_FOR_HIGH_RISK=false`، 7 ثغرات تبعيات، حجم Base64 سابقاً — خُفّف بـ 10MB budget) | متوسط–عالٍ | عالٍ | خطة الترقية إلى `READY` في Staging موثقة بالكامل |
| **RSK-12** | تشغيل `DATABASE_URL` بمستخدم `erpsys` (Superuser) بدل `erpsys_app` (`NOBYPASSRLS`) | منخفض–متوسط | **حرج (كسر RLS)** | إضافة فحص startup healthcheck يرفض التشغيل في الإنتاج إذا كان `rolsuper` أو `rolbypassrls` مفعّلاً! |
| **RSK-13** | تأخر الامتثال الضريبي (`ZATCA Ph2` / `ETA` / `Peppol`) يوقف التعاقدات التجارية في الخليج ومصر | عالٍ | عالٍ | إعطاء الأولوية لـ `Phase E` مباشرة بعد أساس `GL` و`Outbox` |
| **RSK-14** | تجاوز `SiteEngineer` للرؤية عبر `/api/search` أو الصفحات غير المقيدة بالدور | متوسط | متوسط | إغلاق `GAP-01` و`GAP-02` في `Phase A` فوراً |
| **RSK-15** | إرسال بيانات مقاولات/رواتب سرية لمزودي AI سحابيين بدون ترخيص (مخالفة PDPL / Law 151) | متوسط | عالٍ | فرض Opt-in صريح لكل مستأجر + خيار `Ollama/Qwen` المحلي كافتراضي سيادي |
| **RSK-16** | توسّع النطاق (`Scope Creep`) ببناء GL + HR + Fleet + AI دفعة واحدة | عالٍ | عالٍ | الالتزام الصارم بترتيب المراحل `A → B → C → D → E` وعدم تخطي بوابات القبول |

---

## 25. استراتيجية الاختبارات (Testing Strategy)

- **السياسة الإلزامية المعتمدة في المستودع (`AGENTS.md`):**
  - جميع اختبارات `ERPsys` في **ملف واحد فقط**: `D:\code\ERPSYSTEM\ERPsys\tests\all.test.ts` (`70` اختباراً حالياً).
  - جميع اختبارات `ERPsys-Platform` في **ملف واحد فقط**: `D:\code\ERPSYSTEM\ERPsys-Platform\tests\all.test.ts` (`9` اختبارات حالياً).
  - **ممنوع** إنشاء أي ملف `*.test.ts` أو `*.spec.ts` جديد؛ يُضاف كل اختبار جديد في قسم معزول داخل `all.test.ts`.
- **هرم الاختبارات المستهدف:**
  1. **Unit & Math Tests:** `Decimal.js` للـ BOQ/IPC/VAT/Retention/LD/CPM/EVM/BBS/ZATCA/CSV/Pagination/Image optimize.
  2. **Integration & DB/RLS Tests:** عزل مستأجرين `Tenant A vs Tenant B` عبر `erpsys_app` (`FORCE RLS`)، منع تجاوز الكميات (`FOR UPDATE`)، منع الرصيد السالب، ومنع اعتماد المنشئ (`SoD`).
  3. **Security & Licensing Tests:** `Ed25519` signatures، clock rollback، التراخيص المنتهية (read-only + export allowed)، MFA TOTP replay protection، `CSRF/Origin`، `magic bytes + ClamAV mock`.
  4. **E2E Browser Tests (إضافة مقترحة — Playwright):** مسارات الدخول + MFA + إنشاء مشروع + استيراد BOQ + دورة PO→GRN→AP + IPC + تبديل AR/EN + فحص `Skeleton` وMobile RTL.
  5. **Load & Performance Tests (`k6`):** تحميل `100,000` صف في `BoqItem`/`CostLedger`/`AuditLog` وقياس `p95` لـ pagination و`pg_trgm` search.

---

## 26. استراتيجية النشر والإصدارات (Deployment Strategy)

1. **خطوط النشر المزدوجة:**
   - **Cloud SaaS:** Blue/Green أو Rolling Deployment خلف Load Balancer مع فحص `/api/health` + فصل حاويات `ERPsys` و`Worker` عن `ERPsys-Platform`.
   - **Self-Hosted Enterprise:** حزم إصدارات موقّعة بـ `Ed25519` عبر `update-service` (دعم `HTTP Range 206` و`SHA-256`).
2. **قواعد النشر الإلزامية:**
   - أخذ **نسخة احتياطية مشفّرة موثقة (`PRE_UPDATE`)** تلقائياً قبل أي ترقية أو migration.
   - تطبيق migrations الإضافية فقط (`Expand-and-Contract`) مع `rollback.sql` جاهز.
   - تفعيل `LICENSE_ENFORCEMENT=strict` و`MFA_REQUIRED_FOR_HIGH_RISK=true` و`MALWARE_SCAN_REQUIRED=true` في الإنتاج.
   - إجراء تدريب **استعادة كارثة فعلي (DR Drill)** من نسخة خارجية + استرجاع مفتاح ترخيص مفقود بموافقة ثنائية في Staging قبل كل إصدار رئيسي.

---

## 27. التوسع المستقبلي (Future Expansion)

- **الربع 1–2 بعد `READY`:** بوابات خارجية للموردين والمقاولين والعملاء، تطبيق **PWA Offline-First** للموقع، ودعم كامل للغة الإنجليزية (LTR).
- **الربع 3–4:** تكامل **BIM 5D** عبر `Autodesk APS Viewer SDK` (ربط عناصر 3D Revit مباشرة ببنود `BOQ` و`CostLedger`)، والذكاء الاصطناعي المحلي (`Ollama/Qwen + pgvector`) و`Voice-to-DPR`.
- **السنة الثانية:** أسواق خليجية وعربية إضافية (الأردن، الكويت، عمان، قطر، المغرب) عبر بنية **Country Tax & Labor Packs** قابلة للتفعيل لكل مستأجر، إضافة إلى تتبع إنترنت الأشياء (`IoT Telemetry`) لحساسات المعدات والخرسانة والوقود.

---

## 28. المصادر والمراجع (Sources & References)

### 28.1 مصادر المنافسين والتوثيق الرسمي (تم التحقق عبر الويب في 2026-12-27 / 2026-12-28)
- **eresource Nfra:** https://www.eresourceerp.com/ (ميزات المقاولات، Mobile App، والتسعير المخصص)
- **CMiC Construction ERP:** https://www.cmicglobal.ae/ و https://www.cmicglobal.com/ (Single Database Platform™، Nexus AI، Pricing & Mobile)
- **devManue Engineering Studio:** https://devmanue.com/ (حلول مخصصة، QA traceability، OCR/ETL، Voice AI)
- **Procore / ACC / Oracle Primavera / CMiC:** مقارنات عامة ومراجع منتجات (`autodesk.com`, `oracle.com`, `procore.com`)
- **Odoo / ERPNext / Acumatica / Sage / Trimble Viewpoint / Buildertrend / Zoho:** وثائق وتسعيرات السوق (`acumatica.com`, `trimble.com`, `frappe.io`, `buildertrend.com`, `zoho.com`, `sap.com`, `microsoft.com`)
- **منافسون إقليميون:** `buildapay.com`, `corporatestack.com`, `firstbit.sa`, `getnamra.com`, `maqder.com`
- **بوابات الدفع الإقليمية:** `moyasar.com`, `tap.company`, `hyperpay.com`, `paymob.com`, `fawry.com` (وعدم توفر Stripe المحلي في KSA/Egypt مقابل دعمه في UAE)
- **التكاملات الرسمية:**
  - Oracle Primavera Cloud REST API & P6 docs: https://docs.oracle.com/
  - Autodesk Platform Services (APS) / BIM 360 / ACC: https://aps.autodesk.com/ — https://aps.autodesk.com/developer/overview — https://aps.autodesk.com/en/docs/bim360/v1/overview/introduction/
  - Meta WhatsApp Business Cloud API: https://developers.facebook.com/docs/whatsapp/cloud-api/get-started — https://developers.facebook.com/docs/whatsapp
  - ZATCA Fatoora Developer Portal: https://zatca.gov.sa/ *(راجع بوابة المطورين الرسمية لآخر تحديثات Fatoora SDK وCSID)*
- **الامتثال الإقليمي والخصوصية:** KSA PDPL (SDAIA) & NCA (ECC-2/CCC-2)، Egypt Data Protection Law No. 151/2020 (PDPC) & ETA، UAE Federal PDPL & DIFC/ADGM & FTA Peppol.
- **ملاحظة المصادر المفقودة علناً:** الأسعار الرقمية الثابتة ووثائق API الداخلية التفصيلية ومخططات قواعد البيانات الخاصة لـ `eresource Nfra` و`CMiC` و`Trimble Viewpoint` و`Buildertrend` و`devManue` غير منشورة علناً وتم توثيق ذلك صراحةً دون تخمين.

### 28.2 ملفات المشروع الفعلية التي استُند إليها
- `ERPsys/docs/architecture/architecture-graph.json` *(تحليل AST الكامل لـ 175 ملفاً + 58 + 23 جدولاً)*
- `ERPsys/docs/architecture/sitemap.md`, `routes.md`, `dependencies.md`, `database-erd.md`, `api-map.md`, `permissions.md`, `architecture.md`
- `ERPsys/docs/architecture/REMAINING-RISKS.md`
- `ERPsys/prisma/schema.prisma`, `ERPsys/prisma/rls_policies.sql`, `ERPsys/prisma/migrations/20261227_perf_indexes_and_trgm/migration.sql`
- `ERPsys/src/proxy.ts`, `ERPsys/src/lib/auth/rbac.ts`, `ERPsys/src/lib/tenant.ts`, `ERPsys/src/lib/prisma.ts`, `ERPsys/src/lib/licensing/guard.ts`, `ERPsys/src/lib/backup/engine.ts`, `ERPsys/src/lib/documents/image-optimize.ts`, `ERPsys/src/lib/pagination.ts`
- `ERPsys/docker-compose.yml`, `ERPsys/Dockerfile`, `ERPsys/package.json`, `ERPsys/AGENTS.md`
- `ERPsys-Platform/prisma/schema.prisma`, `ERPsys-Platform/package.json`, `ERPsys-Platform/apps/**`
