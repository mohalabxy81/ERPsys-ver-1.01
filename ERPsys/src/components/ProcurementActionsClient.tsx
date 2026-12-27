"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PackageCheck, FileText, ArrowLeftRight, X } from "lucide-react";

interface PoLineOption {
  id: string;
  poId: string;
  poNumber: string;
  description: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  unitPrice: number;
}

interface PoOption {
  id: string;
  poNumber: string;
  partyName: string;
  lines: PoLineOption[];
}

interface ProjectOpt {
  id: string;
  label: string;
}

export function ProcurementActionsClient({
  purchaseOrders,
  projects,
}: {
  purchaseOrders: PoOption[];
  projects: ProjectOpt[];
}) {
  const router = useRouter();
  const [modal, setModal] = useState<"grn" | "invoice" | "stock" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const allLines = purchaseOrders.flatMap((po) => po.lines);

  const [grnForm, setGrnForm] = useState({
    poLineId: allLines[0]?.id ?? "",
    receivedQty: "1",
  });

  const [invForm, setInvForm] = useState({
    poId: purchaseOrders[0]?.id ?? "",
    vendorInvoiceNo: "",
    poLineId: purchaseOrders[0]?.lines[0]?.id ?? "",
    qty: "1",
    unitPrice: String(purchaseOrders[0]?.lines[0]?.unitPrice ?? 0),
  });

  const [stockForm, setStockForm] = useState({
    projectId: projects[0]?.id ?? "",
    costCode: "CC-STL-01",
    moveType: "OUT",
    qty: "1",
  });

  async function handleGrn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/procurement/grn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poLineId: grnForm.poLineId,
          receivedQty: Number(grnForm.receivedQty),
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "تعذر تسجيل سند الاستلام");
      else {
        setModal(null);
        setMsg("تم تسجيل سند الاستلام (GRN) وتحديث رصيد المخزون بنجاح");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleInvoice(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/procurement/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poId: invForm.poId,
          vendorInvoiceNo: invForm.vendorInvoiceNo,
          lines: [
            {
              poLineId: invForm.poLineId,
              qty: Number(invForm.qty),
              unitPrice: Number(invForm.unitPrice),
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const reasons = Array.isArray(data.reasons) ? ` (${data.reasons.join("، ")})` : "";
        setError((data.error || "تعذر تسجيل فاتورة المورد") + reasons);
      } else {
        setModal(null);
        setMsg("تم تسجيل الفاتورة ومطابقتها ثلاثياً بنجاح");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleStockMove(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/procurement/stock-moves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: stockForm.projectId,
          costCode: stockForm.costCode,
          moveType: stockForm.moveType,
          qty: Number(stockForm.qty),
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "تعذر تسجيل حركة المخزون");
      else {
        setModal(null);
        setMsg("تم تسجيل حركة المخزون بنجاح");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  const selectedInvPo = purchaseOrders.find((p) => p.id === invForm.poId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={allLines.length === 0}
          onClick={() => {
            setError("");
            setModal("grn");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <PackageCheck className="w-4 h-4" />
          <span>سند استلام بضاعة (GRN)</span>
        </button>

        <button
          type="button"
          disabled={purchaseOrders.length === 0}
          onClick={() => {
            setError("");
            setModal("invoice");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>فاتورة مورد (3-Way Match)</span>
        </button>

        <button
          type="button"
          disabled={projects.length === 0}
          onClick={() => {
            setError("");
            setModal("stock");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>حركة مخزون (صرف / توريد)</span>
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs border border-emerald-200">
          {msg}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 shadow-xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {modal === "grn"
                  ? "تسجيل سند استلام بضاعة (GRN)"
                  : modal === "invoice"
                    ? "تسجيل فاتورة مورد (المطابقة الثلاثية)"
                    : "تسجيل حركة مخزون"}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                {error}
              </div>
            )}

            {modal === "grn" && (
              <form onSubmit={handleGrn} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">بند أمر الشراء</label>
                  <select
                    value={grnForm.poLineId}
                    onChange={(e) => setGrnForm({ ...grnForm, poLineId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {allLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.poNumber} — {l.description} (مستلم {l.receivedQty}/{l.orderedQty} {l.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">الكمية المستلمة</label>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={grnForm.receivedQty}
                    onChange={(e) => setGrnForm({ ...grnForm, receivedQty: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "تأكيد الاستلام"}
                </button>
              </form>
            )}

            {modal === "invoice" && (
              <form onSubmit={handleInvoice} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">أمر الشراء</label>
                  <select
                    value={invForm.poId}
                    onChange={(e) => {
                      const nextPo = purchaseOrders.find((p) => p.id === e.target.value);
                      const firstLine = nextPo?.lines[0];
                      setInvForm({
                        ...invForm,
                        poId: e.target.value,
                        poLineId: firstLine?.id ?? "",
                        unitPrice: String(firstLine?.unitPrice ?? 0),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {purchaseOrders.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.poNumber} — {po.partyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">رقم فاتورة المورد</label>
                  <input
                    required
                    placeholder="INV-2026-001"
                    value={invForm.vendorInvoiceNo}
                    onChange={(e) => setInvForm({ ...invForm, vendorInvoiceNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">البند</label>
                  <select
                    value={invForm.poLineId}
                    onChange={(e) => {
                      const ln = selectedInvPo?.lines.find((l) => l.id === e.target.value);
                      setInvForm({
                        ...invForm,
                        poLineId: e.target.value,
                        unitPrice: String(ln?.unitPrice ?? invForm.unitPrice),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {(selectedInvPo?.lines ?? []).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.description} (مستلم: {l.receivedQty} {l.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">الكمية المفوترة</label>
                    <input
                      required
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      value={invForm.qty}
                      onChange={(e) => setInvForm({ ...invForm, qty: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">سعر الوحدة</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="0"
                      value={invForm.unitPrice}
                      onChange={(e) => setInvForm({ ...invForm, unitPrice: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
                >
                  {loading ? "جاري التحقق..." : "حفظ ومطابقة الفاتورة"}
                </button>
              </form>
            )}

            {modal === "stock" && (
              <form onSubmit={handleStockMove} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">المشروع</label>
                  <select
                    value={stockForm.projectId}
                    onChange={(e) => setStockForm({ ...stockForm, projectId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">النوع</label>
                    <select
                      value={stockForm.moveType}
                      onChange={(e) => setStockForm({ ...stockForm, moveType: e.target.value })}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="OUT">صرف (OUT)</option>
                      <option value="IN">توريد (IN)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">كود التكلفة</label>
                    <input
                      required
                      value={stockForm.costCode}
                      onChange={(e) => setStockForm({ ...stockForm, costCode: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">الكمية</label>
                    <input
                      required
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      value={stockForm.qty}
                      onChange={(e) => setStockForm({ ...stockForm, qty: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  {loading ? "جاري التسجيل..." : "تسجيل حركة المخزون"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
