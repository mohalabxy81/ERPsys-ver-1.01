import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import {
  analyzeScheduleIntegrity,
  calculateCpmSchedule,
  type CpmDependency,
} from "@/lib/math/cpm";
import { calculateEvm, toDecimal } from "@/lib/math/calculations";
import { recordAuditLog } from "@/lib/audit";
import Decimal from "decimal.js";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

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

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("projects:read");

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        select: { id: true, code: true, name: true, contractValue: true, startDate: true },
      });
      if (!project) return null;

      const [activities, wbsNodes, boqItems, actualLedger] = await Promise.all([
        tx.scheduleActivity.findMany({
          where: { projectId },
          orderBy: { activityCode: "asc" },
          include: { wbs: { select: { id: true, code: true, name: true } } },
        }),
        tx.wbsNode.findMany({
          where: { projectId, deletedAt: null },
          orderBy: { code: "asc" },
          select: { id: true, code: true, name: true },
        }),
        tx.boqItem.findMany({
          where: { projectId, deletedAt: null, isGroup: false },
          select: { executedQty: true, unitRate: true },
        }),
        tx.costLedger.findMany({
          where: { projectId, entryType: "ACTUAL" },
          select: { amount: true },
        }),
      ]);

      let cpm = null;
      let scheduleError: string | null = null;
      const cpmInputs = activities.map((a) => ({
        id: a.id,
        name: a.name,
        durationDays: a.durationDays,
        dependencies: parseDependencies(a.dependenciesJson),
      }));
      try {
        cpm = calculateCpmSchedule(cpmInputs);
      } catch (err) {
        scheduleError = err instanceof Error ? err.message : "خطأ في حساب المسار الحرج";
      }

      const integrity = cpm ? analyzeScheduleIntegrity(cpmInputs, cpm) : null;
      const cpmMap = new Map(cpm?.activities.map((c) => [c.id, c]) ?? []);

      // Build successors map (الأعمال التالية) for each activity
      const successorsMap = new Map<
        string,
        Array<{ successorId: string; type: string; lagDays: number }>
      >();
      for (const a of activities) {
        for (const d of parseDependencies(a.dependenciesJson)) {
          const list = successorsMap.get(d.predecessorId) ?? [];
          list.push({
            successorId: a.id,
            type: d.type ?? "FS",
            lagDays: d.lagDays ?? 0,
          });
          successorsMap.set(d.predecessorId, list);
        }
      }

      const now = new Date();
      const elapsedDays = project.startDate
        ? Math.max(
            0,
            Math.floor((now.getTime() - project.startDate.getTime()) / (1000 * 60 * 60 * 24))
          )
        : 0;

      let pvDec = new Decimal(0);
      let activityEvDec = new Decimal(0);
      let totalPlannedCostDec = new Decimal(0);

      for (const a of activities) {
        const pCost = toDecimal(a.plannedCost.toString());
        totalPlannedCostDec = totalPlannedCostDec.plus(pCost);
        activityEvDec = activityEvDec.plus(pCost.mul(a.progressPct).div(100));

        const cpmNode = cpmMap.get(a.id);
        if (cpmNode && project.startDate) {
          if (elapsedDays >= cpmNode.ef) {
            pvDec = pvDec.plus(pCost);
          } else if (elapsedDays > cpmNode.es && a.durationDays > 0) {
            pvDec = pvDec.plus(
              pCost.mul(elapsedDays - cpmNode.es).div(a.durationDays)
            );
          }
        } else {
          pvDec = pvDec.plus(pCost);
        }
      }

      const boqEvDec = boqItems.reduce(
        (sum, b) =>
          sum.plus(toDecimal(b.executedQty.toString()).mul(toDecimal(b.unitRate.toString()))),
        new Decimal(0)
      );
      const acDec = actualLedger.reduce(
        (sum, l) => sum.plus(toDecimal(l.amount.toString())),
        new Decimal(0)
      );

      const bac = totalPlannedCostDec.gt(0)
        ? totalPlannedCostDec.toString()
        : project.contractValue.toString();
      const ev = activityEvDec.gt(0) ? activityEvDec.toString() : boqEvDec.toString();

      const evm = calculateEvm({
        bac,
        pv: pvDec.toString(),
        ev,
        ac: acDec.toString(),
      });

      const totalCostNum = totalPlannedCostDec.toNumber();
      const totalDurSum = activities.reduce((s, a) => s + a.durationDays, 0);

      const enrichedActivities = activities.map((a) => {
        const node = cpmMap.get(a.id);
        const es = node?.es ?? 0;
        const ef = node?.ef ?? a.durationDays;
        const leadDays = a.leadTimeAlertDays;
        const leadTimeSlackDays = es - leadDays;
        const requiredOrderDay = Math.max(0, es - leadDays);
        const hasLeadTimeRisk =
          leadDays > 0 && a.progressPct < 100 && es < leadDays;

        const pCost = Number(a.plannedCost);
        const weightPct =
          totalCostNum > 0
            ? Math.round((pCost / totalCostNum) * 10000) / 100
            : totalDurSum > 0
              ? Math.round((a.durationDays / totalDurSum) * 10000) / 100
              : 0;

        // Parallel activities (overlapping early dates with this activity)
        const parallelIds: string[] = [];
        if (node && a.durationDays > 0) {
          for (const other of cpm?.activities ?? []) {
            if (other.id === a.id || other.durationDays === 0) continue;
            if (es < other.ef && other.es < ef) {
              parallelIds.push(other.id);
            }
          }
        }

        return {
          id: a.id,
          activityCode: a.activityCode,
          name: a.name,
          wbs: a.wbs,
          durationDays: a.durationDays,
          progressPct: a.progressPct,
          plannedCost: pCost,
          weightPct,
          leadTimeAlertDays: leadDays,
          requiredOrderDay,
          leadTimeSlackDays,
          dependencies: parseDependencies(a.dependenciesJson),
          successors: successorsMap.get(a.id) ?? [],
          parallelIds,
          cpm: node ?? null,
          hasLeadTimeRisk,
        };
      });

      return {
        project,
        wbsNodes,
        projectDuration: cpm?.projectDuration ?? 0,
        criticalPath: cpm?.criticalPath ?? [],
        integrity,
        scheduleError,
        evm,
        activities: enrichedActivities,
      };
    });

    if (!result) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(
      error,
      "تعذر جلب الجدول الزمني",
      "GET /api/projects/[id]/schedule error"
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      activityCode,
      name,
      wbsId,
      durationDays,
      progressPct,
      plannedCost,
      leadTimeAlertDays,
      dependencies,
    } = await req.json();

    if (!activityCode || !name || durationDays === undefined) {
      return NextResponse.json(
        { error: "كود النشاط واسمه والمدة بالأيام مطلوبة" },
        { status: 400 }
      );
    }

    const dur = Number(durationDays);
    const prog = Number(progressPct ?? 0);
    const cost = Number(plannedCost ?? 0);
    const lead = Number(leadTimeAlertDays ?? 0);

    if (
      !Number.isInteger(dur) ||
      dur < 0 ||
      !Number.isInteger(prog) ||
      prog < 0 ||
      prog > 100 ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      !Number.isInteger(lead) ||
      lead < 0
    ) {
      return NextResponse.json(
        { error: "المدة ونسبة الإنجاز (0-100) والتكلفة ومدة التوريد غير صالحة" },
        { status: 400 }
      );
    }

    const parsedDeps = parseDependencies(dependencies);

    const created = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) throw new Error("PROJECT_NOT_FOUND");

      if (wbsId) {
        const wbs = await tx.wbsNode.findFirst({
          where: { id: wbsId, projectId, deletedAt: null },
        });
        if (!wbs) throw new Error("WBS_NOT_FOUND");
      }

      const existingActivities = await tx.scheduleActivity.findMany({
        where: { projectId },
      });

      const tempId = "00000000-0000-0000-0000-000000000999";
      // Validate CPM graph (dependencies + cycle detection) before saving
      calculateCpmSchedule([
        ...existingActivities.map((a) => ({
          id: a.id,
          name: a.name,
          durationDays: a.durationDays,
          dependencies: parseDependencies(a.dependenciesJson),
        })),
        {
          id: tempId,
          name: String(name).trim(),
          durationDays: dur,
          dependencies: parsedDeps,
        },
      ]);

      const activity = await tx.scheduleActivity.create({
        data: {
          tenantId,
          projectId,
          wbsId: wbsId || null,
          activityCode: String(activityCode).trim(),
          name: String(name).trim(),
          durationDays: dur,
          progressPct: prog,
          plannedCost: cost,
          leadTimeAlertDays: lead,
          dependenciesJson: parsedDeps as unknown as Prisma.InputJsonValue,
          createdBy: userId,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "CREATE",
        entity: "ScheduleActivity",
        entityId: activity.id,
        diffJson: { projectId, activityCode: activity.activityCode, durationDays: dur },
      });

      return activity;
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WBS_NOT_FOUND") {
      return NextResponse.json({ error: "عنصر WBS غير موجود" }, { status: 404 });
    }
    if (
      error instanceof Error &&
      (error.message.includes("Circular dependency") ||
        error.message.includes("Missing predecessor") ||
        error.message.includes("Self-dependency"))
    ) {
      return NextResponse.json(
        { error: `خطأ في اعتماديات الجدول الزمني: ${error.message}` },
        { status: 422 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "كود النشاط مستخدم مسبقاً في هذا المشروع" }, { status: 409 });
    }
    return handleApiError(
      error,
      "تعذر إضافة النشاط للجدول الزمني",
      "POST /api/projects/[id]/schedule error"
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      activityId,
      activityCode,
      name,
      wbsId,
      progressPct,
      durationDays,
      plannedCost,
      leadTimeAlertDays,
      dependencies,
    } = await req.json();

    if (!activityId) {
      return NextResponse.json({ error: "activityId مطلوب" }, { status: 400 });
    }
    if (
      progressPct !== undefined &&
      (!Number.isInteger(Number(progressPct)) ||
        Number(progressPct) < 0 ||
        Number(progressPct) > 100)
    ) {
      return NextResponse.json(
        { error: "نسبة الإنجاز يجب أن تكون بين 0 و 100" },
        { status: 400 }
      );
    }
    if (
      durationDays !== undefined &&
      (!Number.isInteger(Number(durationDays)) || Number(durationDays) < 0)
    ) {
      return NextResponse.json(
        { error: "المدة يجب أن تكون رقماً صحيحاً غير سالب" },
        { status: 400 }
      );
    }
    if (plannedCost !== undefined && (!Number.isFinite(Number(plannedCost)) || Number(plannedCost) < 0)) {
      return NextResponse.json({ error: "التكلفة المخططة يجب أن تكون غير سالبة" }, { status: 400 });
    }
    if (leadTimeAlertDays !== undefined && (!Number.isInteger(Number(leadTimeAlertDays)) || Number(leadTimeAlertDays) < 0)) {
      return NextResponse.json({ error: "مدة التوريد يجب أن تكون رقماً صحيحاً غير سالب" }, { status: 400 });
    }

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.scheduleActivity.findFirst({
        where: { id: activityId, projectId },
      });
      if (!existing) throw new Error("ACTIVITY_NOT_FOUND");

      const nextName = name !== undefined ? String(name).trim() : existing.name;
      const nextDur = durationDays !== undefined ? Number(durationDays) : existing.durationDays;
      const nextDeps = dependencies !== undefined ? parseDependencies(dependencies) : parseDependencies(existing.dependenciesJson);

      if (dependencies !== undefined || durationDays !== undefined) {
        const all = await tx.scheduleActivity.findMany({ where: { projectId } });
        calculateCpmSchedule(
          all.map((a) =>
            a.id === existing.id
              ? { id: a.id, name: nextName, durationDays: nextDur, dependencies: nextDeps }
              : {
                  id: a.id,
                  name: a.name,
                  durationDays: a.durationDays,
                  dependencies: parseDependencies(a.dependenciesJson),
                }
          )
        );
      }

      const next = await tx.scheduleActivity.update({
        where: { id: existing.id },
        data: {
          activityCode: activityCode !== undefined ? String(activityCode).trim() : existing.activityCode,
          name: nextName,
          wbsId: wbsId !== undefined ? wbsId || null : existing.wbsId,
          progressPct:
            progressPct !== undefined ? Number(progressPct) : existing.progressPct,
          durationDays: nextDur,
          plannedCost: plannedCost !== undefined ? Number(plannedCost) : existing.plannedCost,
          leadTimeAlertDays:
            leadTimeAlertDays !== undefined ? Number(leadTimeAlertDays) : existing.leadTimeAlertDays,
          dependenciesJson:
            dependencies !== undefined
              ? (nextDeps as unknown as Prisma.InputJsonValue)
              : existing.dependenciesJson ?? Prisma.JsonNull,
        },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "ScheduleActivity",
        entityId: existing.id,
        diffJson: { progressPct: next.progressPct, durationDays: next.durationDays, name: next.name },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "ACTIVITY_NOT_FOUND") {
      return NextResponse.json({ error: "النشاط غير موجود" }, { status: 404 });
    }
    if (
      error instanceof Error &&
      (error.message.includes("Circular dependency") ||
        error.message.includes("Missing predecessor") ||
        error.message.includes("Self-dependency"))
    ) {
      return NextResponse.json(
        { error: `خطأ في اعتماديات الجدول الزمني: ${error.message}` },
        { status: 422 }
      );
    }
    return handleApiError(
      error,
      "تعذر تحديث النشاط",
      "PATCH /api/projects/[id]/schedule error"
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("projects:write");
    await assertTenantLicenseWritable(tenantId);
    const activityId = req.nextUrl.searchParams.get("activityId");
    if (!activityId) {
      return NextResponse.json({ error: "activityId مطلوب" }, { status: 400 });
    }

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.scheduleActivity.findFirst({
        where: { id: activityId, projectId },
      });
      if (!existing) throw new Error("ACTIVITY_NOT_FOUND");

      // Clean dangling predecessor references in other activities inside the same project
      const otherActivities = await tx.scheduleActivity.findMany({
        where: { projectId, id: { not: existing.id } },
        select: { id: true, dependenciesJson: true },
      });
      for (const other of otherActivities) {
        const deps = parseDependencies(other.dependenciesJson);
        if (deps.some((d) => d.predecessorId === existing.id)) {
          const filtered = deps.filter((d) => d.predecessorId !== existing.id);
          await tx.scheduleActivity.update({
            where: { id: other.id },
            data: {
              dependenciesJson: filtered as unknown as Prisma.InputJsonValue,
            },
          });
        }
      }

      await tx.scheduleActivity.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "ScheduleActivity",
        entityId: existing.id,
        diffJson: { activityCode: existing.activityCode, name: existing.name },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "ACTIVITY_NOT_FOUND") {
      return NextResponse.json({ error: "النشاط غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر حذف النشاط",
      "DELETE /api/projects/[id]/schedule error"
    );
  }
}
