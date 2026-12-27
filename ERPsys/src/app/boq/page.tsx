import { Suspense } from "react";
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
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل استوديو المقايسات (BOQ)...
        </div>
      }
    >
      <BoqStudioLoader />
    </Suspense>
  );
}
