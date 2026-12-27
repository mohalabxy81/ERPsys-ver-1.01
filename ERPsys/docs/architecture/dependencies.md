# ERPsys — Module & Component Dependency Graph

> Generated from AST import analysis at `2026-12-27T21:47:16.846Z`.  
> Total Source Files: **179** | Internal Import Edges: **600** | Circular Dependencies (Tarjan SCC): **0** | Unused Components: **0**.

## 1. Circular Dependency Check

**PASS — 0 circular dependencies detected** across all TypeScript/TSX modules inside `src/`.

## 2. Module Dependency Graph (edges ≥ 3)

```mermaid
flowchart LR
  Platform___Governance["Platform & Governance"] -->|42| Core___Shell["Core & Shell"]
  Projects___WBS["Projects & WBS"] -->|34| Core___Shell["Core & Shell"]
  Field___CDE["Field & CDE"] -->|30| Core___Shell["Core & Shell"]
  Procurement___Inventory["Procurement & Inventory"] -->|27| Core___Shell["Core & Shell"]
  Platform___Governance["Platform & Governance"] -->|25| Auth___RBAC["Auth & RBAC"]
  Subcontracts___IPC["Subcontracts & IPC"] -->|22| Core___Shell["Core & Shell"]
  Auth___RBAC["Auth & RBAC"] -->|21| Core___Shell["Core & Shell"]
  BOQ___Takeoff["BOQ & Takeoff"] -->|19| Core___Shell["Core & Shell"]
  Catalog["Catalog"] -->|18| Core___Shell["Core & Shell"]
  Field___CDE["Field & CDE"] -->|17| Platform___Governance["Platform & Governance"]
  Estimation___Pricing["Estimation & Pricing"] -->|16| Core___Shell["Core & Shell"]
  Projects___WBS["Projects & WBS"] -->|15| Platform___Governance["Platform & Governance"]
  Dashboard___Shell["Dashboard & Shell"] -->|13| Core___Shell["Core & Shell"]
  BOQ___Takeoff["BOQ & Takeoff"] -->|12| Platform___Governance["Platform & Governance"]
  Catalog["Catalog"] -->|12| Platform___Governance["Platform & Governance"]
  Suppliers___Parties["Suppliers & Parties"] -->|12| Core___Shell["Core & Shell"]
  Finance___Cost["Finance & Cost"] -->|10| Core___Shell["Core & Shell"]
  Procurement___Inventory["Procurement & Inventory"] -->|10| Platform___Governance["Platform & Governance"]
  Projects___WBS["Projects & WBS"] -->|9| Auth___RBAC["Auth & RBAC"]
  Field___CDE["Field & CDE"] -->|8| Auth___RBAC["Auth & RBAC"]
  Projects___WBS["Projects & WBS"] -->|8| Core___Math["Core & Math"]
  BOQ___Takeoff["BOQ & Takeoff"] -->|7| Auth___RBAC["Auth & RBAC"]
  Procurement___Inventory["Procurement & Inventory"] -->|7| Auth___RBAC["Auth & RBAC"]
  Auth___RBAC["Auth & RBAC"] -->|6| Platform___Governance["Platform & Governance"]
  Catalog["Catalog"] -->|6| Auth___RBAC["Auth & RBAC"]
  Subcontracts___IPC["Subcontracts & IPC"] -->|6| Auth___RBAC["Auth & RBAC"]
  Subcontracts___IPC["Subcontracts & IPC"] -->|6| Platform___Governance["Platform & Governance"]
  Estimation___Pricing["Estimation & Pricing"] -->|6| Platform___Governance["Platform & Governance"]
  Schedule___EVM["Schedule & EVM"] -->|6| Core___Shell["Core & Shell"]
  BOQ___Takeoff["BOQ & Takeoff"] -->|5| Core___Math["Core & Math"]
  Estimation___Pricing["Estimation & Pricing"] -->|5| Core___Math["Core & Math"]
  Procurement___Inventory["Procurement & Inventory"] -->|5| Core___Math["Core & Math"]
```

### Full Module Edge Matrix

