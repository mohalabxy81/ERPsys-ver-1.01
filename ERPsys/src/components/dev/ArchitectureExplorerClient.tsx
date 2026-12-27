"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  Filter,
  GitBranch,
  Layers,
  Lock,
  Maximize2,
  Minus,
  Network,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export interface ArchPage {
  id: string;
  name: string;
  routePath: string;
  module: string;
  tenantScope: "TENANT" | "PUBLIC" | "DEV_ONLY";
  lines: number;
  hasRouteLoading: boolean;
  hasRequirePageSession: boolean;
  imports: string[];
  txModels: string[];
  incomingFrom: string[];
  fetches: string[];
  linksTo: string[];
}

export interface ArchApiRoute {
  id: string;
  name: string;
  routePath: string;
  module: string;
  tenantScope: "TENANT" | "DEV_ONLY";
  methods: string[];
  authLevel: "RBAC" | "SESSION_ONLY" | "OPTIONAL_SESSION" | "PUBLIC_OR_CUSTOM";
  permissions: string[];
  isMutating: boolean;
  hasLicenseGuard: boolean;
  hasWithTenant: boolean;
  hasAuditLog: boolean;
  hasPagination: boolean;
  txModels: string[];
  directPrismaModels: string[];
  calledFrom: string[];
  imports: string[];
}

export interface ArchComponent {
  id: string;
  name: string;
  module: string;
  isClient: boolean;
  lines: number;
  imports: string[];
  usedBy: string[];
  fetches: string[];
  linksTo: string[];
}

export interface ArchLib {
  id: string;
  name: string;
  module: string;
  lines: number;
  imports: string[];
  usedBy: string[];
  txModels: string[];
  directPrismaModels: string[];
}

export interface ArchModel {
  name: string;
  hasTenantId: boolean;
  hasSoftDelete: boolean;
  inRls?: boolean;
  indexes: string[];
  uniques: string[];
  fields: Array<{ name: string; type: string; isPk: boolean; isUnique: boolean; isScalar: boolean }>;
  relations: Array<{
    field: string;
    targetModel: string;
    isArray: boolean;
    isOptional: boolean;
    fkFields: string[];
    refFields: string[];
  }>;
}

export interface ArchPlatformEndpoint {
  service: string;
  file: string;
  method: string;
  path: string;
  scope: string;
}

export interface ArchitectureSnapshot {
  generatedAt: string;
  stats: {
    totalFiles: number;
    pages: number;
    apiRoutes: number;
    components: number;
    libs: number;
    erpModels: number;
    platformModels: number;
    rlsProtectedTables: number;
    systemRoles: number;
    systemPermissions: number;
    platformEndpoints: number;
    importEdges: number;
    circularDeps: number;
    orphanPages: number;
    unusedApiRoutes: number;
    unusedComponents: number;
    brokenLinks: number;
    brokenApiCalls: number;
  };
  navGroups: Array<{ title: string; items: Array<{ href: string; label: string }> }>;
  systemRoles: string[];
  systemPermissions: string[];
  rolePermissionsMap: Record<string, string[]>;
  pages: ArchPage[];
  apiRoutes: ArchApiRoute[];
  components: ArchComponent[];
  libs: ArchLib[];
  moduleEdges: Array<{ from: string; to: string; count: number }>;
  importEdges: Array<{ from: string; to: string }>;
  erpModels: ArchModel[];
  platformModels: ArchModel[];
  platformEndpoints: ArchPlatformEndpoint[];
  vendorUiFiles?: string[];
  risks: {
    cycles: string[][];
    orphanPages: Array<{ routePath: string; file: string; module: string }>;
    unusedApiRoutes: Array<{ routePath: string; file: string; methods: string[]; module: string }>;
    unusedComponents: Array<{ file: string; name: string; module: string }>;
    brokenLinks: Array<{ from: string; href: string; kind: string }>;
    brokenApiCalls: Array<{ from: string; url: string }>;
    pagesWithoutAuth: Array<{ routePath: string; file: string }>;
    publicOrCustomApiRoutes: Array<{
      routePath: string;
      file: string;
      methods: string[];
      authLevel: string;
      isMutating: boolean;
      hasLicenseGuard: boolean;
    }>;
    mutatingWithoutLicenseGuard: Array<{
      routePath: string;
      file: string;
      methods: string[];
      authLevel: string;
    }>;
    directPrismaUsages: Array<{
      file: string;
      kind: string;
      routePath: string | null;
      models: string[];
      hasWithTenant: boolean;
    }>;
    modelsWithoutRls: string[];
    globalModelsNoTenantId: Array<{ name: string; inRls: boolean }>;
    rawSqlUnsafeUsages: Array<{ file: string; lines: Array<{ line: number; text: string }> }>;
    rawSqlUsages: Array<{ file: string; lines: Array<{ line: number; text: string }> }>;
  };
}

type TabKey = "graph" | "sitemap" | "routes" | "rbac" | "erd" | "risks";
type TenantFilter = "ALL" | "TENANT" | "PUBLIC" | "DEV_ONLY" | "VENDOR_SUPER_ADMIN";

