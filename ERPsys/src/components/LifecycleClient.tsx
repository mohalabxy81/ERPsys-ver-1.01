"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface ProjectOpt {
  id: string;
  code: string;
  name: string;
}

interface Stage {
  order: number;
  code: string;
  titleAr: string;
  titleEn: string;
  href: string;
  deliverables: string[];
  gateCriteria: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  blockerReason?: string;
}

interface LifecycleData {
  overallProgressPct: number;
  currentStageOrder: number;
  stages: Stage[];
}

const STATUS_BADGE: Record<Stage["status"], { label: string; cls: string }> = {
  COMPLETED: { label: "مكتملة", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  IN_PROGRESS: { label: "جارية", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  BLOCKED: { label: "محجوبة", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  NOT_STARTED: { label: "لم تبدأ", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export function LifecycleClient({ projects }: { projects: ProjectOpt[] }) {
  const [selectedId, setSelectedId] = useState(projects[0]?.id ?? "");
  const [data, setData] = useState<LifecycleData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    fetch(`/api/projects/${selectedId}/lifecycle`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.error) setError(d.error);
        else {
          setError("");
          setData(d);
        }
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل دورة حياة المشروع");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            دورة حياة المشروع الإنشائي (8 مراحل مترابطة)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            متابعة حية من المناقصة والترسية ← WBS و BOQ ← الجدولة ← المشتريات ← التنفيذ ← المستخلصات ← الإغلاق
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">نسبة الجاهزية الكلية</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {data.overallProgressPct}%
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">المرحلة النشطة حالياً</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                المرحلة {data.currentStageOrder} / 8
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">المراحل المكتملة</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {data.stages.filter((s) => s.status === "COMPLETED").length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.stages.map((stage) => {
              const badge = STATUS_BADGE[stage.status];
              return (
                <div
                  key={stage.code}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono text-slate-400">
                        المرحلة {stage.order}
                      </span>
                      <h2 className="font-bold text-slate-900 text-base">{stage.titleAr}</h2>
                      <div className="text-[11px] text-slate-400">{stage.titleEn}</div>
                    </div>
                    <span className={`text-xs px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">معيار البوابة: </span>
                    {stage.gateCriteria}
                  </div>

                  {stage.blockerReason && (
                    <div className="rounded bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                      عائق: {stage.blockerReason}
                    </div>
                  )}

                  <ul className="list-disc pr-4 text-xs text-slate-600 space-y-0.5">
                    {stage.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>

                  <Link
                    href={stage.href}
                    className="inline-block rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    الانتقال لوحدة المرحلة ←
                  </Link>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
