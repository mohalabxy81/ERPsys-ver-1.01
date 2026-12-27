import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/tenant";
import {
  isDevelopmentRuntime,
  isLocalhostHeader,
  readArchitectureSnapshot,
} from "@/lib/dev/architecture-guard";
import {
  ArchitectureExplorerClient,
  type ArchitectureSnapshot,
} from "@/components/dev/ArchitectureExplorerClient";
import { ModulePageSkeleton } from "@/components/ui/skeletons";

async function DevArchitectureContent() {
  await connection();

  // Strictly unavailable in production / staging / customer builds.
  if (!isDevelopmentRuntime()) {
    notFound();
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  if (!isLocalhostHeader(host)) {
    notFound();
  }

  // Require login and block non-SystemAdmin tenant users from internal topology.
  const session = await requirePageSession();
  if (session.roleName !== "SystemAdmin") {
    notFound();
  }

  const snapshot = readArchitectureSnapshot();
  if (!snapshot) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-sm text-rose-700">
        لم يتم العثور على <code>docs/architecture/architecture-graph.json</code>.
      </div>
    );
  }

  return (
    <ArchitectureExplorerClient
      data={snapshot as unknown as ArchitectureSnapshot}
    />
  );
}

export default function DevArchitecturePage() {
  if (!isDevelopmentRuntime()) {
    notFound();
  }
  return (
    <Suspense fallback={<ModulePageSkeleton kpiCount={4} tableCols={5} tableRows={8} />}>
      <DevArchitectureContent />
    </Suspense>
  );
}