const MODULE_COLORS: Record<string, { fill: string; stroke: string; badge: string; text: string }> = {
  "Dashboard & Shell": { fill: "#fef3c7", stroke: "#d97706", badge: "bg-amber-100 text-amber-900 border-amber-300", text: "#92400e" },
  "Projects & WBS": { fill: "#dbeafe", stroke: "#2563eb", badge: "bg-blue-100 text-blue-900 border-blue-300", text: "#1e40af" },
  "Schedule & EVM": { fill: "#e0e7ff", stroke: "#4f46e5", badge: "bg-indigo-100 text-indigo-900 border-indigo-300", text: "#3730a3" },
  "BOQ & Takeoff": { fill: "#ede9fe", stroke: "#7c3aed", badge: "bg-violet-100 text-violet-900 border-violet-300", text: "#5b21b6" },
  "Estimation & Pricing": { fill: "#fae8ff", stroke: "#c026d3", badge: "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300", text: "#86198f" },
  Catalog: { fill: "#cffafe", stroke: "#0891b2", badge: "bg-cyan-100 text-cyan-900 border-cyan-300", text: "#155e75" },
  "Suppliers & Parties": { fill: "#ccfbf1", stroke: "#0d9488", badge: "bg-teal-100 text-teal-900 border-teal-300", text: "#115e59" },
  "Procurement & Inventory": { fill: "#dcfce7", stroke: "#16a34a", badge: "bg-emerald-100 text-emerald-900 border-emerald-300", text: "#166534" },
  "Subcontracts & IPC": { fill: "#ecfccb", stroke: "#65a30d", badge: "bg-lime-100 text-lime-900 border-lime-300", text: "#3f6212" },
  "Finance & Cost": { fill: "#ffedd5", stroke: "#ea580c", badge: "bg-orange-100 text-orange-900 border-orange-300", text: "#9a3412" },
  "Field & CDE": { fill: "#fee2e2", stroke: "#dc2626", badge: "bg-rose-100 text-rose-900 border-rose-300", text: "#991b1b" },
  "Auth & RBAC": { fill: "#f1f5f9", stroke: "#0f172a", badge: "bg-slate-200 text-slate-900 border-slate-400", text: "#0f172a" },
  "Platform & Governance": { fill: "#e2e8f0", stroke: "#475569", badge: "bg-slate-100 text-slate-800 border-slate-300", text: "#334155" },
  "Core & Shell": { fill: "#f8fafc", stroke: "#64748b", badge: "bg-slate-100 text-slate-700 border-slate-300", text: "#334155" },
  "Core & Math": { fill: "#f0fdf4", stroke: "#15803d", badge: "bg-green-100 text-green-900 border-green-300", text: "#166534" },
  "Dev Tools": { fill: "#fdf2f8", stroke: "#db2777", badge: "bg-pink-100 text-pink-900 border-pink-300", text: "#9d174d" },
};

const DEFAULT_COLOR = { fill: "#f1f5f9", stroke: "#64748b", badge: "bg-slate-100 text-slate-800 border-slate-300", text: "#334155" };

function getModColor(mod: string) {
  return MODULE_COLORS[mod] ?? DEFAULT_COLOR;
}

interface GraphNode {
  id: string;
  label: string;
  sublabel: string;
  kind: "module" | "page" | "api" | "component" | "lib";
  module: string;
  scope: TenantFilter;
  x: number;
  y: number;
  w: number;
  h: number;
  permissions?: string[];
  authLevel?: string;
  raw?: ArchPage | ArchApiRoute | ArchComponent | ArchLib;
  childCount?: number;
}

interface GraphEdge {
  from: string;
  to: string;
  weight: number;
}

const MODEL_DOMAINS: Array<{ name: string; color: string; models: string[] }> = [
  { name: "Identity & Tenant", color: "#0f172a", models: ["Tenant", "OrganizationUnit", "Role", "Permission", "RolePermission", "User", "RefreshToken", "AuditLog", "Notification", "UsageMetric"] },
  { name: "Projects, WBS & Schedule", color: "#2563eb", models: ["Project", "WbsNode", "ScheduleActivity"] },
  { name: "BOQ & Takeoff", color: "#7c3aed", models: ["BoqItem", "BoqRevision", "BoqRevisionLine", "BoqTemplate", "BoqTemplateItem", "MeasurementSheet", "RateAnalysis"] },
  { name: "Catalog & Estimation", color: "#0891b2", models: ["Brand", "MaterialCategory", "PartyCategoryLink", "MaterialSpec", "CommercialProduct", "SupplierOffer", "ProjectSpace", "SpaceOpening", "FinishSystem", "FinishSystemLayer", "QuantityEstimateLine"] },
  { name: "Parties & Contracts", color: "#65a30d", models: ["Party", "ContractorWorkRate", "Contract", "VariationOrder", "Ipc", "IpcLine"] },
  { name: "Procurement & Inventory", color: "#16a34a", models: ["Material", "PurchaseOrder", "PoLine", "GoodsReceipt", "StockMove", "ApInvoice", "ApInvoiceLine"] },
  { name: "Finance, Field & CDE", color: "#dc2626", models: ["CostLedger", "Cashflow", "DailyReport", "Rfi", "Ncr", "HseIncident", "Document", "DocumentAttachment"] },
  { name: "Customer Platform State", color: "#475569", models: ["CustomerLicenseState", "CustomerBackupRecord", "CustomerUpdateRequest", "CustomerMigrationRequest", "CustomerRecoveryRequest", "CustomerSupportTicket"] },
];