| From Module | To Module | Import Count |
|---|---|---:|
| Platform & Governance | Core & Shell | 42 |
| Projects & WBS | Core & Shell | 34 |
| Field & CDE | Core & Shell | 30 |
| Procurement & Inventory | Core & Shell | 27 |
| Platform & Governance | Auth & RBAC | 25 |
| Subcontracts & IPC | Core & Shell | 22 |
| Auth & RBAC | Core & Shell | 21 |
| BOQ & Takeoff | Core & Shell | 19 |
| Catalog | Core & Shell | 18 |
| Field & CDE | Platform & Governance | 17 |
| Estimation & Pricing | Core & Shell | 16 |
| Projects & WBS | Platform & Governance | 15 |
| Dashboard & Shell | Core & Shell | 13 |
| BOQ & Takeoff | Platform & Governance | 12 |
| Catalog | Platform & Governance | 12 |
| Suppliers & Parties | Core & Shell | 12 |
| Finance & Cost | Core & Shell | 10 |
| Procurement & Inventory | Platform & Governance | 10 |
| Projects & WBS | Auth & RBAC | 9 |
| Field & CDE | Auth & RBAC | 8 |
| Projects & WBS | Core & Math | 8 |
| BOQ & Takeoff | Auth & RBAC | 7 |
| Procurement & Inventory | Auth & RBAC | 7 |
| Auth & RBAC | Platform & Governance | 6 |
| Catalog | Auth & RBAC | 6 |
| Subcontracts & IPC | Auth & RBAC | 6 |
| Subcontracts & IPC | Platform & Governance | 6 |
| Estimation & Pricing | Platform & Governance | 6 |
| Schedule & EVM | Core & Shell | 6 |
| BOQ & Takeoff | Core & Math | 5 |
| Estimation & Pricing | Core & Math | 5 |
| Procurement & Inventory | Core & Math | 5 |
| Subcontracts & IPC | Core & Math | 4 |
| Suppliers & Parties | Platform & Governance | 4 |
| Estimation & Pricing | Auth & RBAC | 4 |
| Dashboard & Shell | Core & Math | 4 |
| Schedule & EVM | Core & Math | 4 |
| Suppliers & Parties | Auth & RBAC | 3 |
| Dev Tools | Core & Shell | 3 |
| Projects & WBS | Schedule & EVM | 3 |
| Core & Shell | Auth & RBAC | 3 |
| Finance & Cost | Auth & RBAC | 2 |
| Dashboard & Shell | Auth & RBAC | 2 |
| Core & Shell | Platform & Governance | 2 |
| Dev Tools | Auth & RBAC | 1 |
| Projects & WBS | Estimation & Pricing | 1 |
| Finance & Cost | Core & Math | 1 |
| Core & Shell | Dashboard & Shell | 1 |
| Estimation & Pricing | Schedule & EVM | 1 |
| Platform & Governance | Field & CDE | 1 |
| Core & Shell | Core & Math | 1 |
| Catalog | Core & Math | 1 |

## 3. Component Dependency Graph

