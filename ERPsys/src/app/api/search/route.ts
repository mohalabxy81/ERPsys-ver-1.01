import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant";
import { getRolePermissionSet } from "@/lib/auth/rbac";
import { handleApiError } from "@/lib/api-error";

export interface GlobalSearchItem {
  type: string;
  typeLabel: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export async function GET(req: NextRequest) {
  try {
    const { tenantId, roleId } = await getSessionContext();
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();

    if (q.length < 2) {
      return NextResponse.json({ query: q, results: [] });
    }

    // Load role permissions in ONE query so each entity search is strictly RBAC-gated.
    const perms = await getRolePermissionSet(tenantId, roleId);
    const canProjects = perms.has("projects:read");
    const canBoq = perms.has("boq:read");
    const canProcurement = perms.has("procurement:read");
    const canInventory = perms.has("inventory:read");
    const canParties = perms.has("parties:read");
    const canCommercial = perms.has("commercial:read");

    if (
      !canProjects &&
      !canBoq &&
      !canProcurement &&
      !canInventory &&
      !canParties &&
      !canCommercial
    ) {
      return NextResponse.json({ query: q, results: [] });
    }

    const results = await withTenant(tenantId, async (tx) => {
      const [
        projects,
        boqItems,
        products,
        specs,
        categories,
        brands,
        materials,
        parties,
        workRates,
        purchaseOrders,
        wbsNodes,
        scheduleActivities,
        contracts,
        ipcs,
      ] = await Promise.all([
        canProjects
          ? tx.project.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { location: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, code: true, name: true, location: true },
            })
          : Promise.resolve([]),
        canBoq
          ? tx.boqItem.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { itemNo: { contains: q, mode: "insensitive" } },
                  { description: { contains: q, mode: "insensitive" } },
                  { costCode: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: {
                id: true,
                projectId: true,
                itemNo: true,
                description: true,
                costCode: true,
                unit: true,
                unitRate: true,
              },
            })
          : Promise.resolve([]),
        canProcurement
          ? tx.commercialProduct.findMany({
              where: {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { nameEn: { contains: q, mode: "insensitive" } },
                  { manufacturerSku: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 6,
              include: { brand: { select: { name: true } }, spec: { select: { name: true } } },
            })
          : Promise.resolve([]),
        canProcurement
          ? tx.materialSpec.findMany({
              where: {
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { nameEn: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, code: true, name: true, baseUnit: true },
            })
          : Promise.resolve([]),
        canProcurement
          ? tx.materialCategory.findMany({
              where: {
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { gs1GpcCode: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, code: true, name: true },
            })
          : Promise.resolve([]),
        canProcurement
          ? tx.brand.findMany({
              where: {
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { manufacturer: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 4,
              select: { id: true, code: true, name: true, manufacturer: true },
            })
          : Promise.resolve([]),
        canInventory
          ? tx.material.findMany({
              where: {
                OR: [
                  { sku: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { category: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 6,
              select: { id: true, sku: true, name: true, category: true, stockQty: true, unit: true },
            })
          : Promise.resolve([]),
        canParties
          ? tx.party.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                  { tradeName: { contains: q, mode: "insensitive" } },
                  { specialty: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, code: true, name: true, type: true, specialty: true },
            })
          : Promise.resolve([]),
        canParties
          ? tx.contractorWorkRate.findMany({
              where: {
                OR: [
                  { rateCode: { contains: q, mode: "insensitive" } },
                  { specialty: { contains: q, mode: "insensitive" } },
                  { activityDescription: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, rateCode: true, activityDescription: true, unit: true, unitRate: true },
            })
          : Promise.resolve([]),
        canProcurement
          ? tx.purchaseOrder.findMany({
              where: { poNumber: { contains: q, mode: "insensitive" } },
              take: 4,
              select: { id: true, poNumber: true, approvalStatus: true, totalAmount: true },
            })
          : Promise.resolve([]),
        canProjects
          ? tx.wbsNode.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 5,
              select: { id: true, projectId: true, code: true, name: true, level: true },
            })
          : Promise.resolve([]),
        canProjects
          ? tx.scheduleActivity.findMany({
              where: {
                OR: [
                  { activityCode: { contains: q, mode: "insensitive" } },
                  { name: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 6,
              select: {
                id: true,
                projectId: true,
                activityCode: true,
                name: true,
                durationDays: true,
                progressPct: true,
              },
            })
          : Promise.resolve([]),
        canCommercial
          ? tx.contract.findMany({
              where: {
                deletedAt: null,
                OR: [
                  { contractNo: { contains: q, mode: "insensitive" } },
                  { title: { contains: q, mode: "insensitive" } },
                ],
              },
              take: 4,
              select: { id: true, contractNo: true, title: true, approvalStatus: true },
            })
          : Promise.resolve([]),
        canCommercial
          ? tx.ipc.findMany({
              where: { ipcNo: { contains: q, mode: "insensitive" } },
              take: 4,
              select: { id: true, ipcNo: true, approvalStatus: true, netAmount: true },
            })
          : Promise.resolve([]),
      ]);

      const items: GlobalSearchItem[] = [];

      for (const p of products) {
        items.push({
          type: "PRODUCT",
          typeLabel: "منتج تجاري",
          id: p.id,
          title: p.name,
          subtitle: `${p.brand.name} • ${p.spec.name} • ${p.packUnit} (${Number(p.packContentQty)} ${p.baseUnit})`,
          href: "/catalog",
        });
      }
      for (const m of materials) {
        items.push({
          type: "MATERIAL",
          typeLabel: "مخزون موقع",
          id: m.id,
          title: m.name,
          subtitle: `${m.sku} • ${m.category} • الرصيد: ${Number(m.stockQty)} ${m.unit}`,
          href: "/procurement",
        });
      }
      for (const s of specs) {
        items.push({
          type: "SPEC",
          typeLabel: "مواصفة فنية",
          id: s.id,
          title: s.name,
          subtitle: `${s.code} • الوحدة: ${s.baseUnit}`,
          href: "/catalog",
        });
      }
      for (const c of categories) {
        items.push({
          type: "CATEGORY",
          typeLabel: "تصنيف مواد",
          id: c.id,
          title: c.name,
          subtitle: c.code,
          href: "/catalog",
        });
      }
      for (const b of brands) {
        items.push({
          type: "BRAND",
          typeLabel: "علامة تجارية",
          id: b.id,
          title: b.name,
          subtitle: `${b.code} • ${b.manufacturer}`,
          href: "/catalog",
        });
      }
      for (const prj of projects) {
        items.push({
          type: "PROJECT",
          typeLabel: "مشروع",
          id: prj.id,
          title: `${prj.code} — ${prj.name}`,
          subtitle: prj.location || "مشروع إنشائي",
          href: `/projects/${prj.id}`,
        });
      }
      for (const boq of boqItems) {
        items.push({
          type: "BOQ",
          typeLabel: "بند مقايسة",
          id: boq.id,
          title: `${boq.itemNo} — ${boq.description}`,
          subtitle: `${boq.costCode} • ${Number(boq.unitRate)} ر.س/${boq.unit}`,
          href: `/projects/${boq.projectId}`,
        });
      }
      for (const par of parties) {
        items.push({
          type: "PARTY",
          typeLabel: "مورد / مقاول",
          id: par.id,
          title: par.name,
          subtitle: `${par.code || ""} • ${par.specialty || par.type}`,
          href: "/suppliers",
        });
      }
      for (const wr of workRates) {
        items.push({
          type: "WORK_RATE",
          typeLabel: "سعر مصنعية",
          id: wr.id,
          title: wr.activityDescription,
          subtitle: `${wr.rateCode} • ${Number(wr.unitRate)} ر.س/${wr.unit}`,
          href: "/suppliers",
        });
      }
      for (const po of purchaseOrders) {
        items.push({
          type: "PO",
          typeLabel: "أمر شراء",
          id: po.id,
          title: po.poNumber,
          subtitle: `${po.approvalStatus} • ${Number(po.totalAmount)} ر.س`,
          href: "/procurement",
        });
      }
      for (const wbs of wbsNodes) {
        items.push({
          type: "WBS",
          typeLabel: "حزمة WBS",
          id: wbs.id,
          title: `${wbs.code} — ${wbs.name}`,
          subtitle: `مستوى ${wbs.level}`,
          href: `/projects/${wbs.projectId}`,
        });
      }
      for (const act of scheduleActivities) {
        items.push({
          type: "ACTIVITY",
          typeLabel: "نشاط زمني",
          id: act.id,
          title: `${act.activityCode} — ${act.name}`,
          subtitle: `المدة: ${act.durationDays} يوم • الإنجاز: ${act.progressPct}%`,
          href: `/schedule?projectId=${act.projectId}`,
        });
      }
      for (const ctr of contracts) {
        items.push({
          type: "CONTRACT",
          typeLabel: "عقد",
          id: ctr.id,
          title: `${ctr.contractNo || "عقد"} — ${ctr.title}`,
          subtitle: ctr.approvalStatus,
          href: "/subcontracts",
        });
      }
      for (const ipc of ipcs) {
        items.push({
          type: "IPC",
          typeLabel: "مستخلص",
          id: ipc.id,
          title: ipc.ipcNo,
          subtitle: `${ipc.approvalStatus} • ${Number(ipc.netAmount)} ر.س`,
          href: "/subcontracts",
        });
      }

      return items;
    });

    return NextResponse.json({ query: q, results });
  } catch (error) {
    return handleApiError(error, "تعذر تنفيذ البحث الشامل", "GET /api/search error");
  }
}
