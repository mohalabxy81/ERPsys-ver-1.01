# ERPsys — Database Entity Relationship Diagrams (ERD)

> Generated from Prisma schemas at `2026-12-27T21:47:16.846Z`.  
> Customer DB (`erpsys_db`): **59 models** (**57 FORCE RLS tables**).  
> Isolated Vendor DB (`erpsys_platform_db`): **23 models** (zero customer project/financial data).

## 1. Customer ERP Domain ERDs (`prisma/schema.prisma`)

### Identity, Tenant & Governance

```mermaid
erDiagram
  Tenant {
    String id PK
    String slug
  }
  OrganizationUnit {
    String id PK
    String tenantId
  }
  Tenant ||--o{ OrganizationUnit : "tenant"
  Role {
    String id PK
    String tenantId
  }
  Tenant ||--o{ Role : "tenant"
  Permission {
    String id PK
    String code
  }
  RolePermission {
  }
  Role ||--o{ RolePermission : "role"
  Permission ||--o{ RolePermission : "permission"
  User {
    String id PK
    String tenantId
  }
  Tenant ||--o{ User : "tenant"
  Role ||--o{ User : "role"
  RefreshToken {
    String id PK
    String tokenHash
  }
  User ||--o{ RefreshToken : "user"
  AuditLog {
    String id PK
    String tenantId
  }
  User ||--o{ AuditLog : "user"
  Notification {
    String id PK
    String tenantId
  }
  User ||--o{ Notification : "user"
  UsageMetric {
    String id PK
    String tenantId
  }
  Tenant ||--o{ UsageMetric : "tenant"
```

### Projects, WBS & Schedule

```mermaid
erDiagram
  Project {
    String id PK
    String tenantId
  }
  WbsNode {
    String id PK
    String tenantId
  }
  Project ||--o{ WbsNode : "project"
  ScheduleActivity {
    String id PK
    String tenantId
  }
  Project ||--o{ ScheduleActivity : "project"
  WbsNode ||--o{ ScheduleActivity : "wbs"
```

### BOQ, Takeoff & Measurements

```mermaid
erDiagram
  BoqItem {
    String id PK
    String tenantId
  }
  BoqRevision {
    String id PK
    String tenantId
  }
  BoqRevisionLine {
    String id PK
    String tenantId
  }
  BoqRevision ||--o{ BoqRevisionLine : "revision"
  BoqTemplate {
    String id PK
    String tenantId
  }
  BoqTemplateItem {
    String id PK
    String tenantId
  }
  BoqTemplate ||--o{ BoqTemplateItem : "template"
  MeasurementSheet {
    String id PK
    String tenantId
  }
  BoqItem ||--o{ MeasurementSheet : "boqItem"
  RateAnalysis {
    String id PK
    String tenantId
  }
  BoqItem ||--o{ RateAnalysis : "boq"
```

### Catalog, Finish Systems & Quantity Estimation

```mermaid
erDiagram
  Brand {
    String id PK
    String tenantId
  }
  MaterialCategory {
    String id PK
    String tenantId
  }
  MaterialCategory ||--o{ MaterialCategory : "parent"
  PartyCategoryLink {
    String id PK
    String tenantId
  }
  MaterialCategory ||--o{ PartyCategoryLink : "category"
  MaterialSpec {
    String id PK
    String tenantId
  }
  MaterialCategory ||--o{ MaterialSpec : "category"
  CommercialProduct {
    String id PK
    String tenantId
  }
  MaterialSpec ||--o{ CommercialProduct : "spec"
  Brand ||--o{ CommercialProduct : "brand"
  SupplierOffer {
    String id PK
    String tenantId
  }
  CommercialProduct ||--o{ SupplierOffer : "product"
  MaterialSpec ||--o{ SupplierOffer : "spec"
  ProjectSpace {
    String id PK
    String tenantId
  }
  SpaceOpening {
    String id PK
    String tenantId
  }
  ProjectSpace ||--o{ SpaceOpening : "space"
  FinishSystem {
    String id PK
    String tenantId
  }
  FinishSystemLayer {
    String id PK
    String tenantId
  }
  FinishSystem ||--o{ FinishSystemLayer : "finishSystem"
  MaterialSpec ||--o{ FinishSystemLayer : "spec"
  CommercialProduct ||--o{ FinishSystemLayer : "product"
  QuantityEstimateLine {
    String id PK
    String tenantId
  }
  ProjectSpace ||--o{ QuantityEstimateLine : "space"
  MaterialSpec ||--o{ QuantityEstimateLine : "spec"
  CommercialProduct ||--o{ QuantityEstimateLine : "product"
  SupplierOffer ||--o{ QuantityEstimateLine : "supplierOffer"
```

