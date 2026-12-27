# ERPsys — System Architecture Overview

> Generated from actual source code at `2026-12-27T21:47:16.846Z`.  
> Interactive Explorer (dev-only): `/dev/architecture` (requires `NODE_ENV=development`, localhost, and `SystemAdmin`).

## 1. High-Level System Architecture

```mermaid
flowchart TB
  subgraph CLIENT["Customer Deployment (ERPsys)"]
    UI["Browser / RTL Arabic UI\nReact 19 + Tailwind v4"]
    PROXY["Next.js 16 Proxy (src/proxy.ts)\nCSRF/Origin + Rate Limit + Cache Headers"]
    APP["App Router (20 Pages incl. 1 Dev-Only + 78 API Routes)\nServer Components + Client Studios"]
    LIB["Domain & Security Libs (40 files)\nRBAC, JWT, MFA, Licensing, Backup/KMS, Sharp, ZATCA, CPM"]
    PG[("PostgreSQL 16 (erpsys_db)\n58 Models • 56 FORCE RLS • pg_trgm")]
    REDIS[("Redis 7\nDistributed Rate Limiter")]
    OBJ[("External Mount / S3-MinIO\nEncrypted Backups & WebP Attachments")]
    AV["ClamAV TCP Daemon\nINSTREAM Malware Scan"]

    UI --> PROXY --> APP --> LIB
    LIB --> PG
    PROXY --> REDIS
    LIB --> OBJ
    LIB --> AV
  end

  subgraph VENDOR["Isolated Vendor Platform (ERPsys-Platform)"]
    VA["vendor-admin BFF & UI"]
    LA["licensing-api\nEd25519 Signing & Recovery"]
    US["update-service\nSigned Manifests & HTTP Range 206"]
    VPG[("PostgreSQL 16 (erpsys_platform_db)\n23 Models • Zero Customer Business Data")]

    VA --> LA --> VPG
    VA --> US --> VPG
  end

  LIB -. "Ed25519 License Activation / Update Manifests (HTTPS)" .-> LA
  LIB -. "Signed Update Downloads" .-> US
```

## 2. Multi-Tenant Architecture Diagram

```mermaid
flowchart TD
  REQ["Authenticated Request (Tenant A or Tenant B)"] --> JWT["Verify HS256 JWT (erpsys_token)\nExtract sub, tenantId, roleId"]
  JWT --> TX["withTenant(tenantId)\nBEGIN TRANSACTION"]
  TX --> SET["SELECT set_config('app.current_tenant_id', $tenantId, true)"]
  SET --> APP_ROLE["DB Role: erpsys_app (NOBYPASSRLS)"]
  APP_ROLE --> RLS["PostgreSQL FORCE ROW LEVEL SECURITY\nUSING (tenantId = current_setting(...))"]
  RLS --> T_A[("Tenant A Rows Only")]
  RLS --> T_B[("Tenant B Rows Only")]
```

## 3. Frontend & Backend Layered Architecture

```mermaid
flowchart LR
  PAGES["Server Pages\nsrc/app/**/page.tsx\n(requirePageSession + Suspense Skeletons)"] --> STUDIO["Client Studios\nsrc/components/*Client.tsx"]
  STUDIO --> API["API Routes\nsrc/app/api/**/route.ts\n(requirePermission + License Guard + Pagination)"]
  API --> MATH["Domain Engines\nsrc/lib/math, insights, zatca, primavera"]
  API --> SEC["Security & Platform\nsrc/lib/auth, licensing, backup, documents"]
  API --> DB["Prisma 6.19.3\nsrc/lib/prisma.ts (withTenant)"]
```

## 4. Key Data Flow Diagrams

### 4.1 Document Attachment Upload Flow (WebP + Thumbnail + ClamAV)

```mermaid
flowchart LR
  UP["POST /api/field/documents/[id]/attachments"] --> VAL["Magic Bytes + Extension Validation\n(Blocks PE/ELF/Shebang)"]
  VAL --> SCAN["ClamAV INSTREAM Scan"]
  SCAN --> OPT["sharp Image Optimizer\nRaster -> WebP <=1920px + 320px Thumb\n(PDF/DWG/Office untouched)"]
  OPT --> STORE["Object Store (External / S3)\nSHA-256 Verified"]
  STORE --> META["DocumentAttachment Row (RLS) + AuditLog"]
```

### 4.2 Backup & Recovery Envelope Flow

```mermaid
flowchart LR
  EXP["exportTenantPortableData()\n58-Model Coverage Matrix"] --> BUD{"Attachment <= 10MB Budget?"}
  BUD -- Yes --> INL["Inline Base64 Blob"]
  BUD -- No --> REF["externalAttachmentRefs[]"]
  INL --> ENC["AES-256-GCM Encrypt (Random DEK)"]
  REF --> ENC
  ENC --> KMS["KMS Wrap DEK (Local / AWS / Azure / Vault)"]
  KMS --> VER["Round-Trip Decrypt + SHA-256 Verification"]
  VER --> SAVE["Immutable .enc.json -> DB Promote -> Prune Old Weekly"]
```

## 5. Key Architectural Metrics

| Metric | Value |
|---|---:|
| `ERPsys` Source Files (`src/`) | 179 |
| Frontend Pages (App Router) | 20 |
| Backend API Route Files | 78 |
| React Components | 33 (0 unused) |
| Internal Import Edges | 600 |
| Circular Dependencies | **0** |
| Customer DB Models / RLS Protected | 59 / 57 |
| Vendor Platform DB Models (Isolated) | 23 |
| Vendor Platform Endpoints | 44 |

## 6. Companion Architecture Documents

- [sitemap.md](./sitemap.md) — Application Sitemap, Page Tree, Navigation & User Journeys
- [routes.md](./routes.md) — Route Mapping (Tenant vs Dev-Only vs Vendor Super Admin)
- [dependencies.md](./dependencies.md) — Module & Component Dependency Graphs + Cycle Audit
- [database-erd.md](./database-erd.md) — Complete Customer & Vendor Database ERDs
- [api-map.md](./api-map.md) — Full API Endpoint Matrix & Headless Routes
- [permissions.md](./permissions.md) — Auth/MFA Flow, RBAC Matrix & Cross-Tenant Risk Audit
