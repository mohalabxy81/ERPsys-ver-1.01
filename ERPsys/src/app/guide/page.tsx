import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/tenant";
import { GuideClient } from "@/components/GuideClient";

async function GuideContent() {
  await connection();
  await requirePageSession();
  return <GuideClient />;
}

export default function GuidePage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          جاري تحميل دليل المهندس المدني...
        </div>
      }
    >
      <GuideContent />
    </Suspense>
  );
}