### Parties, Subcontracts & IPCs

```mermaid
erDiagram
  Party {
    String id PK
    String tenantId
  }
  ContractorWorkRate {
    String id PK
    String tenantId
  }
  Party ||--o{ ContractorWorkRate : "party"
  Contract {
    String id PK
    String tenantId
  }
  Party ||--o{ Contract : "party"
  VariationOrder {
    String id PK
    String tenantId
  }
  Contract ||--o{ VariationOrder : "contract"
  Ipc {
    String id PK
    String tenantId
  }
  Contract ||--o{ Ipc : "contract"
  IpcLine {
    String id PK
    String tenantId
  }
  Ipc ||--o{ IpcLine : "ipc"
```

### Procurement, Inventory & AP Invoices

```mermaid
erDiagram
  Material {
    String id PK
    String tenantId
  }
  PurchaseOrder {
    String id PK
    String tenantId
  }
  PoLine {
    String id PK
    String tenantId
  }
  PurchaseOrder ||--o{ PoLine : "po"
  GoodsReceipt {
    String id PK
    String tenantId
  }
  PoLine ||--o{ GoodsReceipt : "poLine"
  StockMove {
    String id PK
    String tenantId
  }
  GoodsReceipt ||--o{ StockMove : "grn"
  ApInvoice {
    String id PK
    String tenantId
  }
  PurchaseOrder ||--o{ ApInvoice : "po"
  ApInvoiceLine {
    String id PK
    String tenantId
  }
  ApInvoice ||--o{ ApInvoiceLine : "apInvoice"
  PoLine ||--o{ ApInvoiceLine : "poLine"
```

### Finance, Field Operations & CDE

```mermaid
erDiagram
  CostLedger {
    String id PK
    String tenantId
  }
  Cashflow {
    String id PK
    String tenantId
  }
  DailyReport {
    String id PK
    String tenantId
  }
  Rfi {
    String id PK
    String tenantId
  }
  Ncr {
    String id PK
    String tenantId
  }
  HseIncident {
    String id PK
    String tenantId
  }
  Document {
    String id PK
    String tenantId
  }
  DocumentAttachment {
    String id PK
    String tenantId
  }
  Document ||--o{ DocumentAttachment : "document"
```

### Customer Platform State (Customer-Side Only)

```mermaid
erDiagram
  CustomerLicenseState {
    String id PK
    String tenantId
  }
  CustomerBackupRecord {
    String id PK
    String tenantId
  }
  CustomerUpdateRequest {
    String id PK
    String tenantId
  }
  CustomerMigrationRequest {
    String id PK
    String tenantId
  }
  CustomerRecoveryRequest {
    String id PK
    String tenantId
  }
  CustomerSupportTicket {
    String id PK
    String tenantId
  }
```

## 2. Full Customer ERP Model Catalog (59 Models)

