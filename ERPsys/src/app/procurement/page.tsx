import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import Link from "next/link";
import { Printer } from "lucide-react";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import {
  formatCurrency,
  formatDate,
  formatNumber,
  PO_STATUS_MAP,
} from "@/lib/format";
import { NewPurchaseOrderForm } from "@/components/NewPurchaseOrderForm";
import { ProcurementActionsClient } from "@/components/ProcurementActionsClient";
import { EditModalButton } from "@/components/EditModalButton";
import { NewMaterialForm } from "@/components/NewMaterialForm";

async function ProcurementContent() {
  await connection();
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "procurement:read"))) {
    return (
      <AccessDeniedView
        pageTitle="المشتريات والمخزون"
        requiredPermission="procurement:read"
      />
    );
  }

  const { purchaseOrders, materials, invoices, projects, suppliers } =
    await withTenant(tenantId, async (tx) => {
      const [purchaseOrders, materials, invoices, projects, suppliers] =
        await Promise.all([
          tx.purchaseOrder.findMany({
            orderBy: [{ orderDate: "desc" }, { id: "desc" }],
            take: 50,
            include: {
              project: { select: { name: true } },
              party: { select: { name: true } },
              lines: { include: { grns: true } },
            },
          }),
          tx.material.findMany({
            orderBy: [{ category: "asc" }, { id: "asc" }],
            take: 100,
          }),
          tx.apInvoice.findMany({
            orderBy: [{ invoiceDate: "desc" }, { id: "desc" }],
            take: 50,
            include: {
              po: { select: { poNumber: true } },
              party: { select: { name: true } },
            },
          }),
          tx.project.findMany({
            where: { deletedAt: null },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 100,
            select: { id: true, name: true },
          }),
          tx.party.findMany({
            where: {
              deletedAt: null,
              type: { in: ["MATERIAL_SUPPLIER", "EQUIPMENT_RENTAL"] },
            },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            take: 100,
            select: { id: true, name: true },
          }),
        ]);
      return { purchaseOrders, materials, invoices, projects, suppliers };
    });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المشتريات والمواد والمطابقة</h1>
          <p className="text-sm text-slate-500 mt-1">
            دورة المشتريات الكاملة (PO → GRN → 3-Way Match AP Invoice) ومستويات المخزون
          </p>
        </div>
        <NewPurchaseOrderForm
          projects={projects.map((p) => ({ id: p.id, label: p.name }))}
          suppliers={suppliers.map((s) => ({ id: s.id, label: s.name }))}
        />
      </div>

      <ProcurementActionsClient
        purchaseOrders={purchaseOrders.map((po) => ({
          id: po.id,
          poNumber: po.poNumber,
          partyName: po.party.name,
          lines: po.lines.map((l) => ({
            id: l.id,
            poId: po.id,
            poNumber: po.poNumber,
            description: l.description,
            unit: l.unit,
            orderedQty: Number(l.qty),
            receivedQty: l.grns.reduce((s, g) => s + Number(g.receivedQty), 0),
            unitPrice: Number(l.unitPrice),
          })),
        }))}
        projects={projects.map((p) => ({ id: p.id, label: p.name }))}
      />

      {/* Purchase Orders */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">أوامر الشراء (Purchase Orders)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-medium">رقم الأمر</th>
                <th className="py-3 px-4 font-medium">المشروع</th>
                <th className="py-3 px-4 font-medium">المورد</th>
                <th className="py-3 px-4 font-medium">البنود / الاستلام</th>
                <th className="py-3 px-4 font-medium">تاريخ الطلب</th>
                <th className="py-3 px-4 font-medium">الإجمالي</th>
                <th className="py-3 px-4 font-medium">الحالة</th>
                <th className="py-3 px-4 font-medium">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchaseOrders.map((po) => {
                const st = PO_STATUS_MAP[po.approvalStatus] ?? PO_STATUS_MAP.DRAFT;
                const totalOrdered = po.lines.reduce((s, l) => s + Number(l.qty), 0);
                const totalReceived = po.lines.reduce(
                  (s, l) =>
                    s + l.grns.reduce((gs, g) => gs + Number(g.receivedQty), 0),
                  0
                );
                return (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {po.poNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {po.project.name}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{po.party.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {po.lines.length} بنود ({formatNumber(totalReceived)} /{" "}
                      {formatNumber(totalOrdered)})
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {formatDate(po.orderDate)}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {formatCurrency(Number(po.totalAmount))}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full border ${st.color}`}
                      >
                        {st.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <EditModalButton
                        title={`تعديل أمر الشراء: ${po.poNumber}`}
                        endpoint="/api/purchase-orders"
                        basePayload={{ poId: po.id }}
                        deleteUrl={`/api/purchase-orders?poId=${po.id}`}
                        fields={[
                          {
                            name: "poNumber",
                            label: "رقم أمر الشراء",
                            type: "text",
                            value: po.poNumber,
                          },
                          {
                            name: "deliveryDate",
                            label: "تاريخ التوريد المتوقع",
                            type: "date",
                            value: po.deliveryDate.toISOString().slice(0, 10),
                          },
                          {
                            name: "approvalStatus",
                            label: "الحالة",
                            type: "select",
                            value: po.approvalStatus,
                            options: [
                              { value: "DRAFT", label: "مسودة" },
                              { value: "SENT", label: "مرسل للمورد" },
                              { value: "PARTIAL", label: "توريد جزئي" },
                              { value: "RECEIVED", label: "مستلم بالكامل" },
                              { value: "CANCELLED", label: "ملغي" },
                            ],
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* AP Invoices & 3-Way Match */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">فواتير الموردين (3-Way Match)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-medium">رقم الفاتورة</th>
                <th className="py-3 px-4 font-medium">أمر الشراء</th>
                <th className="py-3 px-4 font-medium">المورد</th>
                <th className="py-3 px-4 font-medium">التاريخ</th>
                <th className="py-3 px-4 font-medium">الصافي</th>
                <th className="py-3 px-4 font-medium">الضريبة (15%)</th>
                <th className="py-3 px-4 font-medium">الإجمالي</th>
                <th className="py-3 px-4 font-medium">المطابقة الثلاثية</th>
                <th className="py-3 px-4 font-medium">طباعة / تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {inv.vendorInvoiceNo}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {inv.po.poNumber}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {inv.party.name}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {formatDate(inv.invoiceDate)}
                  </td>
                  <td className="py-3 px-4">{formatCurrency(Number(inv.netAmount))}</td>
                  <td className="py-3 px-4">{formatCurrency(Number(inv.vatAmount))}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {formatCurrency(Number(inv.grossAmount))}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full border ${
                        inv.matchStatus === "MATCHED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {inv.matchStatus === "MATCHED" ? "مطابقة (معتمدة)" : "غير مطابقة"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/procurement/invoices/${inv.id}/print`}
                        title="طباعة الفاتورة"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium"
                      >
                        <Printer className="size-3" />
                        <span>طباعة</span>
                      </Link>
                      <EditModalButton
                        title={`تعديل الفاتورة: ${inv.vendorInvoiceNo}`}
                        endpoint="/api/procurement/invoices"
                        basePayload={{ invoiceId: inv.id }}
                        deleteUrl={`/api/procurement/invoices?invoiceId=${inv.id}`}
                        fields={[
                          { name: "vendorInvoiceNo", label: "رقم فاتورة المورد", type: "text", value: inv.vendorInvoiceNo },
                          { name: "invoiceDate", label: "تاريخ الفاتورة", type: "date", value: inv.invoiceDate.toISOString().slice(0, 10) },
                          {
                            name: "matchStatus",
                            label: "حالة المطابقة",
                            type: "select",
                            value: inv.matchStatus,
                            options: [
                              { value: "MATCHED", label: "مطابقة (معتمدة)" },
                              { value: "HOLD", label: "معلقة للمراجعة" },
                              { value: "MISMATCH", label: "غير مطابقة" },
                            ],
                          },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Materials Inventory */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-900">دليل المواد ومخزون المواقع</h2>
          <NewMaterialForm />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-medium">رمز المادة (SKU)</th>
                <th className="py-3 px-4 font-medium">اسم المادة</th>
                <th className="py-3 px-4 font-medium">التصنيف</th>
                <th className="py-3 px-4 font-medium">الوحدة</th>
                <th className="py-3 px-4 font-medium">تكلفة الوحدة</th>
                <th className="py-3 px-4 font-medium">الرصيد الحالي</th>
                <th className="py-3 px-4 font-medium">الحد الأدنى</th>
                <th className="py-3 px-4 font-medium">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materials.map((mat) => {
                const isLow = Number(mat.stockQty) <= Number(mat.minStock);
                return (
                  <tr key={mat.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      {mat.sku}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{mat.name}</td>
                    <td className="py-3 px-4 text-slate-600">{mat.category}</td>
                    <td className="py-3 px-4 text-slate-600">{mat.unit}</td>
                    <td className="py-3 px-4">{formatCurrency(Number(mat.unitCost))}</td>
                    <td
                      className={`py-3 px-4 font-bold ${
                        isLow ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {formatNumber(Number(mat.stockQty))}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {formatNumber(Number(mat.minStock))}
                    </td>
                    <td className="py-3 px-4">
                      <EditModalButton
                        title={`تعديل المادة: ${mat.sku}`}
                        endpoint="/api/materials"
                        basePayload={{ materialId: mat.id }}
                        deleteUrl={`/api/materials?materialId=${mat.id}`}
                        fields={[
                          { name: "name", label: "اسم المادة", type: "text", value: mat.name },
                          { name: "category", label: "التصنيف", type: "text", value: mat.category },
                          { name: "unit", label: "الوحدة", type: "text", value: mat.unit },
                          { name: "unitCost", label: "تكلفة الوحدة", type: "number", value: Number(mat.unitCost) },
                          { name: "stockQty", label: "الرصيد الحالي", type: "number", value: Number(mat.stockQty) },
                          { name: "minStock", label: "الحد الأدنى", type: "number", value: Number(mat.minStock) },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ProcurementPage() {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={4} tableCols={6} tableRows={6} />}
    >
      <ProcurementContent />
    </Suspense>
  );
}
