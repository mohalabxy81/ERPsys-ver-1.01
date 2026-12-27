import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { parseBoqFromExcelBuffer } from "@/lib/excel/safe-excel";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "ملف Excel مطلوب" }, { status: 400 });
    }
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".xls")) {
      return NextResponse.json({ error: "يُسمح فقط بملفات Excel (.xlsx / .xls)" }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "حجم الملف يجب أن لا يتجاوز 10 ميجابايت" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const rows = await parseBoqFromExcelBuffer(Buffer.from(arrayBuffer));

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "لم يتم العثور على بنود صالحة في الملف" },
        { status: 400 }
      );
    }

    const createdCount = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");
      const result = await tx.boqItem.createMany({
        data: rows.map((r) => ({
          tenantId,
          projectId,
          itemNo: r.itemNo,
          description: r.description,
          unit: r.unit,
          qty: r.qty,
          unitRate: r.unitRate,
          totalAmount: r.totalAmount,
          costCode: r.costCode,
          createdBy: userId,
          updatedBy: userId,
        })),
      });

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "BoqImport",
        entityId: projectId,
        diffJson: { importedRows: result.count },
      });

      return result.count;
    });

    return NextResponse.json({ imported: createdCount }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر استيراد ملف المقايسة", "POST /api/projects/[id]/boq/import error");
  }
}
