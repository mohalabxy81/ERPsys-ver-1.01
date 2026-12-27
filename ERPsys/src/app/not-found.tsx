import Link from "next/link";
import { FileQuestion, Home, Building2 } from "lucide-react";

export default function NotFound() {
  return (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-4">
      <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
        <FileQuestion className="w-6 h-6" />
      </div>
      <div>
        <div className="text-xs font-mono text-slate-400 mb-1">404</div>
        <h1 className="text-xl font-bold text-slate-900">الصفحة أو السجل غير موجود</h1>
        <p className="text-sm text-slate-500 mt-1.5">
          ربما تم حذف هذا السجل أو أن الرابط غير صحيح أو لا يتبع شركتك الحالية.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-semibold"
        >
          <Home className="w-4 h-4" />
          <span>لوحة التحكم</span>
        </Link>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
        >
          <Building2 className="w-4 h-4" />
          <span>المشاريع و WBS</span>
        </Link>
      </div>
    </div>
  );
}