```mermaid
flowchart TD
  C_AppShell_tsx["AppShell.tsx"] --> C_GlobalSearchBar_tsx
  P_src_app_boq_page_tsx["/boq"] --> C_BoqStudioClient_tsx["BoqStudioClient.tsx"]
  C_BoqStudioClient_tsx["BoqStudioClient.tsx"] --> C_EditModalButton_tsx
  P_src_app_catalog_page_tsx["/catalog"] --> C_CatalogFormsClient_tsx["CatalogFormsClient.tsx"]
  P_src_app_catalog_page_tsx["/catalog"] --> C_CatalogStudioClient_tsx["CatalogStudioClient.tsx"]
  C_CatalogStudioClient_tsx["CatalogStudioClient.tsx"] --> C_EditModalButton_tsx
  P_src_app_field_page_tsx["/field"] --> C_DocumentAttachmentsPanel_tsx["DocumentAttachmentsPanel.tsx"]
  P_src_app_field_page_tsx["/field"] --> C_EditModalButton_tsx["EditModalButton.tsx"]
  P_src_app_procurement_page_tsx["/procurement"] --> C_EditModalButton_tsx["EditModalButton.tsx"]
  P_src_app_estimation_page_tsx["/estimation"] --> C_EstimationStudioClient_tsx["EstimationStudioClient.tsx"]
  P_src_app_estimation_page_tsx["/estimation"] --> C_FinishSystemsManager_tsx["FinishSystemsManager.tsx"]
  P_src_app_guide_page_tsx["/guide"] --> C_GuideClient_tsx["GuideClient.tsx"]
  P_src_app_subcontracts_page_tsx["/subcontracts"] --> C_IpcApprovalActions_tsx["IpcApprovalActions.tsx"]
  P_src_app_lifecycle_page_tsx["/lifecycle"] --> C_LifecycleClient_tsx["LifecycleClient.tsx"]
  P_src_app_projects__id__page_tsx["/projects/[id]"] --> C_NewBoqItemForm_tsx["NewBoqItemForm.tsx"]
  P_src_app_field_page_tsx["/field"] --> C_NewFieldEntryForm_tsx["NewFieldEntryForm.tsx"]
  P_src_app_subcontracts_page_tsx["/subcontracts"] --> C_NewIpcForm_tsx["NewIpcForm.tsx"]
  P_src_app_procurement_page_tsx["/procurement"] --> C_NewMaterialForm_tsx["NewMaterialForm.tsx"]
  P_src_app_projects_page_tsx["/projects"] --> C_NewProjectForm_tsx["NewProjectForm.tsx"]
  P_src_app_procurement_page_tsx["/procurement"] --> C_NewPurchaseOrderForm_tsx["NewPurchaseOrderForm.tsx"]
  P_src_app_suppliers_page_tsx["/suppliers"] --> C_NewSupplierForm_tsx["NewSupplierForm.tsx"]
  P_src_app_suppliers_page_tsx["/suppliers"] --> C_NewWorkRateForm_tsx["NewWorkRateForm.tsx"]
  P_src_app_pricing_page_tsx["/pricing"] --> C_PricingStudioClient_tsx["PricingStudioClient.tsx"]
  P_src_app_procurement_invoices__id__print_page_tsx["/procurement/invoices/[id]/print"] --> C_PrintToolbar_tsx["PrintToolbar.tsx"]
  P_src_app_subcontracts_ipcs__id__print_page_tsx["/subcontracts/ipcs/[id]/print"] --> C_PrintToolbar_tsx["PrintToolbar.tsx"]
  P_src_app_procurement_page_tsx["/procurement"] --> C_ProcurementActionsClient_tsx["ProcurementActionsClient.tsx"]
  P_src_app_schedule_page_tsx["/schedule"] --> C_ScheduleStudioClient_tsx["ScheduleStudioClient.tsx"]
  C_ScheduleStudioClient_tsx["ScheduleStudioClient.tsx"] --> C_EditModalButton_tsx
  P_src_app_settings_page_tsx["/settings"] --> C_SettingsStudioClient_tsx["SettingsStudioClient.tsx"]
  C_SettingsStudioClient_tsx["SettingsStudioClient.tsx"] --> C_CustomerMfaPanel_tsx
  P_src_app_page_tsx["/"] --> C_SmartInsightsPanel_tsx["SmartInsightsPanel.tsx"]
  C_SmartInsightsPanel_tsx["SmartInsightsPanel.tsx"] --> C_primitives_tsx
  P_src_app_subcontracts_page_tsx["/subcontracts"] --> C_SubcontractActionsClient_tsx["SubcontractActionsClient.tsx"]
```

## 4. Complete Component Inventory (33 Components, 0 Unused)

