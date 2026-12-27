"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  GitBranch,
  Users,
  ShieldCheck,
  Briefcase,
  Landmark,
  ShoppingCart,
  Package,
  Bell,
  Plug,
  Lock,
  Palette,
  KeyRound,
  DownloadCloud,
  DatabaseBackup,
  ArrowLeftRight,
  LifeBuoy,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Download,
  Trash2,
  Plus,
} from "lucide-react";
import { CustomerMfaPanel } from "@/components/CustomerMfaPanel";
import { cn } from "@/lib/cn";

type ModuleId =
  | "company"
  | "branches"
  | "users"
  | "roles"
  | "projects"
  | "financial"
  | "procurement"
  | "inventory"
  | "notifications"
  | "integrations"
  | "security"
  | "appearance"
  | "license"
  | "updates"
  | "backups"
  | "migration"
  | "support";

interface NavDef {
  id: ModuleId;
  ar: string;
  en: string;
  groupAr: string;
  groupEn: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  adminOnly?: boolean;
}

const MODULES: NavDef[] = [
  { id: "company", ar: "ملف الشركة", en: "Company Profile", groupAr: "المنشأة والهوية", groupEn: "Organization", icon: Building2, adminOnly: true },
  { id: "branches", ar: "الفروع والوحدات", en: "Branches", groupAr: "المنشأة والهوية", groupEn: "Organization", icon: GitBranch, adminOnly: true },
  { id: "users", ar: "المستخدمون", en: "Users", groupAr: "المنشأة والهوية", groupEn: "Organization", icon: Users, adminOnly: true },
  { id: "roles", ar: "الأدوار والصلاحيات", en: "Roles & Permissions", groupAr: "المنشأة والهوية", groupEn: "Organization", icon: ShieldCheck, adminOnly: true },

  { id: "projects", ar: "إعدادات المشاريع", en: "Projects Config", groupAr: "وحدات النظام", groupEn: "Modules", icon: Briefcase, adminOnly: true },
  { id: "financial", ar: "الإعدادات المالية", en: "Financial Config", groupAr: "وحدات النظام", groupEn: "Modules", icon: Landmark, adminOnly: true },
  { id: "procurement", ar: "إعدادات المشتريات", en: "Procurement Config", groupAr: "وحدات النظام", groupEn: "Modules", icon: ShoppingCart, adminOnly: true },
  { id: "inventory", ar: "إعدادات المخزون", en: "Inventory Config", groupAr: "وحدات النظام", groupEn: "Modules", icon: Package, adminOnly: true },
  { id: "notifications", ar: "الإشعارات", en: "Notifications", groupAr: "وحدات النظام", groupEn: "Modules", icon: Bell, adminOnly: true },
  { id: "integrations", ar: "التكاملات و API", en: "Integrations & API", groupAr: "وحدات النظام", groupEn: "Modules", icon: Plug, adminOnly: true },
  { id: "security", ar: "الأمان والجلسات", en: "Security", groupAr: "وحدات النظام", groupEn: "Modules", icon: Lock, adminOnly: true },
  { id: "appearance", ar: "المظهر واللغة", en: "Appearance & Language", groupAr: "وحدات النظام", groupEn: "Modules", icon: Palette },

  { id: "license", ar: "معلومات الترخيص", en: "License Info", groupAr: "الترخيص والاستمرارية", groupEn: "Licensing & Continuity", icon: KeyRound },
  { id: "updates", ar: "التحديثات الموقّعة", en: "Signed Updates", groupAr: "الترخيص والاستمرارية", groupEn: "Licensing & Continuity", icon: DownloadCloud, adminOnly: true },
  { id: "backups", ar: "النسخ الاحتياطي", en: "Backup & Recovery", groupAr: "الترخيص والاستمرارية", groupEn: "Licensing & Continuity", icon: DatabaseBackup, adminOnly: true },
  { id: "migration", ar: "نقل البيانات والخوادم", en: "Data Migration", groupAr: "الترخيص والاستمرارية", groupEn: "Licensing & Continuity", icon: ArrowLeftRight, adminOnly: true },
  { id: "support", ar: "الدعم الفني", en: "Support Tickets", groupAr: "الترخيص والاستمرارية", groupEn: "Licensing & Continuity", icon: LifeBuoy },
];

type JsonRecord = Record<string, unknown>;