export function ArchitectureExplorerClient({ data }: { data: ArchitectureSnapshot }) {
  const [activeTab, setActiveTab] = useState<TabKey>("graph");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [tenantFilter, setTenantFilter] = useState<TenantFilter>("ALL");
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [erdTarget, setErdTarget] = useState<"ERP" | "PLATFORM">("ERP");
  const [selectedModel, setSelectedModel] = useState<string | null>(null);

  // Pan & Zoom state for interactive SVG canvas
  const [zoom, setZoom] = useState(0.92);
  const [pan, setPan] = useState({ x: 24, y: 20 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const allowedPermsForRole = useMemo(() => {
    if (roleFilter === "ALL" || roleFilter === "VENDOR_SUPER_ADMIN") return null;
    return new Set(data.rolePermissionsMap[roleFilter] ?? []);
  }, [data.rolePermissionsMap, roleFilter]);

  const moduleNames = useMemo(() => {
    const s = new Set<string>();
    data.pages.forEach((p) => s.add(p.module));
    data.apiRoutes.forEach((a) => s.add(a.module));
    data.components.forEach((c) => s.add(c.module));
    data.libs.forEach((l) => s.add(l.module));
    return [...s].sort();
  }, [data]);

  // Helper: map file ID to its module
  const fileModuleMap = useMemo(() => {
    const m = new Map<string, string>();
    data.pages.forEach((p) => m.set(p.id, p.module));
    data.apiRoutes.forEach((a) => m.set(a.id, a.module));
    data.components.forEach((c) => m.set(c.id, c.module));
    data.libs.forEach((l) => m.set(l.id, l.module));
    return m;
  }, [data]);

  const q = search.trim().toLowerCase();

  // Compute graph nodes & edges dynamically based on expanded modules
  const { nodes, edges, canvasW, canvasH } = useMemo(() => {
    const builtNodes: GraphNode[] = [];
    const builtEdges: GraphEdge[] = [];
    const colWidth = 270;
    const cols = 4;
    let maxY = 600;

    // Organize items per module
    const itemsByMod = new Map<
      string,
      Array<{
        id: string;
        label: string;
        sublabel: string;
        kind: "page" | "api" | "component" | "lib";
        scope: TenantFilter;
        permissions?: string[];
        authLevel?: string;
        raw: ArchPage | ArchApiRoute | ArchComponent | ArchLib;
      }>
    >();
    for (const mn of moduleNames) itemsByMod.set(mn, []);

    for (const p of data.pages) {
      itemsByMod.get(p.module)?.push({
        id: p.id,
        label: p.routePath,
        sublabel: `PAGE • ${p.lines}L`,
        kind: "page",
        scope: p.tenantScope,
        raw: p,
      });
    }
    for (const a of data.apiRoutes) {
      itemsByMod.get(a.module)?.push({
        id: a.id,
        label: a.routePath,
        sublabel: `${a.methods.join("/")} • ${a.authLevel}`,
        kind: "api",
        scope: a.tenantScope,
        permissions: a.permissions,
        authLevel: a.authLevel,
        raw: a,
      });
    }
    for (const c of data.components) {
      itemsByMod.get(c.module)?.push({
        id: c.id,
        label: c.name,
        sublabel: `${c.isClient ? "CLIENT COMP" : "SERVER COMP"} • ${c.lines}L`,
        kind: "component",
        scope: c.module === "Dev Tools" ? "DEV_ONLY" : "TENANT",
        raw: c,
      });
    }
    for (const l of data.libs) {
      itemsByMod.get(l.module)?.push({
        id: l.id,
        label: l.name,
        sublabel: `LIB • ${l.lines}L`,
        kind: "lib",
        scope: l.module === "Dev Tools" ? "DEV_ONLY" : "TENANT",
        raw: l,
      });
    }

    const colY = new Array<number>(cols).fill(24);
    const activeNodeIds = new Set<string>();
    const idToVisibleNode = new Map<string, string>();

    moduleNames.forEach((mod, idx) => {
      const modItems = itemsByMod.get(mod) ?? [];
      const modScope: TenantFilter = mod === "Dev Tools" ? "DEV_ONLY" : "TENANT";
      if (tenantFilter === "VENDOR_SUPER_ADMIN") return;
      if (tenantFilter !== "ALL" && modScope !== tenantFilter) {
        const hasMatch = modItems.some((it) => it.scope === tenantFilter);
        if (!hasMatch) return;
      }

      const col = idx % cols;
      const x = col * (colWidth + 46) + 24;
      const yStart = colY[col];
      const modNodeId = `mod:${mod}`;
      const isExpanded =
        expandedModules.has(mod) ||
        (q.length >= 2 &&
          modItems.some(
            (it) =>
              it.label.toLowerCase().includes(q) ||
              it.id.toLowerCase().includes(q)
          ));

      builtNodes.push({
        id: modNodeId,
        label: mod,
        sublabel: `${modItems.length} files • ${isExpanded ? "click to collapse" : "click to expand"}`,
        kind: "module",
        module: mod,
        scope: modScope,
        x,
        y: yStart,
        w: colWidth,
        h: 58,
        childCount: modItems.length,
      });
      activeNodeIds.add(modNodeId);

      let curY = yStart + 70;
      if (isExpanded) {
        for (const it of modItems) {
          if (tenantFilter !== "ALL" && it.scope !== tenantFilter) continue;
          builtNodes.push({
            id: it.id,
            label: it.label,
            sublabel: it.sublabel,
            kind: it.kind,
            module: mod,
            scope: it.scope,
            x: x + 12,
            y: curY,
            w: colWidth - 24,
            h: 40,
            permissions: it.permissions,
            authLevel: it.authLevel,
            raw: it.raw,
          });
          activeNodeIds.add(it.id);
          idToVisibleNode.set(it.id, it.id);
          curY += 48;
        }
        curY += 14;
      } else {
        for (const it of modItems) idToVisibleNode.set(it.id, modNodeId);
        curY += 16;
      }

      colY[col] = curY;
      if (curY > maxY) maxY = curY;
    });

    // Aggregate edges between visible nodes (file-level or collapsed module-level)
    const edgeWeights = new Map<string, number>();
    for (const e of data.importEdges) {
      const fromVis = idToVisibleNode.get(e.from);
      const toVis = idToVisibleNode.get(e.to);
      if (!fromVis || !toVis || fromVis === toVis) continue;
      if (!activeNodeIds.has(fromVis) || !activeNodeIds.has(toVis)) continue;
      const key = `${fromVis}=>${toVis}`;
      edgeWeights.set(key, (edgeWeights.get(key) ?? 0) + 1);
    }
    for (const [k, weight] of edgeWeights.entries()) {
      const [from, to] = k.split("=>");
      builtEdges.push({ from, to, weight });
    }

    return {
      nodes: builtNodes,
      edges: builtEdges,
      canvasW: cols * (colWidth + 46) + 48,
      canvasH: maxY + 40,
    };
  }, [data, moduleNames, expandedModules, tenantFilter, q]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const focusId = hoveredId ?? selectedId;
  const { upstreamSet, downstreamSet } = useMemo(() => {
    const up = new Set<string>();
    const down = new Set<string>();
    if (!focusId) return { upstreamSet: up, downstreamSet: down };
    for (const e of edges) {
      if (e.from === focusId) down.add(e.to);
      if (e.to === focusId) up.add(e.from);
    }
    return { upstreamSet: up, downstreamSet: down };
  }, [focusId, edges]);

  function toggleModule(mod: string) {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(mod)) next.delete(mod);
      else next.add(mod);
      return next;
    });
  }

  function expandAll() {
    setExpandedModules(new Set(moduleNames));
  }

  function collapseAll() {
    setExpandedModules(new Set());
  }

  function nodeMatchesRole(n: GraphNode): boolean {
    if (!allowedPermsForRole) return true;
    if (n.kind !== "api") return true;
    if (n.authLevel !== "RBAC" || !n.permissions || n.permissions.length === 0) return true;
    return n.permissions.some((p) => allowedPermsForRole.has(p));
  }

  function nodeMatchesSearch(n: GraphNode): boolean {
    if (!q) return true;
    return (
      n.label.toLowerCase().includes(q) ||
      n.id.toLowerCase().includes(q) ||
      n.module.toLowerCase().includes(q)
    );
  }

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;

  const selectedFileImports = useMemo(() => {
    if (!selectedNode || selectedNode.kind === "module") return [];
    return data.importEdges.filter((e) => e.from === selectedNode.id).map((e) => e.to);
  }, [selectedNode, data.importEdges]);

  const selectedFileUsedBy = useMemo(() => {
    if (!selectedNode || selectedNode.kind === "module") return [];
    return data.importEdges.filter((e) => e.to === selectedNode.id).map((e) => e.from);
  }, [selectedNode, data.importEdges]);

  const erdModels = erdTarget === "ERP" ? data.erpModels : data.platformModels;
  const erdSelectedObj = erdModels.find((m) => m.name === selectedModel) ?? null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/30">
            <Lock className="size-3" />
            <span>DEV-ONLY ARCHITECTURE EXPLORER • SystemAdmin Only</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            مستكشف معمارية النظام التفاعلي (ERPsys)
          </h1>
          <p className="text-xs text-slate-300">
            تم توليده مباشرة من تحليل الكود الفعلي ({data.stats.totalFiles} ملف TS/TSX •{" "}
            {data.stats.pages} صفحة • {data.stats.apiRoutes} مسار API •{" "}
            {data.stats.erpModels} جدول ERP مع {data.stats.rlsProtectedTables} RLS •{" "}
            {data.stats.platformModels} جدول منصة المورّد)
          </p>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {[
            { label: "Pages", val: data.stats.pages, tone: "text-blue-300" },
            { label: "APIs", val: data.stats.apiRoutes, tone: "text-emerald-300" },
            { label: "Models", val: data.stats.erpModels, tone: "text-amber-300" },
            { label: "RLS", val: data.stats.rlsProtectedTables, tone: "text-cyan-300" },
            { label: "Cycles", val: data.stats.circularDeps, tone: data.stats.circularDeps === 0 ? "text-emerald-400" : "text-rose-400" },
            { label: "Orphans", val: data.stats.orphanPages, tone: data.stats.orphanPages === 0 ? "text-emerald-400" : "text-amber-400" },
          ].map((k) => (
            <div key={k.label} className="bg-white/10 rounded-xl px-3 py-2 border border-white/10">
              <div className={`text-lg font-bold tabular-nums ${k.tone}`}>{k.val}</div>
              <div className="text-[10px] text-slate-300">{k.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs + Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "graph", label: "خريطة التبعيات", icon: Network },
              { key: "sitemap", label: "خريطة الصفحات", icon: GitBranch },
              { key: "routes", label: "المسارات والـ API", icon: FileCode2 },
              { key: "rbac", label: "الصلاحيات والرحلات", icon: ShieldCheck },
              { key: "erd", label: "قاعدة البيانات ERD", icon: Database },
              { key: "risks", label: "التدقيق والمخاطر", icon: ShieldAlert },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="size-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في الصفحات، API، المكونات..."
              className="h-8 pr-8 pl-3 w-56 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="inline-flex items-center gap-1 text-xs">
            <Filter className="size-3.5 text-slate-400" />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-300 text-xs bg-white"
              aria-label="Filter by role"
            >
              <option value="ALL">كل الأدوار (Roles)</option>
              {data.systemRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="VENDOR_SUPER_ADMIN">Vendor Super Admin</option>
            </select>
          </div>

          <select
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value as TenantFilter)}
            className="h-8 px-2 rounded-lg border border-slate-300 text-xs bg-white"
            aria-label="Filter by tenant scope"
          >
            <option value="ALL">كل النطاقات (Scopes)</option>
            <option value="TENANT">Tenant ERP (RLS)</option>
            <option value="PUBLIC">Public / Auth</option>
            <option value="DEV_ONLY">Dev-Only</option>
            <option value="VENDOR_SUPER_ADMIN">Vendor Super Admin (Platform)</option>
          </select>
        </div>
      </div>

      {/* TAB 1: Interactive Pan & Zoom Dependency Graph */}
      {activeTab === "graph" && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4" dir="ltr">
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
                  className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
                  className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(0.92);
                    setPan({ x: 24, y: 20 });
                  }}
                  className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
                  title="Reset View"
                >
                  <Maximize2 className="size-3.5" />
                  <span>{Math.round(zoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  onClick={expandAll}
                  className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="size-3" />
                  <span>Expand All</span>
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
                >
                  <Minus className="size-3" />
                  <span>Collapse</span>
                </button>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-full bg-amber-500" />
                  Upstream (imports this)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  Downstream (imported by this)
                </span>
                <span className="text-slate-400">Drag canvas to pan • Click module to expand</span>
              </div>
            </div>

            {tenantFilter === "VENDOR_SUPER_ADMIN" ? (
              <div className="p-8 space-y-4">
                <div className="text-sm font-bold text-slate-900">
                  Isolated Vendor Super Admin Platform (Control Plane)
                </div>
                <p className="text-xs text-slate-600">
                  These services run in a completely separate repo/container and connect to{" "}
                  <code className="bg-slate-100 px-1 rounded">erpsys_platform_db</code> (zero
                  customer project/financial data):
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {["vendor-admin", "licensing-api", "update-service"].map((svc) => {
                    const eps = data.platformEndpoints.filter((e) => e.service === svc);
                    return (
                      <div key={svc} className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                        <div className="font-mono font-bold text-xs text-slate-900 mb-2">
                          {svc} ({eps.length} routes)
                        </div>
                        <div className="space-y-1 max-h-60 overflow-y-auto text-[11px] font-mono">
                          {eps.map((ep, i) => (
                            <div key={i} className="text-slate-700 truncate">
                              <span className="font-semibold text-amber-700">{ep.method}</span>{" "}
                              {ep.path}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="relative h-[620px] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px] overflow-hidden cursor-grab active:cursor-grabbing select-none"
                onWheel={(e) => {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 0.08 : -0.08;
                  setZoom((z) => Math.min(2, Math.max(0.4, +(z + delta).toFixed(2))));
                }}
                onMouseDown={(e) => {
                  dragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: pan.x,
                    origY: pan.y,
                  };
                }}
                onMouseMove={(e) => {
                  if (!dragRef.current.active) return;
                  setPan({
                    x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                    y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                  });
                }}
                onMouseUp={() => {
                  dragRef.current.active = false;
                }}
                onMouseLeave={() => {
                  dragRef.current.active = false;
                }}
              >
                <svg width="100%" height="100%">
                  <defs>
                    <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
                    </marker>
                    <marker id="arrow-down" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
                    </marker>
                    <marker id="arrow-up" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                    </marker>
                  </defs>
                  <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    {/* Edges */}
                    {edges.map((e, i) => {
                      const a = nodeMap.get(e.from);
                      const b = nodeMap.get(e.to);
                      if (!a || !b) return null;
                      const x1 = a.x + a.w / 2;
                      const y1 = a.y + a.h / 2;
                      const x2 = b.x + b.w / 2;
                      const y2 = b.y + b.h / 2;
                      const isDown = focusId === e.from;
                      const isUp = focusId === e.to;
                      const active = isDown || isUp;
                      const opacity = focusId ? (active ? 0.95 : 0.08) : Math.min(0.45, 0.14 + e.weight * 0.02);
                      const stroke = isDown ? "#10b981" : isUp ? "#f59e0b" : "#64748b";
                      const marker = isDown ? "url(#arrow-down)" : isUp ? "url(#arrow-up)" : "url(#arrow-muted)";
                      const mx = (x1 + x2) / 2;
                      const my = (y1 + y2) / 2 - 14;
                      return (
                        <path
                          key={i}
                          d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={active ? 2.2 : Math.min(2.5, 0.8 + e.weight * 0.08)}
                          strokeOpacity={opacity}
                          markerEnd={marker}
                        />
                      );
                    })}

                    {/* Nodes */}
                    {nodes.map((n) => {
                      const col = getModColor(n.module);
                      const isSelected = selectedId === n.id;
                      const isConnected =
                        !focusId ||
                        focusId === n.id ||
                        upstreamSet.has(n.id) ||
                        downstreamSet.has(n.id);
                      const matchSearch = nodeMatchesSearch(n);
                      const matchRole = nodeMatchesRole(n);
                      const dimmed = !isConnected || !matchSearch || !matchRole;
                      const strokeColor =
                        isSelected
                          ? "#0f172a"
                          : focusId && downstreamSet.has(n.id)
                            ? "#10b981"
                            : focusId && upstreamSet.has(n.id)
                              ? "#f59e0b"
                              : col.stroke;

                      return (
                        <g
                          key={n.id}
                          transform={`translate(${n.x}, ${n.y})`}
                          style={{ opacity: dimmed ? 0.22 : 1, cursor: "pointer" }}
                          onMouseEnter={() => setHoveredId(n.id)}
                          onMouseLeave={() => setHoveredId(null)}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setSelectedId(n.id);
                            if (n.kind === "module") toggleModule(n.module);
                          }}
                        >
                          <rect
                            width={n.w}
                            height={n.h}
                            rx={n.kind === "module" ? 12 : 8}
                            fill={n.kind === "module" ? col.fill : "#ffffff"}
                            stroke={strokeColor}
                            strokeWidth={isSelected ? 2.6 : n.kind === "module" ? 1.8 : 1.2}
                          />
                          {n.kind === "module" && (
                            <rect
                              x={0}
                              y={0}
                              width={6}
                              height={n.h}
                              rx={3}
                              fill={col.stroke}
                            />
                          )}
                          <text
                            x={n.kind === "module" ? 14 : 10}
                            y={n.kind === "module" ? 23 : 16}
                            fontSize={n.kind === "module" ? 12 : 10.5}
                            fontWeight={n.kind === "module" ? 700 : 600}
                            fill={n.kind === "module" ? col.text : "#0f172a"}
                            fontFamily="ui-monospace, SFMono-Regular, monospace"
                          >
                            {n.label.length > 30 ? `…${n.label.slice(-29)}` : n.label}
                          </text>
                          <text
                            x={n.kind === "module" ? 14 : 10}
                            y={n.kind === "module" ? 41 : 31}
                            fontSize={9.5}
                            fill="#475569"
                          >
                            {n.sublabel}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
                <div className="hidden">{canvasW}x{canvasH}</div>
              </div>
            )}
          </div>

          {/* Detail Inspector Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3 h-[662px] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="font-bold text-sm text-slate-900 inline-flex items-center gap-1.5">
                <Layers className="size-4 text-amber-600" />
                <span>Node Inspector</span>
              </div>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {!selectedNode ? (
              <div className="space-y-3 text-xs text-slate-500">
                <p>Click any module or file node in the graph to inspect imports, callers, RBAC permissions, and Prisma models.</p>
                <div className="space-y-1.5 pt-2">
                  <div className="font-semibold text-slate-700">Module Legend ({moduleNames.length})</div>
                  {moduleNames.map((m) => {
                    const c = getModColor(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          toggleModule(m);
                          setSelectedId(`mod:${m}`);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-between cursor-pointer ${c.badge}`}
                      >
                        <span className="truncate">{m}</span>
                        <span>{expandedModules.has(m) ? "−" : "+"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-semibold mb-1 ${getModColor(selectedNode.module).badge}`}>
                    {selectedNode.module} • {selectedNode.kind.toUpperCase()}
                  </span>
                  <div className="font-mono font-bold text-slate-900 break-all">{selectedNode.label}</div>
                  <div className="text-[11px] text-slate-500 font-mono break-all mt-0.5">{selectedNode.id}</div>
                </div>

                {selectedNode.kind === "module" ? (
                  <div className="space-y-2">
                    <div className="text-slate-600">
                      Contains <b>{selectedNode.childCount}</b> files. Click the module box again to{" "}
                      {expandedModules.has(selectedNode.module) ? "collapse" : "expand"}.
                    </div>
                    <div className="font-semibold text-slate-800 pt-1">Module Outgoing Dependencies</div>
                    <div className="space-y-1">
                      {data.moduleEdges
                        .filter((e) => e.from === selectedNode.module)
                        .map((e) => (
                          <div key={e.to} className="flex justify-between px-2 py-1 rounded bg-emerald-50 text-emerald-900 text-[11px]">
                            <span>{e.to}</span>
                            <span className="font-bold">{e.count}</span>
                          </div>
                        ))}
                    </div>
                    <div className="font-semibold text-slate-800 pt-1">Module Incoming Dependencies</div>
                    <div className="space-y-1">
                      {data.moduleEdges
                        .filter((e) => e.to === selectedNode.module)
                        .map((e) => (
                          <div key={e.from} className="flex justify-between px-2 py-1 rounded bg-amber-50 text-amber-900 text-[11px]">
                            <span>{e.from}</span>
                            <span className="font-bold">{e.count}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">Scope</div>
                        <div className="font-semibold">{selectedNode.scope}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">Auth</div>
                        <div className="font-semibold">{selectedNode.authLevel ?? "—"}</div>
                      </div>
                    </div>

                    {selectedNode.permissions && selectedNode.permissions.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-800 mb-1">Required Permissions</div>
                        <div className="flex flex-wrap gap-1">
                          {selectedNode.permissions.map((p) => (
                            <span key={p} className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px]">
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {"txModels" in (selectedNode.raw ?? {}) &&
                      ((selectedNode.raw as ArchApiRoute).txModels?.length ?? 0) > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 mb-1">Prisma Models (RLS)</div>
                          <div className="flex flex-wrap gap-1">
                            {(selectedNode.raw as ArchApiRoute).txModels.map((m) => (
                              <span key={m} className="px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-900 font-mono text-[10px]">
                                {m}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                    <div>
                      <div className="font-semibold text-emerald-800 mb-1">
                        Imports ({selectedFileImports.length})
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {selectedFileImports.length === 0 ? (
                          <div className="text-slate-400">None</div>
                        ) : (
                          selectedFileImports.map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => {
                                const m = fileModuleMap.get(f);
                                if (m) setExpandedModules((prev) => new Set(prev).add(m));
                                setSelectedId(f);
                              }}
                              className="w-full text-left font-mono text-[10px] px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 truncate cursor-pointer"
                            >
                              {f}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-amber-800 mb-1">
                        Imported By ({selectedFileUsedBy.length})
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {selectedFileUsedBy.length === 0 ? (
                          <div className="text-slate-400">Entry point / Next.js route</div>
                        ) : (
                          selectedFileUsedBy.map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => {
                                const m = fileModuleMap.get(f);
                                if (m) setExpandedModules((prev) => new Set(prev).add(m));
                                setSelectedId(f);
                              }}
                              className="w-full text-left font-mono text-[10px] px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 truncate cursor-pointer"
                            >
                              {f}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Sitemap & Page Hierarchy Tree */}
      {activeTab === "sitemap" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {data.navGroups.map((grp) => (
            <div key={grp.title} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <div className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
                {grp.title}
              </div>
              <div className="space-y-2">
                {grp.items.map((item) => {
                  const p = data.pages.find((pg) => pg.routePath === item.href);
                  const subPages = data.pages.filter(
                    (pg) =>
                      pg.routePath !== item.href &&
                      item.href !== "/" &&
                      pg.routePath.startsWith(`${item.href}/`)
                  );
                  const match = !q || item.label.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);
                  return (
                    <div
                      key={item.href}
                      className={`p-2.5 rounded-xl border ${match ? "border-slate-200 bg-slate-50" : "border-slate-100 opacity-30"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-slate-900">{item.label}</span>
                        <span className="font-mono text-[11px] text-amber-700" dir="ltr">
                          {item.href}
                        </span>
                      </div>
                      {p && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                          <span className={`px-1.5 py-0.5 rounded border ${getModColor(p.module).badge}`}>
                            {p.module}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            {p.hasRouteLoading ? "loading.tsx ✓" : "Suspense"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                            {p.txModels.length} models
                          </span>
                        </div>
                      )}
                      {subPages.length > 0 && (
                        <div className="mt-2 pr-3 border-r-2 border-amber-300 space-y-1">
                          {subPages.map((sp) => (
                            <div key={sp.routePath} className="text-[11px] font-mono text-slate-600 flex items-center gap-1" dir="ltr">
                              <ChevronRight className="size-3 text-amber-600 shrink-0" />
                              <span>{sp.routePath}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Auth / Dev-Only / Vendor Super Admin separation */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
            <div className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              نطاقات منفصلة (Public / Dev / Vendor)
            </div>
            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs">
              <div className="font-bold text-slate-800">Public Authentication</div>
              <div className="font-mono text-[11px] text-slate-600 mt-1" dir="ltr">
                /login (JWT + MFA TOTP challenge)
              </div>
            </div>
            <div className="p-2.5 rounded-xl border border-pink-200 bg-pink-50 text-xs">
              <div className="font-bold text-pink-900">Dev-Only (404 in Production)</div>
              <div className="font-mono text-[11px] text-pink-800 mt-1" dir="ltr">
                /dev/architecture (SystemAdmin + localhost)
              </div>
            </div>
            <div className="p-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-xs">
              <div className="font-bold text-indigo-900">
                Vendor Super Admin (Control Plane)
              </div>
              <p className="text-[11px] text-indigo-800 mt-1">
                تطبيق مستقل تماماً على قاعدة <code>erpsys_platform_db</code> — غير مدمج في تطبيق العملاء:
              </p>
              <div className="font-mono text-[10px] text-indigo-900 mt-1.5 space-y-0.5" dir="ltr">
                <div>vendor-admin UI (BFF) → licensing-api</div>
                <div>update-service (Ed25519 manifests + Range 206)</div>
                <div>{data.stats.platformEndpoints} isolated endpoints</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Routes & API Matrix */}
      {activeTab === "routes" && (
        <div className="space-y-4" dir="ltr">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-900">
              Tenant & Dev API Routes ({data.apiRoutes.length})
            </div>
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Route</th>
                    <th className="py-2 px-3">Methods</th>
                    <th className="py-2 px-3">Module</th>
                    <th className="py-2 px-3">Auth / RBAC</th>
                    <th className="py-2 px-3">Guards</th>
                    <th className="py-2 px-3">UI Callers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.apiRoutes
                    .filter((r) => {
                      if (tenantFilter === "VENDOR_SUPER_ADMIN") return false;
                      if (tenantFilter !== "ALL" && r.tenantScope !== tenantFilter) return false;
                      if (q && !r.routePath.toLowerCase().includes(q) && !r.module.toLowerCase().includes(q)) return false;
                      if (allowedPermsForRole && r.authLevel === "RBAC") {
                        return r.permissions.some((p) => allowedPermsForRole.has(p));
                      }
                      return true;
                    })
                    .map((r) => (
                      <tr key={r.routePath} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                          {r.routePath}
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px]">
                          {r.methods.map((m) => (
                            <span key={m} className="inline-block mr-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800">
                              {m}
                            </span>
                          ))}
                        </td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] ${getModColor(r.module).badge}`}>
                            {r.module}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px]">
                          {r.permissions.length > 0 ? r.permissions.join(", ") : r.authLevel}
                        </td>
                        <td className="py-2 px-3 text-[10px] space-x-1 whitespace-nowrap">
                          {r.hasWithTenant && <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200">RLS</span>}
                          {r.hasLicenseGuard && <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">LIC</span>}
                          {r.hasAuditLog && <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">AUD</span>}
                          {r.hasPagination && <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200">PAGE</span>}
                        </td>
                        <td className="py-2 px-3 text-[10px] text-slate-600">
                          {r.calledFrom.length === 0 ? (
                            <span className="text-amber-700 font-semibold">Headless / None</span>
                          ) : (
                            `${r.calledFrom.length} file(s)`
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-indigo-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-200 font-bold text-sm text-indigo-950">
              Vendor Super Admin Endpoints — Isolated Platform ({data.platformEndpoints.length})
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-indigo-100/60 text-indigo-900 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Service</th>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3">Endpoint</th>
                    <th className="py-2 px-3">Source File</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-50 font-mono text-[11px]">
                  {data.platformEndpoints
                    .filter((e) => !q || e.path.toLowerCase().includes(q) || e.service.toLowerCase().includes(q))
                    .map((ep, i) => (
                      <tr key={i} className="hover:bg-indigo-50/40">
                        <td className="py-1.5 px-3 font-semibold text-indigo-900">{ep.service}</td>
                        <td className="py-1.5 px-3 text-amber-700 font-bold">{ep.method}</td>
                        <td className="py-1.5 px-3 text-slate-800">{ep.path}</td>
                        <td className="py-1.5 px-3 text-slate-500">{ep.file}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RBAC Matrix & User Journeys */}
      {activeTab === "rbac" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs" dir="ltr">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-900">
              RBAC Permission Matrix ({data.systemRoles.length} Roles × {data.systemPermissions.length} Permissions)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="py-2 px-3 text-left">Permission Code</th>
                    {data.systemRoles.map((r) => (
                      <th key={r} className={`py-2 px-3 ${roleFilter === r ? "bg-amber-100 text-amber-900" : ""}`}>
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.systemPermissions.map((perm) => (
                    <tr key={perm} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-left font-mono font-semibold text-slate-800">{perm}</td>
                      {data.systemRoles.map((r) => {
                        const has = (data.rolePermissionsMap[r] ?? []).includes(perm);
                        return (
                          <td key={r} className={`py-2 px-3 ${roleFilter === r ? "bg-amber-50/60" : ""}`}>
                            {has ? (
                              <CheckCircle2 className="size-4 text-emerald-600 mx-auto" />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: "1) رحلة المشروع الإنشائي (Core Lifecycle)",
                steps: ["/projects (Create + WBS)", "/schedule (CPM + EVM)", "/boq (Import / Copy / Revisions)", "/estimation & /pricing (Takeoff + BBS)", "/catalog & /suppliers (Offers)", "/procurement (PO → GRN → StockMove → AP)", "/subcontracts (VO → IPC → ZATCA)", "/finance (CostLedger + Cashflow)"],
              },
              {
                title: "2) رحلة الدخول والأمان (Auth + MFA + RLS)",
                steps: ["/login (slug + credentials)", "POST /api/auth/login (Rate Limit + prisma.tenant)", "If MFA: mfaChallengeToken → /api/auth/mfa/login-complete", "Signed JWT cookie (erpsys_token)", "proxy.ts (CSRF/Origin + Redis Rate Limit)", "withTenant(tenantId) → set_config RLS", "requirePermission(code) → Handler"],
              },
              {
                title: "3) رحلة الترخيص والتحديث والنسخ الاحتياطي",
                steps: ["/settings → /api/license/activate (Ed25519)", "assertTenantLicenseWritable() on 40+ routes", "POST /api/backups/status (AES-256-GCM + KMS)", "S3 / External Mount + Inline Budget (10MB)", "GET /api/updates/available (Signed Manifest)", "Pre-Update Backup → /api/updates/install"],
              },
            ].map((j) => (
              <div key={j.title} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
                <div className="font-bold text-sm text-slate-900">{j.title}</div>
                <ol className="space-y-1.5 text-xs">
                  {j.steps.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="size-5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="font-mono text-[11px] text-slate-700" dir="ltr">
                        {s}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Database ERD Explorer */}
      {activeTab === "erd" && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4" dir="ltr">
          <div className="xl:col-span-3 space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErdTarget("ERP");
                  setSelectedModel(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  erdTarget === "ERP" ? "bg-slate-900 text-white" : "bg-white border border-slate-300 text-slate-700"
                }`}
              >
                ERPsys Tenant DB ({data.erpModels.length} models • {data.stats.rlsProtectedTables} RLS)
              </button>
              <button
                type="button"
                onClick={() => {
                  setErdTarget("PLATFORM");
                  setSelectedModel(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  erdTarget === "PLATFORM" ? "bg-indigo-700 text-white" : "bg-white border border-slate-300 text-slate-700"
                }`}
              >
                Isolated Vendor DB ({data.platformModels.length} models • Separate)
              </button>
            </div>

            {erdTarget === "ERP" ? (
              <div className="space-y-4">
                {MODEL_DOMAINS.map((dom) => {
                  const domModels = dom.models
                    .map((name) => data.erpModels.find((m) => m.name === name))
                    .filter((m): m is ArchModel => Boolean(m));
                  return (
                    <div key={dom.name} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                      <div className="font-bold text-xs mb-3 flex items-center gap-2" style={{ color: dom.color }}>
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: dom.color }} />
                        <span>{dom.name} ({domModels.length})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {domModels.map((m) => {
                          const isRelSelected =
                            selectedModel === m.name ||
                            (erdSelectedObj?.relations.some((r) => r.targetModel === m.name) ?? false) ||
                            m.relations.some((r) => r.targetModel === selectedModel);
                          const dim =
                            (q && !m.name.toLowerCase().includes(q)) ||
                            (selectedModel && !isRelSelected);
                          return (
                            <button
                              key={m.name}
                              type="button"
                              onClick={() => setSelectedModel(selectedModel === m.name ? null : m.name)}
                              className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                                selectedModel === m.name
                                  ? "border-slate-900 ring-2 ring-amber-400 bg-amber-50/40"
                                  : isRelSelected && selectedModel
                                    ? "border-emerald-400 bg-emerald-50/40"
                                    : "border-slate-200 hover:border-slate-400 bg-slate-50/50"
                              } ${dim ? "opacity-25" : ""}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-xs text-slate-900">{m.name}</span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                    m.inRls
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {m.inRls ? "RLS" : "GLOBAL"}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-1">
                                {m.fields.length} fields • {m.relations.length} rels • {m.indexes.length} idx
                                {m.hasSoftDelete ? " • soft-del" : ""}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.platformModels
                  .filter((m) => !q || m.name.toLowerCase().includes(q))
                  .map((m) => (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => setSelectedModel(selectedModel === m.name ? null : m.name)}
                      className={`text-left p-2.5 rounded-xl border cursor-pointer ${
                        selectedModel === m.name
                          ? "border-indigo-700 ring-2 ring-indigo-300 bg-indigo-50"
                          : "border-indigo-100 bg-slate-50 hover:border-indigo-300"
                      }`}
                    >
                      <div className="font-mono font-bold text-xs text-indigo-950">{m.name}</div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {m.fields.length} fields • {m.relations.length} rels • {m.indexes.length} idx
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs h-[620px] overflow-y-auto space-y-3">
            <div className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Model Inspector
            </div>
            {!erdSelectedObj ? (
              <p className="text-xs text-slate-500">
                Select any model card to view its fields, PK/FK constraints, indexes, and related entities.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="font-mono font-bold text-sm text-slate-900">{erdSelectedObj.name}</div>
                <div className="flex flex-wrap gap-1 text-[10px]">
                  {erdSelectedObj.hasTenantId && <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-900">tenantId</span>}
                  {erdSelectedObj.inRls && <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">FORCE RLS</span>}
                  {erdSelectedObj.hasSoftDelete && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900">deletedAt</span>}
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Relations ({erdSelectedObj.relations.length})</div>
                  <div className="space-y-1 max-h-40 overflow-y-auto font-mono text-[10px]">
                    {erdSelectedObj.relations.map((r, i) => (
                      <div key={i} className="p-1.5 rounded bg-slate-50 border border-slate-200">
                        <b>{r.field}</b> → {r.targetModel}
                        {r.isArray ? "[]" : r.isOptional ? "?" : ""}
                        {r.fkFields.length > 0 && ` (${r.fkFields.join(", ")})`}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Indexes ({erdSelectedObj.indexes.length})</div>
                  <div className="space-y-1 font-mono text-[10px]">
                    {erdSelectedObj.indexes.length === 0 ? (
                      <div className="text-slate-400">Primary / Unique only</div>
                    ) : (
                      erdSelectedObj.indexes.map((ix, i) => (
                        <div key={i} className="p-1.5 rounded bg-slate-50 border border-slate-200 break-all">
                          {ix}
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Fields ({erdSelectedObj.fields.length})</div>
                  <div className="space-y-0.5 font-mono text-[10px] max-h-60 overflow-y-auto">
                    {erdSelectedObj.fields.map((f) => (
                      <div key={f.name} className="flex justify-between gap-2 py-0.5 border-b border-slate-50">
                        <span className={f.isPk ? "font-bold text-amber-700" : "text-slate-800"}>
                          {f.isPk ? "PK " : ""}
                          {f.name}
                        </span>
                        <span className="text-slate-500">{f.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: Audit & Risks */}
      {activeTab === "risks" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600" />
              <span>نتائج الفحص الهيكلي والأمني النظيفة</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                ["Circular Dependencies", data.risks.cycles.length],
                ["Orphan Pages", data.risks.orphanPages.length],
                ["Unused Components", data.risks.unusedComponents.length],
                ["Broken Links", data.risks.brokenLinks.length],
                ["Broken API Calls", data.risks.brokenApiCalls.length],
                ["Tenant Models Missing RLS", data.risks.modelsWithoutRls.length],
                ["Unsafe Raw SQL", data.risks.rawSqlUnsafeUsages.length],
                ["Pages Missing Auth", data.risks.pagesWithoutAuth.length],
              ].map(([label, count]) => (
                <div key={String(label)} className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <span className="text-emerald-900 font-medium">{label}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">{count}</span>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-slate-600 pt-1">
              الـ 2 `prisma.*` خارج `withTenant` مبرّرة أمنياً:
              <ul className="list-disc pr-5 mt-1 space-y-1 font-mono text-[10px]" dir="ltr">
                {data.risks.directPrismaUsages.map((u) => (
                  <li key={u.file}>
                    {u.file} → {u.models.join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs space-y-3">
            <div className="font-bold text-sm text-amber-900 flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              <span>ملاحظات معمارية ومخاطر يجب متابعتها</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <div className="font-bold text-amber-950">1. `/api/search` — بحث متعدد الكيانات بصلاحية الجلسة فقط</div>
                <p className="text-amber-900 mt-0.5">
                  معزول تماماً لكل شركة عبر <code>withTenant(tenantId)</code>، لكنه يفحص 14 كياناً (بما فيها العقود والمستخلصات وأوامر الشراء) باستخدام <code>getSessionContext()</code> دون تصفية النتائج حسب صلاحية RBAC لكل كيان.
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <div className="font-bold text-amber-950">2. حراس الصفحات (Page-level RBAC)</div>
                <p className="text-amber-900 mt-0.5">
                  جميع الصفحات تستدعي <code>requirePageSession()</code> (لا توجد صفحة مفتوحة لغير المسجلين)، لكن لا تفرض صفحات الخادم صلاحية دور محدد (مثلاً <code>SiteEngineer</code> يستطيع فتح عرض <code>/finance</code> أو <code>/settings</code> رغم أن APIs التعديل ترفضه بـ 403).
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">3. مسارات API بدون واجهة UI مباشرة ({data.risks.unusedApiRoutes.length})</div>
                <div className="mt-1 space-y-1 font-mono text-[10px] text-slate-700" dir="ltr">
                  {data.risks.unusedApiRoutes.map((r) => (
                    <div key={r.routePath} className="flex justify-between gap-2">
                      <span>{r.routePath}</span>
                      <span className="text-slate-500">[{r.methods.join(",")}]</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer note */}
      <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 px-1">
        <span>
          Documentation: <code>docs/architecture/</code> (sitemap, routes, dependencies, database-erd, api-map, permissions, architecture)
        </span>
        <span className="inline-flex items-center gap-1">
          <ChevronDown className="size-3" />
          Generated: {data.generatedAt}
        </span>
      </div>
    </div>
  );
}
