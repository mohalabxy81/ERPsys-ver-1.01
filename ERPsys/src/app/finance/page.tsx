import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import { Download, Landmark, TrendingDown, TrendingUp, Wallet, History } from "lucide-react";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { formatCurrency, formatDate } from "@/lib/format";
import { toDecimal, roundMoney } from "@/lib/math/calculations";

async function FinanceContent() {
  await connection();
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "finance:read"))) {
    return (
      <AccessDeniedView
        pageTitle="المالية والتدفق النقدي"
        requiredPermission="finance:read"
      />
    );
  }

  const {
    ledger,
    ledgerTotalCount,
    cashflows,
    auditLogs,
    costAgg,
    cashflowGroups,
  } = await withTenant(tenantId, async (tx) => {
    const [ledger, ledgerTotalCount, cashflows, auditLogs, costAgg, cashflowGroups] =
      await Promise.all([
        tx.costLedger.findMany({
          orderBy: [{ entryDate: "desc" }, { id: "desc" }],
          include: { project: { select: { code: true, name: true } } },
          take: 100,
        }),
        tx.costLedger.count(),
        tx.cashflow.findMany({
          orderBy: [{ flowDate: "desc" }, { id: "desc" }],
          include: { project: { select: { code: true, name: true } } },
          take: 100,
        }),
        tx.auditLog.findMany({
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 30,
          include: { user: { select: { fullName: true, email: true } } },
        }),
        tx.costLedger.aggregate({
          _sum: { amount: true },
        }),
        tx.cashflow.groupBy({
          by: ["direction"],
          _sum: { plannedAmount: true, actualAmount: true },
        }),
      ]);
    return { ledger, ledgerTotalCount, cashflows, auditLogs, costAgg, cashflowGroups };
  });

  const outGroup = cashflowGroups.find((g) => g.direction === "OUT");
  const inGroup = cashflowGroups.find((g) => g.direction === "IN");

  const totalCost = roundMoney(toDecimal(costAgg._sum.amount?.toString() ?? "0"));
  const plannedOut = roundMoney(toDecimal(outGroup?._sum.plannedAmount?.toString() ?? "0"));
  const actualOut = roundMoney(toDecimal(outGroup?._sum.actualAmount?.toString() ?? "0"));
  const actualIn = roundMoney(toDecimal(inGroup?._sum.actualAmount?.toString() ?? "0"));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            المالية ودفتر التكاليف والتدفق النقدي
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            الفصل الصريح بين المستحق/المعتمد (CostLedger & Planned Cashflow) والمدفوع/المحصل فعلياً (Actual Cashflow)
          </p>
        </div>
        <a
          href="/api/finance/cost-ledger?format=csv"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <Download className="w-4 h-4" />
          <span>تصدير دفتر التكاليف (CSV آمن)</span>
        </a>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>إجمالي دفتر التكاليف (مستحق)</span>
            <Landmark className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900">
            {formatCurrency(totalCost)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {ledgerTotalCount} قيد تكلفة مسجل
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>التدفق الخارج المخطط (معتمد غير مدفوع)</span>
            <Wallet className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900">
            {formatCurrency(plannedOut)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>المدفوع فعلياً (Actual OUT)</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-rose-700">
            {formatCurrency(actualOut)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>المحصل فعلياً (Actual IN)</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-700">
            {formatCurrency(actualIn)}
          </div>
        </div>
      </div>

      {/* Cost Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-sm">
            دفتر التكاليف (Cost Ledger) — عرض {ledger.length} من {ledgerTotalCount} قيد
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-medium">التاريخ</th>
                <th className="py-2.5 px-4 font-medium">المشروع</th>
                <th className="py-2.5 px-4 font-medium">كود التكلفة</th>
                <th className="py-2.5 px-4 font-medium">المصدر</th>
                <th className="py-2.5 px-4 font-medium">النوع</th>
                <th className="py-2.5 px-4 font-medium">المبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledger.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    لا توجد قيود تكلفة مسجلة بعد. تُرحّل القيود تلقائياً عند اعتماد المستخلصات (IPC).
                  </td>
                </tr>
              ) : (
                ledger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-500">{formatDate(entry.entryDate)}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {entry.project.code} — {entry.project.name}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{entry.costCode}</td>
                    <td className="py-2.5 px-4">{entry.sourceType}</td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {entry.entryType}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {formatCurrency(Number(entry.amount))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cashflow Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-sm">
            التدفقات النقدية (Cashflow) — آخر {cashflows.length} حركة
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-medium">التاريخ</th>
                <th className="py-2.5 px-4 font-medium">المشروع</th>
                <th className="py-2.5 px-4 font-medium">الفئة</th>
                <th className="py-2.5 px-4 font-medium">الاتجاه</th>
                <th className="py-2.5 px-4 font-medium">المخطط</th>
                <th className="py-2.5 px-4 font-medium">الفعلي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cashflows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    لا توجد تدفقات نقدية مسجلة بعد.
                  </td>
                </tr>
              ) : (
                cashflows.map((cf) => (
                  <tr key={cf.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-500">{formatDate(cf.flowDate)}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {cf.project.code} — {cf.project.name}
                    </td>
                    <td className="py-2.5 px-4">{cf.category}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          cf.direction === "IN"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {cf.direction === "IN" ? "وارد (IN)" : "صادر (OUT)"}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {formatCurrency(Number(cf.plannedAmount))}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {formatCurrency(Number(cf.actualAmount))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log Trail */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          <h2 className="font-bold text-slate-900 text-sm">
            سجل التدقيق والعمليات الأخيرة (Audit Log) — آخر {auditLogs.length} عملية
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-medium">الوقت</th>
                <th className="py-2.5 px-4 font-medium">المستخدم</th>
                <th className="py-2.5 px-4 font-medium">العملية</th>
                <th className="py-2.5 px-4 font-medium">الكيان</th>
                <th className="py-2.5 px-4 font-medium">معرف السجل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 text-slate-500">{formatDate(log.createdAt)}</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {log.user?.fullName || log.user?.email || "نظام"}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-medium">{log.entity}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400">
                    {log.entityId.slice(0, 12)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={4} tableCols={5} tableRows={7} />}
    >
      <FinanceContent />
    </Suspense>
  );
}
