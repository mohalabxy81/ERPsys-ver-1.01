import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { formatCurrency, formatNumber } from "@/lib/format";
import { calculateCpmSchedule } from "@/lib/math/cpm";
import { NewBoqItemForm } from "@/components/NewBoqItemForm";
import { WbsManagerClient } from "@/components/WbsManagerClient";
import { EditModalButton } from "@/components/EditModalButton";
import { Download, ArrowRight } from "lucide-react";

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: projectId } = await params;
  await connection();
  const { tenantId } = await requirePageSession();

  const project = await withTenant(tenantId, (tx) =>
    tx.project.findFirst({
      where: { id: projectId, deletedAt: null },
      include: {
        client: { select: { name: true } },
        wbsNodes: {
          where: { deletedAt: null },
          orderBy: { code: "asc" },
          include: { _count: { select: { boqItems: true, scheduleActivities: true } } },
        },
        costLedger: { where: { entryType: "ACTUAL" }, select: { amount: true } },
        boqItems: {
          where: { deletedAt: null },
          orderBy: { itemNo: "asc" },
          include: { rates: true },
        },
        scheduleActivities: {
          orderBy: { activityCode: "asc" },
        },
      },
    })
  );

  if (!project) {
    notFound();
  }

  let projectCpm = null;
  let scheduleError: string | null = null;
  if (project.scheduleActivities.length > 0) {
    try {
      projectCpm = calculateCpmSchedule(
        project.scheduleActivities.map((a) => ({
          id: a.id,
          name: `${a.activityCode} — ${a.name}`,
          durationDays: a.durationDays,
          dependencies: Array.isArray(a.dependenciesJson)
            ? (a.dependenciesJson as Array<{ predecessorId: string; type?: "FS" | "SS" | "FF" | "SF"; lagDays?: number }>)
            : [],
        }))
      );
    } catch (err) {
      projectCpm = null;
      scheduleError = err instanceof Error ? err.message : "خطأ في حساب المسار الحرج";
    }
  }

  const boqTotal = project.boqItems.reduce(
    (sum, item) => sum + Number(item.totalAmount),
    0
  );
  const actualCostTotal = project.costLedger.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 text-xs text-amber-600 hover:underline mb-2"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للمشاريع</span>
          </Link>
          <div className="text-xs font-mono text-slate-400">{project.code}</div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">{project.name}</h1>
          <p className="text-sm text-slate-500 mt-1">
            العميل: {project.client.name} • الموقع: {project.location || "—"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EditModalButton
            title={`تعديل المشروع: ${project.name}`}
            endpoint="/api/projects"
            basePayload={{ projectId: project.id, version: project.version }}
            deleteUrl={`/api/projects?projectId=${project.id}`}
            buttonLabel="تعديل المشروع"
            fields={[
              { name: "name", label: "اسم المشروع", type: "text", value: project.name },
              { name: "location", label: "الموقع", type: "text", value: project.location || "" },
              { name: "budget", label: "الميزانية التعاقدية", type: "number", value: Number(project.contractValue) },
              { name: "progress", label: "نسبة الإنجاز %", type: "number", value: project.progress },
              {
                name: "status",
                label: "الحالة",
                type: "select",
                value: project.status,
                options: [
                  { value: "PLANNING", label: "قيد التخطيط" },
                  { value: "ACTIVE", label: "قيد التنفيذ" },
                  { value: "ON_HOLD", label: "متوقف مؤقتاً" },
                  { value: "COMPLETED", label: "مكتمل" },
                ],
              },
            ]}
          />
          <a
            href={`/api/projects/${project.id}/boq?format=xlsx`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>تصدير BOQ (Excel آمن)</span>
          </a>
          <NewBoqItemForm projectId={project.id} />
        </div>
      </div>

      {/* WBS & BOQ Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">قيمة العقد</div>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {formatCurrency(Number(project.contractValue))}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">إجمالي بنود المقايسة (BOQ)</div>
          <div className="text-xl font-bold text-amber-700 mt-1">
            {formatCurrency(boqTotal)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">التكلفة الفعلية المسجلة</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">
            {formatCurrency(actualCostTotal)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">عناصر WBS المسجلة</div>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {project.wbsNodes.length}
          </div>
        </div>
      </div>

      {/* WBS Management */}
      <WbsManagerClient
        projectId={project.id}
        nodes={project.wbsNodes.map((n) => ({
          id: n.id,
          parentId: n.parentId,
          code: n.code,
          name: n.name,
          level: n.level,
          boqCount: n._count.boqItems,
          activityCount: n._count.scheduleActivities,
        }))}
      />

      {/* BOQ Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">جدول الكميات والمقايسات (BOQ)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-2.5 px-4 font-medium">كود البند</th>
                <th className="py-2.5 px-4 font-medium">بيان الأعمال</th>
                <th className="py-2.5 px-4 font-medium">كود التكلفة</th>
                <th className="py-2.5 px-4 font-medium">الوحدة</th>
                <th className="py-2.5 px-4 font-medium">الكمية</th>
                <th className="py-2.5 px-4 font-medium">المنفذ</th>
                <th className="py-2.5 px-4 font-medium">سعر الوحدة</th>
                <th className="py-2.5 px-4 font-medium">الإجمالي</th>
                <th className="py-2.5 px-4 font-medium">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.boqItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">
                    {item.itemNo}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">
                    {item.description}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">
                    {item.costCode}
                  </td>
                  <td className="py-2.5 px-4">{item.unit}</td>
                  <td className="py-2.5 px-4">{formatNumber(Number(item.qty))}</td>
                  <td className="py-2.5 px-4 text-emerald-700 font-medium">
                    {formatNumber(Number(item.executedQty))}
                  </td>
                  <td className="py-2.5 px-4">{formatCurrency(Number(item.unitRate))}</td>
                  <td className="py-2.5 px-4 font-bold text-slate-900">
                    {formatCurrency(Number(item.totalAmount))}
                  </td>
                  <td className="py-2.5 px-4">
                    <EditModalButton
                      title={`تعديل البند: ${item.itemNo}`}
                      endpoint={`/api/projects/${project.id}/boq`}
                      basePayload={{ boqId: item.id }}
                      deleteUrl={`/api/projects/${project.id}/boq?boqId=${item.id}`}
                      fields={[
                        { name: "description", label: "بيان الأعمال", type: "text", value: item.description },
                        { name: "unit", label: "الوحدة", type: "text", value: item.unit },
                        { name: "qty", label: "الكمية", type: "number", value: Number(item.qty) },
                        { name: "unitRate", label: "سعر الوحدة", type: "number", value: Number(item.unitRate) },
                        { name: "costCode", label: "كود التكلفة", type: "text", value: item.costCode },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CPM Schedule */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">محرك الجدولة والمسار الحرج (CPM)</h2>
            {projectCpm ? (
              <p className="text-xs text-slate-500">
                المدة الكلية: {projectCpm.projectDuration} يوماً • عدد الأنشطة:{" "}
                {projectCpm.activities.length} • الحرجة: {projectCpm.criticalPath.length}
              </p>
            ) : scheduleError ? (
              <p className="text-xs text-rose-600 font-medium">
                تعذر حساب المسار الحرج: {scheduleError}
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                لا توجد أنشطة مجدولة لهذا المشروع بعد.
              </p>
            )}
          </div>
          <Link
            href={`/schedule?projectId=${project.id}`}
            className="text-xs font-semibold text-amber-600 hover:underline"
          >
            إدارة الجدول الزمني ومخطط جانت ←
          </Link>
        </div>
        {projectCpm && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 text-slate-500 text-xs">
                <tr>
                  <th className="py-2.5 px-4 font-medium">النشاط</th>
                  <th className="py-2.5 px-4 font-medium">المدة (يوم)</th>
                  <th className="py-2.5 px-4 font-medium">ES / EF</th>
                  <th className="py-2.5 px-4 font-medium">LS / LF</th>
                  <th className="py-2.5 px-4 font-medium">السماح الكلي (TF)</th>
                  <th className="py-2.5 px-4 font-medium">المسار الحرج</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectCpm.activities.map((act) => (
                  <tr key={act.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {act.name} {act.isMilestone && "(معلم 0 يوم)"}
                    </td>
                    <td className="py-2.5 px-4">{act.durationDays}</td>
                    <td className="py-2.5 px-4 font-mono text-xs">
                      {act.es} → {act.ef}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs">
                      {act.ls} → {act.lf}
                    </td>
                    <td className="py-2.5 px-4">{act.totalFloat}</td>
                    <td className="py-2.5 px-4">
                      {act.isCritical ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          حرج
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          مرن
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل تفاصيل المشروع...
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}
