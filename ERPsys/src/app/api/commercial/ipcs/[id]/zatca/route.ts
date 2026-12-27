import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { buildZatcaUblXml } from "@/lib/zatca/ubl";
import { toDecimal } from "@/lib/math/calculations";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: ipcId } = await context.params;
    const { tenantId } = await requirePermission("commercial:read");

    const data = await withTenant(tenantId, async (tx) => {
      const [ipc, tenant] = await Promise.all([
        tx.ipc.findFirst({
          where: { id: ipcId },
          include: {
            contract: {
              include: {
                party: { select: { name: true, taxNumber: true } },
                project: { select: { name: true } },
              },
            },
          },
        }),
        tx.tenant.findUnique({
          where: { id: tenantId },
          select: { name: true, currency: true, vatRate: true },
        }),
      ]);
      if (!ipc) return null;
      return { ipc, tenant };
    });

    if (!data) {
      return NextResponse.json({ error: "المستخلص غير موجود" }, { status: 404 });
    }

    const { ipc, tenant } = data;
    const taxableBase = toDecimal(ipc.grossAmount.toString()).minus(
      toDecimal(ipc.advanceRecovery.toString())
    );
    const issueDate = ipc.periodTo.toISOString().slice(0, 10);

    const xml = buildZatcaUblXml({
      invoiceId: ipc.ipcNo,
      issueDate,
      currency: tenant?.currency ?? "SAR",
      sellerName: ipc.contract.party.name,
      sellerVatNumber: ipc.contract.party.taxNumber || "300000000000003",
      buyerName: tenant?.name ?? "شركة المقاولات",
      taxableAmount: taxableBase.toString(),
      vatRatePct: tenant?.vatRate?.toString() ?? "0.15",
      vatAmount: ipc.vatAmount.toString(),
      totalWithVat: ipc.netAmount.toString(),
      description: `مستخلص ${ipc.ipcNo} — ${ipc.contract.title} (${ipc.contract.project.name})`,
    });

    const safeName = ipc.ipcNo.replace(/[^A-Za-z0-9_-]/g, "_");
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="ZATCA-${safeName}.xml"`,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "تعذر توليد فاتورة ZATCA XML",
      "GET /api/commercial/ipcs/[id]/zatca error"
    );
  }
}
