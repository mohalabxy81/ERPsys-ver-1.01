"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, X } from "lucide-react";

export function SubcontractApprovalButton({
  contractId,
  currentStatus,
}: {
  contractId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  if (currentStatus === "APPROVED") return null;

  async function handleTransition(nextStatus: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/subcontracts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractId, approvalStatus: nextStatus }),
      });
      if (res.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex gap-1 mr-2">
      {currentStatus === "DRAFT" && (
        <button
          type="button"
          disabled={loading}
          onClick={() => handleTransition("SUBMITTED")}
          className="px-2 py-0.5 text-[11px] rounded bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer"
        >
          تقديم العقد
        </button>
      )}
      {(currentStatus === "SUBMITTED" || currentStatus === "REVIEWED") && (
        <button
          type="button"
          disabled={loading}
          onClick={() => handleTransition("APPROVED")}
          className="px-2 py-0.5 text-[11px] rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          اعتماد العقد
        </button>
      )}
    </div>
  );
}

export function NewVariationOrderButton({
  contracts,
}: {
  contracts: Array<{ id: string; label: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    contractId: contracts[0]?.id ?? "",
    voNumber: "",
    description: "",
    amount: "",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/commercial/variation-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: form.contractId || contracts[0]?.id,
          voNumber: form.voNumber,
          description: form.description,
          amount: Number(form.amount),
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "تعذر إنشاء أمر التغيير");
      else {
        setOpen(false);
        setForm({ ...form, voNumber: "", description: "", amount: "" });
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
        type="button"
        disabled={contracts.length === 0}
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold disabled:opacity-50 cursor-pointer"
      >
        <FilePlus2 className="w-4 h-4" />
        <span>أمر تغيير (VO)</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 shadow-xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">إصدار أمر تغيير (Variation Order)</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                  {error}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">العقد</label>
                <select
                  value={form.contractId}
                  onChange={(e) => setForm({ ...form, contractId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">رقم أمر التغيير</label>
                  <input
                    required
                    placeholder="VO-01"
                    value={form.voNumber}
                    onChange={(e) => setForm({ ...form, voNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">القيمة (ر.س)</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">الوصف / المبرر الهندسي</label>
                <textarea
                  required
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
              >
                {loading ? "جاري الحفظ..." : "حفظ كمسودة"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function VoApprovalActions({
  voId,
  currentStatus,
}: {
  voId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function transition(nextStatus: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/commercial/variation-orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voId, approvalStatus: nextStatus }),
      });
      if (res.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex gap-1">
      {currentStatus === "DRAFT" && (
        <button
          type="button"
          disabled={loading}
          onClick={() => transition("SUBMITTED")}
          className="px-2 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer"
        >
          تقديم
        </button>
      )}
      {(currentStatus === "SUBMITTED" || currentStatus === "REVIEWED") && (
        <>
          <button
            type="button"
            disabled={loading}
            onClick={() => transition("APPROVED")}
            className="px-2 py-0.5 text-[10px] rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            اعتماد
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => transition("REJECTED")}
            className="px-2 py-0.5 text-[10px] rounded bg-rose-100 text-rose-700 hover:bg-rose-200 cursor-pointer"
          >
            رفض
          </button>
        </>
      )}
    </div>
  );
}
