"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpLeft,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  InsightSeverity,
  SmartInsightsResponse,
} from "@/lib/insights/engine";
import { cn } from "@/lib/cn";
import { Badge, Button, Card, ProgressBar } from "@/components/ui/primitives";

type FilterMode = "ALL" | InsightSeverity;

const GRADE_META: Record<
  SmartInsightsResponse["data"]["healthGrade"],
  { label: string; badge: "success" | "accent" | "warning" | "danger"; ring: string }
> = {
  EXCELLENT: { label: "ممتاز", badge: "success", ring: "stroke-emerald-500" },
  GOOD: { label: "جيد", badge: "accent", ring: "stroke-amber-500" },
  ATTENTION: { label: "يحتاج متابعة", badge: "warning", ring: "stroke-amber-500" },
  CRITICAL: { label: "حرج", badge: "danger", ring: "stroke-rose-500" },
};

function SeverityIcon({ severity }: { severity: InsightSeverity }) {
  if (severity === "CRITICAL") {
    return <ShieldAlert className="size-4 text-rose-600 shrink-0" strokeWidth={1.8} />;
  }
  if (severity === "WARNING") {
    return <AlertTriangle className="size-4 text-amber-600 shrink-0" strokeWidth={1.8} />;
  }
  return <Info className="size-4 text-slate-500 shrink-0" strokeWidth={1.8} />;
}

export function SmartInsightsPanel({ className }: { className?: string }) {
  const [payload, setPayload] = useState<SmartInsightsResponse["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterMode>("ALL");

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/insights", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json?.data) {
        setError(json?.error || "تعذر تحميل التحليلات الذكية");
      } else {
        setPayload(json.data as SmartInsightsResponse["data"]);
      }
    } catch {
      setError("تعذر الاتصال بالخادم لتوليد المؤشرات الذكية");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/insights", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (!ok || !json?.data) {
          setError(json?.error || "تعذر تحميل التحليلات الذكية");
        } else {
          setPayload(json.data as SmartInsightsResponse["data"]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("تعذر الاتصال بالخادم لتوليد المؤشرات الذكية");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && !payload) {
    return (
      <Card data-slot="smart-insights-skeleton" className={cn("p-6 animate-pulse", className)}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-36 bg-slate-100 rounded-xl" />
          <div className="lg:col-span-2 space-y-3">
            <div className="h-5 w-48 bg-slate-200 rounded" />
            <div className="h-14 bg-slate-100 rounded-xl" />
            <div className="h-14 bg-slate-100 rounded-xl" />
          </div>
        </div>
      </Card>
    );
  }

  if (error && !payload) {
    return (
      <Card className={cn("p-5 flex flex-wrap items-center justify-between gap-3 border-rose-200 bg-rose-50/40", className)}>
        <div className="flex items-center gap-2 text-sm text-rose-700">
          <ShieldAlert className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
        <Button onClick={loadInsights} variant="secondary">
          <RefreshCw className="size-3.5" />
          <span>إعادة المحاولة</span>
        </Button>
      </Card>
    );
  }

  if (!payload) return null;

  const grade = GRADE_META[payload.healthGrade];
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - payload.healthScore / 100);

  const visibleInsights = payload.insights.filter((i) =>
    filter === "ALL" ? true : i.severity === filter
  );

  return (
    <Card data-slot="smart-insights" className={cn("overflow-hidden", className)}>
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Portfolio Health Score Column */}
        <div className="lg:col-span-4 p-6 bg-slate-950 text-slate-100 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Sparkles className="size-4" strokeWidth={1.8} />
              </span>
              <div>
                <div className="text-sm font-bold text-white leading-tight">
                  مؤشر صحة المحفظة
                </div>
                <div className="text-[11px] text-slate-400">
                  تحليل لحظي مباشر من البيانات
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={loadInsights}
              disabled={loading}
              aria-label="تحديث التحليلات الذكية"
              className="size-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            </button>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative size-24 shrink-0 flex items-center justify-center">
              <svg className="size-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={cn("transition-[stroke-dashoffset] duration-500 ease-out", grade.ring)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-white tabular-nums leading-none">
                  {payload.healthScore}
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">/ 100</span>
              </div>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Badge variant={grade.badge}>{grade.label}</Badge>
              <p className="text-xs text-slate-300 leading-relaxed">
                {payload.summary.criticalCount > 0
                  ? `${payload.summary.criticalCount} تنبيهات حرجة تتطلب إجراءً اليوم.`
                  : payload.summary.warningCount > 0
                    ? `${payload.summary.warningCount} تنبيهات استباقية قيد المتابعة.`
                    : "جميع مؤشرات المشاريع مستقرة وضمن النطاق الآمن."}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-white/10">
            {payload.factors.map((f) => (
              <div key={f.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{f.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {f.score}%
                  </span>
                </div>
                <ProgressBar
                  value={f.score}
                  label={f.label}
                  tone={f.score >= 80 ? "success" : f.score >= 55 ? "warning" : "danger"}
                  className="h-1.5 bg-white/10"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Actionable Insights List Column */}
        <div className="lg:col-span-8 p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                مركز التوصيات والإنذار المبكر
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                إجراءات مرتبة حسب الأولوية من محرك CPM والمخزون والجودة والتكلفة
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="تصفية التوصيات">
              {(
                [
                  { id: "ALL", label: `الكل (${payload.summary.totalInsights})` },
                  { id: "CRITICAL", label: `حرج (${payload.summary.criticalCount})` },
                  { id: "WARNING", label: `تحذير (${payload.summary.warningCount})` },
                  { id: "INFO", label: `إجراء (${payload.summary.infoCount})` },
                ] as Array<{ id: FilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                    filter === tab.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleInsights.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center rounded-xl bg-slate-50/70 border border-dashed border-slate-200">
              <CheckCircle2 className="size-7 text-emerald-500 mb-2" strokeWidth={1.7} />
              <div className="text-sm font-semibold text-slate-800">
                لا توجد تنبيهات ضمن هذا التصنيف
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                كل العمليات المرتبطة بهذا الفلتر تعمل بشكل سليم.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pe-1">
              {visibleInsights.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "p-3.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 transition-colors",
                    item.severity === "CRITICAL"
                      ? "bg-rose-50/50 border-rose-200"
                      : item.severity === "WARNING"
                        ? "bg-amber-50/50 border-amber-200"
                        : "bg-slate-50/70 border-slate-200"
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5">
                      <SeverityIcon severity={item.severity} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {item.title}
                        </span>
                        {item.projectCode && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            {item.projectCode}
                          </span>
                        )}
                        {item.metricLabel && (
                          <Badge
                            variant={
                              item.severity === "CRITICAL"
                                ? "danger"
                                : item.severity === "WARNING"
                                  ? "warning"
                                  : "neutral"
                            }
                            className="text-[10px] py-0 px-2 tabular-nums"
                          >
                            {item.metricLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={item.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0 mt-0.5"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowUpLeft className="size-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