| Model | `tenantId` | RLS Status | Soft Delete | Fields | Relations | Explicit `@@index` |
|---|---|---|---|---:|---:|---:|
| `Tenant` | Global/Via Parent | Global | Yes | 35 | 22 | 0 |
| `OrganizationUnit` | Yes | **FORCE RLS** | Yes | 8 | 1 | 1 |
| `Role` | Yes | **FORCE RLS** | No | 6 | 3 | 0 |
| `Permission` | Global/Via Parent | Global | No | 3 | 1 | 0 |
| `RolePermission` | Global/Via Parent | **FORCE RLS** | No | 4 | 2 | 0 |
| `User` | Yes | **FORCE RLS** | Yes | 22 | 5 | 2 |
| `RefreshToken` | Global/Via Parent | **FORCE RLS** | No | 7 | 1 | 1 |
| `AuditLog` | Yes | **FORCE RLS** | No | 10 | 1 | 3 |
| `Notification` | Yes | **FORCE RLS** | No | 8 | 1 | 1 |
| `UsageMetric` | Yes | **FORCE RLS** | No | 6 | 1 | 1 |
| `Party` | Yes | **FORCE RLS** | Yes | 33 | 8 | 1 |
| `ContractorWorkRate` | Yes | **FORCE RLS** | No | 15 | 2 | 2 |
| `Project` | Yes | **FORCE RLS** | Yes | 37 | 18 | 3 |
| `WbsNode` | Yes | **FORCE RLS** | Yes | 11 | 3 | 0 |
| `BoqItem` | Yes | **FORCE RLS** | Yes | 40 | 6 | 3 |
| `BoqRevision` | Yes | **FORCE RLS** | No | 13 | 2 | 1 |
| `BoqRevisionLine` | Yes | **FORCE RLS** | No | 14 | 1 | 1 |
| `BoqTemplate` | Yes | **FORCE RLS** | No | 9 | 1 | 0 |
| `BoqTemplateItem` | Yes | **FORCE RLS** | No | 13 | 1 | 1 |
| `MeasurementSheet` | Yes | **FORCE RLS** | No | 16 | 2 | 1 |
| `RateAnalysis` | Yes | **FORCE RLS** | No | 10 | 1 | 1 |
| `Material` | Yes | **FORCE RLS** | No | 12 | 1 | 1 |
| `Contract` | Yes | **FORCE RLS** | Yes | 23 | 4 | 2 |
| `VariationOrder` | Yes | **FORCE RLS** | No | 13 | 1 | 1 |
| `Ipc` | Yes | **FORCE RLS** | No | 22 | 2 | 1 |
| `IpcLine` | Yes | **FORCE RLS** | No | 11 | 2 | 2 |
| `PurchaseOrder` | Yes | **FORCE RLS** | No | 14 | 4 | 3 |
| `PoLine` | Yes | **FORCE RLS** | No | 12 | 3 | 2 |
| `GoodsReceipt` | Yes | **FORCE RLS** | No | 8 | 2 | 2 |
| `StockMove` | Yes | **FORCE RLS** | No | 9 | 1 | 3 |
| `ApInvoice` | Yes | **FORCE RLS** | No | 14 | 3 | 3 |
| `ApInvoiceLine` | Yes | **FORCE RLS** | No | 9 | 2 | 2 |
| `CostLedger` | Yes | **FORCE RLS** | No | 10 | 1 | 3 |
| `Cashflow` | Yes | **FORCE RLS** | No | 9 | 1 | 3 |
| `DailyReport` | Yes | **FORCE RLS** | No | 10 | 1 | 2 |
| `Rfi` | Yes | **FORCE RLS** | No | 8 | 1 | 2 |
| `Ncr` | Yes | **FORCE RLS** | No | 8 | 1 | 2 |
| `HseIncident` | Yes | **FORCE RLS** | No | 8 | 1 | 2 |
| `Document` | Yes | **FORCE RLS** | No | 9 | 2 | 1 |
| `DocumentAttachment` | Yes | **FORCE RLS** | No | 15 | 2 | 1 |
| `Brand` | Yes | **FORCE RLS** | No | 11 | 2 | 1 |
| `MaterialCategory` | Yes | **FORCE RLS** | No | 15 | 5 | 1 |
| `PartyCategoryLink` | Yes | **FORCE RLS** | No | 6 | 2 | 0 |
| `MaterialSpec` | Yes | **FORCE RLS** | No | 16 | 6 | 1 |
| `CommercialProduct` | Yes | **FORCE RLS** | No | 21 | 6 | 1 |
| `SupplierOffer` | Yes | **FORCE RLS** | No | 36 | 5 | 2 |
| `ProjectSpace` | Yes | **FORCE RLS** | No | 20 | 3 | 1 |
| `SpaceOpening` | Yes | **FORCE RLS** | No | 9 | 1 | 1 |
| `FinishSystem` | Yes | **FORCE RLS** | No | 11 | 2 | 1 |
| `FinishSystemLayer` | Yes | **FORCE RLS** | No | 16 | 3 | 3 |
| `QuantityEstimateLine` | Yes | **FORCE RLS** | No | 32 | 6 | 6 |
| `ScheduleActivity` | Yes | **FORCE RLS** | No | 16 | 2 | 2 |
| `CustomerLicenseState` | Yes | **FORCE RLS** | No | 19 | 1 | 0 |
| `CustomerBackupRecord` | Yes | **FORCE RLS** | No | 16 | 1 | 2 |
| `CustomerUpdateRequest` | Yes | **FORCE RLS** | No | 18 | 1 | 1 |
| `CustomerMigrationRequest` | Yes | **FORCE RLS** | No | 13 | 1 | 1 |
| `CustomerRecoveryRequest` | Yes | **FORCE RLS** | No | 14 | 1 | 1 |
| `CustomerSupportTicket` | Yes | **FORCE RLS** | No | 12 | 1 | 1 |
| `OutboxEvent` | Yes | **FORCE RLS** | No | 18 | 1 | 3 |