| Component | Path | Module | Runtime | Lines | Used By | Imports |
|---|---|---|---|---:|---:|---:|
| `AppShell.tsx` | `src/components/AppShell.tsx` | Core & Shell | Client | 311 | 1 | 2 |
| `BoqStudioClient.tsx` | `src/components/BoqStudioClient.tsx` | BOQ & Takeoff | Client | 699 | 1 | 2 |
| `CatalogFormsClient.tsx` | `src/components/CatalogFormsClient.tsx` | Catalog | Client | 642 | 1 | 0 |
| `CatalogStudioClient.tsx` | `src/components/CatalogStudioClient.tsx` | Catalog | Client | 437 | 1 | 2 |
| `CustomerMfaPanel.tsx` | `src/components/CustomerMfaPanel.tsx` | Core & Shell | Client | 303 | 1 | 0 |
| `ArchitectureExplorerClient.tsx` | `src/components/dev/ArchitectureExplorerClient.tsx` | Dev Tools | Client | 1595 | 1 | 0 |
| `DocumentAttachmentsPanel.tsx` | `src/components/DocumentAttachmentsPanel.tsx` | Core & Shell | Client | 279 | 1 | 0 |
| `EditModalButton.tsx` | `src/components/EditModalButton.tsx` | Core & Shell | Client | 231 | 10 | 0 |
| `EstimationStudioClient.tsx` | `src/components/EstimationStudioClient.tsx` | Estimation & Pricing | Client | 860 | 1 | 3 |
| `FinishSystemsManager.tsx` | `src/components/FinishSystemsManager.tsx` | Core & Shell | Client | 306 | 1 | 0 |
| `GlobalSearchBar.tsx` | `src/components/GlobalSearchBar.tsx` | Dashboard & Shell | Client | 161 | 1 | 0 |
| `GuideClient.tsx` | `src/components/GuideClient.tsx` | Dashboard & Shell | Client | 759 | 1 | 0 |
| `IpcApprovalActions.tsx` | `src/components/IpcApprovalActions.tsx` | Core & Shell | Client | 97 | 1 | 0 |
| `LifecycleClient.tsx` | `src/components/LifecycleClient.tsx` | Projects & WBS | Client | 169 | 1 | 0 |
| `NewBoqItemForm.tsx` | `src/components/NewBoqItemForm.tsx` | Core & Shell | Client | 182 | 1 | 0 |
| `NewFieldEntryForm.tsx` | `src/components/NewFieldEntryForm.tsx` | Core & Shell | Client | 187 | 1 | 0 |
| `NewIpcForm.tsx` | `src/components/NewIpcForm.tsx` | Core & Shell | Client | 210 | 1 | 0 |
| `NewMaterialForm.tsx` | `src/components/NewMaterialForm.tsx` | Core & Shell | Client | 194 | 1 | 0 |
| `NewProjectForm.tsx` | `src/components/NewProjectForm.tsx` | Core & Shell | Client | 211 | 1 | 0 |
| `NewPurchaseOrderForm.tsx` | `src/components/NewPurchaseOrderForm.tsx` | Core & Shell | Client | 246 | 1 | 0 |
| `NewSupplierForm.tsx` | `src/components/NewSupplierForm.tsx` | Core & Shell | Client | 185 | 1 | 0 |
| `NewWorkRateForm.tsx` | `src/components/NewWorkRateForm.tsx` | Core & Shell | Client | 191 | 1 | 0 |
| `PricingStudioClient.tsx` | `src/components/PricingStudioClient.tsx` | Estimation & Pricing | Client | 954 | 1 | 2 |
| `PrintToolbar.tsx` | `src/components/PrintToolbar.tsx` | Core & Shell | Client | 48 | 2 | 0 |
| `ProcurementActionsClient.tsx` | `src/components/ProcurementActionsClient.tsx` | Procurement & Inventory | Client | 432 | 1 | 0 |
| `ScheduleStudioClient.tsx` | `src/components/ScheduleStudioClient.tsx` | Schedule & EVM | Client | 1970 | 1 | 5 |
| `SettingsStudioClient.tsx` | `src/components/SettingsStudioClient.tsx` | Platform & Governance | Client | 1128 | 1 | 2 |
| `SmartInsightsPanel.tsx` | `src/components/SmartInsightsPanel.tsx` | Dashboard & Shell | Client | 337 | 1 | 3 |
| `SubcontractActionsClient.tsx` | `src/components/SubcontractActionsClient.tsx` | Core & Shell | Client | 256 | 1 | 0 |
| `access-denied.tsx` | `src/components/ui/access-denied.tsx` | Core & Shell | Server | 38 | 6 | 0 |
| `primitives.tsx` | `src/components/ui/primitives.tsx` | Core & Shell | Server | 278 | 2 | 1 |
| `skeletons.tsx` | `src/components/ui/skeletons.tsx` | Core & Shell | Server | 184 | 15 | 0 |
| `WbsManagerClient.tsx` | `src/components/WbsManagerClient.tsx` | Projects & WBS | Client | 310 | 1 | 1 |
