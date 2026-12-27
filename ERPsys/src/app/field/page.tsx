import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { formatDate } from "@/lib/format";
import { NewFieldEntryForm } from "@/components/NewFieldEntryForm";
import { EditModalButton } from "@/components/EditModalButton";
import { HardHat, FileCheck2, ShieldAlert, ClipboardList, FolderGit2 } from "lucide-react";
import { FieldPageSkeleton } from "@/components/ui/skeletons";
import { DocumentAttachmentsPanel } from "@/components/DocumentAttachmentsPanel";

async function FieldOpsContent() {
  await connection();
  const { tenantId } = await requirePageSession();

  const {
    dailyReports,
    rfis,
    ncrs,
    hseIncidents,
    documents,
    projects,
    counts,
  } = await withTenant(tenantId, async (tx) => {
    const [
      dailyReports,
      rfis,
      ncrs,
      hseIncidents,
      documents,
      projects,
      dailyCount,
      rfiCount,
      ncrCount,
      hseCount,
      docCount,
    ] = await Promise.all([
      tx.dailyReport.findMany({
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
        take: 50,
        include: { project: { select: { name: true } } },
      }),
      tx.rfi.findMany({
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        take: 50,
        include: { project: { select: { name: true } } },
      }),
      tx.ncr.findMany({
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        take: 50,
        include: { project: { select: { name: true } } },
      }),
      tx.hseIncident.findMany({
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        take: 50,
        include: { project: { select: { name: true } } },
      }),
      tx.document.findMany({
        orderBy: [{ docNumber: "asc" }, { id: "asc" }],
        take: 50,
        include: {
          project: { select: { name: true } },
          _count: { select: { attachments: true } },
        },
      }),
      tx.project.findMany({
        where: { deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
        select: { id: true, name: true },
      }),
      tx.dailyReport.count(),
      tx.rfi.count(),
      tx.ncr.count(),
      tx.hseIncident.count(),
      tx.document.count(),
    ]);
    return {
      dailyReports,
      rfis,
      ncrs,
      hseIncidents,
      documents,
      projects,
      counts: { dailyCount, rfiCount, ncrCount, hseCount, docCount },
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">العمليات الميدانية والجودة والسلامة</h1>
          <p className="text-sm text-slate-500 mt-1">
            التقارير اليومية للموقع، طلبات المعلومات (RFI)، تقارير الجودة (NCR)، السلامة (HSE)، والوثائق (CDE)
          </p>
        </div>
        <NewFieldEntryForm projects={projects.map((p) => ({ id: p.id, label: p.name }))} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ClipboardList className="w-4 h-4 text-amber-500" />
            <span>التقارير اليومية</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{counts.dailyCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <FileCheck2 className="w-4 h-4 text-blue-500" />
            <span>طلبات الاستفسار RFI</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{counts.rfiCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <HardHat className="w-4 h-4 text-orange-500" />
            <span>عدم المطابقة NCR</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{counts.ncrCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>حوادث السلامة HSE</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{counts.hseCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <FolderGit2 className="w-4 h-4 text-emerald-500" />
            <span>الوثائق CDE</span>
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{counts.docCount}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="font-bold text-slate-900 text-sm">التقارير اليومية للموقع (Daily Reports)</h2>
          </div>
          <div className="p-4 space-y-3">
            {dailyReports.length === 0 ? (
              <p className="text-xs text-slate-500">
                لا توجد تقارير يومية مسجلة بعد.
              </p>
            ) : (
              dailyReports.map((rep) => (
                <div key={rep.id} className="p-3 rounded-lg border border-slate-100 bg-slate-50/50">
                  <div className="flex justify-between items-center text-xs text-slate-500">
                    <span>{rep.project.name}</span>
                    <div className="flex items-center gap-2">
                      <span>{formatDate(rep.reportDate)}</span>
                      <EditModalButton
                        title="تعديل التقرير اليومي"
                        endpoint="/api/field/daily-reports"
                        basePayload={{ reportId: rep.id }}
                        deleteUrl={`/api/field/daily-reports?reportId=${rep.id}`}
                        fields={[
                          { name: "workExecuted", label: "الأعمال المنفذة", type: "textarea", value: rep.workExecuted },
                          { name: "laborCount", label: "عدد العمالة", type: "number", value: rep.laborCount },
                          { name: "equipmentCount", label: "عدد المعدات", type: "number", value: rep.equipmentCount },
                          { name: "weather", label: "الطقس", type: "text", value: rep.weather },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-1">{rep.workExecuted}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    العمالة: {rep.laborCount} • المعدات: {rep.equipmentCount} • الطقس: {rep.weather}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="font-bold text-slate-900 text-sm">مراقبة الوثائق والمخططات (CDE)</h2>
          </div>
          <div className="p-4 space-y-3">
            {documents.length === 0 ? (
              <p className="text-xs text-slate-500">لا توجد وثائق مسجلة بعد.</p>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="p-3 rounded-lg border border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono text-slate-500">{doc.docNumber}</div>
                    <div className="text-sm font-semibold text-slate-900">{doc.title}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      {doc.cdeState} • {doc.revision}
                    </span>
                    <DocumentAttachmentsPanel
                      documentId={doc.id}
                      docNumber={doc.docNumber}
                      docTitle={doc.title}
                      initialCount={doc._count.attachments}
                    />
                    <EditModalButton
                      title={`تعديل الوثيقة: ${doc.docNumber}`}
                      endpoint="/api/field/documents"
                      basePayload={{ documentId: doc.id }}
                      deleteUrl={`/api/field/documents?documentId=${doc.id}`}
                      fields={[
                        { name: "title", label: "عنوان الوثيقة", type: "text", value: doc.title },
                        { name: "revision", label: "الإصدار", type: "text", value: doc.revision },
                        {
                          name: "cdeState",
                          label: "حالة CDE",
                          type: "select",
                          value: doc.cdeState,
                          options: [
                            { value: "WIP", label: "WIP (قيد العمل)" },
                            { value: "SHARED", label: "SHARED (مشارك)" },
                            { value: "PUBLISHED", label: "PUBLISHED (معتمد)" },
                            { value: "ARCHIVED", label: "ARCHIVED (مؤرشف)" },
                          ],
                        },
                      ]}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-900 text-sm mb-3">طلبات الاستفسار (RFI)</h2>
          {rfis.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد طلبات استفسار مفتوحة.</p>
          ) : (
            <div className="space-y-2">
              {rfis.map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg border border-slate-100 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{r.subject}</div>
                    <div className="text-slate-500 mt-0.5">
                      {r.assignedTo} • {r.status} • {formatDate(r.dueDate)}
                    </div>
                  </div>
                  <EditModalButton
                    title="تعديل RFI"
                    endpoint="/api/field/rfis"
                    basePayload={{ rfiId: r.id }}
                    deleteUrl={`/api/field/rfis?rfiId=${r.id}`}
                    fields={[
                      { name: "subject", label: "الموضوع", type: "text", value: r.subject },
                      { name: "assignedTo", label: "المسؤول", type: "text", value: r.assignedTo },
                      {
                        name: "status",
                        label: "الحالة",
                        type: "select",
                        value: r.status,
                        options: [
                          { value: "OPEN", label: "مفتوح (OPEN)" },
                          { value: "ANSWERED", label: "تم الرد (ANSWERED)" },
                          { value: "CLOSED", label: "مغلق (CLOSED)" },
                        ],
                      },
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-900 text-sm mb-3">تقارير عدم المطابقة (NCR)</h2>
          {ncrs.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد حالات عدم مطابقة مسجلة.</p>
          ) : (
            <div className="space-y-2">
              {ncrs.map((n) => (
                <div key={n.id} className="p-2.5 rounded-lg border border-slate-100 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{n.description}</div>
                    <div className="text-slate-500 mt-0.5">
                      {n.severity} • {n.status}
                    </div>
                  </div>
                  <EditModalButton
                    title="تعديل NCR"
                    endpoint="/api/field/ncrs"
                    basePayload={{ ncrId: n.id }}
                    deleteUrl={`/api/field/ncrs?ncrId=${n.id}`}
                    fields={[
                      { name: "description", label: "الوصف", type: "textarea", value: n.description },
                      {
                        name: "severity",
                        label: "الخطورة",
                        type: "select",
                        value: n.severity,
                        options: [
                          { value: "LOW", label: "منخفضة" },
                          { value: "MEDIUM", label: "متوسطة" },
                          { value: "HIGH", label: "عالية" },
                        ],
                      },
                      {
                        name: "status",
                        label: "الحالة",
                        type: "select",
                        value: n.status,
                        options: [
                          { value: "OPEN", label: "مفتوح (OPEN)" },
                          { value: "IN_PROGRESS", label: "قيد المعالجة" },
                          { value: "CLOSED", label: "مغلق (CLOSED)" },
                        ],
                      },
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-900 text-sm mb-3">السلامة المهنية (HSE)</h2>
          {hseIncidents.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد حوادث سلامة مسجلة.</p>
          ) : (
            <div className="space-y-2">
              {hseIncidents.map((h) => (
                <div key={h.id} className="p-2.5 rounded-lg border border-rose-100 bg-rose-50/40 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{h.title}</div>
                    <div className="text-slate-600 mt-0.5">{h.actionTaken}</div>
                  </div>
                  <EditModalButton
                    title="تعديل حادث HSE"
                    endpoint="/api/field/hse"
                    basePayload={{ incidentId: h.id }}
                    deleteUrl={`/api/field/hse?incidentId=${h.id}`}
                    fields={[
                      { name: "title", label: "العنوان", type: "text", value: h.title },
                      { name: "actionTaken", label: "الإجراء المتخذ", type: "textarea", value: h.actionTaken },
                      {
                        name: "severity",
                        label: "الخطورة",
                        type: "select",
                        value: h.severity,
                        options: [
                          { value: "LOW", label: "منخفضة" },
                          { value: "MEDIUM", label: "متوسطة" },
                          { value: "HIGH", label: "عالية" },
                        ],
                      },
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FieldPage() {
  return (
    <Suspense fallback={<FieldPageSkeleton />}>
      <FieldOpsContent />
    </Suspense>
  );
}
