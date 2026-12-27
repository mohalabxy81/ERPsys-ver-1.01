import Link from "next/link";
import { ShieldAlert, ArrowRight } from "lucide-react";

export function AccessDeniedView({
  pageTitle,
  requiredPermission,
}: {
  pageTitle: string;
  requiredPermission: string;
}) {
  return (
    <div className="max-w-lg mx-auto my-16 bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center space-y-4">
      <div className="size-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
        <ShieldAlert className="size-6" />
      </div>
      <div className="space-y-1">
        <h1 className="text-lg font-bold text-slate-900">
          ليس لديك صلاحية للوصول إلى {pageTitle}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          حسابك الحالي لا يمتلك صلاحية{" "}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-mono">
            {requiredPermission}
          </code>{" "}
          المطلوبة لعرض هذه الصفحة. يرجى التواصل مع مدير النظام إذا كنت تحتاج صلاحية الوصول.
        </p>
      </div>
      <Link
        href="/"
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-semibold transition-colors"
      >
        <ArrowRight className="size-4" />
        <span>العودة إلى لوحة التحكم</span>
      </Link>
    </div>
  );
}
