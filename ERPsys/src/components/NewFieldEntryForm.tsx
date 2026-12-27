"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

interface ProjectOpt {
  id: string;
  label: string;
}

export function NewFieldEntryForm({ projects }: { projects: ProjectOpt[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"DAILY" | "RFI" | "NCR" | "HSE" | "DOC">("DAILY");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [extra, setExtra] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const today = new Date().toISOString().slice(0, 10);

    try {
      let url = "/api/field/daily-reports";
      let payload: Record<string, unknown> = {};

      if (kind === "DAILY") {
        url = "/api/field/daily-reports";
        payload = {
          projectId,
          reportDate: today,
          weather: "معتدل",
          laborCount: 25,
          equipmentCount: 4,
          workExecuted: title,
          blockers: extra || undefined,
        };
      } else if (kind === "RFI") {
        url = "/api/field/rfis";
        payload = {
          projectId,
          subject: title,
          dueDate: today,
          assignedTo: extra || "الاستشاري",
        };
      } else if (kind === "NCR") {
        url = "/api/field/ncrs";
        payload = {
          projectId,
          description: title,
          severity: extra || "MEDIUM",
          dueDate: today,
        };
      } else if (kind === "HSE") {
        url = "/api/field/hse";
        payload = {
          projectId,
          title,
          severity: "LOW",
          occurredAt: today,
          actionTaken: extra || "تم اتخاذ الإجراء الوقائي",
        };
      } else {
        url = "/api/field/documents";
        payload = {
          projectId,
          docNumber: extra || `DOC-${Date.now().toString().slice(-4)}`,
          title,
          cdeState: "WIP",
          revision: "P01",
        };
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر الحفظ");
      } else {
        setOpen(false);
        setTitle("");
        setExtra("");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        disabled={projects.length === 0}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm disabled:opacity-50 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>تسجيل عملية ميدانية</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-lg text-slate-900">تسجيل سجل ميداني جديد</h3>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-sm">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                  {error}
                </div>
              )}
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="DAILY">تقرير يومي للموقع (Daily Report)</option>
                <option value="RFI">طلب استفسار فني (RFI)</option>
                <option value="NCR">تقرير عدم مطابقة (NCR)</option>
                <option value="HSE">سجل سلامة مهنية (HSE)</option>
                <option value="DOC">وثيقة / مخطط (CDE)</option>
              </select>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="الوصف / الموضوع / الأعمال المنفذة"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                placeholder="تفاصيل إضافية (الجهة / كود الوثيقة / الإجراء)"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "حفظ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