async function apiJson<T = JsonRecord>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    ...init,
  });
  const text = await res.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text };
  }
  if (!res.ok) {
    const errMsg =
      typeof json === "object" && json !== null && "error" in json
        ? String((json as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return json as T;
}

export function SettingsStudioClient({ roleName }: { roleName: string }) {
  const isAdmin = roleName === "SystemAdmin";
  const [active, setActive] = useState<ModuleId>(isAdmin ? "company" : "license");
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [darkPreview, setDarkPreview] = useState(false);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<unknown>(null);

  // Module-specific local form states
  const [companyForm, setCompanyForm] = useState<JsonRecord>({});
  const [profileForm, setProfileForm] = useState<JsonRecord>({});
  const [moduleForm, setModuleForm] = useState<JsonRecord>({});
  const [branchForm, setBranchForm] = useState({ code: "", name: "" });
  const [userForm, setUserForm] = useState({ fullName: "", username: "", email: "", password: "", roleId: "" });
  const [roleForm, setRoleForm] = useState({ name: "", permissions: [] as string[] });
  const [rolesList, setRolesList] = useState<Array<{ id: string; name: string; usersCount: number; permissions: string[] }>>([]);
  const [licenseIdInput, setLicenseIdInput] = useState("");
  const [offlineEnvelopeText, setOfflineEnvelopeText] = useState("");
  const [recoveryForm, setRecoveryForm] = useState({ licenseId: "", scenario: "SERVER_REPLACEMENT", reason: "" });
  const [migrationForm, setMigrationForm] = useState({ direction: "SELF_HOSTED_TO_CLOUD", destinationDesc: "", notes: "" });
  const [ticketForm, setTicketForm] = useState({ category: "GENERAL", subject: "", description: "", priority: "NORMAL" });

  const t = useCallback((ar: string, en: string) => (lang === "ar" ? ar : en), [lang]);

  const notify = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const [reloadTick, setReloadTick] = useState(0);

  const loadSection = useCallback((id: ModuleId) => {
    setActive(id);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const id = active;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        if (id === "company") {
          const d = await apiJson<JsonRecord>("/api/settings/company");
          if (cancelled) return;
          setPayload(d);
          setCompanyForm({ name: d.name ?? "", countryCode: d.countryCode ?? "SA", currency: d.currency ?? "SAR", vatRate: String(d.vatRate ?? 0.15) });
          setProfileForm((d.companyProfile as JsonRecord) ?? {});
        } else if (id === "branches") {
          const data = await apiJson("/api/settings/branches");
          if (!cancelled) setPayload(data);
        } else if (id === "users") {
          const [users, rolesRes] = await Promise.all([
            apiJson("/api/settings/users"),
            apiJson<{ roles: Array<{ id: string; name: string; usersCount: number; permissions: string[] }> }>("/api/settings/roles"),
          ]);
          if (cancelled) return;
          setPayload(users);
          setRolesList(rolesRes.roles);
          if (rolesRes.roles[0]) {
            setUserForm((prev) => ({ ...prev, roleId: prev.roleId || rolesRes.roles[0].id }));
          }
        } else if (id === "roles") {
          const data = await apiJson("/api/settings/roles");
          if (!cancelled) setPayload(data);
        } else if (["projects", "financial", "procurement", "inventory", "notifications", "integrations", "security", "appearance"].includes(id)) {
          const d = await apiJson<{ modules: Record<string, JsonRecord> }>("/api/settings/modules");
          if (cancelled) return;
          setPayload(d.modules);
          setModuleForm(d.modules[id] ?? {});
        } else if (id === "license") {
          const [status, recoveries] = await Promise.all([
            apiJson<JsonRecord>("/api/license/status"),
            isAdmin ? apiJson("/api/license/recovery").catch(() => []) : Promise.resolve([]),
          ]);
          if (!cancelled) setPayload({ status, recoveries });
        } else if (id === "updates") {
          const data = await apiJson("/api/updates/available");
          if (!cancelled) setPayload(data);
        } else if (id === "backups") {
          const data = await apiJson("/api/backups/status");
          if (!cancelled) setPayload(data);
        } else if (id === "migration") {
          const data = await apiJson("/api/migration/request");
          if (!cancelled) setPayload(data);
        } else if (id === "support") {
          const data = await apiJson("/api/support/tickets");
          if (!cancelled) setPayload(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t("تعذر تحميل البيانات", "Failed to load data"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [active, reloadTick, isAdmin, t]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODULES.filter((m) => {
      if (m.adminOnly && !isAdmin) return false;
      if (!q) return true;
      return m.ar.toLowerCase().includes(q) || m.en.toLowerCase().includes(q);
    });
  }, [search, isAdmin]);

  const activeDef = MODULES.find((m) => m.id === active) ?? MODULES[0];

  const surfaceCls = darkPreview
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-[var(--border)] text-slate-900";
  const inputCls = darkPreview
    ? "w-full h-9 px-3 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 text-xs"
    : "w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40";

  async function saveModuleSettings(mod: string, values: JsonRecord) {
    try {
      await apiJson("/api/settings/modules", { method: "PATCH", body: JSON.stringify({ module: mod, values }) });
      notify(t("تم حفظ الإعدادات وتشفير أي مفاتيح حساسة", "Settings saved (secrets encrypted via AES-256-GCM)"));
      void loadSection(active);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error", "err");
    }
  }

  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} className={cn("space-y-6 rounded-2xl transition-colors", darkPreview ? "bg-slate-950 p-4 text-slate-100" : "")}>
      {/* Header */}
      <div className={cn("border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs", surfaceCls)}>
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-600 mb-1">
            <ShieldCheck className="size-3.5" />
            <span>{t("إعدادات الشركة والترخيص (بيئة العميل المعزولة)", "Customer ERP Settings & Licensing")}</span>
          </div>
          <h1 className="text-xl font-bold">{t("مركز الإعدادات المؤسسية", "Enterprise Settings Center")}</h1>
          <p className="text-xs text-slate-500 mt-1">
            {t("الدور الحالي:", "Role:")} <span className="font-semibold text-amber-600">{roleName}</span> · {t("بيانات الشركة وترخيصها معزولة بالكامل عبر RLS", "Strictly isolated per tenant via PostgreSQL RLS")}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === "ar" ? "en" : "ar"))}
            className="h-9 px-3 rounded-lg border border-slate-300/60 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {lang === "ar" ? "English (LTR)" : "عربي (RTL)"}
          </button>
          <button
            type="button"
            onClick={() => setDarkPreview((prev) => !prev)}
            className="h-9 px-3 rounded-lg border border-slate-300/60 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            {darkPreview ? t("الوضع الفاتح", "Light") : t("الوضع الداكن", "Dark")}
          </button>
          <button
            type="button"
            onClick={() => void loadSection(active)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>{t("تحديث", "Refresh")}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className={cn(
          "rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border",
          toast.kind === "ok"
            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
            : "bg-rose-50 border-rose-200 text-rose-800"
        )}>
          {toast.kind === "ok" ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Searchable Sidebar */}
        <aside className={cn("lg:col-span-3 border rounded-2xl p-3 space-y-3 h-fit", surfaceCls)}>
          <div className="relative">
            <Search className="size-3.5 text-slate-400 absolute top-2.5 start-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("بحث في 17 وحدة إعدادات...", "Search 17 modules...")}
              className={cn(inputCls, "ps-8")}
            />
          </div>
          <nav className="space-y-1 max-h-[65vh] overflow-y-auto">
            {filteredModules.map((m) => {
              const Icon = m.icon;
              const isSelected = m.id === active;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActive(m.id)}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-start cursor-pointer transition-colors",
                    isSelected
                      ? "bg-amber-500 text-slate-950 font-semibold"
                      : darkPreview
                        ? "text-slate-300 hover:bg-slate-800"
                        : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{lang === "ar" ? m.ar : m.en}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Panel */}
        <section className={cn("lg:col-span-9 border rounded-2xl p-5 space-y-5 min-w-0", surfaceCls)}>
          <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
            <div>
              <h2 className="text-base font-bold">{lang === "ar" ? activeDef.ar : activeDef.en}</h2>
              <p className="text-[11px] text-slate-500">{lang === "ar" ? activeDef.groupAr : activeDef.groupEn}</p>
            </div>
            {activeDef.adminOnly && (
              <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700">
                admin:manage
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">{t("جارٍ تحميل الإعدادات...", "Loading settings...")}</div>
          ) : error ? (
            <div className="rounded-xl p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Company Profile */}
              {active === "company" && (
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiJson("/api/settings/company", {
                        method: "PATCH",
                        body: JSON.stringify({
                          ...companyForm,
                          vatRate: Number(companyForm.vatRate ?? 0.15),
                          companyProfile: profileForm,
                        }),
                      });
                      notify(t("تم حفظ ملف الشركة", "Company profile saved"));
                      void loadSection("company");
                    } catch (err) {
                      notify(err instanceof Error ? err.message : "Error", "err");
                    }
                  }}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("اسم الشركة", "Company Name")}</span>
                      <input className={inputCls} value={String(companyForm.name ?? "")} onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })} required />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("العملة", "Currency")}</span>
                      <input className={inputCls} value={String(companyForm.currency ?? "SAR")} onChange={(e) => setCompanyForm({ ...companyForm, currency: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("رمز الدولة", "Country Code")}</span>
                      <input className={inputCls} value={String(companyForm.countryCode ?? "SA")} onChange={(e) => setCompanyForm({ ...companyForm, countryCode: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("نسبة الضريبة (0.15 = 15%)", "VAT Rate")}</span>
                      <input type="number" step="0.01" min="0" max="1" className={inputCls} value={String(companyForm.vatRate ?? 0.15)} onChange={(e) => setCompanyForm({ ...companyForm, vatRate: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("السجل التجاري", "CR Number")}</span>
                      <input className={inputCls} value={String(profileForm.crNumber ?? "")} onChange={(e) => setProfileForm({ ...profileForm, crNumber: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("الرقم الضريبي", "VAT Number")}</span>
                      <input className={inputCls} value={String(profileForm.vatNumber ?? "")} onChange={(e) => setProfileForm({ ...profileForm, vatNumber: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("الهاتف", "Phone")}</span>
                      <input className={inputCls} value={String(profileForm.phone ?? "")} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">{t("البريد الرسمي", "Email")}</span>
                      <input type="email" className={inputCls} value={String(profileForm.email ?? "")} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} />
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-500">{t("العنوان الوطني", "Address")}</span>
                    <input className={inputCls} value={String(profileForm.address ?? "")} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
                  </label>
                  <button type="submit" className="h-9 px-5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer">
                    {t("حفظ ملف الشركة", "Save Company Profile")}
                  </button>
                </form>
              )}

              {/* 2. Branches */}
              {active === "branches" && (
                <div className="space-y-4">
                  <form
                    className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiJson("/api/settings/branches", { method: "POST", body: JSON.stringify(branchForm) });
                        setBranchForm({ code: "", name: "" });
                        notify(t("تم إضافة الفرع", "Branch added"));
                        void loadSection("branches");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Error", "err");
                      }
                    }}
                  >
                    <label className="space-y-1 text-xs">
                      <span className="text-slate-500">{t("كود الفرع", "Code")}</span>
                      <input className={inputCls} value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} placeholder="RUH-01" required />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-slate-500">{t("اسم الفرع", "Branch Name")}</span>
                      <input className={inputCls} value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required />
                    </label>
                    <button type="submit" className="inline-flex items-center justify-center gap-1 h-9 px-4 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer">
                      <Plus className="size-3.5" /> {t("إضافة فرع", "Add Branch")}
                    </button>
                  </form>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100/70 text-slate-600">
                        <tr>
                          <th className="p-2.5 text-start">{t("الكود", "Code")}</th>
                          <th className="p-2.5 text-start">{t("الاسم", "Name")}</th>
                          <th className="p-2.5 text-start">{t("إجراء", "Action")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {(Array.isArray(payload) ? payload : []).map((b: { id: string; code: string; name: string }) => (
                          <tr key={b.id}>
                            <td className="p-2.5 font-mono font-semibold">{b.code}</td>
                            <td className="p-2.5">{b.name}</td>
                            <td className="p-2.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(t("تأكيد حذف الفرع؟", "Delete this branch?"))) return;
                                  try {
                                    await apiJson(`/api/settings/branches?id=${encodeURIComponent(b.id)}`, { method: "DELETE" });
                                    notify(t("تم حذف الفرع", "Branch deleted"));
                                    void loadSection("branches");
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : "Error", "err");
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-rose-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="size-3.5" /> {t("حذف", "Delete")}
                              </button>
                            </td>
                          </tr>
                        ))}
                        {(!Array.isArray(payload) || payload.length === 0) && (
                          <tr><td colSpan={3} className="p-6 text-center text-slate-400">{t("لا توجد فروع مضافة بعد", "No branches yet")}</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. Users */}
              {active === "users" && (
                <div className="space-y-4">
                  <form
                    className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiJson("/api/settings/users", { method: "POST", body: JSON.stringify(userForm) });
                        setUserForm({ fullName: "", username: "", email: "", password: "", roleId: rolesList[0]?.id ?? "" });
                        notify(t("تم إنشاء المستخدم", "User created"));
                        void loadSection("users");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Error", "err");
                      }
                    }}
                  >
                    <input className={inputCls} placeholder={t("الاسم الكامل", "Full Name")} value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} required />
                    <input className={inputCls} placeholder={t("اسم المستخدم", "Username")} value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} required />
                    <input type="email" className={inputCls} placeholder="email@company.com" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required />
                    <input type="password" minLength={10} className={inputCls} placeholder={t("كلمة المرور (10+ أحرف)", "Password (10+)")} value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} required />
                    <select className={inputCls} value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}>
                      {rolesList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                    <button type="submit" className="h-9 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer">{t("إضافة مستخدم", "Add User")}</button>
                  </form>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100/70 text-slate-600">
                        <tr>
                          <th className="p-2.5 text-start">{t("الاسم", "Name")}</th>
                          <th className="p-2.5 text-start">{t("البريد", "Email")}</th>
                          <th className="p-2.5 text-start">{t("الدور", "Role")}</th>
                          <th className="p-2.5 text-start">{t("الحالة", "Status")}</th>
                          <th className="p-2.5 text-start">{t("إجراءات", "Actions")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {(Array.isArray(payload) ? payload : []).map((u: { id: string; fullName: string; email: string; isActive: boolean; role?: { name: string } }) => (
                          <tr key={u.id}>
                            <td className="p-2.5 font-medium">{u.fullName}</td>
                            <td className="p-2.5 font-mono">{u.email}</td>
                            <td className="p-2.5">{u.role?.name}</td>
                            <td className="p-2.5">{u.isActive ? t("نشط", "Active") : t("معطّل", "Disabled")}</td>
                            <td className="p-2.5 flex gap-3">
                              <button
                                type="button"
                                className="text-amber-700 hover:underline cursor-pointer"
                                onClick={async () => {
                                  try {
                                    await apiJson("/api/settings/users", { method: "PATCH", body: JSON.stringify({ id: u.id, isActive: !u.isActive }) });
                                    notify(t("تم تحديث حالة المستخدم وإلغاء جلساته عند التعطيل", "User updated"));
                                    void loadSection("users");
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : "Error", "err");
                                  }
                                }}
                              >
                                {u.isActive ? t("تعطيل", "Disable") : t("تفعيل", "Enable")}
                              </button>
                              <button
                                type="button"
                                className="text-slate-700 hover:text-rose-700 hover:underline cursor-pointer"
                                onClick={async () => {
                                  const reason = window.prompt(
                                    t("أدخل سبب إعادة ضبط التحقق الثنائي (5 أحرف على الأقل):", "Reason for MFA reset (min 5 chars):")
                                  );
                                  if (!reason || reason.trim().length < 5) return;
                                  try {
                                    await apiJson("/api/auth/mfa/reset", {
                                      method: "POST",
                                      body: JSON.stringify({ targetUserId: u.id, reason: reason.trim() }),
                                    });
                                    notify(t("تمت إعادة ضبط التحقق الثنائي (MFA) للمستخدم", "User MFA reset successfully"));
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : "Error", "err");
                                  }
                                }}
                              >
                                {t("إعادة ضبط MFA", "Reset MFA")}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. Roles */}
              {active === "roles" && Boolean(payload) && typeof payload === "object" && (
                <div className="space-y-4">
                  <form
                    className="space-y-2.5 border border-slate-200/70 rounded-xl p-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiJson("/api/settings/roles", { method: "POST", body: JSON.stringify(roleForm) });
                        setRoleForm({ name: "", permissions: [] });
                        notify(t("تم إنشاء الدور", "Role created"));
                        void loadSection("roles");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Error", "err");
                      }
                    }}
                  >
                    <div className="flex gap-2">
                      <input className={inputCls} placeholder={t("اسم الدور الجديد", "New Role Name")} value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} required />
                      <button type="submit" className="h-9 px-4 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold shrink-0 cursor-pointer">{t("إنشاء دور", "Create Role")}</button>
                    </div>
                  </form>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100/70 text-slate-600">
                        <tr>
                          <th className="p-2.5 text-start">{t("الدور", "Role")}</th>
                          <th className="p-2.5 text-start">{t("المستخدمون", "Users")}</th>
                          <th className="p-2.5 text-start">{t("الصلاحيات", "Permissions")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {(((payload as JsonRecord).roles as Array<{ id: string; name: string; usersCount: number; permissions: string[] }>) ?? []).map((r) => (
                          <tr key={r.id}>
                            <td className="p-2.5 font-semibold">{r.name}</td>
                            <td className="p-2.5">{r.usersCount}</td>
                            <td className="p-2.5 text-[11px] font-mono">{r.permissions.join(", ") || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5–12. Configurable Module Settings (secrets encrypted & masked automatically!) */}
              {["projects", "financial", "procurement", "inventory", "notifications", "integrations", "security", "appearance"].includes(active) && (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveModuleSettings(active, moduleForm);
                  }}
                >
                  {active === "integrations" && (
                    <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                      {t(
                        "تشفير الخزنة: يتم تشفير كافة مفاتيح API وكلمات المرور باستخدام AES-256-GCM على الخادم، ولا تُعاد كنص صريح إلى المتصفح أبداً.",
                        "Vault security: All API keys/secrets are encrypted server-side via AES-256-GCM and always masked on read."
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {active === "projects" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("بادئة كود المشروع", "Project Code Prefix")}</span><input className={inputCls} value={String(moduleForm.codePrefix ?? "PRJ-")} onChange={(e) => setModuleForm({ ...moduleForm, codePrefix: e.target.value })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("أيام العمل بالأسبوع", "Work Days/Week")}</span><input type="number" min="5" max="7" className={inputCls} value={String(moduleForm.workDaysPerWeek ?? 6)} onChange={(e) => setModuleForm({ ...moduleForm, workDaysPerWeek: Number(e.target.value) })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("تنبيه التوريد الافتراضي (يوم)", "Default Lead Time Alert (days)")}</span><input type="number" className={inputCls} value={String(moduleForm.defaultLeadAlertDays ?? 21)} onChange={(e) => setModuleForm({ ...moduleForm, defaultLeadAlertDays: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "financial" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("نسبة الاستقطاع الافتراضية %", "Default Retention %")}</span><input type="number" className={inputCls} value={String(moduleForm.defaultRetentionPct ?? 10)} onChange={(e) => setModuleForm({ ...moduleForm, defaultRetentionPct: Number(e.target.value) })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("فترة السداد (يوم)", "Payment Terms (days)")}</span><input type="number" className={inputCls} value={String(moduleForm.paymentTermsDays ?? 30)} onChange={(e) => setModuleForm({ ...moduleForm, paymentTermsDays: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "procurement" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("حد الموافقة لأمر الشراء", "PO Approval Threshold")}</span><input type="number" className={inputCls} value={String(moduleForm.poApprovalThreshold ?? 50000)} onChange={(e) => setModuleForm({ ...moduleForm, poApprovalThreshold: Number(e.target.value) })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("عدد عروض الأسعار المطلوبة", "Min RFQ Quotes")}</span><input type="number" min="1" max="10" className={inputCls} value={String(moduleForm.minRfqQuotes ?? 3)} onChange={(e) => setModuleForm({ ...moduleForm, minRfqQuotes: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "inventory" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("طريقة التقييم", "Valuation Method")}</span>
                          <select className={inputCls} value={String(moduleForm.valuationMethod ?? "WAC")} onChange={(e) => setModuleForm({ ...moduleForm, valuationMethod: e.target.value })}>
                            <option value="WAC">Weighted Average (WAC)</option>
                            <option value="FIFO">FIFO</option>
                          </select>
                        </label>
                        <label className="space-y-1"><span className="text-slate-500">{t("حد التنبيه للمخزون المنخفض", "Low Stock Alert %")}</span><input type="number" className={inputCls} value={String(moduleForm.lowStockPct ?? 15)} onChange={(e) => setModuleForm({ ...moduleForm, lowStockPct: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "notifications" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("بريد التنبيهات", "Alert Email")}</span><input type="email" className={inputCls} value={String(moduleForm.alertEmail ?? "")} onChange={(e) => setModuleForm({ ...moduleForm, alertEmail: e.target.value })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("تنبيه انتهاء الترخيص قبل (يوم)", "License Expiry Notice (days)")}</span><input type="number" className={inputCls} value={String(moduleForm.licenseExpiryDays ?? 14)} onChange={(e) => setModuleForm({ ...moduleForm, licenseExpiryDays: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "integrations" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">SMTP Host</span><input className={inputCls} value={String(moduleForm.smtpHost ?? "")} onChange={(e) => setModuleForm({ ...moduleForm, smtpHost: e.target.value })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">SMTP Password ({t("مشفّر", "Encrypted")})</span><input type="password" className={inputCls} value={String(moduleForm.smtpPassword ?? "")} onChange={(e) => setModuleForm({ ...moduleForm, smtpPassword: e.target.value })} placeholder="••••••••" /></label>
                        <label className="space-y-1"><span className="text-slate-500">ZATCA CSID Secret ({t("مشفّر", "Encrypted")})</span><input type="password" className={inputCls} value={String(moduleForm.zatcaCsidSecret ?? "")} onChange={(e) => setModuleForm({ ...moduleForm, zatcaCsidSecret: e.target.value })} placeholder="••••••••" /></label>
                        <label className="space-y-1"><span className="text-slate-500">API Key ({t("مشفّر", "Encrypted")})</span><input type="password" className={inputCls} value={String(moduleForm.apiKey ?? "")} onChange={(e) => setModuleForm({ ...moduleForm, apiKey: e.target.value })} placeholder="••••••••" /></label>
                      </>
                    )}
                    {active === "security" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("مهلة انتهاء الجلسة (دقيقة)", "Session Timeout (min)")}</span><input type="number" min="15" max="1440" className={inputCls} value={String(moduleForm.sessionTimeoutMin ?? 480)} onChange={(e) => setModuleForm({ ...moduleForm, sessionTimeoutMin: Number(e.target.value) })} /></label>
                        <label className="space-y-1"><span className="text-slate-500">{t("أقصى محاولات دخول قبل القفل", "Max Login Attempts")}</span><input type="number" min="3" max="10" className={inputCls} value={String(moduleForm.maxLoginAttempts ?? 5)} onChange={(e) => setModuleForm({ ...moduleForm, maxLoginAttempts: Number(e.target.value) })} /></label>
                      </>
                    )}
                    {active === "appearance" && (
                      <>
                        <label className="space-y-1"><span className="text-slate-500">{t("اللغة الافتراضية", "Default Language")}</span>
                          <select className={inputCls} value={String(moduleForm.defaultLang ?? lang)} onChange={(e) => { const v = e.target.value as "ar" | "en"; setLang(v); setModuleForm({ ...moduleForm, defaultLang: v }); }}>
                            <option value="ar">العربية (RTL)</option>
                            <option value="en">English (LTR)</option>
                          </select>
                        </label>
                        <label className="space-y-1"><span className="text-slate-500">{t("المظهر", "Theme")}</span>
                          <select className={inputCls} value={String(moduleForm.defaultTheme ?? (darkPreview ? "dark" : "light"))} onChange={(e) => { setDarkPreview(e.target.value === "dark"); setModuleForm({ ...moduleForm, defaultTheme: e.target.value }); }}>
                            <option value="light">{t("فاتح", "Light")}</option>
                            <option value="dark">{t("داكن", "Dark")}</option>
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                  <button type="submit" className="h-9 px-5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer">
                    {t("حفظ الإعدادات", "Save Settings")}
                  </button>
                </form>
              )}
              {active === "security" && <CustomerMfaPanel lang={lang} notify={notify} />}

              {/* 13. License Info (READ-ONLY — zero license generation controls!) */}
              {active === "license" && Boolean(payload) && typeof payload === "object" && (() => {
                const status = ((payload as JsonRecord).status as JsonRecord) ?? {};
                const ev = (status.evaluation as JsonRecord) ?? {};
                const lic = (ev.license as JsonRecord | null) ?? null;
                return (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div className="border border-slate-200/70 rounded-xl p-3"><div className="text-slate-500">{t("حالة الترخيص", "Status")}</div><div className="font-bold mt-1">{String(ev.status ?? "UNLICENSED")}</div></div>
                      <div className="border border-slate-200/70 rounded-xl p-3"><div className="text-slate-500">{t("وضع التحقق", "Mode")}</div><div className="font-bold mt-1">{String(ev.enforcementMode ?? "advisory")}</div></div>
                      <div className="border border-slate-200/70 rounded-xl p-3"><div className="text-slate-500">{t("النوع", "Plan")}</div><div className="font-bold mt-1">{String(lic?.licenseType ?? "—")}</div></div>
                      <div className="border border-slate-200/70 rounded-xl p-3"><div className="text-slate-500">{t("الأيام المتبقية", "Days Left")}</div><div className="font-bold mt-1">{ev.daysRemaining !== null && ev.daysRemaining !== undefined ? String(ev.daysRemaining) : "∞"}</div></div>
                    </div>
                    <div className="text-[11px] font-mono bg-slate-100/70 text-slate-700 rounded-xl p-3 space-y-1" dir="ltr">
                      <div>Installation ID: {String(status.installationId ?? "—")}</div>
                      <div>Data Rights: Read={String(ev.canReadBusinessData)} · Backup={String(ev.canBackupData)} · Export={String(ev.canExportData)}</div>
                    </div>
                    {Array.isArray(ev.warnings) && ev.warnings.length > 0 && (
                      <div className="rounded-xl p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                        {ev.warnings.map((w: string, i: number) => <div key={i}>• {w}</div>)}
                      </div>
                    )}
                    {isAdmin && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <form
                          className="border border-slate-200/70 rounded-xl p-4 space-y-2.5 text-xs"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            try {
                              const body = offlineEnvelopeText.trim()
                                ? { signedLicense: JSON.parse(offlineEnvelopeText) }
                                : { licenseId: licenseIdInput };
                              await apiJson("/api/license/activate", { method: "POST", body: JSON.stringify(body) });
                              notify(t("تم تفعيل الترخيص والتحقق من توقيعه", "License verified & activated"));
                              setOfflineEnvelopeText("");
                              void loadSection("license");
                            } catch (err) {
                              notify(err instanceof Error ? err.message : "Error", "err");
                            }
                          }}
                        >
                          <div className="font-bold">{t("تفعيل ترخيص موقّع (متصل أو دون إنترنت)", "Activate Signed License")}</div>
                          <input className={inputCls} placeholder="LIC-XXXX" value={licenseIdInput} onChange={(e) => setLicenseIdInput(e.target.value)} />
                          <textarea className={cn(inputCls, "h-20 py-2 font-mono")} placeholder={t("أو الصق ملف الترخيص الموقّع JSON للتفعيل دون إنترنت...", "Or paste Ed25519 SignedLicenseEnvelope JSON...")} value={offlineEnvelopeText} onChange={(e) => setOfflineEnvelopeText(e.target.value)} />
                          <button type="submit" className="h-9 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">{t("تفعيل الترخيص", "Activate")}</button>
                        </form>

                        <form
                          className="border border-slate-200/70 rounded-xl p-4 space-y-2.5 text-xs"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            try {
                              await apiJson("/api/license/recovery", { method: "POST", body: JSON.stringify(recoveryForm) });
                              notify(t("تم إرسال طلب استعادة الترخيص", "Recovery request submitted"));
                              setRecoveryForm({ licenseId: "", scenario: "SERVER_REPLACEMENT", reason: "" });
                              void loadSection("license");
                            } catch (err) {
                              notify(err instanceof Error ? err.message : "Error", "err");
                            }
                          }}
                        >
                          <div className="font-bold">{t("طلب استعادة ترخيص (عند تلف أو فقدان الخادم)", "Lost-Server Recovery Request")}</div>
                          <input className={inputCls} placeholder="License ID" value={recoveryForm.licenseId} onChange={(e) => setRecoveryForm({ ...recoveryForm, licenseId: e.target.value })} required />
                          <select className={inputCls} value={recoveryForm.scenario} onChange={(e) => setRecoveryForm({ ...recoveryForm, scenario: e.target.value })}>
                            <option value="SERVER_LOSS">SERVER_LOSS</option>
                            <option value="HARDWARE_FAILURE">HARDWARE_FAILURE</option>
                            <option value="HOSTING_EXPIRED">HOSTING_EXPIRED</option>
                            <option value="SERVER_REPLACEMENT">SERVER_REPLACEMENT</option>
                            <option value="OS_FAILURE">OS_FAILURE</option>
                            <option value="DISASTER_RECOVERY">DISASTER_RECOVERY</option>
                          </select>
                          <input className={inputCls} placeholder={t("السبب (5 أحرف على الأقل)", "Reason")} value={recoveryForm.reason} onChange={(e) => setRecoveryForm({ ...recoveryForm, reason: e.target.value })} required />
                          <button type="submit" className="h-9 px-4 rounded-lg border border-slate-300 font-semibold cursor-pointer">{t("إرسال طلب استعادة", "Submit Recovery")}</button>
                        </form>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 14. Signed Updates */}
              {active === "updates" && Boolean(payload) && typeof payload === "object" && (() => {
                const d = payload as { currentVersion?: string; feedStatus?: { reachable?: boolean; reason?: string }; updates?: Array<{ id: string; version: string; channel: string; signatureVerified: boolean; status: string; releaseNotesAr?: string }> };
                return (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl p-3 bg-slate-100/70 text-slate-700">
                      {t("الإصدار الحالي:", "Current Version:")} <strong>{d.currentVersion}</strong> · {t("حالة التحديث:", "Feed:")} {d.feedStatus?.reachable ? t("متصل", "Reachable") : String(d.feedStatus?.reason ?? "Offline")} · {t("لا يوجد تثبيت صامت — يتطلب موافقة المدير ونسخة احتياطية إلزامية قبل التحديث.", "No silent auto-update; explicit approval & pre-update backup required.")}
                    </div>
                    <div className="space-y-2">
                      {(d.updates ?? []).map((u) => (
                        <div key={u.id} className="border border-slate-200/70 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="font-bold">v{u.version} ({u.channel}) — {u.status}</div>
                            <div className="text-slate-500 mt-0.5">{u.releaseNotesAr}</div>
                            <div className="text-[11px] mt-1">{u.signatureVerified ? "✓ Ed25519 Verified" : "✗ Signature Unverified"}</div>
                          </div>
                          {u.signatureVerified && u.status === "AVAILABLE" && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(t("سيتم أخذ نسخة احتياطية مشفّرة إلزامية قبل اعتماد التحديث. متابعة؟", "A mandatory encrypted pre-update backup will be taken. Proceed?"))) return;
                                try {
                                  await apiJson("/api/updates/approve", { method: "POST", body: JSON.stringify({ version: u.version, explicitApproval: true }) });
                                  notify(t("تم اعتماد التحديث وأخذ النسخة الاحتياطية بنجاح", "Update approved with pre-update backup"));
                                  void loadSection("updates");
                                } catch (err) {
                                  notify(err instanceof Error ? err.message : "Error", "err");
                                }
                              }}
                              className="h-8 px-3 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                            >
                              {t("اعتماد مع نسخة احتياطية", "Approve + Pre-Backup")}
                            </button>
                          )}
                          {u.signatureVerified && u.status === "PRE_UPDATE_BACKUP_DONE" && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(t("تأكيد تثبيت الإصدار المعتمد بعد التحقق من SHA-256 والنسخة الاحتياطية؟", "Confirm installing this verified release?"))) return;
                                try {
                                  await apiJson("/api/updates/install", { method: "POST", body: JSON.stringify({ version: u.version, confirmInstall: true }) });
                                  notify(t("تم تثبيت التحديث بنجاح", "Update installed successfully"));
                                  void loadSection("updates");
                                } catch (err) {
                                  notify(err instanceof Error ? err.message : "Error", "err");
                                  void loadSection("updates");
                                }
                              }}
                              className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              {t("تثبيت التحديث", "Install Update")}
                            </button>
                          )}
                        </div>
                      ))}
                      {(!d.updates || d.updates.length === 0) && (
                        <div className="text-center py-6 text-slate-400">{t("لا توجد تحديثات مسجّلة حالياً", "No update manifests found")}</div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 15. Backups */}
              {active === "backups" && Boolean(payload) && typeof payload === "object" && (() => {
                const d = payload as {
                  storageHealth?: { healthy: boolean; deploymentMode: string; isExternalToApp: boolean; warnings: string[] };
                  coverageSummary?: { totalModels: number; included: number; excludedSecrets: number; metadataOnly: number };
                  activeWeekly?: { id: string; sizeBytes: number; createdAt: string; kmsKeyId: string } | null;
                  records?: Array<{ id: string; backupType: string; verificationStatus: string; isActiveRecovery: boolean; sizeBytes: number; createdAt: string }>;
                };
                return (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-200 text-emerald-800">
                      {t("سياسة التشفير: AES-256-GCM + تغليف مفتاح DEK/KEK. يتم الاحتفاظ بنسخة أسبوعية واحدة صالحة لا تُستبدل إلا بعد التحقق الكامل والالتزام في قاعدة البيانات. لا يملك المزوّد صلاحية فك التشفير.", "AES-256-GCM envelope-encrypted backups. Retains 1 verified weekly recovery backup committed atomically before old file removal. Vendor cannot decrypt backups.")}
                    </div>
                    {d.storageHealth && (
                      <div className={cn("rounded-xl p-3 border space-y-1", d.storageHealth.healthy ? "bg-sky-50 border-sky-200 text-sky-900" : "bg-amber-50 border-amber-300 text-amber-900")}>
                        <div className="font-semibold">
                          {t("حالة التخزين:", "Storage Health:")} {d.storageHealth.healthy ? "✓ READY" : "⚠ WARNING"} · {d.storageHealth.deploymentMode}
                          {d.coverageSummary ? ` · ${t("التغطية:", "Coverage:")} ${d.coverageSummary.included}/${d.coverageSummary.totalModels} models` : ""}
                        </div>
                        {d.storageHealth.warnings.map((w, idx) => <div key={idx}>• {w}</div>)}
                      </div>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiJson("/api/backups/status", { method: "POST", body: JSON.stringify({ backupType: "WEEKLY" }) });
                            notify(t("تم إنشاء النسخة الأسبوعية المشفّرة والتحقق منها ذرياً", "Weekly encrypted backup verified & promoted"));
                            void loadSection("backups");
                          } catch (err) {
                            notify(err instanceof Error ? err.message : "Error", "err");
                          }
                        }}
                        className="h-9 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                      >
                        {t("إنشاء نسخة أسبوعية مشفّرة الآن", "Create Weekly Backup")}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiJson("/api/backups/status", { method: "POST", body: JSON.stringify({ backupType: "PRE_UPDATE" }) });
                            notify(t("تم إنشاء نسخة ما قبل التحديث", "Pre-update backup created"));
                            void loadSection("backups");
                          } catch (err) {
                            notify(err instanceof Error ? err.message : "Error", "err");
                          }
                        }}
                        className="h-9 px-4 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                      >
                        {t("نسخة ما قبل التحديث", "Pre-Update Snapshot")}
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100/70 text-slate-600">
                          <tr>
                            <th className="p-2.5 text-start">{t("النوع", "Type")}</th>
                            <th className="p-2.5 text-start">{t("التحقق", "Status")}</th>
                            <th className="p-2.5 text-start">{t("نشطة؟", "Active")}</th>
                            <th className="p-2.5 text-start">{t("الحجم", "Bytes")}</th>
                            <th className="p-2.5 text-start">{t("التاريخ", "Created")}</th>
                            <th className="p-2.5 text-start">{t("اختبار", "Verify")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60">
                          {(d.records ?? []).map((r) => (
                            <tr key={r.id}>
                              <td className="p-2.5 font-semibold">{r.backupType}</td>
                              <td className="p-2.5">{r.verificationStatus}</td>
                              <td className="p-2.5">{r.isActiveRecovery ? "✓ Active" : "—"}</td>
                              <td className="p-2.5 font-mono">{r.sizeBytes}</td>
                              <td className="p-2.5 font-mono">{r.createdAt.slice(0, 19)}</td>
                              <td className="p-2.5">
                                {r.verificationStatus === "VERIFIED" && (
                                  <button
                                    type="button"
                                    className="text-sky-700 hover:underline cursor-pointer"
                                    onClick={async () => {
                                      try {
                                        await apiJson("/api/backups/restore", { method: "POST", body: JSON.stringify({ backupId: r.id, dryRun: true }) });
                                        notify(t("نجح فحص فك التشفير والتوافق (Dry-Run)", "Dry-run restore integrity verified"));
                                      } catch (err) {
                                        notify(err instanceof Error ? err.message : "Error", "err");
                                      }
                                    }}
                                  >
                                    {t("فحص الاستعادة", "Dry-Run")}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* 16. Data Migration */}
              {active === "migration" && (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-3 bg-sky-50 border border-sky-200 text-sky-900">
                    <span>{t("حق تصدير بياناتك مستقل دائماً عن صلاحية نقل الترخيص أو انتهاء الاشتراك.", "Portable data export is ALWAYS authorized regardless of license transfer or expiry.")}</span>
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href="/api/migration/export"
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sky-600 text-white font-semibold hover:bg-sky-700"
                      >
                        <Download className="size-3.5" /> {t("تصدير البيانات JSON", "Export JSON")}
                      </a>
                      <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-sky-400 bg-white text-sky-800 font-semibold cursor-pointer hover:bg-sky-100">
                        <span>{t("فحص استيراد JSON", "Validate Import")}</span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const text = await f.text();
                              const res = await apiJson("/api/migration/import", {
                                method: "POST",
                                body: JSON.stringify({ portable: JSON.parse(text), dryRun: true }),
                              });
                              const counts = (res.result as { schemaVersion?: string } | undefined)?.schemaVersion ?? "2.0.0";
                              notify(t(`تم التحقق من توافق ملف الاستيراد بنجاح (v${counts})`, `Import archive validated (v${counts})`));
                            } catch (err) {
                              notify(err instanceof Error ? err.message : "Error", "err");
                            } finally {
                              e.target.value = "";
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <form
                    className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiJson("/api/migration/request", { method: "POST", body: JSON.stringify(migrationForm) });
                        setMigrationForm({ direction: "SELF_HOSTED_TO_CLOUD", destinationDesc: "", notes: "" });
                        notify(t("تم إرسال طلب النقل", "Migration request created"));
                        void loadSection("migration");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Error", "err");
                      }
                    }}
                  >
                    <select className={inputCls} value={migrationForm.direction} onChange={(e) => setMigrationForm({ ...migrationForm, direction: e.target.value })}>
                      <option value="CLOUD_TO_SELF_HOSTED">Cloud → Self-Hosted</option>
                      <option value="SELF_HOSTED_TO_CLOUD">Self-Hosted → Cloud</option>
                      <option value="SELF_HOSTED_TO_SELF_HOSTED">Self-Hosted → Self-Hosted</option>
                      <option value="CLOUD_TO_CLOUD">Cloud → Cloud</option>
                    </select>
                    <input className={inputCls} placeholder={t("وصف الخادم/البيئة المستهدفة", "Destination description")} value={migrationForm.destinationDesc} onChange={(e) => setMigrationForm({ ...migrationForm, destinationDesc: e.target.value })} required />
                    <button type="submit" className="h-9 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">{t("طلب نقل ترخيص", "Request Transfer")}</button>
                  </form>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100/70 text-slate-600">
                        <tr>
                          <th className="p-2.5 text-start">{t("رقم المتابعة", "Tracking")}</th>
                          <th className="p-2.5 text-start">{t("الاتجاه", "Direction")}</th>
                          <th className="p-2.5 text-start">{t("تصدير البيانات", "Export")}</th>
                          <th className="p-2.5 text-start">{t("نقل الترخيص", "License Transfer")}</th>
                          <th className="p-2.5 text-start">{t("الحالة", "Status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {(Array.isArray(payload) ? payload : []).map((m: { id: string; trackingNo: string; direction: string; dataExportAuthorized: boolean; licenseTransferAuthorized: boolean; status: string }) => (
                          <tr key={m.id}>
                            <td className="p-2.5 font-mono">{m.trackingNo}</td>
                            <td className="p-2.5">{m.direction}</td>
                            <td className="p-2.5 text-emerald-700 font-semibold">{m.dataExportAuthorized ? "✓" : "✗"}</td>
                            <td className="p-2.5">{m.licenseTransferAuthorized ? "✓" : t("بانتظار الموافقة", "Pending")}</td>
                            <td className="p-2.5">{m.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 17. Support */}
              {active === "support" && (
                <div className="space-y-4 text-xs">
                  <form
                    className="space-y-2.5"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiJson("/api/support/tickets", { method: "POST", body: JSON.stringify(ticketForm) });
                        setTicketForm({ category: "GENERAL", subject: "", description: "", priority: "NORMAL" });
                        notify(t("تم فتح تذكرة الدعم", "Support ticket opened"));
                        void loadSection("support");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Error", "err");
                      }
                    }}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <input className={inputCls} placeholder={t("عنوان التذكرة", "Subject")} value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} required />
                      <select className={inputCls} value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}>
                        <option value="GENERAL">GENERAL</option>
                        <option value="LICENSING">LICENSING</option>
                        <option value="BACKUP">BACKUP</option>
                        <option value="UPDATE">UPDATE</option>
                      </select>
                      <select className={inputCls} value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}>
                        <option value="NORMAL">NORMAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="URGENT">URGENT</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>
                    <textarea className={cn(inputCls, "h-20 py-2")} placeholder={t("وصف تفصيلي للمشكلة...", "Describe the issue...")} value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} required />
                    <button type="submit" className="h-9 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer">{t("إرسال تذكرة دعم", "Open Ticket")}</button>
                  </form>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100/70 text-slate-600">
                        <tr>
                          <th className="p-2.5 text-start">{t("الرقم", "No")}</th>
                          <th className="p-2.5 text-start">{t("الفئة", "Category")}</th>
                          <th className="p-2.5 text-start">{t("العنوان", "Subject")}</th>
                          <th className="p-2.5 text-start">{t("الأولوية", "Priority")}</th>
                          <th className="p-2.5 text-start">{t("الحالة", "Status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {(Array.isArray(payload) ? payload : []).map((tk: { id: string; ticketNo: string; category: string; subject: string; priority: string; status: string }) => (
                          <tr key={tk.id}>
                            <td className="p-2.5 font-mono">{tk.ticketNo}</td>
                            <td className="p-2.5">{tk.category}</td>
                            <td className="p-2.5">{tk.subject}</td>
                            <td className="p-2.5">{tk.priority}</td>
                            <td className="p-2.5">{tk.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
