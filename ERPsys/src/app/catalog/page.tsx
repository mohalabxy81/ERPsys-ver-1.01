import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { CatalogStudioClient } from "@/components/CatalogStudioClient";
import { CatalogFormsClient } from "@/components/CatalogFormsClient";

async function CatalogLoader() {
  await connection();
  const { tenantId } = await requirePageSession();

  const { categories, specs, brands, products, suppliers } = await withTenant(
    tenantId,
    async (tx) => {
      const [categories, specs, brands, products, suppliers] = await Promise.all([
        tx.materialCategory.findMany({
          orderBy: [{ level: "asc" }, { code: "asc" }],
          include: { parent: { select: { name: true } } },
        }),
        tx.materialSpec.findMany({
          orderBy: { code: "asc" },
          include: {
            category: { select: { name: true } },
            _count: { select: { products: true, offers: true } },
          },
        }),
        tx.brand.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
        tx.commercialProduct.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, packUnit: true },
        }),
        tx.party.findMany({
          where: { deletedAt: null, type: "MATERIAL_SUPPLIER" },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
      ]);
      return { categories, specs, brands, products, suppliers };
    }
  );

  return (
    <div className="space-y-4">
      <CatalogFormsClient
        categories={categories.map((c) => ({ id: c.id, label: `${c.code} — ${c.name}` }))}
        specs={specs.map((s) => ({ id: s.id, label: `${s.code} — ${s.name}` }))}
        brands={brands.map((b) => ({ id: b.id, label: b.name }))}
        products={products.map((p) => ({ id: p.id, label: `${p.name} (${p.packUnit})` }))}
        suppliers={suppliers.map((s) => ({ id: s.id, label: s.name }))}
      />
      <CatalogStudioClient categories={categories} specs={specs} />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل دليل الموردين والمواد والأسعار...
        </div>
      }
    >
      <CatalogLoader />
    </Suspense>
  );
}
