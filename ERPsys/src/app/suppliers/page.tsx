import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { formatCurrency, SUPPLIER_TYPE_MAP } from "@/lib/format";
import { NewSupplierForm } from "@/components/NewSupplierForm";
import { NewWorkRateForm } from "@/components/NewWorkRateForm";
import { EditModalButton } from "@/components/EditModalButton";

async function SuppliersTable() {
  await connection();
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "parties:read"))) {
    return (
      <AccessDeniedView
        pageTitle="الموردون والمقاولون"
        requiredPermission="parties:read"
      />
    );
  }

  const { suppliers, workRates } = await withTenant(tenantId, async (tx) => {
    const [suppliers, workRates] = await Promise.all([
      tx.party.findMany({
        where: {
          deletedAt: null,
          type: { in: ["MATERIAL_SUPPLIER", "SUBCONTRACTOR", "EQUIPMENT_RENTAL"] },
        },
        orderBy: [{ type: "asc" }, { code: "asc" }],
        include: {
          _count: {
            select: { pos: true, contracts: true, offers: true, workRates: true },
          },
        },
      }),
      tx.contractorWorkRate.findMany({
        orderBy: [{ specialty: "asc" }, { unitRate: "asc" }],
        include: {
          party: { select: { code: true, name: true, tradeName: true } },
        },
      }),
    ]);
    return { suppliers, workRates };
  });

  const materialSuppliersCount = suppliers.filter((s) => s.type === "MATERIAL_SUPPLIER").length;
  const subcontractorsCount = suppliers.filter((s) => s.type === "SUBCONTRACTOR").length;
  const totalCrew = suppliers.reduce(
    (sum, s) => sum + s.laborCount + s.techCount + s.supervisorCount,
    0
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">الموردين ومقاولي الباطن والأعمال</h1>
          <p className="text-sm text-slate-500 mt-1">
            دليل الموردين، مقاولي الباطن المتخصصين، أطقم العمل، وأسعار المصنعيات ومعدلات الإنتاج
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NewWorkRateForm
            contractors={suppliers
              .filter((s) => s.type === "SUBCONTRACTOR")
              .map((s) => ({ id: s.id, label: s.tradeName || s.name }))}
          />
          <NewSupplierForm />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">موردو المواد المعتمدون</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{materialSuppliersCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">مقاولو الباطن المتخصصون</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{subcontractorsCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">إجمالي العمالة الفنية للمقاولين</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{totalCrew} فرد</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">بنود المصنعيات المسعرة</div>
          <div className="text-xl font-bold text-amber-700 mt-1">{workRates.length} بند</div>
        </div>
      </div>

      {/* Suppliers & Contractors Directory */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-sm">دليل الموردين ومقاولي الباطن ({suppliers.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-3 px-4 font-medium">الكود</th>
                <th className="py-3 px-4 font-medium">الاسم التجاري / الشركة</th>
                <th className="py-3 px-4 font-medium">التصنيف</th>
                <th className="py-3 px-4 font-medium">التخصص ونطاق العمل</th>
                <th className="py-3 px-4 font-medium">المدينة / المنطقة</th>
                <th className="py-3 px-4 font-medium">الطاقم / العروض</th>
                <th className="py-3 px-4 font-medium">الرصيد المستحق</th>
                <th className="py-3 px-4 font-medium">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((sup) => {
                const tp = SUPPLIER_TYPE_MAP[sup.type] ?? SUPPLIER_TYPE_MAP.MATERIAL_SUPPLIER;
                const crewSize = sup.laborCount + sup.techCount + sup.supervisorCount;
                return (
                  <tr key={sup.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      {sup.code || "—"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{sup.name}</div>
                      {sup.tradeName && (
                        <div className="text-xs text-slate-500">{sup.tradeName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-xs px-2.5 py-0.5 rounded-full border ${tp.color}`}>
                        {tp.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {sup.specialty || "—"}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {sup.city ? `${sup.city}${sup.region ? ` - ${sup.region}` : ""}` : sup.address || "—"}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {crewSize > 0
                        ? `طاقم ${crewSize} (${sup._count.workRates} مصنعية)`
                        : `${sup._count.offers} عرض • ${sup._count.pos} PO`}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {formatCurrency(Number(sup.balance))}
                    </td>
                    <td className="py-3 px-4">
                      <EditModalButton
                        title={`تعديل: ${sup.name}`}
                        endpoint="/api/suppliers"
                        basePayload={{ partyId: sup.id }}
                        deleteUrl={`/api/suppliers?partyId=${sup.id}`}
                        fields={[
                          { name: "name", label: "الاسم", type: "text", value: sup.name },
                          { name: "specialty", label: "التخصص", type: "text", value: sup.specialty || "" },
                          { name: "phone", label: "الهاتف", type: "text", value: sup.phone || "" },
                          { name: "taxNumber", label: "الرقم الضريبي", type: "text", value: sup.taxNumber || "" },
                          { name: "address", label: "العنوان", type: "text", value: sup.address || "" },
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

      {/* Contractor Work Rates & Production Rates */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-sm">
            جدول أعمال المقاولين وأسعار المصنعيات ومعدلات الإنتاج اليومية ({workRates.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-2.5 px-4 font-medium">الكود</th>
                <th className="py-2.5 px-4 font-medium">المقاول</th>
                <th className="py-2.5 px-4 font-medium">التخصص</th>
                <th className="py-2.5 px-4 font-medium">توصيف العمل / المصنعية</th>
                <th className="py-2.5 px-4 font-medium">الوحدة</th>
                <th className="py-2.5 px-4 font-medium">سعر الوحدة</th>
                <th className="py-2.5 px-4 font-medium">معدل الإنتاج اليومي</th>
                <th className="py-2.5 px-4 font-medium">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workRates.map((wr) => (
                <tr key={wr.id} className="hover:bg-slate-50/70 text-xs">
                  <td className="py-2.5 px-4 font-mono text-slate-500">{wr.rateCode}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    {wr.party.tradeName || wr.party.name}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{wr.specialty}</td>
                  <td className="py-2.5 px-4 text-slate-800">{wr.activityDescription}</td>
                  <td className="py-2.5 px-4">{wr.unit}</td>
                  <td className="py-2.5 px-4 font-bold text-emerald-700">
                    {formatCurrency(Number(wr.unitRate))}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">
                    {wr.dailyProductionRate || "—"}
                  </td>
                  <td className="py-2.5 px-4">
                    <EditModalButton
                      title={`تعديل مصنعية: ${wr.rateCode}`}
                      endpoint="/api/contractors/work-rates"
                      basePayload={{ rateId: wr.id }}
                      deleteUrl={`/api/contractors/work-rates?rateId=${wr.id}`}
                      fields={[
                        { name: "specialty", label: "التخصص", type: "text", value: wr.specialty },
                        { name: "activityDescription", label: "توصيف العمل", type: "text", value: wr.activityDescription },
                        { name: "unit", label: "الوحدة", type: "text", value: wr.unit },
                        { name: "unitRate", label: "سعر الوحدة", type: "number", value: Number(wr.unitRate) },
                        { name: "dailyProductionRate", label: "معدل الإنتاج اليومي", type: "text", value: wr.dailyProductionRate || "" },
                      ]}
                    />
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

export default function SuppliersPage() {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={3} tableCols={5} tableRows={6} />}
    >
      <SuppliersTable />
    </Suspense>
  );
}
