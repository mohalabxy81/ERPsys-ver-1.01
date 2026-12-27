"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Layers, Plus, Trash2 } from "lucide-react";

interface SpecOption {
  id: string;
  code: string;
  name: string;
  baseUnit: string;
}

interface FinishSystemItem {
  id: string;
  code: string;
  name: string;
  surfaceType: string;
  isApproved: boolean;
  layersCount: number;
}

export function FinishSystemsManager({
  initialSystems,
  specs,
}: {
  initialSystems: FinishSystemItem[];
  specs: SpecOption[];
}) {
  const router = useRouter();
  const [systems, setSystems] = useState<FinishSystemItem[]>(initialSystems);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    code: "",
    name: "",
    surfaceType: "WALL",
    specId: specs[0]?.id ?? "",
    coverageRatePerUnit: "",
    coatsCount: "2",
    wastePct: "0.05",
  });

  async function refresh() {
    const res = await fetch("/api/estimation/finish-systems");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data)) {
      setSystems(
        data.map(
          (s: {
            id: string;
            code: string;
            name: string;
            surfaceType: string;
            isApproved: boolean;
            layers?: unknown[];
          }) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            surfaceType: s.surfaceType,
            isApproved: s.isApproved,
            layersCount: Array.isArray(s.layers) ? s.layers.length : 0,
          })
        )
      );
    }
    router.refresh();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/estimation/finish-systems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code,
          name: form.name,
          surfaceType: form.surfaceType,
          layers: [
            {
              stepOrder: 1,
              specId: form.specId,
              coverageRatePerUnit: form.coverageRatePerUnit
                ? Number(form.coverageRatePerUnit)
                : null,
              coatsCount: Number(form.coatsCount || 1),
              wastePct: form.wastePct ? Number(form.wastePct) : null,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر إنشاء نظام التشطيب");
      } else {
        setMsg("تم إنشاء نظام التشطيب بنجاح");
        setForm({ ...form, code: "", name: "", coverageRatePerUnit: "" });
        setShowForm(false);
        await refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(id: string, isApproved: boolean) {
    setError("");
    setMsg("");
    const res = await fetch("/api/estimation/finish-systems", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ finishSystemId: id, isApproved: !isApproved }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "تعذر تحديث حالة الاعتماد");
      return;
    }
    setMsg(!isApproved ? "تم اعتماد نظام التشطيب" : "تم إلغاء الاعتماد");
    await refresh();
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`حذف نظام التشطيب "${name}"؟`)) return;
    setError("");
    setMsg("");
    const res = await fetch(
      `/api/estimation/finish-systems?finishSystemId=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "تعذر حذف نظام التشطيب");
      return;
    }
    setMsg("تم حذف نظام التشطيب");
    await refresh();
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-amber-600" />
          <h2 className="font-bold text-slate-900 text-sm">
            إدارة أنظمة التشطيب والطبقات ({systems.length})
          </h2>
        </div>
        <button
          type="button"
          disabled={specs.length === 0}
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Plus className="size-3.5" />
          <span>نظام تشطيب جديد</span>
        </button>
      </div>

      {error && (
        <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs">
          {error}
        </div>
      )}
      {msg && (
        <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs">
          {msg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid grid-cols-1 md:grid-cols-6 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
        >
          <input
            required
            placeholder="الكود (مثل FS-WALL-01)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            required
            placeholder="اسم النظام"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white md:col-span-2"
          />
          <select
            value={form.surfaceType}
            onChange={(e) => setForm({ ...form, surfaceType: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="WALL">جدران (WALL)</option>
            <option value="FLOOR">أرضيات (FLOOR)</option>
            <option value="CEILING">أسقف (CEILING)</option>
          </select>
          <select
            value={form.specId}
            onChange={(e) => setForm({ ...form, specId: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white md:col-span-2"
          >
            {specs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name} ({s.baseUnit})
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="معدل التغطية"
            value={form.coverageRatePerUnit}
            onChange={(e) =>
              setForm({ ...form, coverageRatePerUnit: e.target.value })
            }
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="number"
            min="1"
            placeholder="عدد الأوجه"
            value={form.coatsCount}
            onChange={(e) => setForm({ ...form, coatsCount: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            max="0.5"
            placeholder="الهدر (0.05)"
            value={form.wastePct}
            onChange={(e) => setForm({ ...form, wastePct: e.target.value })}
            className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            {loading ? "جاري الحفظ..." : "حفظ النظام"}
          </button>
        </form>
      )}

      {systems.length === 0 ? (
        <p className="text-xs text-slate-500">لا توجد أنظمة تشطيب مسجلة بعد.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {systems.map((sys) => (
            <div
              key={sys.id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-mono text-[11px] text-slate-500">
                  {sys.code} • {sys.surfaceType} • {sys.layersCount} طبقات
                </div>
                <div className="font-semibold text-slate-900 truncate mt-0.5">
                  {sys.name}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleApprove(sys.id, sys.isApproved)}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    sys.isApproved
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white text-slate-500 border-slate-200 hover:bg-slate-100"
                  }`}
                  title={sys.isApproved ? "معتمد (إلغاء)" : "اعتماد"}
                >
                  <CheckCircle2 className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(sys.id, sys.name)}
                  className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                  title="حذف"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
