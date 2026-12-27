import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";
import { calculateSpaceGeometry } from "@/lib/math/estimation";
import { recordAuditLog } from "@/lib/audit";
import { assertTenantLicenseWritable } from "@/lib/licensing/guard";

export async function GET(req: NextRequest) {
  try {
    const { tenantId } = await requirePermission("boq:read");
    const projectId = req.nextUrl.searchParams.get("projectId");

    const spaces = await withTenant(tenantId, (tx) =>
      tx.projectSpace.findMany({
        where: projectId ? { projectId } : undefined,
        orderBy: [{ buildingName: "asc" }, { floorName: "asc" }, { unitName: "asc" }, { spaceName: "asc" }],
        include: { openings: true },
      })
    );

    const enriched = spaces.map((s) => ({
      ...s,
      geometry: calculateSpaceGeometry({
        lengthM: Number(s.lengthM),
        widthM: Number(s.widthM),
        heightM: Number(s.heightM),
        openings: s.openings.map((o) => ({
          label: o.label,
          openingType: o.openingType,
          widthM: Number(o.widthM),
          heightM: Number(o.heightM),
          count: o.count,
        })),
        manualFloorArea: s.manualFloorArea !== null ? Number(s.manualFloorArea) : undefined,
        manualWallArea: s.manualWallArea !== null ? Number(s.manualWallArea) : undefined,
        manualCeilingArea: s.manualCeilingArea !== null ? Number(s.manualCeilingArea) : undefined,
        areaAdjustmentReason: s.areaAdjustmentReason,
      }),
    }));

    return NextResponse.json(enriched);
  } catch (error) {
    return handleApiError(error, "تعذر جلب الفراغات الهندسية", "GET /api/estimation/spaces error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      projectId,
      buildingName,
      floorName,
      unitName,
      spaceName,
      spaceType,
      lengthM,
      widthM,
      heightM,
      manualFloorArea,
      manualWallArea,
      manualCeilingArea,
      areaAdjustmentReason,
      identicalCount,
      openings,
    } = await req.json();

    if (!projectId || !spaceName) {
      return NextResponse.json({ error: "المشروع واسم الفراغ مطلوبان" }, { status: 400 });
    }

    const copies = Math.max(1, Math.min(50, Math.floor(Number(identicalCount ?? 1) || 1)));

    // Validate geometry & openings before persisting
    let preGeo;
    try {
      preGeo = calculateSpaceGeometry({
        lengthM: Number(lengthM ?? 0),
        widthM: Number(widthM ?? 0),
        heightM: Number(heightM ?? 0),
        openings: Array.isArray(openings)
          ? openings.map(
              (op: { openingType?: string; label: string; widthM: number; heightM: number; count?: number }) => ({
                openingType: op.openingType || "DOOR",
                label: String(op.label || "فتحة").trim(),
                widthM: Number(op.widthM),
                heightM: Number(op.heightM),
                count: Number(op.count ?? 1),
              })
            )
          : [],
        manualFloorArea: manualFloorArea !== undefined && manualFloorArea !== "" ? Number(manualFloorArea) : undefined,
        manualWallArea: manualWallArea !== undefined && manualWallArea !== "" ? Number(manualWallArea) : undefined,
        manualCeilingArea: manualCeilingArea !== undefined && manualCeilingArea !== "" ? Number(manualCeilingArea) : undefined,
      });
    } catch (geoErr) {
      return NextResponse.json(
        { error: geoErr instanceof Error ? geoErr.message : "بيانات أبعاد الفراغ أو الفتحات غير صالحة" },
        { status: 400 }
      );
    }

    if (preGeo.hasGeometryConflict) {
      return NextResponse.json(
        { error: preGeo.geometryWarnings[0] ?? "تعارض هندسي: مساحة الفتحات تتجاوز مساحة الجدران" },
        { status: 400 }
      );
    }

    const created = await withTenant(tenantId, async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, deletedAt: null } });
      if (!project) throw new Error("PROJECT_NOT_FOUND");

      const baseName = String(spaceName).trim();
      const openingsData = Array.isArray(openings)
        ? openings
            .filter((op: { count?: number }) => Number(op.count ?? 0) > 0)
            .map(
              (op: { openingType?: string; label: string; widthM: number; heightM: number; count?: number }) => ({
                tenantId,
                openingType: op.openingType || "DOOR",
                label: String(op.label || "فتحة").trim(),
                widthM: Number(op.widthM),
                heightM: Number(op.heightM),
                count: Number(op.count ?? 1),
              })
            )
        : [];

      const createdSpaces = [];
      for (let i = 1; i <= copies; i++) {
        const finalName = copies > 1 ? `${baseName} #${i}` : baseName;
        const space = await tx.projectSpace.create({
          data: {
            tenantId,
            projectId,
            buildingName: buildingName || "المبنى الرئيسي",
            floorName: floorName || "الدور الأرضي",
            unitName: unitName || "وحدة 1",
            spaceName: finalName,
            spaceType: spaceType || "ROOM",
            lengthM: Number(lengthM ?? 0),
            widthM: Number(widthM ?? 0),
            heightM: Number(heightM ?? 0),
            manualFloorArea: manualFloorArea !== undefined && manualFloorArea !== "" ? Number(manualFloorArea) : null,
            manualWallArea: manualWallArea !== undefined && manualWallArea !== "" ? Number(manualWallArea) : null,
            manualCeilingArea: manualCeilingArea !== undefined && manualCeilingArea !== "" ? Number(manualCeilingArea) : null,
            areaAdjustmentReason: areaAdjustmentReason ? String(areaAdjustmentReason).trim() : null,
            openings: openingsData.length > 0 ? { create: openingsData } : undefined,
          },
          include: { openings: true },
        });
        createdSpaces.push(space);
      }

      await recordAuditLog(tx, {
        tenantId,
        userId: userId === "system" ? null : userId,
        action: "CREATE",
        entity: "ProjectSpace",
        entityId: createdSpaces[0].id,
        diffJson: { projectId, spaceName: baseName, identicalCount: copies },
      });

      return copies === 1
        ? createdSpaces[0]
        : { ...createdSpaces[0], createdCount: copies, spaces: createdSpaces };
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") {
      return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر إضافة الفراغ", "POST /api/estimation/spaces error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const {
      spaceId,
      buildingName,
      floorName,
      unitName,
      spaceName,
      spaceType,
      lengthM,
      widthM,
      heightM,
      manualFloorArea,
      manualWallArea,
      manualCeilingArea,
      areaAdjustmentReason,
      openings,
    } = await req.json();

    if (!spaceId) return NextResponse.json({ error: "spaceId مطلوب" }, { status: 400 });

    const updated = await withTenant(tenantId, async (tx) => {
      const existing = await tx.projectSpace.findFirst({
        where: { id: spaceId },
        include: { openings: true },
      });
      if (!existing) throw new Error("SPACE_NOT_FOUND");

      const nextL = lengthM !== undefined ? Number(lengthM) : Number(existing.lengthM);
      const nextW = widthM !== undefined ? Number(widthM) : Number(existing.widthM);
      const nextH = heightM !== undefined ? Number(heightM) : Number(existing.heightM);
      const nextMF = manualFloorArea !== undefined ? (manualFloorArea === "" || manualFloorArea === null ? null : Number(manualFloorArea)) : (existing.manualFloorArea !== null ? Number(existing.manualFloorArea) : null);
      const nextMW = manualWallArea !== undefined ? (manualWallArea === "" || manualWallArea === null ? null : Number(manualWallArea)) : (existing.manualWallArea !== null ? Number(existing.manualWallArea) : null);
      const nextMC = manualCeilingArea !== undefined ? (manualCeilingArea === "" || manualCeilingArea === null ? null : Number(manualCeilingArea)) : (existing.manualCeilingArea !== null ? Number(existing.manualCeilingArea) : null);

      const candidateOpenings = Array.isArray(openings)
        ? openings.map(
            (o: { openingType?: string; label?: string; widthM: number; heightM: number; count?: number }) => ({
              openingType: o.openingType || "DOOR",
              label: String(o.label || "فتحة").trim(),
              widthM: Number(o.widthM),
              heightM: Number(o.heightM),
              count: Number(o.count ?? 1),
            })
          )
        : existing.openings.map((o) => ({
            label: o.label,
            openingType: o.openingType,
            widthM: Number(o.widthM),
            heightM: Number(o.heightM),
            count: o.count,
          }));

      const geo = calculateSpaceGeometry({
        lengthM: nextL,
        widthM: nextW,
        heightM: nextH,
        openings: candidateOpenings,
        manualFloorArea: nextMF ?? undefined,
        manualWallArea: nextMW ?? undefined,
        manualCeilingArea: nextMC ?? undefined,
      });

      if (geo.hasGeometryConflict) {
        throw new Error(`GEOMETRY_CONFLICT:${geo.geometryWarnings[0]}`);
      }

      if (Array.isArray(openings)) {
        await tx.spaceOpening.deleteMany({ where: { spaceId: existing.id } });
      }

      const next = await tx.projectSpace.update({
        where: { id: existing.id },
        data: {
          buildingName: buildingName !== undefined ? String(buildingName).trim() : existing.buildingName,
          floorName: floorName !== undefined ? String(floorName).trim() : existing.floorName,
          unitName: unitName !== undefined ? String(unitName).trim() : existing.unitName,
          spaceName: spaceName !== undefined ? String(spaceName).trim() : existing.spaceName,
          spaceType: spaceType !== undefined ? String(spaceType).trim() : existing.spaceType,
          lengthM: nextL,
          widthM: nextW,
          heightM: nextH,
          manualFloorArea: nextMF,
          manualWallArea: nextMW,
          manualCeilingArea: nextMC,
          areaAdjustmentReason: areaAdjustmentReason !== undefined ? (areaAdjustmentReason ? String(areaAdjustmentReason).trim() : null) : existing.areaAdjustmentReason,
          openings: Array.isArray(openings)
            ? {
                create: candidateOpenings
                  .filter((o) => o.count > 0)
                  .map((o) => ({
                    tenantId,
                    openingType: o.openingType,
                    label: o.label,
                    widthM: o.widthM,
                    heightM: o.heightM,
                    count: o.count,
                  })),
              }
            : undefined,
        },
        include: { openings: true },
      });

      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "UPDATE",
        entity: "ProjectSpace",
        entityId: existing.id,
        diffJson: { spaceName: next.spaceName, lengthM: nextL, widthM: nextW, heightM: nextH },
      });

      return next;
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === "SPACE_NOT_FOUND") {
      return NextResponse.json({ error: "الفراغ غير موجود" }, { status: 404 });
    }
    if (error instanceof Error && error.message.startsWith("GEOMETRY_CONFLICT:")) {
      return NextResponse.json({ error: error.message.slice("GEOMETRY_CONFLICT:".length) }, { status: 400 });
    }
    return handleApiError(error, "تعذر تحديث الفراغ", "PATCH /api/estimation/spaces error");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { tenantId, userId } = await requirePermission("boq:write");
    await assertTenantLicenseWritable(tenantId);
    const spaceId = req.nextUrl.searchParams.get("spaceId");
    if (!spaceId) return NextResponse.json({ error: "spaceId مطلوب" }, { status: 400 });

    await withTenant(tenantId, async (tx) => {
      const existing = await tx.projectSpace.findFirst({ where: { id: spaceId } });
      if (!existing) throw new Error("SPACE_NOT_FOUND");
      await tx.projectSpace.delete({ where: { id: existing.id } });
      await recordAuditLog(tx, {
        tenantId,
        userId,
        action: "DELETE",
        entity: "ProjectSpace",
        entityId: existing.id,
        diffJson: { spaceName: existing.spaceName },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "SPACE_NOT_FOUND") {
      return NextResponse.json({ error: "الفراغ غير موجود" }, { status: 404 });
    }
    return handleApiError(error, "تعذر حذف الفراغ", "DELETE /api/estimation/spaces error");
  }
}
