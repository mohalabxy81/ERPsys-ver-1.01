import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { buildZatcaTlvQr, decodeZatcaTlvQr } from "@/lib/zatca/tlv";
import { toDecimal, roundMoney } from "@/lib/math/calculations";
import {
  formatCurrency,
  formatDate,
  CERTIFICATE_STATUS_MAP,
} from "@/lib/format";
import { PrintToolbar } from "@/components/PrintToolbar";

async function PrintableIpcContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "commercial:read"))) {
    return (
      <AccessDeniedView
        pageTitle="طباعة المستخلص (IPC)"
        requiredPermission="commercial:read"
      />
    );
  }

  const data = await withTenant(tenantId, async (tx) => {
    const [ipc, tenant] = await Promise.all([
      tx.ipc.findFirst({
        where: { id },
        include: {
          lines: {
            include: {
              boq: { select: { itemNo: true, description: true, unit: true } },
            },
          },
          contract: {
            include: {
              party: {
                select: {
                  code: true,
                  name: true,
                  taxNumber: true,
                  phone: true,
                  address: true,
                },
              },
              project: {
                select: {
                  code: true,
                  name: true,
                  location: true,
                },
              },
            },
          },
        },
      }),
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, currency: true, vatRate: true },
      }),
    ]);
    if (!ipc) return null;
    return { ipc, tenant };
  });

  if (!data) notFound();

  const { ipc, tenant } = data;
  const st =
    CERTIFICATE_STATUS_MAP[ipc.approvalStatus] ?? CERTIFICATE_STATUS_MAP.SUBMITTED;
  const vatRatePct = toDecimal(tenant?.vatRate?.toString() ?? "0.15")
    .mul(100)
    .toDecimalPlaces(2)
    .toNumber();
  const grossDec = toDecimal(ipc.grossAmount.toString());
  const advDec = toDecimal(ipc.advanceRecovery.toString());
  const taxableBase = roundMoney(grossDec.minus(advDec));
  const retPct = toDecimal(ipc.contract.retentionPct.toString()).mul(100).toNumber();
  const advPct = toDecimal(ipc.contract.advancePct.toString()).mul(100).toNumber();

  const tlv = buildZatcaTlvQr({
    sellerName: ipc.contract.party.name,
    vatNumber: ipc.contract.party.taxNumber || "300000000000003",
    timestampIso: ipc.periodTo.toISOString(),
    invoiceTotal: Number(ipc.netAmount).toFixed(2),
    vatTotal: Number(ipc.vatAmount).toFixed(2),
  });
  const decoded = decodeZatcaTlvQr(tlv);

  return (
    <div className="max-w-4xl mx-auto">
      <PrintToolbar
        backHref="/subcontracts"
        backLabel="العودة لعقود الباطن والمستخلصات"
        xmlUrl={`/api/commercial/ipcs/${ipc.id}/zatca`}
        xmlLabel="تحميل فاتورة ZATCA UBL XML"
      />

      <article className="bg-white rounded-2xl border border-slate-200 shadow-[var(--shadow-card)] print:shadow-none print:border-0 p-8 sm:p-10 space-y-8 text-slate-900">
        {/* Document Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2 border-slate-900">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-amber-700">
              {tenant?.name ?? "ERPsys للمقاولات والإنشاءات"}
            </div>
            <h1 className="text-2xl font-bold leading-snug">
              مستخلص أعمال وفاتورة ضريبية
            </h1>
            <p className="text-xs text-slate-500">
              Interim Payment Certificate (IPC) / ZATCA Tax Summary
            </p>
          </div>
          <div className="text-left space-y-1.5 text-xs">
            <div className="font-mono text-base font-bold text-slate-900">
              {ipc.ipcNo}
            </div>
            <div>
              <span className={`px-2.5 py-0.5 rounded-full border font-semibold ${st.color}`}>
                {st.label}
              </span>
            </div>
            <div className="text-slate-600 tabular-nums">
              تاريخ الإصدار: {formatDate(ipc.periodTo)}
            </div>
            <div className="text-slate-500 tabular-nums">
              الفترة: {formatDate(ipc.periodFrom)} ← {formatDate(ipc.periodTo)}
            </div>
          </div>
        </header>

        {/* Parties & Contract Info */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
            <div className="font-bold text-slate-900 text-sm mb-1">
              بيانات المقاول / المورّد (البائع)
            </div>
            <div><span className="text-slate-500">الاسم:</span> <strong>{ipc.contract.party.name}</strong></div>
            <div><span className="text-slate-500">الرقم الضريبي:</span> <span className="font-mono">{ipc.contract.party.taxNumber || "غير مسجل"}</span></div>
            <div><span className="text-slate-500">الهاتف:</span> <span className="font-mono">{ipc.contract.party.phone || "—"}</span></div>
            <div><span className="text-slate-500">العنوان:</span> {ipc.contract.party.address || "—"}</div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
            <div className="font-bold text-slate-900 text-sm mb-1">
              بيانات المشروع والعقد (المشتري)
            </div>
            <div><span className="text-slate-500">الجهة المالكة:</span> <strong>{tenant?.name ?? "—"}</strong></div>
            <div><span className="text-slate-500">المشروع:</span> {ipc.contract.project.code} — {ipc.contract.project.name}</div>
            <div><span className="text-slate-500">رقم العقد:</span> <span className="font-mono">{ipc.contract.contractNo || "—"}</span></div>
            <div><span className="text-slate-500">عنوان العقد:</span> {ipc.contract.title}</div>
          </div>
        </section>

        {/* Optional BOQ Line Items if linked */}
        {ipc.lines.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">تفاصيل البنود المنجزة</h2>
            <table className="w-full text-xs text-right border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="py-2.5 px-3">الكود</th>
                  <th className="py-2.5 px-3">بيان الأعمال</th>
                  <th className="py-2.5 px-3">الوحدة</th>
                  <th className="py-2.5 px-3">الكمية السابقة</th>
                  <th className="py-2.5 px-3">الكمية الحالية</th>
                  <th className="py-2.5 px-3">السعر</th>
                  <th className="py-2.5 px-3">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {ipc.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-2 px-3 font-mono">{line.boq.itemNo}</td>
                    <td className="py-2 px-3">{line.boq.description}</td>
                    <td className="py-2 px-3">{line.boq.unit}</td>
                    <td className="py-2 px-3">{Number(line.prevQty)}</td>
                    <td className="py-2 px-3 font-semibold">{Number(line.currQty)}</td>
                    <td className="py-2 px-3">{formatCurrency(Number(line.unitRate))}</td>
                    <td className="py-2 px-3 font-bold">{formatCurrency(Number(line.lineAmount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Clear Financial Breakdown */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">الملخص المالي والحسابات الضريبية</h2>
          <table className="w-full text-sm text-right border border-slate-300 rounded-xl overflow-hidden">
            <tbody className="divide-y divide-slate-200 tabular-nums">
              <tr>
                <td className="py-3 px-4 text-slate-700">إجمالي قيمة الأعمال المنجزة للفترة (Gross Work Done)</td>
                <td className="py-3 px-4 text-left font-semibold">{formatCurrency(Number(ipc.grossAmount))}</td>
              </tr>
              <tr>
                <td className="py-3 px-4 text-slate-600">يُخصم: استرداد الدفعة المقدمة ({advPct}%)</td>
                <td className="py-3 px-4 text-left text-rose-700">− {formatCurrency(Number(ipc.advanceRecovery))}</td>
              </tr>
              <tr className="bg-slate-50">
                <td className="py-3 px-4 font-semibold text-slate-800">الوعاء الخاضع لضريبة القيمة المضافة (Taxable Base)</td>
                <td className="py-3 px-4 text-left font-semibold">{formatCurrency(taxableBase)}</td>
              </tr>
              <tr>
                <td className="py-3 px-4 text-slate-700">يُضاف: ضريبة القيمة المضافة ({vatRatePct}% VAT)</td>
                <td className="py-3 px-4 text-left text-emerald-700">+ {formatCurrency(Number(ipc.vatAmount))}</td>
              </tr>
              <tr>
                <td className="py-3 px-4 text-slate-600">يُخصم: ضمان الأعمال المحتجز ({retPct}% Retention)</td>
                <td className="py-3 px-4 text-left text-amber-800">− {formatCurrency(Number(ipc.retentionAmount))}</td>
              </tr>
              {new Decimal(ipc.ldAmount.toString()).gt(0) && (
                <tr>
                  <td className="py-3 px-4 text-slate-600">يُخصم: غرامات التأخير (Liquidated Damages)</td>
                  <td className="py-3 px-4 text-left text-rose-700">− {formatCurrency(Number(ipc.ldAmount))}</td>
                </tr>
              )}
              {new Decimal(ipc.otherDeductions.toString()).gt(0) && (
                <tr>
                  <td className="py-3 px-4 text-slate-600">يُخصم: استقطاعات / جزاءات أخرى</td>
                  <td className="py-3 px-4 text-left text-rose-700">− {formatCurrency(Number(ipc.otherDeductions))}</td>
                </tr>
              )}
              <tr className="bg-slate-900 text-white">
                <td className="py-4 px-4 font-bold text-base">الصافي المستحق للدفع (Net Payable)</td>
                <td className="py-4 px-4 text-left font-bold text-lg text-amber-400">
                  {formatCurrency(Number(ipc.netAmount))}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* ZATCA Verification Box */}
        <section className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 text-xs">
          <div className="font-bold text-slate-900">
            بيانات التحقق الضريبي الإلكتروني (ZATCA Phase 1/2 — TLV Tags 1–5)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-slate-700">
            <div><span className="text-slate-500">1. اسم البائع:</span> {decoded[1]}</div>
            <div><span className="text-slate-500">2. الرقم الضريبي:</span> <span className="font-mono">{decoded[2]}</span></div>
            <div><span className="text-slate-500">3. الطابع الزمني:</span> <span className="font-mono">{decoded[3]}</span></div>
            <div><span className="text-slate-500">4. إجمالي الفاتورة:</span> <span className="font-mono">{decoded[4]}</span></div>
            <div><span className="text-slate-500">5. إجمالي الضريبة:</span> <span className="font-mono">{decoded[5]}</span></div>
          </div>
          <div className="pt-2 border-t border-slate-200">
            <div className="text-[11px] text-slate-500 mb-1">رمز TLV Base64:</div>
            <code className="block p-2 rounded bg-white border border-slate-200 font-mono text-[10px] break-all select-all" dir="ltr">
              {tlv}
            </code>
          </div>
        </section>

        {/* Signatures */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8 border-t border-slate-200 text-xs text-center">
          {[
            "مهندس الموقع",
            "مدير المشروع",
            "المحاسب المالي",
            "اعتماد المقاول",
          ].map((role) => (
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

export default function PrintableIpcPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تجهيز المستخلص للطباعة...
        </div>
      }
    >
      <PrintableIpcContent params={params} />
    </Suspense>
  );
}
