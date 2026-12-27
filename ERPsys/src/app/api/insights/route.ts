import { NextResponse } from "next/server";
import Decimal from "decimal.js";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { toDecimal } from "@/lib/math/calculations";
import type { CpmDependency } from "@/lib/math/cpm";
import { computeSmartInsights } from "@/lib/insights/engine";

function parseDependencies(raw: unknown): CpmDependency[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d) => d && typeof d === "object" && "predecessorId" in d)
    .map((d: { predecessorId: string; type?: string; lagDays?: number }) => ({
      predecessorId: String(d.predecessorId),
      type:
        d.type === "SS" || d.type === "FF" || d.type === "SF" ? d.type : "FS",
      lagDays: Number(d.lagDays ?? 0),
    }));
}

export async function GET() {
  try {
    const { tenantId } = await requirePermission("projects:read");

    const response = await withTenant(tenantId, async (tx) => {
      const [projects, materials, ncrs, rfis, pendingIpcs, pendingVos] =
        await Promise.all([
          tx.project.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
            include: {
              costLedger: {
                where: { entryType: "ACTUAL" },
                select: { amount: true },
              },
              scheduleActivities: {
                select: {
                  id: true,
                  activityCode: true,
                  name: true,
                  durationDays: true,
                  progressPct: true,
                  leadTimeAlertDays: true,
                  dependenciesJson: true,
                },
              },
              _count: {
                select: {
                  wbsNodes: { where: { deletedAt: null } },
                  boqItems: { where: { deletedAt: null } },
                },
              },
            },
          }),
          tx.material.findMany({
            select: {
              id: true,
              sku: true,
              name: true,
              unit: true,
              stockQty: true,
              minStock: true,
            },
          }),
          tx.ncr.findMany({
            where: { status: { not: "CLOSED" } },
            select: {
              id: true,
              severity: true,
              status: true,
              description: true,
              project: { select: { code: true } },
            },
          }),
          tx.rfi.findMany({
            where: { status: { in: ["OPEN", "SUBMITTED"] } },
            select: {
              id: true,
              status: true,
              dueDate: true,
              subject: true,
              project: { select: { code: true } },
            },
          }),
          tx.ipc.findMany({
            where: { approvalStatus: { in: ["SUBMITTED", "REVIEWED"] } },
            select: { id: true, ipcNo: true, netAmount: true },
          }),
          tx.variationOrder.findMany({
            where: { approvalStatus: { in: ["DRAFT", "SUBMITTED", "REVIEWED"] } },
            select: { id: true, voNumber: true, amount: true },
          }),
        ]);

      return computeSmartInsights({
        projects: projects.map((p) => {
          const actualCost = p.costLedger
            .reduce((s, l) => s.plus(toDecimal(l.amount.toString())), new Decimal(0))
            .toString();
          return {
            id: p.id,
            code: p.code,
            name: p.name,
            status: p.status,
            contractValue: p.contractValue.toString(),
            actualCost,
            wbsCount: p._count.wbsNodes,
            boqCount: p._count.boqItems,
            activities: p.scheduleActivities.map((a) => ({
              id: a.id,
              activityCode: a.activityCode,
              name: a.name,
              durationDays: a.durationDays,
              progressPct: a.progressPct,
              leadTimeAlertDays: a.leadTimeAlertDays,
              dependencies: parseDependencies(a.dependenciesJson),
            })),
          };
        }),
        materials: materials.map((m) => ({
          id: m.id,
          sku: m.sku,
          name: m.name,
          unit: m.unit,
          stockQty: m.stockQty.toString(),
          minStock: m.minStock.toString(),
        })),
        ncrs: ncrs.map((n) => ({
          id: n.id,
          severity: n.severity,
          status: n.status,
          description: n.description,
          projectCode: n.project.code,
        })),
        rfis: rfis.map((r) => ({
          id: r.id,
          status: r.status,
          dueDate: r.dueDate,
          subject: r.subject,
          projectCode: r.project.code,
        })),
        pendingIpcs: pendingIpcs.map((i) => ({
          id: i.id,
          ipcNo: i.ipcNo,
          netAmount: i.netAmount.toString(),
        })),
        pendingVos: pendingVos.map((v) => ({
          id: v.id,
          voNumber: v.voNumber,
          amount: v.amount.toString(),
        })),
      });
    });

    return NextResponse.json(response);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر توليد التحليلات الذكية للمحفظة",
      "GET /api/insights error"
    );
  }
}
