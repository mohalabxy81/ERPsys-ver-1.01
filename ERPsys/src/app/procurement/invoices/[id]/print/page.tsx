import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { PrintToolbar } from "@/components/PrintToolbar";

async function PrintableApInvoiceContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "procurement:read"))) {
    return (
      <AccessDeniedView
        pageTitle="طباعة فاتورة المورد"
        requiredPermission="procurement:read"
      />
    );
  }

  const data = await withTenant(tenantId, async (tx) => {
    const [invoice, tenant] = await Promise.all([
      tx.apInvoice.findFirst({
        where: { id },
        include: {
          po: {
            include: {
              project: { select: { code: true, name: true, location: true } },
            },
          },
          party: {
            select: { name: true, taxNumber: true, phone: true, address: true },
          },
          lines: {
            include: {
              poLine: { select: { description: true, unit: true, costCode: true } },
            },
          },
        },
      }),
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, vatRate: true },
      }),
    ]);
    if (!invoice) return null;
    return { invoice, tenant };
  });

  if (!data) notFound();

  const { invoice, tenant } = data;
  const vatPct = Math.round(Number(tenant?.vatRate ?? 0.15) * 100);

  return (
    <div className="max-w-4xl mx-auto">
      <PrintToolbar
        backHref="/procurement"
        backLabel="العودة للمشتريات وفواتير الموردين"
      />

      <article className="bg-white rounded-2xl border border-slate-200 shadow-[var(--shadow-card)] print:shadow-none print:border-0 p-8 sm:p-10 space-y-8 text-slate-900">
        <header className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2 border-slate-900">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-amber-700">
              {tenant?.name ?? "ERPsys للمقاولات والإنشاءات"}
            </div>
            <h1 className="text-2xl font-bold leading-snug">
              سند مطابقة وفاتورة مورد
            </h1>
            <p className="text-xs text-slate-500">
              AP Invoice &amp; 3-Way Match Verification Sheet
            </p>
          </div>
          <div className="text-left space-y-1.5 text-xs">
            <div className="font-mono text-base font-bold">{invoice.vendorInvoiceNo}</div>
            <div>
              <span
                className={`px-2.5 py-0.5 rounded-full border font-semibold ${
                  invoice.matchStatus === "MATCHED"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                }`}
              >
                {invoice.matchStatus === "MATCHED" ? "مطابقة ثلاثية معتمدة" : "تحتاج مراجعة"}
              </span>
            </div>
            <div className="text-slate-600">تاريخ الفاتورة: {formatDate(invoice.invoiceDate)}</div>
            <div className="text-slate-500 font-mono">أمر الشراء: {invoice.po.poNumber}</div>
          </div>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
            <div className="font-bold text-slate-900 text-sm mb-1">بيانات المورّد</div>
            <div><span className="text-slate-500">الاسم:</span> <strong>{invoice.party.name}</strong></div>
            <div><span className="text-slate-500">الرقم الضريبي:</span> <span className="font-mono">{invoice.party.taxNumber || "—"}</span></div>
            <div><span className="text-slate-500">الهاتف:</span> <span className="font-mono">{invoice.party.phone || "—"}</span></div>
            <div><span className="text-slate-500">العنوان:</span> {invoice.party.address || "—"}</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
            <div className="font-bold text-slate-900 text-sm mb-1">بيانات المشروع</div>
            <div><span className="text-slate-500">الجهة المالكة:</span> <strong>{tenant?.name ?? "—"}</strong></div>
            <div><span className="text-slate-500">المشروع:</span> {invoice.po.project.code} — {invoice.po.project.name}</div>
            <div><span className="text-slate-500">الموقع:</span> {invoice.po.project.location || "—"}</div>
            <div><span className="text-slate-500">مرجع PO:</span> <span className="font-mono">{invoice.po.poNumber}</span></div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">بنود الفاتورة</h2>
          <table className="w-full text-xs text-right border border-slate-200 rounded-xl overflow-hidden">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="py-2.5 px-3">كود التكلفة</th>
                <th className="py-2.5 px-3">البيان</th>
                <th className="py-2.5 px-3">الوحدة</th>
                <th className="py-2.5 px-3">الكمية</th>
                <th className="py-2.5 px-3">سعر الوحدة</th>
                <th className="py-2.5 px-3">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {invoice.lines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    لا توجد أسطر تفصيلية مرتبطة بهذه الفاتورة.
                  </td>
                </tr>
              ) : (
                invoice.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-2.5 px-3 font-mono">{line.poLine.costCode}</td>
                    <td className="py-2.5 px-3 font-medium">{line.poLine.description}</td>
                    <td className="py-2.5 px-3">{line.poLine.unit}</td>
                    <td className="py-2.5 px-3">{formatNumber(Number(line.qty))}</td>
                    <td className="py-2.5 px-3">{formatCurrency(Number(line.unitPrice))}</td>
                    <td className="py-2.5 px-3 font-bold">{formatCurrency(Number(line.lineTotal))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <section className="flex justify-end">
          <table className="w-full sm:w-80 text-sm border border-slate-300 rounded-xl overflow-hidden tabular-nums">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2.5 px-4 text-slate-700">الصافي قبل الضريبة</td>
                <td className="py-2.5 px-4 text-left font-semibold">{formatCurrency(Number(invoice.netAmount))}</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 text-slate-700">ضريبة القيمة المضافة ({vatPct}%)</td>
                <td className="py-2.5 px-4 text-left">{formatCurrency(Number(invoice.vatAmount))}</td>
              </tr>
              <tr className="bg-slate-900 text-white">
                <td className="py-3.5 px-4 font-bold">الإجمالي شامل الضريبة</td>
                <td className="py-3.5 px-4 text-left font-bold text-amber-400">
                  {formatCurrency(Number(invoice.grossAmount))}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="grid grid-cols-3 gap-6 pt-8 border-t border-slate-200 text-xs text-center">
          {["أمين المستودع (GRN)", "إدارة المشتريات (PO)", "المحاسب المالي (AP)"].map((role) => (
            <div key={role} className="space-y-8">
              <div className="font-semibold text-slate-700">{role}</div>
              <div className="border-t border-dashed border-slate-400 pt-1 text-slate-400">
                الاسم والتوقيع
              </div>
            </div>
          ))}
        </section>
      </article>
    </div>
  );
}

export default function PrintableApInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تجهيز الفاتورة للطباعة...
        </div>
      }
    >
      <PrintableApInvoiceContent params={params} />
    </Suspense>
  );
}
