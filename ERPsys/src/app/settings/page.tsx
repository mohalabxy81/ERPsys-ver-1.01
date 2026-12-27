import { Suspense } from "react";
import { requirePageSession } from "@/lib/tenant";
import { SettingsStudioClient } from "@/components/SettingsStudioClient";

async function SettingsContent() {
  const session = await requirePageSession();
  return <SettingsStudioClient roleName={session.roleName} />;
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-slate-500">
          جارٍ تحميل مركز إعدادات الشركة والترخيص...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
