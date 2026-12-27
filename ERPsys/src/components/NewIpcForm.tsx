"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

interface ContractOption {
  id: string;
  label: string;
}

export function NewIpcForm({ contracts }: { contracts: ContractOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    contractId: contracts[0]?.id ?? "",
    ipcNo: "",
    periodFrom: "",
    periodTo: "",
    grossAmount: "",
    otherDeductions: "0",
  });

  function openModal() {
    const today = new Date().toISOString().slice(0, 10);
    setForm((prev) => ({
      ...prev,
      contractId: prev.contractId || contracts[0]?.id || "",
      periodFrom: prev.periodFrom || today,
      periodTo: prev.periodTo || today,
    }));
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/commercial/ipcs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر إصدار المستخلص");
      } else {
        setOpen(false);
        setForm({
          contractId: contracts[0]?.id ?? "",
          ipcNo: "",
          periodFrom: "",
          periodTo: "",
          grossAmount: "",
          otherDeductions: "0",
        });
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
        onClick={openModal}
        disabled={contracts.length === 0}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>إصدار مستخلص (IPC)</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-bold text-lg text-slate-900">إصدار مستخلص أعمال (IPC)</h3>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  العقد
                </label>
                <select
                  required
                  value={form.contractId}
                  onChange={(e) => setForm({ ...form, contractId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    رقم المستخلص
                  </label>
                  <input
                    required
                    placeholder="IPC-2026-002"
                    value={form.ipcNo}
                    onChange={(e) => setForm({ ...form, ipcNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    من تاريخ
                  </label>
                  <input
                    required
                    type="date"
                    value={form.periodFrom}
                    onChange={(e) => setForm({ ...form, periodFrom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    إلى تاريخ
                  </label>
                  <input
                    required
                    type="date"
                    value={form.periodTo}
                    onChange={(e) => setForm({ ...form, periodTo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    إجمالي الأعمال المنجزة (ر.س)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.grossAmount}
                    onChange={(e) => setForm({ ...form, grossAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    خصومات أخرى (ر.س)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.otherDeductions}
                    onChange={(e) => setForm({ ...form, otherDeductions: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                يُحسب VAT 15% آلياً على (إجمالي الأعمال - استرداد الدفعة المقدمة) ويُرحّل
                المستخلص تلقائياً لدفتر التكاليف والتدفق النقدي.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  {loading ? "جاري الإصدار..." : "اعتماد وإصدار المستخلص"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
