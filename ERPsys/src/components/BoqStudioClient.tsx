"use client";

import { useEffect, useState } from "react";
import { formatCurrency, formatNumber } from "@/lib/format";
import { Download } from "lucide-react";
import { EditModalButton } from "@/components/EditModalButton";

interface ProjectOpt {
  id: string;
  code: string;
  name: string;
}

interface BoqRow {
  id: string;
  itemNo: string;
  isGroup: boolean;
  description: string;
  descriptionEn?: string | null;
  unit: string;
  qty: string | number;
  unitRate: string | number;
  totalAmount: string | number;
  costCode: string;
  status: string;
  revisionNo: number;
}

interface RevisionRow {
  id: string;
  revisionNo: number;
  status: string;
  reason: string;
  totalAmount: string | number;
  createdBy: string;
}

interface JmsRow {
  id: string;
  jmsNumber: string;
  locationReference: string;
  measuredQty: string | number;
  sheetStatus: string;
  takeoffFormula?: string | null;
  boqItem?: { itemNo: string; description: string; unit: string };
}

export function BoqStudioClient({ projects }: { projects: ProjectOpt[] }) {
  const [selectedId, setSelectedId] = useState(projects[0]?.id ?? "");
  const [items, setItems] = useState<BoqRow[]>([]);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const [revReason, setRevReason] = useState("");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<{
    canCommit: boolean;
    validCount: number;
    errorCount: number;
    errors: Array<{ rowNumber: number; itemNo: string; message: string }>;
    totalAmount: number;
  } | null>(null);

  const [fromRev, setFromRev] = useState(1);
  const [toRev, setToRev] = useState(2);
  const [diffResult, setDiffResult] = useState<{
    netDelta: number;
    items: Array<{ itemNo: string; changeType: string; deltaAmount: number }>;
  } | null>(null);

  const [copyTargetId, setCopyTargetId] = useState(projects[1]?.id ?? "");
  const [sheets, setSheets] = useState<JmsRow[]>([]);
  const [jmsForm, setJmsForm] = useState({
    boqItemId: "",
    jmsNumber: "",
    locationReference: "",
    takeoffFormula: "",
    measuredQty: "",
    consultantRepName: "ممثل الاستشاري",
    contractorRepName: "مهندس الموقع",
  });

  async function loadBoq(projectId: string) {
    if (!projectId) return;
    setLoading(true);
    setError("");
    try {
      const [boqRes, revRes, jmsRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/boq`),
        fetch(`/api/boq/revisions?projectId=${projectId}`),
        fetch(`/api/boq/measurement-sheets?projectId=${projectId}`),
      ]);
      const boqData = await boqRes.json();
      const revData = await revRes.json();
      const jmsData = await jmsRes.json();
      const list = Array.isArray(boqData) ? boqData : [];
      setItems(list);
      setRevisions(Array.isArray(revData) ? revData : []);
      setSheets(Array.isArray(jmsData) ? jmsData : []);
      if (list.length > 0 && !jmsForm.boqItemId) {
        setJmsForm((prev) => ({ ...prev, boqItemId: list[0].id }));
      }
    } catch {
      setError("تعذر تحميل بيانات المقايسة");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/projects/${selectedId}/boq`).then((r) => r.json()),
      fetch(`/api/boq/revisions?projectId=${selectedId}`).then((r) => r.json()),
      fetch(`/api/boq/measurement-sheets?projectId=${selectedId}`).then((r) => r.json()),
    ])
      .then(([boqData, revData, jmsData]) => {
        if (cancelled) return;
        const list = Array.isArray(boqData) ? boqData : [];
        setItems(list);
        setRevisions(Array.isArray(revData) ? revData : []);
        setSheets(Array.isArray(jmsData) ? jmsData : []);
        if (list.length > 0) {
          setJmsForm((prev) => ({ ...prev, boqItemId: prev.boqItemId || list[0].id }));
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("تعذر تحميل بيانات المقايسة");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function handleAddJms(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/measurement-sheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: selectedId,
        boqItemId: jmsForm.boqItemId || items[0]?.id,
        jmsNumber: jmsForm.jmsNumber,
        locationReference: jmsForm.locationReference,
        measurementDate: new Date().toISOString().slice(0, 10),
        takeoffFormula: jmsForm.takeoffFormula || undefined,
        measuredQty: jmsForm.measuredQty ? Number(jmsForm.measuredQty) : undefined,
        consultantRepName: jmsForm.consultantRepName,
        contractorRepName: jmsForm.contractorRepName,
        sheetStatus: "AGREED_ON_SITE",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر حفظ محضر القياس الموقعي");
    } else {
      const warn = data.requiresVariationOrder
        ? ` (تنبيه: تجاوز الكمية التعاقدية بمقدار ${data.overrunQty}؛ يلزم أمر تغيير VO)`
        : "";
      setMsg(`تم حفظ محضر القياس ${data.jmsNumber}${warn}`);
      setJmsForm({
        ...jmsForm,
        jmsNumber: "",
        locationReference: "",
        takeoffFormula: "",
        measuredQty: "",
      });
      await loadBoq(selectedId);
    }
  }

  function parseCsv(raw: string) {
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [itemNo = "", description = "", unit = "م3", qty = "0", unitRate = "0", costCode = "CC-IMP-01"] =
          line.split(",").map((c) => c.trim());
        return { itemNo, description, unit, qty: Number(qty), unitRate: Number(unitRate), costCode };
      });
  }

  async function handlePreview() {
    if (!selectedId || !csvText.trim()) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/import-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: selectedId, rows: parseCsv(csvText), mode: "preview" }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "فشل المعاينة");
    else setPreview(data);
  }

  async function handleCommit() {
    if (!selectedId || !preview?.canCommit) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/import-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: selectedId, rows: parseCsv(csvText), mode: "commit" }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "فشل الحفظ");
    else {
      setMsg(`تم استيراد ${data.importedCount} بنداً بنجاح`);
      setCsvText("");
      setPreview(null);
      await loadBoq(selectedId);
    }
  }

  async function handleCreateRevision() {
    if (!selectedId || !revReason.trim()) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/revisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: selectedId, reason: revReason }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر إنشاء الإصدار");
    else {
      setRevReason("");
      setMsg(`تم إنشاء الإصدار #${data.revisionNo}`);
      await loadBoq(selectedId);
    }
  }

  async function handleApproveRevision(revisionId: string) {
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/revisions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revisionId }),
    });
    if (!res.ok) setError("تعذر اعتماد الإصدار");
    else {
      setMsg("تم اعتماد الإصدار بنجاح");
      await loadBoq(selectedId);
    }
  }

  async function handleCompare() {
    if (!selectedId) return;
    setError("");
    const res = await fetch(`/api/boq/compare?projectId=${selectedId}&from=${fromRev}&to=${toRev}`);
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر المقارنة");
    else setDiffResult(data);
  }

  async function handleCopy() {
    if (!selectedId || !copyTargetId || selectedId === copyTargetId) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceProjectId: selectedId,
        targetProjectId: copyTargetId,
        reason: "نسخ مقايسة مرجعية",
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر النسخ");
    else setMsg(`تم نسخ ${data.copiedCount} بنداً إلى المشروع الهدف`);
  }

  const totalBoq = items
    .filter((i) => !i.isGroup && i.status !== "CANCELLED")
    .reduce((s, i) => s + Number(i.totalAmount), 0);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">استوديو المقايسات وحصر الكميات (BOQ)</h1>
          <p className="text-sm text-slate-500 mt-1">
            البنود الهرمية، الإصدارات والمقارنة، الاستيراد بالمعاينة، والنسخ المعزول بين المشاريع
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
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
          {selectedId && (
            <a
              href={`/api/projects/${selectedId}/boq?format=xlsx`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-4 h-4" />
              <span>تصدير Excel (RTL)</span>
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}
      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          {msg}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">إجمالي المقايسة الفعالة</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(totalBoq)}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">عدد البنود</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{items.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">عدد الإصدارات</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{revisions.length}</div>
        </div>
      </div>

      {/* BOQ Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-bold text-slate-900 text-sm">جدول البنود ({items.length})</h2>
          {loading && <span className="text-xs text-slate-400">جاري التحميل...</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-2.5 px-4">الكود</th>
                <th className="py-2.5 px-4">الوصف</th>
                <th className="py-2.5 px-4">الوحدة</th>
                <th className="py-2.5 px-4">الكمية</th>
                <th className="py-2.5 px-4">سعر الوحدة</th>
                <th className="py-2.5 px-4">الإجمالي</th>
                <th className="py-2.5 px-4">كود التكلفة</th>
                <th className="py-2.5 px-4">الإصدار</th>
                <th className="py-2.5 px-4">الحالة</th>
                <th className="py-2.5 px-4">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-mono text-xs">{item.itemNo}</td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900">{item.description}</div>
                    {item.descriptionEn && (
                      <div className="text-xs text-slate-400">{item.descriptionEn}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-4">{item.unit}</td>
                  <td className="py-2.5 px-4">{formatNumber(Number(item.qty))}</td>
                  <td className="py-2.5 px-4">{formatCurrency(Number(item.unitRate))}</td>
                  <td className="py-2.5 px-4 font-bold">{formatCurrency(Number(item.totalAmount))}</td>
                  <td className="py-2.5 px-4 font-mono text-xs">{item.costCode}</td>
                  <td className="py-2.5 px-4 text-xs">Rev {item.revisionNo}</td>
                  <td className="py-2.5 px-4 text-xs">{item.status}</td>
                  <td className="py-2.5 px-4">
                    <EditModalButton
                      title={`تعديل البند: ${item.itemNo}`}
                      endpoint={`/api/projects/${selectedId}/boq`}
                      basePayload={{ boqId: item.id }}
                      deleteUrl={`/api/projects/${selectedId}/boq?boqId=${item.id}`}
                      onSaved={() => loadBoq(selectedId)}
                      fields={[
                        { name: "description", label: "الوصف", type: "text", value: item.description },
                        { name: "unit", label: "الوحدة", type: "text", value: item.unit },
                        { name: "qty", label: "الكمية", type: "number", value: Number(item.qty) },
                        { name: "unitRate", label: "سعر الوحدة", type: "number", value: Number(item.unitRate) },
                        { name: "costCode", label: "كود التكلفة", type: "text", value: item.costCode },
                        {
                          name: "status",
                          label: "الحالة",
                          type: "select",
                          value: item.status,
                          options: [
                            { value: "DRAFT", label: "مسودة" },
                            { value: "IN_REVIEW", label: "قيد المراجعة" },
                            { value: "APPROVED", label: "معتمد" },
                            { value: "CANCELLED", label: "ملغي" },
                          ],
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Revisions & Import Preview & Copy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-slate-900 text-sm">إدارة الإصدارات والمقارنة</h3>
          <div className="flex gap-2">
            <input
              value={revReason}
              onChange={(e) => setRevReason(e.target.value)}
              placeholder="سبب الإصدار الجديد..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleCreateRevision}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              إنشاء إصدار
            </button>
          </div>
          <div className="space-y-2">
            {revisions.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs"
              >
                <div>
                  <span className="font-bold">إصدار #{r.revisionNo}</span> — {r.reason}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{formatCurrency(Number(r.totalAmount))}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100">{r.status}</span>
                  {r.status !== "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => handleApproveRevision(r.id)}
                      className="rounded bg-emerald-600 px-2 py-0.5 text-white cursor-pointer"
                    >
                      اعتماد
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs">
            <span>مقارنة من</span>
            <input
              type="number"
              min={1}
              value={fromRev}
              onChange={(e) => setFromRev(Number(e.target.value))}
              className="w-14 rounded border px-2 py-1"
            />
            <span>إلى</span>
            <input
              type="number"
              min={1}
              value={toRev}
              onChange={(e) => setToRev(Number(e.target.value))}
              className="w-14 rounded border px-2 py-1"
            />
            <button
              type="button"
              onClick={handleCompare}
              className="rounded bg-amber-500 px-3 py-1 font-semibold text-slate-950 cursor-pointer"
            >
              مقارنة
            </button>
          </div>
          {diffResult && (
            <div className="rounded bg-slate-50 p-3 text-xs space-y-1">
              <div className="font-bold">صافي الفرق: {formatCurrency(diffResult.netDelta)}</div>
              {diffResult.items.map((d) => (
                <div key={d.itemNo} className="flex justify-between">
                  <span className="font-mono">{d.itemNo}</span>
                  <span>{d.changeType}</span>
                  <span className="font-bold">{formatCurrency(d.deltaAmount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-slate-900 text-sm">استيراد CSV/Excel بالمعاينة قبل الحفظ</h3>
          <textarea
            rows={4}
            placeholder="BOQ-05, أعمال بلاط سيراميك, م2, 200, 90, CC-FIN-01"
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreview(null);
            }}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePreview}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              معاينة والتحقق
            </button>
            {preview?.canCommit && (
              <button
                type="button"
                onClick={handleCommit}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                اعتماد وحفظ ({preview.validCount})
              </button>
            )}
          </div>
          {preview && (
            <div className="rounded-lg border p-3 text-xs space-y-1">
              <div>
                صالح: <span className="font-bold text-emerald-700">{preview.validCount}</span> • أخطاء:{" "}
                <span className="font-bold text-rose-700">{preview.errorCount}</span> • الإجمالي:{" "}
                <span className="font-bold">{formatCurrency(preview.totalAmount)}</span>
              </div>
              {preview.errors.map((e) => (
                <div key={`${e.rowNumber}-${e.itemNo}`} className="text-rose-700">
                  صف {e.rowNumber} ({e.itemNo || "—"}): {e.message}
                </div>
              ))}
            </div>
          )}

          {projects.length > 1 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-700">نسخ المقايسة لمشروع آخر:</div>
              <div className="flex gap-2">
                <select
                  value={copyTargetId}
                  onChange={(e) => setCopyTargetId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  {projects
                    .filter((p) => p.id !== selectedId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  نسخ
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* JMS Measurement Sheets Panel */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">
            محاضر القياس الموقعي المشتركة (JMS) — {sheets.length}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            يدعم صيغ الحصر الرياضية (مثال: 4 * 5 * 0.25) وينبه تلقائياً عند تجاوز الكمية التعاقدية
          </p>
        </div>

        <form onSubmit={handleAddJms} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
          <select
            value={jmsForm.boqItemId}
            onChange={(e) => setJmsForm({ ...jmsForm, boqItemId: e.target.value })}
            className="sm:col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
          >
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.itemNo} — {i.description}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="رقم JMS (مثال JMS-01)"
            value={jmsForm.jmsNumber}
            onChange={(e) => setJmsForm({ ...jmsForm, jmsNumber: e.target.value })}
            className="rounded-lg border border-slate-300 px-2.5 py-2"
          />
          <input
            required
            placeholder="الموقع / المحور"
            value={jmsForm.locationReference}
            onChange={(e) => setJmsForm({ ...jmsForm, locationReference: e.target.value })}
            className="rounded-lg border border-slate-300 px-2.5 py-2"
          />
          <input
            placeholder="صيغة الحصر أو الكمية"
            value={jmsForm.takeoffFormula || jmsForm.measuredQty}
            onChange={(e) => {
              const v = e.target.value;
              if (/[+\-*/()]/.test(v)) {
                setJmsForm({ ...jmsForm, takeoffFormula: v, measuredQty: "" });
              } else {
                setJmsForm({ ...jmsForm, takeoffFormula: "", measuredQty: v });
              }
            }}
            className="rounded-lg border border-slate-300 px-2.5 py-2"
          />
          <button
            type="submit"
            disabled={items.length === 0}
            className="rounded-lg bg-slate-900 text-white font-semibold px-3 py-2 cursor-pointer disabled:opacity-50"
          >
            حفظ JMS
          </button>
        </form>

        {sheets.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-2 px-3">رقم المحضر</th>
                  <th className="py-2 px-3">البند</th>
                  <th className="py-2 px-3">الموقع</th>
                  <th className="py-2 px-3">المعادلة</th>
                  <th className="py-2 px-3">الكمية المقاسة</th>
                  <th className="py-2 px-3">الحالة</th>
                  <th className="py-2 px-3">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheets.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-3 font-mono font-semibold">{s.jmsNumber}</td>
                    <td className="py-2 px-3">{s.boqItem?.itemNo ?? "—"}</td>
                    <td className="py-2 px-3">{s.locationReference}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{s.takeoffFormula || "—"}</td>
                    <td className="py-2 px-3 font-bold">{formatNumber(Number(s.measuredQty))}</td>
                    <td className="py-2 px-3">{s.sheetStatus}</td>
                    <td className="py-2 px-3">
                      <EditModalButton
                        title={`تعديل محضر القياس: ${s.jmsNumber}`}
                        endpoint="/api/boq/measurement-sheets"
                        basePayload={{ sheetId: s.id }}
                        deleteUrl={`/api/boq/measurement-sheets?sheetId=${s.id}`}
                        onSaved={() => loadBoq(selectedId)}
                        fields={[
                          { name: "locationReference", label: "الموقع / المحور", type: "text", value: s.locationReference },
                          { name: "measuredQty", label: "الكمية المقاسة", type: "number", value: Number(s.measuredQty) },
                          {
                            name: "sheetStatus",
                            label: "الحالة",
                            type: "select",
                            value: s.sheetStatus,
                            options: [
                              { value: "DRAFT", label: "مسودة" },
                              { value: "AGREED_ON_SITE", label: "متفق عليه بالموقع" },
                              { value: "DISPUTED", label: "متنازع عليه" },
                            ],
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
