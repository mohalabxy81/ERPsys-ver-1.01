# ERPsys — Complete Application Sitemap & Navigation Flows

> Generated from actual source code at `2026-12-27T21:47:16.846Z`.  
> Total Pages: **20** (18 Tenant + 1 Public Auth + 1 Dev-Only).  
> Orphan Pages: **0** | Broken Links: **0**.

## 1. Page Hierarchy Tree

```text
/
├── [نظرة عامة]
│   ├── / — لوحة التحكم الذكية
│   ├── /lifecycle — دورة المشروع (8 مراحل)
├── [الهندسة والتخطيط]
│   ├── /projects — المشاريع و WBS
│   │   └── /projects/[id]
│   ├── /schedule — الجدول الزمني CPM و EVM
│   ├── /boq — المقايسات (BOQ)
│   ├── /estimation — حاسبة الكميات والفراغات
│   ├── /pricing — التسعير والحديد (BBS)
├── [التجارية والمشتريات]
│   ├── /catalog — دليل المواد والأسعار
│   ├── /suppliers — الموردون والمقاولون
│   ├── /procurement — المشتريات والمخزون
│   │   └── /procurement/invoices/[id]/print
│   ├── /subcontracts — عقود الباطن والمستخلصات
│   │   └── /subcontracts/ipcs/[id]/print
│   ├── /finance — المالية والتدفق النقدي
├── [الميدان والمعرفة]
│   ├── /field — الميدان والجودة (NCR/RFI)
│   ├── /guide — دليل المهندس المدني
│   ├── /settings — إعدادات الشركة والترخيص
├── /login — Authentication (Public + MFA TOTP)
└── /dev/architecture — Interactive Architecture Explorer (DEV_ONLY / SystemAdmin)
```

## 2. Navigation Flow Diagram (Sidebar + Sub-Routes)

```mermaid
flowchart TD
  LOGIN["/login (Public Auth + MFA)"] --> HOME["/ (Executive Dashboard)"]
  SHELL["AppShell (Sidebar Navigation)"]
  SHELL --> G_0["نظرة عامة"]
  G_0 --> P__["/"]
  G_0 --> P__lifecycle["/lifecycle"]
  SHELL --> G_1["الهندسة والتخطيط"]
  G_1 --> P__projects["/projects"]
  G_1 --> P__schedule["/schedule"]
  G_1 --> P__boq["/boq"]
  G_1 --> P__estimation["/estimation"]
  G_1 --> P__pricing["/pricing"]
  SHELL --> G_2["التجارية والمشتريات"]
  G_2 --> P__catalog["/catalog"]
  G_2 --> P__suppliers["/suppliers"]
  G_2 --> P__procurement["/procurement"]
  G_2 --> P__subcontracts["/subcontracts"]
  G_2 --> P__finance["/finance"]
  SHELL --> G_3["الميدان والمعرفة"]
  G_3 --> P__field["/field"]
  G_3 --> P__guide["/guide"]
  G_3 --> P__settings["/settings"]
  P__procurement --> P__proc_inv_print["/procurement/invoices/[id]/print"]
  P__projects --> P__projects__id_["/projects/[id] (Project & WBS Detail)"]
  P__subcontracts --> P__sub_ipc_print["/subcontracts/ipcs/[id]/print"]
  DEV["/dev/architecture (DEV_ONLY: SystemAdmin + localhost)"] -. "404 in production" .- SHELL
  VENDOR["ERPsys-Platform / vendor-admin (Isolated Super Admin DB)"]
```

## 3. User Journey Flowcharts

### 3.1 Core Construction Project Lifecycle (8 Stages)

```mermaid
flowchart LR
  S1["1. /projects\nCreate Project & WBS"] --> S2["2. /schedule\nCPM Network & EVM"]
  S2 --> S3["3. /boq\nBOQ Import / Copy / Revisions"]
  S3 --> S4["4. /estimation & /pricing\nTakeoff Spaces & Steel BBS"]
  S4 --> S5["5. /catalog & /suppliers\nSpecs, Brands & Supplier Offers"]
  S5 --> S6["6. /procurement\nPO -> GRN -> StockMove -> AP Invoice"]
  S6 --> S7["7. /subcontracts\nContracts -> VO -> IPC -> ZATCA XML"]
  S7 --> S8["8. /finance & /field\nCostLedger, Cashflow, Daily/RFI/NCR/HSE/CDE"]
```

### 3.2 Authentication & MFA User Journey

```mermaid
flowchart TD
  U["User opens tenant page"] --> CHK{"Valid erpsys_token cookie?"}
  CHK -- No --> LOG["Redirect to /login"]
  LOG --> POST["POST /api/auth/login (slug + credentials)"]
  POST --> MFA{"MFA Enabled?"}
  MFA -- Yes --> CHAL["mfaChallengeToken -> POST /api/auth/mfa/login-complete"]
  MFA -- No --> SET["Set HttpOnly JWT Cookie"]
  CHAL --> SET
  SET --> HOME["Access Tenant Workspace"]
  CHK -- Yes --> HOME
```

### 3.3 License, Backup & Signed Update Journey

```mermaid
flowchart LR
  ACT["/settings -> /api/license/activate\n(Ed25519 Signed License)"] --> GUARD["assertTenantLicenseWritable()\nGuards Mutating Business APIs"]
  BKP["POST /api/backups/status\nAES-256-GCM + KMS Envelope"] --> S3["External Mount / S3\n+ 10MB Inline Attachment Budget"]
  UPD["GET /api/updates/available\nEd25519 Signed Manifest"] --> PRE["Mandatory Pre-Update Backup"] --> INST["POST /api/updates/install"]
```

## 4. Orphan Pages & Broken Links Audit

- **Orphan Pages:** `0` (every tenant page is reachable via `AppShell` sidebar or parent list page).
- **Broken Links:** `0` (all static and dynamic `href` targets resolve to real App Router pages).
- **Isolated Vendor UI:** Super Admin lives strictly in `ERPsys-Platform/apps/vendor-admin` (separate repo, container, and database `erpsys_platform_db`).
