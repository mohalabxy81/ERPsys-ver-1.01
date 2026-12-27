import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { buildPrimaveraXer } from "@/lib/schedule/primavera";
import type { CpmDependency } from "@/lib/math/cpm";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

const KNOWN_PRIMAVERA_PATHS = [
  "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional\\PM.exe",
  "C:\\Program Files (x86)\\Oracle\\Primavera P6\\P6 Professional\\PM.exe",
  "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional R23.12\\PM.exe",
  "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional R22.12\\PM.exe",
  "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional R21.12\\PM.exe",
  "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional R20.12\\PM.exe",
  "C:\\Program Files (x86)\\Primavera\\Project Management\\PM.exe",
];

const ALLOWED_EXE_PATTERN = /^(pm|p6|primavera[a-z0-9._-]*)\.exe$/i;

function detectInstalledPrimavera(): string[] {
  return KNOWN_PRIMAVERA_PATHS.filter((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

function parseDeps(raw: unknown): CpmDependency[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d) => d && typeof d === "object" && "predecessorId" in d)
    .map((d: { predecessorId: string; type?: string; lagDays?: number }) => ({
      predecessorId: String(d.predecessorId),
      type: d.type === "SS" || d.type === "FF" || d.type === "SF" ? d.type : "FS",
      lagDays: Number(d.lagDays ?? 0),
    }));
}

function isCloudDeployment(): boolean {
  return process.env.DEPLOYMENT_MODE?.trim().toUpperCase() === "CLOUD";
}

export async function GET() {
  if (isCloudDeployment()) {
    return NextResponse.json(
      { error: "Not Found: تشغيل Primavera المحلي معطل في بيئة السحابة (CLOUD)." },
      { status: 404 }
    );
  }
  try {
    await requirePermission("projects:read");
    const detected = detectInstalledPrimavera();
    return NextResponse.json({
      detectedPaths: detected,
      defaultSuggestedPath: detected[0] ?? KNOWN_PRIMAVERA_PATHS[0],
      exportFolder: path.join(os.tmpdir(), "erpsys-primavera"),
    });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر فحص مسار برنامج Primavera",
      "GET /api/projects/[id]/schedule/primavera/launch error"
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (isCloudDeployment()) {
    return NextResponse.json(
      { error: "Not Found: تشغيل Primavera المحلي معطل في بيئة السحابة (CLOUD)." },
      { status: 404 }
    );
  }
  try {
    const { id: projectId } = await context.params;
    const { tenantId } = await requirePermission("projects:read");
    await assertTenantLicenseWritable(tenantId);
    const body = await req.json().catch(() => ({}));
    const requestedExe = String(body.executablePath ?? "").trim();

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
          include: { wbs: { select: { code: true } } },
        }),
      ]);
      return { project, wbsNodes, activities };
    });

    if (!data) {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }

    const wbsCodeById = new Map(data.wbsNodes.map((w) => [w.id, w.code]));
    const actCodeById = new Map(data.activities.map((a) => [a.id, a.activityCode]));

    const xer = buildPrimaveraXer({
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
        dependencies: parseDeps(a.dependenciesJson)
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
    });

    const outDir = path.join(os.tmpdir(), "erpsys-primavera");
    fs.mkdirSync(outDir, { recursive: true });
    const safeCode = data.project.code.replace(/[^a-zA-Z0-9_-]/g, "_");
    const xerPath = path.join(outDir, `${safeCode}-primavera.xer`);
    fs.writeFileSync(xerPath, xer, "utf8");

    const detected = detectInstalledPrimavera();
    const targetExe = requestedExe || detected[0] || "";

    if (!targetExe) {
      return NextResponse.json({
        launched: false,
        xerPath,
        downloadUrl: `/api/projects/${projectId}/schedule/primavera?format=xer`,
        message:
          "تم تجهيز ملف Primavera (.xer) بنجاح، لكن لم يتم العثور على مسار برنامج Primavera P6 تلقائياً على الجهاز. حدد مسار PM.exe أو قم بتحميل الملف واستيراده من File → Import → Primavera PM (XER).",
      });
    }

    const exeBase = path.basename(targetExe);
    if (!ALLOWED_EXE_PATTERN.test(exeBase)) {
      return NextResponse.json(
        {
          error:
            "لأسباب أمنية، يُسمح فقط بتشغيل الملف التنفيذي لبرنامج Primavera (مثل PM.exe أو P6.exe).",
        },
        { status: 400 }
      );
    }

    if (!fs.existsSync(targetExe)) {
      return NextResponse.json({
        launched: false,
        xerPath,
        downloadUrl: `/api/projects/${projectId}/schedule/primavera?format=xer`,
        message: `تم تصدير الملف إلى: ${xerPath} — ولكن المسار "${targetExe}" غير موجود على هذا الجهاز. يرجى التأكد من تثبيت Primavera P6 أو تحميل ملف .xer يدوياً.`,
      });
    }

    const child = spawn(targetExe, [xerPath], {
      detached: true,
      stdio: "ignore",
      shell: false,
    });
    child.unref();

    return NextResponse.json({
      launched: true,
      executablePath: targetExe,
      xerPath,
      downloadUrl: `/api/projects/${projectId}/schedule/primavera?format=xer`,
      message: `تم تصدير البيانات وفتح برنامج Primavera P6 تلقائياً (${exeBase}) بالملف: ${xerPath}`,
    });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر تشغيل برنامج Primavera P6",
      "POST /api/projects/[id]/schedule/primavera/launch error"
    );
  }
}
