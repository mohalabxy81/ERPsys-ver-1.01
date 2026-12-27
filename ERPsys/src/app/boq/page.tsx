import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { BoqStudioClient } from "@/components/BoqStudioClient";

async function BoqStudioLoader() {
  await connection();
  const { tenantId } = await requirePageSession();

  const projects = await withTenant(tenantId, (tx) =>
    tx.project.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, name: true },
    })
  );

  return <BoqStudioClient projects={projects} />;
}

export default function BoqPage() {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={4} tableCols={7} tableRows={8} />}
    >
      <BoqStudioLoader />
    </Suspense>
  );
}
