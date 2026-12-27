import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { requireRecentMfaStepUp } from "@/lib/auth/mfa";
import { handleApiError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import {
  encryptSensitiveFieldsDeep,
  maskSensitiveFieldsDeep,
} from "@/lib/security/vault";

const ALLOWED_MODULES = new Set([
  "projects",
  "financial",
  "procurement",
  "inventory",
  "notifications",
  "integrations",
  "security",
  "appearance",
]);

function mergeObjects(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...existing };
  for (const [k, v] of Object.entries(incoming)) {
    if (v === undefined) continue;
    out[k] = v;
  }
  return out;
}

export async function GET() {
  try {
    const { tenantId } = await requirePermission("admin:manage");
    const tenant = await withTenant(tenantId, (tx) =>
      tx.tenant.findUnique({ where: { id: tenantId }, select: { settingsJson: true } })
    );
    const raw = (tenant?.settingsJson as Record<string, unknown> | null) ?? {};
    const maskedModules: Record<string, unknown> = {};
    for (const mod of ALLOWED_MODULES) {
      maskedModules[mod] = maskSensitiveFieldsDeep((raw[mod] as Record<string, unknown> | undefined) ?? {});
    }
    return NextResponse.json({ modules: maskedModules });
  } catch (error) {
    return handleApiError(error, "تعذر جلب إعدادات الوحدات", "GET /api/settings/modules");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("admin:manage");
    const body = (await req.json()) as { module?: string; values?: Record<string, unknown> };
    const mod = String(body.module ?? "");
    if (!ALLOWED_MODULES.has(mod) || !body.values || typeof body.values !== "object") {
      return NextResponse.json({ error: "اسم الوحدة أو القيم غير صالحة" }, { status: 400 });
    }
    if (mod === "security" || mod === "integrations") {
      await requireRecentMfaStepUp(tenantId, userId);
    }

    const encryptedValues = encryptSensitiveFieldsDeep(body.values) as Record<string, unknown>;

    const saved = await withTenant(tenantId, async (tx) => {
      const current = await tx.tenant.findUnique({ where: { id: tenantId }, select: { settingsJson: true } });
      const prevRoot = (current?.settingsJson as Record<string, unknown> | null) ?? {};
      const prevMod = (prevRoot[mod] as Record<string, unknown> | undefined) ?? {};
      const nextMod = mergeObjects(prevMod, encryptedValues);
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          settingsJson: { ...prevRoot, [mod]: nextMod } as unknown as Prisma.InputJsonValue,
        },
      });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: `Settings:${mod}`,
        entityId: tenantId,
        diffJson: { keysUpdated: Object.keys(encryptedValues) },
      });
      return maskSensitiveFieldsDeep(nextMod);
    });

    return NextResponse.json({ module: mod, values: saved });
  } catch (error) {
    return handleApiError(error, "تعذر حفظ إعدادات الوحدة", "PATCH /api/settings/modules");
  }
}
