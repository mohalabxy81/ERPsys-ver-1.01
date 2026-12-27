import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateCpmSchedule, type CpmDependency } from "@/lib/math/cpm";
import { recordAuditLog } from "@/lib/audit";
import {
  buildPrimaveraExcelBuffer,
  buildPrimaveraXer,
  parsePrimaveraExcelBuffer,
  parsePrimaveraXer,
  type PrimaveraActivityRow,
  type PrimaveraWbsRow,
} from "@/lib/schedule/primavera";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

function parseDependencies(raw: unknown): CpmDependency[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d) => d && typeof d === "object" && "predecessorId" in d)
    .map((d: { predecessorId: string; type?: string; lagDays?: number }) => ({
      predecessorId: String(d.predecessorId),
      type: d.type === "SS" || d.type === "FF" || d.type === "SF" ? d.type : "FS",
      lagDays: Number(d.lagDays ?? 0),
    }));
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("projects:read");
    const format = (req.nextUrl.searchParams.get("format") || "xlsx").toLowerCase();

    const data = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        select: { id: true, code: true, name: true, startDate: true },
      });
      if (!project) return null;

      const [wbsNodes, activities] = await Promise.all([
        tx.wbsNode.findMany({
          where: { projectId, deletedAt: null },
          orderBy: { code: "asc" },
        }),
        tx.scheduleActivity.findMany({
          where: { projectId },
          orderBy: { activityCode: "asc" },
          include: { wbs: { select: { code: true, name: true } } },
        }),
      ]);

      return { project, wbsNodes, activities };
    });

    if (!data) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    const wbsCodeById = new Map(data.wbsNodes.map((w) => [w.id, w.code]));
    const actCodeById = new Map(data.activities.map((a) => [a.id, a.activityCode]));

    const payload = {
      projectCode: data.project.code,
      projectName: data.project.name,
      startDateIso: data.project.startDate?.toISOString().slice(0, 10),
      wbsNodes: data.wbsNodes.map((w) => ({
        code: w.code,
        name: w.name,
        level: w.level,
        parentCode: w.parentId ? wbsCodeById.get(w.parentId) : undefined,
      })),
      activities: data.activities.map((a) => ({
        activityCode: a.activityCode,
        name: a.name,
        wbsCode: a.wbs?.code,
        durationDays: a.durationDays,
        plannedCost: Number(a.plannedCost),
        leadTimeAlertDays: a.leadTimeAlertDays,
        progressPct: a.progressPct,
        dependencies: parseDependencies(a.dependenciesJson)
          .map((d) => {
            const predCode = actCodeById.get(d.predecessorId);
            return predCode
              ? {
                  predecessorCode: predCode,
                  type: d.type ?? "FS",
                  lagDays: d.lagDays ?? 0,
                }
              : null;
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x)),
      })),
    };

    if (format === "xer") {
      const xerContent = buildPrimaveraXer(payload);
      return new NextResponse(xerContent, {
        headers: {
          "Content-Type": "application/octet-stream; charset=utf-8",
          "Content-Disposition": `attachment; filename="${data.project.code}-primavera.xer"`,
        },
      });
    }

    const buf = await buildPrimaveraExcelBuffer(payload);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${data.project.code}-primavera.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر تصدير الجدول الزمني بصيغة Primavera",
      "GET /api/projects/[id]/schedule/primavera error"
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

    let wbsToEnsure: PrimaveraWbsRow[] = [];
    let activitiesToImport: PrimaveraActivityRow[] = [];
    let replaceExisting = false;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      replaceExisting = formData.get("replaceExisting") === "true";
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "يرجى إرفاق ملف Excel (.xlsx) أو Primavera (.xer)" },
          { status: 400 }
        );
      }
      if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: "حجم الملف يجب أن لا يتجاوز 10 ميجابايت" },
          { status: 400 }
        );
      }
      const fname = file.name.toLowerCase();
      if (!fname.endsWith(".xer") && !fname.endsWith(".xlsx") && !fname.endsWith(".xls")) {
        return NextResponse.json(
          { error: "يُسمح فقط بملفات Primavera (.xer) أو Excel (.xlsx)" },
          { status: 400 }
        );
      }
      if (fname.endsWith(".xer")) {
        const parsed = parsePrimaveraXer(await file.text());
        wbsToEnsure = parsed.wbsNodes;
        activitiesToImport = parsed.activities;
      } else {
        const buf = Buffer.from(await file.arrayBuffer());
        const parsed = await parsePrimaveraExcelBuffer(buf);
        wbsToEnsure = parsed.wbsNodes;
        activitiesToImport = parsed.activities;
      }
    } else {
      const body = await req.json();
      replaceExisting = Boolean(body.replaceExisting);
      if (body.rootWbs) {
        wbsToEnsure.push({
          code: String(body.rootWbs.code),
          name: String(body.rootWbs.name),
          level: Number(body.rootWbs.level ?? 1),
        });
      }
      if (Array.isArray(body.wbsNodes)) {
        for (const w of body.wbsNodes) {
          wbsToEnsure.push({
            code: String(w.code),
            name: String(w.name),
            level: Number(w.level ?? 2),
            parentCode: w.parentCode ? String(w.parentCode) : undefined,
          });
        }
      }
      if (Array.isArray(body.activities)) {
        activitiesToImport = body.activities.map((a: PrimaveraActivityRow) => ({
          activityCode: String(a.activityCode).trim(),
          name: String(a.name).trim(),
          wbsCode: a.wbsCode ? String(a.wbsCode).trim() : undefined,
          durationDays: Math.max(0, Math.round(Number(a.durationDays ?? 0))),
          plannedCost: Math.max(0, Number(a.plannedCost ?? 0) || 0),
          leadTimeAlertDays: Math.max(
            0,
            Math.round(Number(a.leadTimeAlertDays ?? 0) || 0)
          ),
          progressPct: Math.min(
            100,
            Math.max(0, Math.round(Number(a.progressPct ?? 0) || 0))
          ),
          dependencies: Array.isArray(a.dependencies) ? a.dependencies : [],
        }));
      }
    }

    if (activitiesToImport.length === 0) {
      return NextResponse.json(
        { error: "لا توجد أنشطة صالحة للاستيراد" },
        { status: 400 }
      );
    }

    // Validate CPM graph before writing to DB
    const codeSet = new Set(activitiesToImport.map((a) => a.activityCode));
    const cpmCheck = calculateCpmSchedule(
      activitiesToImport.map((a) => ({
        id: a.activityCode,
        name: a.name,
        durationDays: a.durationDays,
        dependencies: a.dependencies
          .filter(
            (d) =>
              codeSet.has(d.predecessorCode) && d.predecessorCode !== a.activityCode
          )
          .map((d) => ({
            predecessorId: d.predecessorCode,
            type: d.type,
            lagDays: d.lagDays,
          })),
      }))
    );

    const result = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });
      if (!project) throw new Error("PROJECT_NOT_FOUND");

      if (replaceExisting) {
        await tx.scheduleActivity.deleteMany({ where: { projectId } });
      }

      // 1. Upsert WBS nodes (parents first)
      const wbsCodeToId = new Map<string, string>();
      const existingWbs = await tx.wbsNode.findMany({
        where: { projectId, deletedAt: null },
      });
      for (const w of existingWbs) {
        wbsCodeToId.set(w.code, w.id);
      }

      const sortedWbs = [...wbsToEnsure].sort((a, b) => a.level - b.level);
      for (const w of sortedWbs) {
        const parentId = w.parentCode
          ? (wbsCodeToId.get(w.parentCode) ?? null)
          : null;
        const existingId = wbsCodeToId.get(w.code);
        if (existingId) {
          await tx.wbsNode.update({
            where: { id: existingId },
            data: { name: w.name, level: w.level, parentId },
          });
        } else {
          const createdWbs = await tx.wbsNode.create({
            data: {
              tenantId,
              projectId,
              code: w.code,
              name: w.name,
              level: w.level,
              parentId,
            },
          });
          wbsCodeToId.set(w.code, createdWbs.id);
        }
      }

      // 2. Upsert activities first without dependencies to obtain real UUIDs
      const codeToUuid = new Map<string, string>();
      const existingActs = await tx.scheduleActivity.findMany({
        where: { projectId },
        select: { id: true, activityCode: true },
      });
      for (const a of existingActs) {
        codeToUuid.set(a.activityCode, a.id);
      }

      for (const act of activitiesToImport) {
        const wbsId = act.wbsCode ? (wbsCodeToId.get(act.wbsCode) ?? null) : null;
        const existingId = codeToUuid.get(act.activityCode);
        if (existingId) {
          await tx.scheduleActivity.update({
            where: { id: existingId },
            data: {
              name: act.name,
              wbsId,
              durationDays: act.durationDays,
              plannedCost: act.plannedCost ?? 0,
              leadTimeAlertDays: act.leadTimeAlertDays ?? 0,
              progressPct: act.progressPct ?? 0,
            },
          });
        } else {
          const createdAct = await tx.scheduleActivity.create({
            data: {
              tenantId,
              projectId,
              wbsId,
              activityCode: act.activityCode,
              name: act.name,
              durationDays: act.durationDays,
              plannedCost: act.plannedCost ?? 0,
              leadTimeAlertDays: act.leadTimeAlertDays ?? 0,
              progressPct: act.progressPct ?? 0,
              dependenciesJson: [] as unknown as Prisma.InputJsonValue,
              createdBy: userId,
            },
          });
          codeToUuid.set(act.activityCode, createdAct.id);
        }
      }

      // 3. Update dependencies using resolved UUIDs
      for (const act of activitiesToImport) {
        const actId = codeToUuid.get(act.activityCode);
        if (!actId) continue;
        const resolvedDeps = act.dependencies
          .map((d) => {
            const predUuid = codeToUuid.get(d.predecessorCode);
            if (!predUuid || predUuid === actId) return null;
            return {
              predecessorId: predUuid,
              type: d.type,
              lagDays: d.lagDays,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        await tx.scheduleActivity.update({
          where: { id: actId },
          data: {
            dependenciesJson: resolvedDeps as unknown as Prisma.InputJsonValue,
          },
        });
      }

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "IMPORT",
        entity: "ScheduleActivity",
        entityId: projectId,
        diffJson: {
          importedActivities: activitiesToImport.length,
          wbsCount: wbsToEnsure.length,
          projectDuration: cpmCheck.projectDuration,
        },
      });

      return {
        importedCount: activitiesToImport.length,
        wbsCount: wbsToEnsure.length,
        projectDuration: cpmCheck.projectDuration,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(
      error,
      "تعذر استيراد الجدول الزمني",
      "POST /api/projects/[id]/schedule/primavera error"
    );
  }
}
