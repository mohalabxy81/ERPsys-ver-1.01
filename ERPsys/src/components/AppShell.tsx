"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { GlobalSearchBar } from "@/components/GlobalSearchBar";
import { cn } from "@/lib/cn";
import {
  Building2,
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  ShoppingCart,
  HardHat,
  Layers,
  GitBranch,
  Tags,
  Ruler,
  Database,
  Calculator,
  CalendarClock,
  BookOpen,
  Landmark,
  Menu,
  X,
  UserCircle2,
  LogOut,
  Settings,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "نظرة عامة",
    items: [
      { href: "/", label: "لوحة التحكم الذكية", icon: LayoutDashboard },
      { href: "/lifecycle", label: "دورة المشروع (8 مراحل)", icon: GitBranch },
    ],
  },
  {
    title: "الهندسة والتخطيط",
    items: [
      { href: "/projects", label: "المشاريع و WBS", icon: Building2 },
      { href: "/schedule", label: "الجدول الزمني CPM و EVM", icon: CalendarClock },
      { href: "/boq", label: "المقايسات (BOQ)", icon: Layers },
      { href: "/estimation", label: "حاسبة الكميات والفراغات", icon: Ruler },
      { href: "/pricing", label: "التسعير والحديد (BBS)", icon: Calculator },
    ],
  },
  {
    title: "التجارية والمشتريات",
    items: [
      { href: "/catalog", label: "دليل المواد والأسعار", icon: Tags },
      { href: "/suppliers", label: "الموردون والمقاولون", icon: Users },
      { href: "/procurement", label: "المشتريات والمخزون", icon: ShoppingCart },
      { href: "/subcontracts", label: "عقود الباطن والمستخلصات", icon: FileSpreadsheet },
      { href: "/finance", label: "المالية والتدفق النقدي", icon: Landmark },
    ],
  },
  {
    title: "الميدان والمعرفة",
    items: [
      { href: "/field", label: "الميدان والجودة (NCR/RFI)", icon: HardHat },
      { href: "/guide", label: "دليل المهندس المدني", icon: BookOpen },
      { href: "/settings", label: "إعدادات الشركة والترخيص", icon: Settings },
    ],
  },
];

const ROLE_LABELS_AR: Record<string, string> = {
  SystemAdmin: "مدير النظام",
  ProjectManager: "مدير مشروع",
  SiteEngineer: "مهندس موقع",
  Procurement: "مشتريات",
  Accountant: "محاسب",
};

function SidebarStatusAndUser() {
  const pathname = usePathname();
  const [dbState, setDbState] = useState<"checking" | "ok" | "error">("checking");
  const [userInfo, setUserInfo] = useState<{
    fullName?: string | null;
    roleName?: string;
    tenantName?: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((r) => {
        if (!cancelled) setDbState(r.ok ? "ok" : "error");
      })
      .catch(() => {
        if (!cancelled) setDbState("error");
      });

    if (pathname !== "/login") {
      fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d) setUserInfo(d);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <div className="space-y-2.5">
      {userInfo?.fullName && (
        <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/10">
          <span className="size-8 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
            <UserCircle2 className="size-5" strokeWidth={1.7} />
          </span>
          <div className="min-w-0">
            <div className="text-slate-100 font-semibold truncate text-xs leading-snug">
              {userInfo.fullName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {ROLE_LABELS_AR[userInfo.roleName ?? ""] ?? userInfo.roleName}
              {userInfo.tenantName ? ` • ${userInfo.tenantName}` : ""}
            </div>
          </div>
        </div>
      )}
      <div
        className={cn(
          "flex items-center gap-2 text-xs",
          dbState === "ok"
            ? "text-emerald-400"
            : dbState === "error"
              ? "text-rose-400"
              : "text-slate-400"
        )}
      >
        <span
          className={cn(
            "size-2 rounded-full shrink-0",
            dbState === "ok"
              ? "bg-emerald-400"
              : dbState === "error"
                ? "bg-rose-400"
                : "bg-slate-500 animate-pulse"
          )}
        />
        <Database className="size-3.5 shrink-0" strokeWidth={1.75} />
        <span>
          {dbState === "ok"
            ? "PostgreSQL متصل"
            : dbState === "error"
              ? "PostgreSQL غير متصل"
              : "جاري فحص الاتصال..."}
        </span>
      </div>
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav aria-label="التنقل الرئيسي" className="flex-1 p-3 space-y-5 overflow-y-auto">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-3 text-[10px] font-semibold tracking-wider text-slate-500 mb-1.5">
            {group.title}
          </div>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] text-xs font-medium transition-colors duration-[var(--duration-fast)]",
                  active
                    ? "bg-amber-500 text-slate-950 font-semibold shadow-xs"
                    : "text-slate-300 hover:bg-[var(--surface-sidebar-hover)] hover:text-white"
                )}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMobileOpen(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar (Obsidian Slate RTL) */}
      <aside className="w-full md:w-64 bg-[var(--surface-sidebar)] text-slate-100 shrink-0 flex flex-col border-l border-white/10 sticky top-0 z-30 md:h-screen print:hidden">
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3 min-w-0">
            <div className="size-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-base shadow-sm shrink-0">
              E
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight text-white truncate">
                ERPsys للمقاولات
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                نظام إدارة الإنشاءات الذكي
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden size-9 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="تبديل القائمة"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        <div className={cn(mobileOpen ? "flex" : "hidden", "md:flex flex-col flex-1 min-h-0")}>
          <Suspense fallback={<div className="flex-1 p-3" />}>
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </Suspense>

          <div className="p-4 border-t border-white/10 text-xs text-slate-400 space-y-2 mt-auto bg-black/20">
            <Suspense fallback={<div className="h-5" />}>
              <SidebarStatusAndUser />
            </Suspense>
            <div className="flex items-center justify-between pt-1.5 gap-2">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="text-amber-400 hover:text-amber-300 hover:underline text-[11px]"
              >
                تبديل المستخدم
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 hover:underline cursor-pointer text-[11px]"
              >
                <LogOut className="size-3" />
                <span>خروج</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area with Sticky Glass Topbar */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 backdrop-blur-md bg-[var(--surface-glass)] border-b border-[var(--border)] print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <Suspense fallback={null}>
                <GlobalSearchBar />
              </Suspense>
            </div>
            <div className="hidden lg:flex items-center gap-2 shrink-0">
              <Link
                href="/schedule"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--radius-control)] border border-[var(--border)] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                <CalendarClock className="size-3.5 text-amber-600" strokeWidth={1.8} />
                <span>الجدول الزمني</span>
              </Link>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--radius-control)] bg-amber-500 hover:bg-amber-600 text-xs font-semibold text-slate-950 transition-colors"
              >
                <Building2 className="size-3.5" strokeWidth={1.8} />
                <span>المشاريع</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
