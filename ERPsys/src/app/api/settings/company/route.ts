import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { sanitizeText as sanitizeString } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const tenant = await withTenant(tenantId, (tx) =>
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          slug: true,
          name: true,
          countryCode: true,
          currency: true,
          vatRate: true,
          planTier: true,
          maxUsers: true,
          maxProjects: true,
          settingsJson: true,
          createdAt: true,
          updatedAt: true,
        },
      })
    );
    if (!tenant) return NextResponse.json({ error: "الشركة غير موجودة" }, { status: 404 });
    const rawSettings = (tenant.settingsJson as Record<string, unknown> | null) ?? {};
    return NextResponse.json({
      ...tenant,
      vatRate: Number(tenant.vatRate),
      companyProfile: (rawSettings.companyProfile as Record<string, unknown> | undefined) ?? {},
    });
  } catch (error) {
    return handleApiError(error, "تعذر جلب ملف الشركة", "GET /api/settings/company");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as Record<string, unknown>;
    const name = body.name ? sanitizeString(String(body.name), 160) : undefined;
    const countryCode = body.countryCode ? sanitizeString(String(body.countryCode), 4).toUpperCase() : undefined;
    const currency = body.currency ? sanitizeString(String(body.currency), 4).toUpperCase() : undefined;
    const vatRate = body.vatRate !== undefined ? Number(body.vatRate) : undefined;
    if (vatRate !== undefined && (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 1)) {
      return NextResponse.json({ error: "نسبة الضريبة يجب أن تكون بين 0 و 1" }, { status: 400 });
    }

    const incomingProfile =
      body.companyProfile && typeof body.companyProfile === "object"
        ? (body.companyProfile as Record<string, unknown>)
        : {};
    const sanitizedProfile = {
      crNumber: sanitizeString(String(incomingProfile.crNumber ?? ""), 60),
      vatNumber: sanitizeString(String(incomingProfile.vatNumber ?? ""), 60),
      phone: sanitizeString(String(incomingProfile.phone ?? ""), 40),
      email: sanitizeString(String(incomingProfile.email ?? ""), 120),
      address: sanitizeString(String(incomingProfile.address ?? ""), 300),
      city: sanitizeString(String(incomingProfile.city ?? ""), 80),
      website: sanitizeString(String(incomingProfile.website ?? ""), 160),
      fiscalYearStart: sanitizeString(String(incomingProfile.fiscalYearStart ?? "01-01"), 10),
    };

    const updated = await withTenant(tenantId, async (tx) => {
      const current = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!current) throw new Error("NOT_FOUND");
      const prevSettings = (current.settingsJson as Record<string, unknown> | null) ?? {};
      const next = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          ...(name ? { name } : {}),
          ...(countryCode ? { countryCode } : {}),
          ...(currency ? { currency } : {}),
          ...(vatRate !== undefined ? { vatRate } : {}),
          settingsJson: { ...prevSettings, companyProfile: sanitizedProfile },
        },
        select: {
          id: true,
          slug: true,
          name: true,
          countryCode: true,
          currency: true,
          vatRate: true,
          updatedAt: true,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "CompanyProfile",
        entityId: tenantId,
        diffJson: { name, countryCode, currency, vatRate },
      });
      return { ...next, vatRate: Number(next.vatRate), companyProfile: sanitizedProfile };
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error, "تعذر تحديث ملف الشركة", "PATCH /api/settings/company");
  }
}