## 3. Isolated Vendor Platform ERD (`ERPsys-Platform/prisma/schema.prisma`)

```mermaid
erDiagram
  VendorRole {
    String id PK
    String name
  }
  VendorPermission {
    String id PK
    String code
  }
  VendorRolePermission {
  }
  VendorRole ||--o{ VendorRolePermission : "role"
  VendorPermission ||--o{ VendorRolePermission : "permission"
  VendorUser {
    String id PK
    String email
  }
  VendorRole ||--o{ VendorUser : "role"
  CustomerAccount {
    String id PK
    String code
  }
  CommercialPlan {
    String id PK
    String code
  }
  Subscription {
    String id PK
  }
  CustomerAccount ||--o{ Subscription : "customer"
  CommercialPlan ||--o{ Subscription : "plan"
  License {
    String id PK
    String licenseKeyId
  }
  CustomerAccount ||--o{ License : "customer"
  Subscription ||--o{ License : "subscription"
  ServerRegistration {
    String id PK
    String installationId
  }
  CustomerAccount ||--o{ ServerRegistration : "customer"
  LicenseActivation {
    String id PK
  }
  License ||--o{ LicenseActivation : "license"
  ServerRegistration ||--o{ LicenseActivation : "server"
  LicenseRecoveryRequest {
    String id PK
    String trackingNo
  }
  CustomerAccount ||--o{ LicenseRecoveryRequest : "customer"
  License ||--o{ LicenseRecoveryRequest : "license"
  RecoveryAuthorization ||--o{ LicenseRecoveryRequest : "recoveryAuth"
  RecoveryAuthorization {
    String id PK
    String recoveryRequestId
  }
  LicenseRecoveryRequest ||--o{ RecoveryAuthorization : "recoveryRequest"
  MigrationRequest {
    String id PK
    String trackingNo
  }
  CustomerAccount ||--o{ MigrationRequest : "customer"
  MigrationApproval {
    String id PK
  }
  MigrationRequest ||--o{ MigrationApproval : "migrationRequest"
  SoftwareRelease {
    String id PK
    String version
  }
  UpdatePackage {
    String id PK
  }
  SoftwareRelease ||--o{ UpdatePackage : "release"
  UpdateInstallation {
    String id PK
  }
  SoftwareRelease ||--o{ UpdateInstallation : "release"
  BackupPolicy {
    String id PK
    String scope
  }
  BillingInvoice {
    String id PK
    String invoiceNo
  }
  CustomerAccount ||--o{ BillingInvoice : "customer"
  Subscription ||--o{ BillingInvoice : "subscription"
  PaymentRecord {
    String id PK
    String referenceNo
  }
  BillingInvoice ||--o{ PaymentRecord : "invoice"
  VendorSupportTicket {
    String id PK
    String ticketNo
  }
  CustomerAccount ||--o{ VendorSupportTicket : "customer"
  SecurityEvent {
    String id PK
  }
  PlatformAuditLog {
    String id PK
  }
  VendorUser ||--o{ PlatformAuditLog : "vendorUser"
```

### Vendor Platform Model Catalog (23 Models)

| Model | Fields | Relations | Explicit `@@index` |
|---|---:|---:|---:|
| `VendorRole` | 6 | 2 | 0 |
| `VendorPermission` | 3 | 1 | 0 |
| `VendorRolePermission` | 4 | 2 | 0 |
| `VendorUser` | 13 | 2 | 0 |
| `CustomerAccount` | 18 | 7 | 0 |
| `CommercialPlan` | 13 | 1 | 0 |
| `Subscription` | 19 | 4 | 0 |
| `License` | 23 | 4 | 0 |
| `ServerRegistration` | 11 | 2 | 0 |
| `LicenseActivation` | 11 | 2 | 1 |
| `LicenseRecoveryRequest` | 19 | 3 | 0 |
| `RecoveryAuthorization` | 9 | 1 | 0 |
| `MigrationRequest` | 13 | 2 | 0 |
| `MigrationApproval` | 7 | 1 | 0 |
| `SoftwareRelease` | 14 | 2 | 0 |
| `UpdatePackage` | 8 | 1 | 0 |
| `UpdateInstallation` | 7 | 1 | 0 |
| `BackupPolicy` | 7 | 0 | 0 |
| `BillingInvoice` | 14 | 3 | 0 |
| `PaymentRecord` | 7 | 1 | 0 |
| `VendorSupportTicket` | 10 | 1 | 0 |
| `SecurityEvent` | 8 | 0 | 1 |
| `PlatformAuditLog` | 9 | 1 | 1 |
