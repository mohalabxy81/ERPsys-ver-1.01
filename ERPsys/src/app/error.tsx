"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("ERPsys route error:", error);
  }, [error]);

  return (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-rose-200 p-8 text-center shadow-xs space-y-4">
      <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div>
        <h1 className="text-xl font-bold text-slate-900">حدث خطأ غير متوقع</h1>
        <p className="text-sm text-slate-500 mt-1.5">
          تعذر تحميل هذه الصفحة مؤقتاً. يمكنك إعادة المحاولة أو العودة إلى لوحة التحكم.
        </p>
        {error.digest && (
          <p className="text-[11px] font-mono text-slate-400 mt-2">
            مرجع الخطأ: {error.digest}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-semibold cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>إعادة المحاولة</span>
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
        >
          <Home className="w-4 h-4" />
          <span>لوحة التحكم</span>
        </Link>
      </div>
    </div>
  );
}
