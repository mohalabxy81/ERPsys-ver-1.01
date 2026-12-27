import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import Decimal from "decimal.js";
import { toDecimal, roundMoney } from "@/lib/math/calculations";
import { formatCurrency, formatDate, formatNumber, PROJECT_STATUS_MAP } from "@/lib/format";
import { NewProjectForm } from "@/components/NewProjectForm";
import { EditModalButton } from "@/components/EditModalButton";

async function ProjectsList() {
  await connection();
  const { tenantId } = await requirePageSession();

  const projects = await withTenant(tenantId, (tx) =>
    tx.project.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true } },
        boqItems: { where: { deletedAt: null } },
        _count: {
          select: {
            contracts: true,
            pos: true,
            wbsNodes: { where: { deletedAt: null } },
            scheduleActivities: true,
          },
        },
      },
    })
  );

  const totalContractsVal = roundMoney(
    projects.reduce((s, p) => s.plus(toDecimal(p.contractValue.toString())), new Decimal(0))
  );
  const totalBoqVal = roundMoney(
    projects.reduce(
      (s, p) =>
        s.plus(
          p.boqItems.reduce((b, i) => b.plus(toDecimal(i.totalAmount.toString())), new Decimal(0))
        ),
      new Decimal(0)
    )
  );
  const avgProgress =
    projects.length > 0
      ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length)
      : 0;
  const activeCount = projects.filter((p) => p.status === "ACTIVE").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs text-slate-500">عدد المشاريع</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{projects.length}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">{activeCount} قيد التنفيذ</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs text-slate-500">إجمالي العقود</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {formatCurrency(totalContractsVal)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs text-slate-500">إجمالي المقايسات (BOQ)</div>
          <div className="text-lg font-bold text-amber-700 mt-1">
            {formatCurrency(totalBoqVal)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs text-slate-500">متوسط الإنجاز العام</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{avgProgress}%</div>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          لا توجد مشاريع مسجلة حالياً. اضغط «مشروع جديد» لإنشاء أول مشروع.
        </div>
      ) : (
        projects.map((project) => {
          const st = PROJECT_STATUS_MAP[project.status] ?? PROJECT_STATUS_MAP.PLANNING;
          return (
          <div
            key={project.id}
            className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500">{project.code}</span>
                  <span className={`text-xs px-2.5 py-0.5 rounded-full border ${st.color}`}>
                    {st.label}
                  </span>
                </div>
                <Link
                  href={`/projects/${project.id}`}
                  className="text-lg font-bold text-slate-900 hover:text-amber-600 transition-colors mt-1 inline-block"
                >
                  {project.name}
                </Link>
                <p className="text-xs text-slate-500 mt-0.5">
                  العميل: {project.client.name} • الموقع: {project.location || "—"} • البدء:{" "}
                  {formatDate(project.startDate)}
                </p>
                <div className="flex flex-wrap gap-2 mt-2 text-[11px]">
                  <Link
                    href={`/projects/${project.id}`}
                    className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                  >
                    إدارة WBS والتفاصيل ({project._count.wbsNodes})
                  </Link>
                  <Link
                    href={`/schedule?projectId=${project.id}`}
                    className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100"
                  >
                    الجدول الزمني CPM ({project._count.scheduleActivities})
                  </Link>
                  <Link
                    href="/boq"
                    className="px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100"
                  >
                    استوديو BOQ ({project.boqItems.length})
                  </Link>
                  <Link
                    href="/lifecycle"
                    className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                  >
                    بوابات المشروع
                  </Link>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-left">
                  <div className="text-base font-bold text-slate-900">
                    {formatCurrency(Number(project.contractValue))}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    نسبة الإنجاز: {project.progress}%
                  </div>
                </div>
                <EditModalButton
                  title={`تعديل المشروع: ${project.name}`}
                  endpoint="/api/projects"
                  basePayload={{ projectId: project.id }}
                  deleteUrl={`/api/projects?projectId=${project.id}`}
                  buttonLabel="تعديل"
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
              </div>
            </div>

            {project.boqItems.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 text-slate-500 text-xs">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">كود البند</th>
                      <th className="py-2.5 px-4 font-medium">بيان الأعمال (المقايسة)</th>
                      <th className="py-2.5 px-4 font-medium">الوحدة</th>
                      <th className="py-2.5 px-4 font-medium">الكمية التعاقدية</th>
                      <th className="py-2.5 px-4 font-medium">الكمية المنفذة</th>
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
                        <td className="py-2.5 px-4 text-slate-600">{item.unit}</td>
                        <td className="py-2.5 px-4">{formatNumber(Number(item.qty))}</td>
                        <td className="py-2.5 px-4 text-emerald-700 font-medium">
                          {formatNumber(Number(item.executedQty))}
                        </td>
                        <td className="py-2.5 px-4">
                          {formatCurrency(Number(item.unitRate))}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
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
            )}
          </div>
        );
      })
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المشاريع والمقايسات (BOQ)</h1>
          <p className="text-sm text-slate-500 mt-1">
            إدارة المشاريع الإنشائية وجداول الكميات والكميات المنفذة
          </p>
        </div>
        <NewProjectForm />
      </div>

      <Suspense
        fallback={
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            جاري تحميل المشاريع...
          </div>
        }
      >
        <ProjectsList />
      </Suspense>
    </div>
  );
}
