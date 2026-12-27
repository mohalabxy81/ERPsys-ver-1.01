import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import Link from "next/link";
import { Printer } from "lucide-react";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { checkPagePermission } from "@/lib/auth/rbac";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { buildZatcaTlvQr } from "@/lib/zatca/tlv";
import {
  formatCurrency,
  formatDate,
  CERTIFICATE_STATUS_MAP,
} from "@/lib/format";
import { NewIpcForm } from "@/components/NewIpcForm";
import { IpcApprovalActions } from "@/components/IpcApprovalActions";
import { EditModalButton } from "@/components/EditModalButton";
import {
  NewVariationOrderButton,
  SubcontractApprovalButton,
  VoApprovalActions,
} from "@/components/SubcontractActionsClient";

async function SubcontractsList() {
  await connection();
  const session = await requirePageSession();
  const { tenantId } = session;
  if (!(await checkPagePermission(session, "commercial:read"))) {
    return (
      <AccessDeniedView
        pageTitle="عقود الباطن والمستخلصات"
        requiredPermission="commercial:read"
      />
    );
  }

  const contracts = await withTenant(tenantId, (tx) =>
    tx.contract.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { code: true, name: true } },
        party: { select: { code: true, name: true, taxNumber: true } },
        vos: true,
        ipcs: { orderBy: { periodTo: "desc" } },
      },
    })
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">عقود الباطن والمستخلصات</h1>
          <p className="text-sm text-slate-500 mt-1">
            إدارة عقود مقاولي الباطن، أوامر التغيير، المستخلصات (VAT 15% ZATCA)، ورموز QR
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NewVariationOrderButton
            contracts={contracts.map((c) => ({
              id: c.id,
              label: `${c.contractNo || "عقد"} — ${c.title}`,
            }))}
          />
          <NewIpcForm
            contracts={contracts.map((c) => ({
              id: c.id,
              label: `${c.contractNo || "عقد"} — ${c.title}`,
            }))}
          />
        </div>
      </div>

      {contracts.map((contract) => (
        <div
          key={contract.id}
          className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
        >
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-500">
                  {contract.contractNo || "—"}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">
                  {contract.approvalStatus}
                </span>
                <SubcontractApprovalButton
                  contractId={contract.id}
                  currentStatus={contract.approvalStatus}
                />
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">{contract.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                المقاول: {contract.party.name} • المشروع: {contract.project.name} • ضمان
                الأعمال: {(Number(contract.retentionPct) * 100).toFixed(0)}% • الدفعة
                المقدمة: {(Number(contract.advancePct) * 100).toFixed(0)}%
              </p>
            </div>
            <div className="flex items-start gap-3">
              <div className="text-left">
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {formatCurrency(Number(contract.contractValue))}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  أوامر التغيير (VOs): {contract.vos.length}
                </div>
              </div>
              <EditModalButton
                title={`تعديل العقد: ${contract.contractNo || contract.title}`}
                endpoint="/api/subcontracts"
                basePayload={{ contractId: contract.id }}
                deleteUrl={`/api/subcontracts?contractId=${contract.id}`}
                fields={[
                  { name: "contractNo", label: "رقم العقد", type: "text", value: contract.contractNo || "" },
                  { name: "title", label: "عنوان العقد", type: "text", value: contract.title },
                  { name: "totalValue", label: "قيمة العقد", type: "number", value: Number(contract.contractValue) },
                  { name: "advancePct", label: "نسبة الدفعة المقدمة (%)", type: "number", value: Number(contract.advancePct) * 100 },
                  { name: "retentionPct", label: "نسبة ضمان الأعمال (%)", type: "number", value: Number(contract.retentionPct) * 100 },
                ]}
              />
            </div>
          </div>

          <div className="p-5">
            <h3 className="text-sm font-semibold text-slate-800 mb-3">
              المستخلصات (Interim Payment Certificates)
            </h3>
            {contract.ipcs.length === 0 ? (
              <p className="text-xs text-slate-500">لا توجد مستخلصات مسجلة لهذا العقد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 text-slate-500 text-xs">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">رقم المستخلص</th>
                      <th className="py-2.5 px-3 font-medium">الفترة</th>
                      <th className="py-2.5 px-3 font-medium">الإجمالي</th>
                      <th className="py-2.5 px-3 font-medium">استرداد دفعة</th>
                      <th className="py-2.5 px-3 font-medium">ضمان الأعمال</th>
                      <th className="py-2.5 px-3 font-medium">ضريبة 15%</th>
                      <th className="py-2.5 px-3 font-medium">الصافي المستحق</th>
                      <th className="py-2.5 px-3 font-medium">ZATCA TLV</th>
                      <th className="py-2.5 px-3 font-medium">الحالة</th>
                      <th className="py-2.5 px-3 font-medium">الإجراء / الطباعة / التعديل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contract.ipcs.map((cert) => {
                      const st =
                        CERTIFICATE_STATUS_MAP[cert.approvalStatus] ??
                        CERTIFICATE_STATUS_MAP.PENDING;
                      const tlv = buildZatcaTlvQr({
                        sellerName: contract.party.name,
                        vatNumber: contract.party.taxNumber || "300000000000003",
                        timestampIso: cert.periodTo.toISOString(),
                        invoiceTotal: Number(cert.netAmount).toFixed(2),
                        vatTotal: Number(cert.vatAmount).toFixed(2),
                      });
                      return (
                        <tr key={cert.id}>
                          <td className="py-2.5 px-3 font-mono text-xs text-slate-700">
                            {cert.ipcNo}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-500">
                            {formatDate(cert.periodFrom)} - {formatDate(cert.periodTo)}
                          </td>
                          <td className="py-2.5 px-3">
                            {formatCurrency(Number(cert.grossAmount))}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {formatCurrency(Number(cert.advanceRecovery))}
                          </td>
                          <td className="py-2.5 px-3 text-amber-700">
                            {formatCurrency(Number(cert.retentionAmount))}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {formatCurrency(Number(cert.vatAmount))}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {formatCurrency(Number(cert.netAmount))}
                          </td>
                          <td
                            className="py-2.5 px-3 font-mono text-[10px] text-slate-400 max-w-32"
                            title={tlv}
                          >
                            <div className="truncate">{tlv.slice(0, 12)}...</div>
                            <a
                              href={`/api/commercial/ipcs/${cert.id}/zatca`}
                              className="inline-block mt-0.5 text-[10px] font-sans font-semibold text-blue-600 hover:underline"
                            >
                              تحميل UBL XML
                            </a>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-xs px-2.5 py-0.5 rounded-full border ${st.color}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <IpcApprovalActions
                                ipcId={cert.id}
                                currentStatus={cert.approvalStatus}
                              />
                              <Link
                                href={`/subcontracts/ipcs/${cert.id}/print`}
                                title="طباعة المستخلص"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium"
                              >
                                <Printer className="size-3" />
                                <span>طباعة</span>
                              </Link>
                              <EditModalButton
                                title={`تعديل المستخلص: ${cert.ipcNo}`}
                                endpoint="/api/commercial/ipcs"
                                basePayload={{ ipcId: cert.id }}
                                deleteUrl={
                                  cert.approvalStatus !== "PAID"
                                    ? `/api/commercial/ipcs?ipcId=${cert.id}`
                                    : undefined
                                }
                                fields={[
                                  { name: "ipcNo", label: "رقم المستخلص", type: "text", value: cert.ipcNo },
                                  { name: "periodFrom", label: "من تاريخ", type: "date", value: cert.periodFrom.toISOString().slice(0, 10) },
                                  { name: "periodTo", label: "إلى تاريخ", type: "date", value: cert.periodTo.toISOString().slice(0, 10) },
                                  { name: "grossAmount", label: "قيمة الأعمال المنجزة", type: "number", value: Number(cert.grossAmount) },
                                  { name: "ldAmount", label: "غرامات التأخير", type: "number", value: Number(cert.ldAmount) },
                                  { name: "otherDeductions", label: "خصومات أخرى", type: "number", value: Number(cert.otherDeductions) },
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {contract.vos.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <h4 className="text-xs font-bold text-slate-700 mb-2">
                  أوامر التغيير (Variation Orders)
                </h4>
                <div className="space-y-1.5">
                  {contract.vos.map((vo) => (
                    <div
                      key={vo.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-700">
                          {vo.voNumber}
                        </span>{" "}
                        — <span className="text-slate-800">{vo.description}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {formatCurrency(Number(vo.amount))}
                        </span>
                        <span className="px-2 py-0.5 rounded-full border bg-white text-slate-700">
                          {vo.approvalStatus}
                        </span>
                        <VoApprovalActions voId={vo.id} currentStatus={vo.approvalStatus} />
                        <EditModalButton
                          title={`تعديل أمر التغيير: ${vo.voNumber}`}
                          endpoint="/api/commercial/variation-orders"
                          basePayload={{ voId: vo.id }}
                          deleteUrl={
                            vo.approvalStatus !== "APPROVED"
                              ? `/api/commercial/variation-orders?voId=${vo.id}`
                              : undefined
                          }
                          fields={[
                            { name: "voNumber", label: "رقم أمر التغيير", type: "text", value: vo.voNumber },
                            { name: "description", label: "الوصف", type: "textarea", value: vo.description },
                            { name: "amount", label: "القيمة (ر.س)", type: "number", value: Number(vo.amount) },
                          ]}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SubcontractsPage() {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={4} tableCols={6} tableRows={6} />}
    >
      <SubcontractsList />
    </Suspense>
  );
}
