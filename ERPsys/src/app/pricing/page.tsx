import { Suspense } from "react";
import { connection } from "next/server";
import { withTenant } from "@/lib/prisma";
import { requirePageSession } from "@/lib/tenant";
import { PricingStudioClient } from "@/components/PricingStudioClient";

async function PricingContent() {
  await connection();
  const { tenantId } = await requirePageSession();

  const projects = await withTenant(tenantId, (tx) =>
    tx.project.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, name: true },
    })
  );

  return <PricingStudioClient projects={projects} />;
}

export default function PricingPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل استوديو التسعير وتحليل الأسعار...
        </div>
      }
    >
      <PricingContent />
    </Suspense>
  );
}
