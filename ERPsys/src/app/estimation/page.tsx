import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { EstimationStudioClient } from "@/components/EstimationStudioClient";
import { FinishSystemsManager } from "@/components/FinishSystemsManager";
import { ModulePageSkeleton } from "@/components/ui/skeletons";

async function EstimationLoader() {
  await connection();
  const { tenantId } = await requirePageSession();

  const { projects, finishSystems, specs } = await withTenant(tenantId, async (tx) => {
    const [projects, finishSystems, specs] = await Promise.all([
      tx.project.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, code: true, name: true },
      }),
      tx.finishSystem.findMany({
        orderBy: { code: "asc" },
        take: 100,
        select: {
          id: true,
          code: true,
          name: true,
          surfaceType: true,
          isApproved: true,
          _count: { select: { layers: true } },
        },
      }),
      tx.materialSpec.findMany({
        orderBy: { code: "asc" },
        take: 200,
        select: { id: true, code: true, name: true, baseUnit: true },
      }),
    ]);
    return { projects, finishSystems, specs };
  });

  return (
    <>
      <EstimationStudioClient
        projects={projects}
        finishSystems={finishSystems.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          surfaceType: s.surfaceType,
        }))}
      />
      <FinishSystemsManager
        initialSystems={finishSystems.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          surfaceType: s.surfaceType,
          isApproved: s.isApproved,
          layersCount: s._count.layers,
        }))}
        specs={specs}
      />
    </>
  );
}

export default function EstimationPage() {
  return (
    <Suspense fallback={<ModulePageSkeleton kpiCount={3} tableCols={5} tableRows={6} />}>
      <EstimationLoader />
    </Suspense>
  );
}
