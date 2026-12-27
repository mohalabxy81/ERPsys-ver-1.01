import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import {
  formatCurrency,
  formatDate,
  PROJECT_STATUS_MAP,
  PO_STATUS_MAP,
} from "@/lib/format";
import {
  Building2,
  Users,
  ShoppingCart,
  AlertTriangle,
  ArrowUpLeft,
  FileSpreadsheet,
  Wallet,
  ShieldAlert,
  Clock,
  CalendarClock,
} from "lucide-react";
import { toDecimal, roundMoney } from "@/lib/math/calculations";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  KpiStat,
  ProgressBar,
  EmptyState,
} from "@/components/ui/primitives";
import { SmartInsightsPanel } from "@/components/SmartInsightsPanel";
import { DashboardSkeleton } from "@/components/ui/skeletons";

async function DashboardContent() {
  await connection();
  const { tenantId } = await requirePageSession();

  const {
    projects,
    projectCount,
    activeProjectsCount,
    projectBudgetAgg,
    suppliersAgg,
    lowStockMaterials,
    lowStockCount,
    purchaseOrders,
    totalPoCount,
    openPoCount,
    ipcs,
    actualCostAgg,
    openNcrCount,
    openRfiCount,
    pendingIpcCount,
    pendingVoCount,
    scheduleActivityCount,
    leadTimeConfiguredCount,
  } = await withTenant(tenantId, async (tx) => {
    const [
      projects,
      projectCount,
      activeProjectsCount,
      projectBudgetAgg,
      suppliersAgg,
      lowStockMaterials,
      lowStockCountRows,
      purchaseOrders,
      totalPoCount,
      openPoCount,
      ipcs,
      actualCostAgg,
      openNcrCount,
      openRfiCount,
      pendingIpcCount,
      pendingVoCount,
      scheduleActivityCount,
      leadTimeConfiguredCount,
    ] = await Promise.all([
      tx.project.findMany({
        where: { deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 10,
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          location: true,
          contractValue: true,
          progress: true,
          client: { select: { name: true } },
          _count: {
            select: {
              boqItems: true,
              contracts: true,
              wbsNodes: true,
              scheduleActivities: true,
            },
          },
        },
      }),
      tx.project.count({ where: { deletedAt: null } }),
      tx.project.count({ where: { deletedAt: null, status: "ACTIVE" } }),
      tx.project.aggregate({
        where: { deletedAt: null },
        _sum: { contractValue: true },
      }),
      tx.party.aggregate({
        where: {
          deletedAt: null,
          type: { in: ["MATERIAL_SUPPLIER", "SUBCONTRACTOR", "EQUIPMENT_RENTAL"] },
        },
        _sum: { balance: true },
        _count: { _all: true },
      }),
      tx.$queryRaw<
        Array<{ id: string; name: string; category: string; unit: string; stockQty: string; minStock: string }>
      >`
        SELECT "id", "name", "category", "unit", "stockQty"::text, "minStock"::text
        FROM "Material"
        WHERE "tenantId"::text = current_setting('app.current_tenant_id', true)
          AND "stockQty" <= "minStock"
        ORDER BY ("minStock" - "stockQty") DESC, "id" ASC
        LIMIT 8
      `,
      tx.$queryRaw<Array<{ cnt: bigint }>>`
        SELECT COUNT(*)::bigint AS cnt
        FROM "Material"
        WHERE "tenantId"::text = current_setting('app.current_tenant_id', true)
          AND "stockQty" <= "minStock"
      `,
      tx.purchaseOrder.findMany({
        take: 5,
        orderBy: [{ orderDate: "desc" }, { id: "desc" }],
        select: {
          id: true,
          poNumber: true,
          orderDate: true,
          totalAmount: true,
          approvalStatus: true,
          project: { select: { name: true } },
          party: { select: { name: true } },
        },
      }),
      tx.purchaseOrder.count(),
      tx.purchaseOrder.count({
        where: { approvalStatus: { in: ["DRAFT", "SENT", "PARTIAL"] } },
      }),
      tx.ipc.findMany({
        take: 4,
        orderBy: [{ periodTo: "desc" }, { id: "desc" }],
        select: {
          id: true,
          ipcNo: true,
          netAmount: true,
          periodTo: true,
          contract: {
            select: {
              party: { select: { name: true } },
              project: { select: { name: true } },
            },
          },
        },
      }),
      tx.costLedger.aggregate({
        where: { entryType: "ACTUAL" },
        _sum: { amount: true },
      }),
      tx.ncr.count({ where: { status: { not: "CLOSED" } } }),
      tx.rfi.count({ where: { status: { in: ["OPEN", "SUBMITTED"] } } }),
      tx.ipc.count({ where: { approvalStatus: { in: ["SUBMITTED", "REVIEWED"] } } }),
      tx.variationOrder.count({
        where: { approvalStatus: { in: ["DRAFT", "SUBMITTED", "REVIEWED"] } },
      }),
      tx.scheduleActivity.count(),
      tx.scheduleActivity.count({
        where: { leadTimeAlertDays: { gt: 0 }, progressPct: { lt: 100 } },
      }),
    ]);
    return {
      projects,
      projectCount,
      activeProjectsCount,
      projectBudgetAgg,
      suppliersAgg,
      lowStockMaterials,
      lowStockCount: Number(lowStockCountRows[0]?.cnt ?? 0),
      purchaseOrders,
      totalPoCount,
      openPoCount,
      ipcs,
      actualCostAgg,
      openNcrCount,
      openRfiCount,
      pendingIpcCount,
      pendingVoCount,
      scheduleActivityCount,
      leadTimeConfiguredCount,
    };
  });

  const totalBudget = roundMoney(toDecimal(projectBudgetAgg._sum.contractValue?.toString() ?? "0"));
  const suppliersCount = suppliersAgg._count._all;
  const totalSupplierBalance = roundMoney(toDecimal(suppliersAgg._sum.balance?.toString() ?? "0"));
  const totalActualCost = roundMoney(toDecimal(actualCostAgg._sum.amount?.toString() ?? "0"));
  const spendRatioPct =
    totalBudget > 0 ? Math.min(999, Math.round((totalActualCost / totalBudget) * 1000) / 10) : 0;

  return (
    <div className="space-y-6">
      {/* Smart Health Score & Action Center */}
      <SmartInsightsPanel />

      {/* Primary Executive KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStat
          label="إجمالي ميزانيات المشاريع"
          value={formatCurrency(totalBudget)}
          caption={`${activeProjectsCount} مشاريع قيد التنفيذ حالياً`}
          captionTone="positive"
          icon={<Building2 className="size-4" strokeWidth={1.75} />}
          href="/projects"
        />
        <KpiStat
          label="مستحقات الموردين والمقاولين"
          value={formatCurrency(totalSupplierBalance)}
          caption={`عبر ${suppliersCount} مورد ومقاول معتمد`}
          icon={<Users className="size-4" strokeWidth={1.75} />}
          href="/suppliers"
        />
        <KpiStat
          label="أوامر الشراء المفتوحة"
          value={openPoCount}
          caption={`من أصل ${totalPoCount} أمر شراء مسجل`}
          icon={<ShoppingCart className="size-4" strokeWidth={1.75} />}
          href="/procurement"
        />
        <KpiStat
          label="تنبيهات نقص المخزون"
          value={lowStockCount}
          caption={
            lowStockCount > 0
              ? "مواد وصلت للحد الأدنى للطلب"
              : "جميع المواد ضمن الحد الآمن"
          }
          captionTone={lowStockCount > 0 ? "danger" : "positive"}
          icon={<AlertTriangle className="size-4" strokeWidth={1.75} />}
          href="/procurement"
        />
      </div>

      {/* Engineering & Governance KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStat
          label="التكلفة الفعلية المسجلة (ACTUAL)"
          value={formatCurrency(totalActualCost)}
          caption={`${spendRatioPct}% من إجمالي الميزانيات التعاقدية`}
          captionTone={spendRatioPct >= 100 ? "danger" : spendRatioPct >= 80 ? "warning" : "neutral"}
          icon={<Wallet className="size-4" strokeWidth={1.75} />}
          href="/finance"
        />
        <KpiStat
          label="الجودة والاستفسارات الميدانية"
          value={`${openNcrCount} NCR • ${openRfiCount} RFI`}
          caption={
            openNcrCount > 0
              ? "تقارير عدم مطابقة مفتوحة تتطلب الإغلاق"
              : "لا توجد تقارير عدم مطابقة مفتوحة"
          }
          captionTone={openNcrCount > 0 ? "warning" : "positive"}
          icon={<ShieldAlert className="size-4" strokeWidth={1.75} />}
          href="/field"
        />
        <KpiStat
          label="اعتمادات مالية معلقة"
          value={`${pendingIpcCount} مستخلص • ${pendingVoCount} تغيير`}
          caption="بانتظار المراجعة أو الاعتماد المالي"
          icon={<Clock className="size-4" strokeWidth={1.75} />}
          href="/subcontracts"
        />
        <KpiStat
          label="الجدولة الزمنية والتوريد المبكر"
          value={`${scheduleActivityCount} نشاطاً`}
          caption={
            leadTimeConfiguredCount > 0
              ? `${leadTimeConfiguredCount} بنود طويلة التوريد قيد المتابعة`
              : "لا توجد بنود توريد طويل نشطة"
          }
          captionTone={leadTimeConfiguredCount > 0 ? "warning" : "neutral"}
          icon={<CalendarClock className="size-4" strokeWidth={1.75} />}
          href="/schedule"
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>المشاريع الإنشائية الجارية</CardTitle>
              <CardDescription>
                عرض {projects.length} من أصل {projectCount} مشروع — معزول لكل شركة (RLS)
              </CardDescription>
            </div>
            <Link
              href="/projects"
              className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1"
            >
              <span>عرض الكل</span>
              <ArrowUpLeft className="size-3.5" />
            </Link>
          </CardHeader>

          <div className="divide-y divide-[var(--border-subtle)]">
            {projects.length === 0 ? (
              <EmptyState
                icon={<Building2 className="size-5" />}
                title="لا توجد مشاريع مسجلة حالياً"
                description="ابدأ بإنشاء أول مشروع لتفعيل شجرة WBS، الجدول الزمني، والمقايسات."
                action={
                  <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-control)] bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold"
                  >
                    <span>إنشاء مشروع جديد</span>
                  </Link>
                }
              />
            ) : (
              projects.map((project) => {
                const st = PROJECT_STATUS_MAP[project.status] ?? PROJECT_STATUS_MAP.PLANNING;
                const progressClamped = Math.min(100, Math.max(0, project.progress));
                return (
                  <div
                    key={project.id}
                    className="p-5 hover:bg-slate-50/70 transition-colors duration-[var(--duration-fast)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono text-slate-500">
                            {project.code}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${st.color}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <Link
                          href={`/projects/${project.id}`}
                          className="font-bold text-slate-900 hover:text-amber-700 transition-colors mt-1 inline-block leading-snug"
                        >
                          {project.name}
                        </Link>
                        <p className="text-xs text-slate-500 mt-0.5">
                          العميل: {project.client.name} • {project.location || "—"}
                        </p>
                        <div className="flex flex-wrap gap-2 mt-2 text-[11px] font-medium">
                          <Link
                            href={`/projects/${project.id}`}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-800 transition-colors"
                          >
                            WBS ({project._count.wbsNodes})
                          </Link>
                          <Link
                            href={`/schedule?projectId=${project.id}`}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-800 transition-colors"
                          >
                            CPM ({project._count.scheduleActivities})
                          </Link>
                          <Link
                            href="/boq"
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-800 transition-colors"
                          >
                            BOQ ({project._count.boqItems})
                          </Link>
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(Number(project.contractValue))}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {project._count.contracts} عقود
                        </div>
                      </div>
                    </div>
                    <div className="mt-3.5 space-y-1">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>نسبة الإنجاز</span>
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {progressClamped}%
                        </span>
                      </div>
                      <ProgressBar
                        value={progressClamped}
                        label={`نسبة إنجاز ${project.name}`}
                        tone={progressClamped >= 100 ? "success" : "accent"}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Right Column */}
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="text-sm">مواد تحت الحد الأدنى</CardTitle>
              <Link
                href="/procurement"
                className="text-xs font-semibold text-amber-700 hover:underline"
              >
                المستودع
              </Link>
            </CardHeader>
            <div className="p-4 space-y-2.5">
              {lowStockMaterials.length === 0 ? (
                <EmptyState
                  title="المخزون آمن"
                  description="لا توجد مواد تحت الحد الأدنى للطلب حالياً."
                  className="py-6"
                />
              ) : (
                lowStockMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {mat.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{mat.category}</div>
                    </div>
                    <div className="text-left shrink-0 tabular-nums">
                      <div className="text-xs font-bold text-rose-700">
                        {Number(mat.stockQty)} {mat.unit}
                      </div>
                      <div className="text-[11px] text-rose-600">
                        الحد: {Number(mat.minStock)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="size-4 text-amber-600" strokeWidth={1.75} />
                <CardTitle className="text-sm">أحدث المستخلصات</CardTitle>
              </div>
              <Link
                href="/subcontracts"
                className="text-xs font-semibold text-amber-700 hover:underline"
              >
                التفاصيل
              </Link>
            </CardHeader>
            <div className="divide-y divide-[var(--border-subtle)]">
              {ipcs.length === 0 ? (
                <EmptyState
                  title="لا توجد مستخلصات مسجلة"
                  description="ستظهر المستخلصات المعتمدة والمقدمة هنا تلقائياً."
                  className="py-6"
                />
              ) : (
                ipcs.map((cert) => (
                  <div key={cert.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-500">
                        {cert.ipcNo}
                      </span>
                      <span className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatCurrency(Number(cert.netAmount))}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 font-medium mt-1 truncate">
                      {cert.contract.party.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {cert.contract.project.name} • {formatDate(cert.periodTo)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Recent Purchase Orders */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>أحدث أوامر الشراء</CardTitle>
          <Link
            href="/procurement"
            className="text-xs font-semibold text-amber-700 hover:text-amber-800"
          >
            إدارة المشتريات ←
          </Link>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-[var(--surface-muted)] text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-semibold">رقم الأمر</th>
                <th className="py-3 px-4 font-semibold">المشروع</th>
                <th className="py-3 px-4 font-semibold">المورد</th>
                <th className="py-3 px-4 font-semibold">التاريخ</th>
                <th className="py-3 px-4 font-semibold">الإجمالي</th>
                <th className="py-3 px-4 font-semibold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {purchaseOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    لا توجد أوامر شراء مسجلة حالياً.
                  </td>
                </tr>
              ) : (
                purchaseOrders.map((po) => {
                  const st = PO_STATUS_MAP[po.approvalStatus] ?? PO_STATUS_MAP.DRAFT;
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {po.poNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {po.project.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{po.party.name}</td>
                      <td className="py-3 px-4 text-slate-500 text-xs">
                        {formatDate(po.orderDate)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(Number(po.totalAmount))}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${st.color}`}
                        >
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 leading-snug tracking-[-0.01em]">
            لوحة التحكم التنفيذية الذكية
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            تحليل حي لصحة المشاريع، مخاطر التوريد المبكر، الانضباط المالي، وأولويات العمل اليوم
          </p>
        </div>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
