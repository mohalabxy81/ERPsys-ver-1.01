import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { EstimationStudioClient } from "@/components/EstimationStudioClient";

async function EstimationLoader() {
  await connection();
  const { tenantId } = await requirePageSession();

  const { projects, finishSystems } = await withTenant(tenantId, async (tx) => {
    const [projects, finishSystems] = await Promise.all([
      tx.project.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, code: true, name: true },
      }),
      tx.finishSystem.findMany({
        orderBy: { code: "asc" },
        select: { id: true, code: true, name: true, surfaceType: true },
      }),
    ]);
    return { projects, finishSystems };
  });

  return <EstimationStudioClient projects={projects} finishSystems={finishSystems} />;
}

export default function EstimationPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل حاسبة الكميات والفراغات...
        </div>
      }
    >
      <EstimationLoader />
    </Suspense>
  );
}
