"use client";

import Link from "next/link";
import { ArrowRight, Download, Printer } from "lucide-react";

export function PrintToolbar({
  backHref,
  backLabel,
  xmlUrl,
  xmlLabel = "تحميل XML (ZATCA)",
}: {
  backHref: string;
  backLabel: string;
  xmlUrl?: string;
  xmlLabel?: string;
}) {
  return (
    <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 shadow-[var(--shadow-card)] mb-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-amber-700 transition-colors"
      >
        <ArrowRight className="size-4" />
        <span>{backLabel}</span>
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        {xmlUrl && (
          <a
            href={xmlUrl}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius-control)] border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
          >
            <Download className="size-3.5" />
            <span>{xmlLabel}</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[var(--radius-control)] bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer"
        >
          <Printer className="size-4" />
          <span>طباعة المستند / حفظ PDF</span>
        </button>
      </div>
    </div>
  );
}
