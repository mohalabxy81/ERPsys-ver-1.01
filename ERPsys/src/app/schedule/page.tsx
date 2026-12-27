import { Suspense } from "react";
import { ModulePageSkeleton } from "@/components/ui/skeletons";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { ScheduleStudioClient } from "@/components/ScheduleStudioClient";

async function ScheduleContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  await connection();
  const { projectId: initialProjectId } = await searchParams;
  const { tenantId } = await requirePageSession();

  const projects = await withTenant(tenantId, (tx) =>
    tx.project.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, name: true, contractValue: true },
    })
  );

  return (
    <ScheduleStudioClient
      projects={projects.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        contractValue: Number(p.contractValue),
      }))}
      initialProjectId={initialProjectId}
    />
  );
}

export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  return (
    <Suspense
      fallback={<ModulePageSkeleton kpiCount={4} tableCols={6} tableRows={6} />}
    >
      <ScheduleContent searchParams={searchParams} />
    </Suspense>
  );
}
