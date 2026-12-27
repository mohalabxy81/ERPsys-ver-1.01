# ERPsys — Complete API Endpoint Mapping

> Generated from actual source code at `2026-12-27T21:47:16.846Z`.  
> Customer API Route Files: **78** | Broken API Callers: **0** | Headless / Uncalled by UI: **3**.  
> Isolated Vendor Platform Endpoints: **44** (listed in [routes.md](./routes.md)).

## 1. Customer ERP & Dev-Only API Routes (78)

Legend: `RLS` = `withTenant()`, `LIC` = `assertTenantLicenseWritable()`, `AUD` = `recordAuditLog()`, `PAGE` = cursor pagination headers (`X-Page-Limit`, `X-Has-More`, `X-Next-Cursor`).

| Endpoint | Methods | Module | Scope | Auth / Permission | Guards | Prisma Models | UI Callers |
|---|---|---|---|---|---|---|---:|
| `/api/audit` | GET | Platform & Governance | TENANT | `audit:read` | RLS • PAGE | AuditLog | 0 |
| `/api/auth/login` | POST | Auth & RBAC | TENANT | PUBLIC_OR_CUSTOM | RLS • AUD | User | 2 |
| `/api/auth/logout` | POST | Auth & RBAC | TENANT | PUBLIC_OR_CUSTOM | — | — | 1 |
| `/api/auth/me` | GET | Auth & RBAC | TENANT | SESSION_ONLY | RLS | User | 1 |
| `/api/auth/mfa/confirm` | POST | Auth & RBAC | TENANT | SESSION_ONLY | — | — | 1 |
| `/api/auth/mfa/disable` | POST | Auth & RBAC | TENANT | SESSION_ONLY | — | — | 1 |
| `/api/auth/mfa/enroll` | POST | Auth & RBAC | TENANT | SESSION_ONLY | RLS | User | 1 |
| `/api/auth/mfa/login-complete` | POST | Auth & RBAC | TENANT | PUBLIC_OR_CUSTOM | RLS • AUD | User | 1 |
| `/api/auth/mfa/reset` | POST | Auth & RBAC | TENANT | `admin:manage` | — | — | 1 |
| `/api/auth/mfa/status` | GET | Auth & RBAC | TENANT | SESSION_ONLY | — | — | 1 |
| `/api/auth/mfa/verify` | POST | Auth & RBAC | TENANT | SESSION_ONLY | — | — | 1 |
| `/api/backups/restore` | POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | CustomerBackupRecord | 1 |
| `/api/backups/status` | GET, POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | CustomerBackupRecord | 1 |
| `/api/boq/compare` | GET | BOQ & Takeoff | TENANT | `boq:read` | RLS | BoqRevision | 1 |
| `/api/boq/copy` | POST | BOQ & Takeoff | TENANT | `boq:write` | RLS • LIC • AUD | BoqItem, Project | 1 |
| `/api/boq/import-preview` | POST | BOQ & Takeoff | TENANT | `boq:write`, `boq:read` | RLS • LIC • AUD | BoqItem, Project, WbsNode | 1 |
| `/api/boq/measurement-sheets` | GET, POST, PATCH, DELETE | BOQ & Takeoff | TENANT | `boq:read`, `boq:write` | RLS • LIC • AUD | BoqItem, MeasurementSheet | 1 |
| `/api/boq/revisions` | GET, POST, PATCH, DELETE | BOQ & Takeoff | TENANT | `boq:read`, `boq:write`, `boq:approve` | RLS • LIC • AUD | BoqItem, BoqRevision, BoqRevisionLine | 1 |
| `/api/boq/templates` | GET, POST, PATCH, DELETE | BOQ & Takeoff | TENANT | `boq:read`, `boq:write` | RLS • LIC • AUD | BoqItem, BoqTemplate, BoqTemplateItem, Project | 1 |
| `/api/boq/templates/apply` | POST | BOQ & Takeoff | TENANT | `boq:write` | RLS • LIC • AUD | BoqItem, BoqTemplate, Project | 1 |
| `/api/catalog/brands` | GET, POST, PATCH, DELETE | Catalog | TENANT | `procurement:read`, `procurement:write` | RLS • LIC • AUD | Brand | 1 |
| `/api/catalog/categories` | GET, POST, PATCH, DELETE | Catalog | TENANT | `procurement:read`, `procurement:write` | RLS • LIC • AUD | MaterialCategory | 1 |
| `/api/catalog/import-preview` | POST | Catalog | TENANT | `procurement:write`, `procurement:read` | RLS • LIC • AUD | CommercialProduct, Party, SupplierOffer | 1 |
| `/api/catalog/offers` | GET, POST, PATCH, DELETE | Catalog | TENANT | `procurement:read`, `procurement:write`, `commercial:approve` | RLS • LIC • AUD • PAGE | CommercialProduct, MaterialSpec, Party, SupplierOffer, Tenant | 2 |
| `/api/catalog/products` | GET, POST, PATCH, DELETE | Catalog | TENANT | `procurement:read`, `procurement:write` | RLS • LIC • AUD | Brand, CommercialProduct, MaterialSpec | 1 |
| `/api/catalog/specs` | GET, POST, PATCH, DELETE | Catalog | TENANT | `procurement:read`, `procurement:write` | RLS • LIC • AUD | MaterialCategory, MaterialSpec | 2 |
| `/api/commercial/ipcs` | GET, POST, PATCH, DELETE | Subcontracts & IPC | TENANT | `commercial:read`, `commercial:write`, `commercial:approve` | RLS • LIC • AUD | Cashflow, Contract, CostLedger, Ipc, IpcLine, Tenant | 3 |
| `/api/commercial/ipcs/[id]/zatca` | GET | Subcontracts & IPC | TENANT | `commercial:read` | RLS | Ipc, Tenant | 2 |
| `/api/commercial/variation-orders` | GET, POST, PATCH, DELETE | Subcontracts & IPC | TENANT | `commercial:read`, `commercial:write` | RLS • LIC • AUD | Contract, VariationOrder | 2 |
| `/api/contractors/work-rates` | GET, POST, PATCH, DELETE | Suppliers & Parties | TENANT | `parties:read`, `parties:write` | RLS • LIC • AUD | ContractorWorkRate, Party | 2 |
| `/api/dev/architecture` | GET | Dev Tools | DEV_ONLY | `admin:manage` | — | — | 0 |
| `/api/estimation/estimates` | GET, POST, PATCH, DELETE | Estimation & Pricing | TENANT | `boq:read`, `boq:write`, `boq:approve` | RLS • LIC • AUD | BoqItem, FinishSystem, ProjectSpace, QuantityEstimateLine | 1 |
| `/api/estimation/finish-systems` | GET, POST, PATCH, DELETE | Estimation & Pricing | TENANT | `boq:read`, `boq:write`, `boq:approve` | RLS • LIC • AUD | FinishSystem | 1 |
| `/api/estimation/reconciliation` | GET | Estimation & Pricing | TENANT | `boq:read` | RLS | Project, QuantityEstimateLine, StockMove | 1 |
| `/api/estimation/spaces` | GET, POST, PATCH, DELETE | Estimation & Pricing | TENANT | `boq:read`, `boq:write` | RLS • LIC • AUD | Project, ProjectSpace, SpaceOpening | 2 |
| `/api/field/daily-reports` | GET, POST, PATCH, DELETE | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | DailyReport, Project | 2 |
| `/api/field/documents` | GET, POST, PATCH, DELETE | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | Document, Project | 2 |
| `/api/field/documents/[id]/attachments` | GET, POST | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | Document, DocumentAttachment | 1 |
| `/api/field/documents/[id]/attachments/[attachmentId]` | DELETE | Field & CDE | TENANT | `projects:write` | RLS • LIC • AUD | DocumentAttachment | 1 |
| `/api/field/documents/[id]/attachments/[attachmentId]/download` | GET | Field & CDE | TENANT | `projects:read` | RLS | DocumentAttachment | 1 |
| `/api/field/hse` | GET, POST, PATCH, DELETE | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | HseIncident, Project | 2 |
| `/api/field/ncrs` | GET, POST, PATCH, DELETE | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | Ncr, Project | 2 |
| `/api/field/rfis` | GET, POST, PATCH, DELETE | Field & CDE | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD • PAGE | Project, Rfi | 2 |
| `/api/finance/cost-ledger` | GET | Finance & Cost | TENANT | `finance:read` | RLS • PAGE | Cashflow, CostLedger | 1 |
| `/api/health` | GET | Core & Shell | TENANT | PUBLIC_OR_CUSTOM | — | — | 2 |
| `/api/insights` | GET | Dashboard & Shell | TENANT | `projects:read` | RLS | CostLedger, Ipc, Ncr, Project, Rfi, VariationOrder | 1 |
| `/api/license/activate` | POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | — | 1 |
| `/api/license/recovery` | GET, POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | CustomerRecoveryRequest | 1 |
| `/api/license/status` | GET | Platform & Governance | TENANT | `projects:read` | — | — | 1 |
| `/api/materials` | GET, POST, PATCH, DELETE | Procurement & Inventory | TENANT | `inventory:read`, `inventory:write` | RLS • LIC • AUD | Material | 2 |
| `/api/migration/export` | GET | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | — | 1 |
| `/api/migration/import` | POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | — | 1 |
| `/api/migration/request` | GET, POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | CustomerMigrationRequest | 1 |
| `/api/procurement/grn` | POST | Procurement & Inventory | TENANT | `inventory:write` | RLS • LIC • AUD | GoodsReceipt, PoLine, PurchaseOrder, StockMove | 1 |
| `/api/procurement/invoices` | GET, POST, PATCH, DELETE | Procurement & Inventory | TENANT | `procurement:read`, `finance:write` | RLS • LIC • AUD • PAGE | ApInvoice, ApInvoiceLine, PurchaseOrder, Tenant | 2 |
| `/api/procurement/stock-moves` | GET, POST | Procurement & Inventory | TENANT | `inventory:read`, `inventory:write` | RLS • LIC • AUD • PAGE | Project, StockMove | 1 |
| `/api/projects` | GET, POST, PATCH, DELETE | Projects & WBS | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD | Party, Project | 3 |
| `/api/projects/[id]/boq` | GET, POST, PATCH, DELETE | Projects & WBS | TENANT | `boq:read`, `boq:write` | RLS • LIC • AUD | BoqItem, Project | 4 |
| `/api/projects/[id]/boq/import` | POST | Projects & WBS | TENANT | `boq:write` | RLS • LIC • AUD | BoqItem, Project | 0 |
| `/api/projects/[id]/lifecycle` | GET | Projects & WBS | TENANT | `projects:read` | RLS | BoqItem, BoqRevision, Contract, DailyReport, Document, Ipc, Ncr, Project, PurchaseOrder, WbsNode | 1 |
| `/api/projects/[id]/rate-analysis` | GET, POST, PATCH, DELETE | Projects & WBS | TENANT | `boq:read`, `boq:write` | RLS • LIC • AUD | BoqItem, ContractorWorkRate, Project, RateAnalysis, SupplierOffer | 1 |
| `/api/projects/[id]/schedule` | GET, POST, PATCH, DELETE | Projects & WBS | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD | BoqItem, CostLedger, Project, ScheduleActivity, WbsNode | 1 |
| `/api/projects/[id]/schedule/primavera` | GET, POST | Projects & WBS | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD | Project, ScheduleActivity, WbsNode | 1 |
| `/api/projects/[id]/schedule/primavera/launch` | GET, POST | Projects & WBS | TENANT | `projects:read` | RLS • LIC | Project, ScheduleActivity, WbsNode | 1 |
| `/api/projects/[id]/wbs` | GET, POST, PATCH, DELETE | Projects & WBS | TENANT | `projects:read`, `projects:write` | RLS • LIC • AUD | Project, WbsNode | 1 |
| `/api/purchase-orders` | GET, POST, PATCH, DELETE | Procurement & Inventory | TENANT | `procurement:read`, `procurement:write` | RLS • LIC • AUD • PAGE | Party, PoLine, Project, PurchaseOrder, Tenant | 2 |
| `/api/search` | GET | Dashboard & Shell | TENANT | SESSION_ONLY | RLS | BoqItem, Brand, CommercialProduct, Contract, ContractorWorkRate, Ipc, Material, MaterialCategory, MaterialSpec, Party, Project, PurchaseOrder, ScheduleActivity, WbsNode | 1 |
| `/api/settings/branches` | GET, POST, PATCH, DELETE | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | OrganizationUnit | 1 |
| `/api/settings/company` | GET, PATCH | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | Tenant | 1 |
| `/api/settings/modules` | GET, PATCH | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | Tenant | 1 |
| `/api/settings/roles` | GET, POST, PATCH, DELETE | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | Permission, Role, RolePermission | 1 |
| `/api/settings/users` | GET, POST, PATCH, DELETE | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | RefreshToken, Role, User | 1 |
| `/api/subcontracts` | GET, POST, PATCH, DELETE | Subcontracts & IPC | TENANT | `commercial:read`, `commercial:write`, `commercial:approve` | RLS • LIC • AUD | Contract, Party, Project | 2 |
| `/api/suppliers` | GET, POST, PATCH, DELETE | Suppliers & Parties | TENANT | `parties:read`, `parties:write` | RLS • LIC • AUD | Party | 2 |
| `/api/support/tickets` | GET, POST, PATCH | Platform & Governance | TENANT | `projects:read`, `admin:manage` | RLS • AUD | CustomerSupportTicket | 1 |
| `/api/updates/approve` | POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | — | 1 |
| `/api/updates/available` | GET | Platform & Governance | TENANT | `admin:manage` | RLS | CustomerUpdateRequest | 1 |
| `/api/updates/install` | POST | Platform & Governance | TENANT | `admin:manage` | RLS • AUD | — | 1 |

## 2. API Routes Without Direct UI Callers (3)

These routes exist, compile, and are protected/tested, but no React component currently calls them directly (SSR reads DB directly, or they are API-ready/legacy endpoints):

| Endpoint | Methods | Module |
|---|---|---|
| `/api/audit` | GET | Platform & Governance |
| `/api/dev/architecture` | GET | Dev Tools |
| `/api/projects/[id]/boq/import` | POST | Projects & WBS |

## 3. Broken API References

- **Detected Broken Calls:** `0`.
