"use client";

import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/format";
import {
  summarizeStructuralTakeoff,
  type StructuralElementInput,
  type StructuralElementType,
  type MaterialReconciliationResult,
} from "@/lib/math/takeoff";
import {
  FLOOR_LABEL_OPTIONS,
  SPACE_TYPE_OPTIONS,
} from "@/lib/schedule/villa-blueprint";

interface ProjectOpt {
  id: string;
  code: string;
  name: string;
}

interface FinishSystemOpt {
  id: string;
  code: string;
  name: string;
  surfaceType: string;
}

interface SpaceRow {
  id: string;
  buildingName: string;
  floorName: string;
  unitName: string;
  spaceName: string;
  spaceType: string;
  geometry: {
    calculatedFloorArea: number;
    calculatedCeilingArea: number;
    grossWallArea: number;
    openingsDeductionArea: number;
    calculatedNetWallArea: number;
    effectiveWallArea: number;
    formulas: {
      floor: string;
      grossWalls: string;
      openings: string;
      netWalls: string;
    };
  };
}

interface EstimateRow {
  id: string;
  surfaceType: string;
  calculationFormula: string;
  theoreticalQty: string | number;
  totalWithWasteQty: string | number;
  packCountCeil: number;
  boqQtySnapshot?: string | number | null;
  approvedQty?: string | number | null;
  approvalStatus: string;
  space?: { unitName: string; spaceName: string } | null;
  spec: { code: string; name: string; baseUnit: string };
  product?: { name: string; packUnit: string } | null;
  boqItem?: { itemNo: string; description: string } | null;
}

export function EstimationStudioClient({
  projects,
  finishSystems,
}: {
  projects: ProjectOpt[];
  finishSystems: FinishSystemOpt[];
}) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "");
  const [activeTab, setActiveTab] = useState<"spaces" | "structural" | "reconciliation">("spaces");
  const [spaces, setSpaces] = useState<SpaceRow[]>([]);
  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [reconciliationRows, setReconciliationRows] = useState<MaterialReconciliationResult[]>([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState("");
  const [selectedFinishId, setSelectedFinishId] = useState(finishSystems[0]?.id ?? "");
  const [surfaceType, setSurfaceType] = useState("WALL");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Structural Takeoff state
  const [structElements, setStructElements] = useState<StructuralElementInput[]>([
    {
      elementName: "قواعد منفصلة F1",
      elementType: "FOOTING",
      lengthM: 2.2,
      widthM: 1.8,
      heightOrThicknessM: 0.6,
      count: 12,
    },
  ]);
  const [structDraft, setStructDraft] = useState({
    elementName: "أعمدة الدور الأرضي C1",
    elementType: "COLUMN" as StructuralElementType,
    lengthM: "0.6",
    widthM: "0.3",
    heightOrThicknessM: "3.6",
    count: "16",
    deductionAreaM2: "0",
  });

  // New Space Form
  const [floorName, setFloorName] = useState("الدور الأرضي");
  const [unitName, setUnitName] = useState("شقة 1");
  const [spaceType, setSpaceType] = useState("BEDROOM");
  const [spaceName, setSpaceName] = useState("غرفة نوم رئيسية");
  const [identicalCount, setIdenticalCount] = useState("1");
  const [lengthM, setLengthM] = useState("4");
  const [widthM, setWidthM] = useState("5");
  const [heightM, setHeightM] = useState("3.2");
  const [doorCount, setDoorCount] = useState("1");
  const [doorWidthM, setDoorWidthM] = useState("0.9");
  const [doorHeightM, setDoorHeightM] = useState("2.1");
  const [windowCount, setWindowCount] = useState("1");
  const [windowWidthM, setWindowWidthM] = useState("1.5");
  const [windowHeightM, setWindowHeightM] = useState("1.5");

  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/estimation/spaces?projectId=${selectedProjectId}`).then((r) => r.json()),
      fetch(`/api/estimation/estimates?projectId=${selectedProjectId}`).then((r) => r.json()),
      fetch(`/api/estimation/reconciliation?projectId=${selectedProjectId}`).then((r) => r.json()),
    ])
      .then(([sp, est, rec]) => {
        if (cancelled) return;
        const spList = Array.isArray(sp) ? sp : [];
        setSpaces(spList);
        if (spList.length > 0) setSelectedSpaceId(spList[0].id);
        setEstimates(Array.isArray(est) ? est : []);
        setReconciliationRows(Array.isArray(rec?.rows) ? rec.rows : []);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل بيانات الفراغات والتقدير");
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProjectId]);

  async function refreshProjectData() {
    if (!selectedProjectId) return;
    const [sp, est, rec] = await Promise.all([
      fetch(`/api/estimation/spaces?projectId=${selectedProjectId}`).then((r) => r.json()),
      fetch(`/api/estimation/estimates?projectId=${selectedProjectId}`).then((r) => r.json()),
      fetch(`/api/estimation/reconciliation?projectId=${selectedProjectId}`).then((r) => r.json()),
    ]);
    const spList = Array.isArray(sp) ? sp : [];
    setSpaces(spList);
    if (!selectedSpaceId && spList.length > 0) setSelectedSpaceId(spList[0].id);
    setEstimates(Array.isArray(est) ? est : []);
    setReconciliationRows(Array.isArray(rec?.rows) ? rec.rows : []);
  }

  async function handleDeleteEstimate(estimateId: string) {
    if (!window.confirm("هل أنت متأكد من حذف سطر التقدير؟")) return;
    setError("");
    const res = await fetch(`/api/estimation/estimates?estimateId=${estimateId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || "تعذر حذف سطر التقدير");
    } else {
      await refreshProjectData();
    }
  }

  async function handleDeleteSpace(spaceId: string) {
    if (!window.confirm("هل أنت متأكد من حذف هذا الفراغ؟")) return;
    setError("");
    const res = await fetch(`/api/estimation/spaces?spaceId=${spaceId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || "تعذر حذف الفراغ");
    } else {
      await refreshProjectData();
    }
  }

  async function handleApproveEstimate(estimateId: string, qtyValue: number) {
    setError("");
    setMsg("");
    const res = await fetch("/api/estimation/estimates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estimateId,
        approvedQty: qtyValue,
        approvalStatus: "APPROVED",
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر اعتماد التقدير");
    else {
      setMsg("تم اعتماد التقدير الكمي بنجاح");
      await refreshProjectData();
    }
  }

  function handleAddStructuralElement(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const next: StructuralElementInput = {
        elementName: structDraft.elementName,
        elementType: structDraft.elementType,
        lengthM: Number(structDraft.lengthM),
        widthM: Number(structDraft.widthM),
        heightOrThicknessM: Number(structDraft.heightOrThicknessM),
        count: Math.floor(Number(structDraft.count)),
        deductionAreaM2: Number(structDraft.deductionAreaM2 || 0),
      };
      summarizeStructuralTakeoff([next]);
      setStructElements((prev) => [...prev, next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "بيانات العنصر الإنشائي غير صالحة");
    }
  }

  const structSummary = (() => {
    try {
      return summarizeStructuralTakeoff(structElements);
    } catch {
      return { lines: [], totalConcreteM3: 0, totalFormworkM2: 0 };
    }
  })();

  async function handleAddSpace(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const openings = [];
    if (Number(doorCount) > 0) {
      openings.push({
        openingType: "DOOR",
        label: "باب",
        widthM: Number(doorWidthM),
        heightM: Number(doorHeightM),
        count: Math.max(0, Math.floor(Number(doorCount))),
      });
    }
    if (Number(windowCount) > 0) {
      openings.push({
        openingType: "WINDOW",
        label: "شباك",
        widthM: Number(windowWidthM),
        heightM: Number(windowHeightM),
        count: Math.max(0, Math.floor(Number(windowCount))),
      });
    }
    const copies = Math.max(1, Math.min(50, Math.floor(Number(identicalCount) || 1)));
    const res = await fetch("/api/estimation/spaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: selectedProjectId,
        floorName,
        unitName,
        spaceType,
        spaceName,
        identicalCount: copies,
        lengthM: Number(lengthM),
        widthM: Number(widthM),
        heightM: Number(heightM),
        openings,
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر إضافة الفراغ");
    else {
      setMsg(
        copies > 1
          ? `تمت إضافة ${copies} فراغات متماثلة وحساب المساحات وخصم الفتحات بنجاح`
          : "تمت إضافة الفراغ وحساب المساحات وخصم الفتحات بنجاح"
      );
      setSelectedSpaceId(data.id);
      await refreshProjectData();
    }
  }

  async function handleCalculateEstimate() {
    if (!selectedProjectId || !selectedSpaceId || !selectedFinishId) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/estimation/estimates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: selectedProjectId,
        spaceId: selectedSpaceId,
        finishSystemId: selectedFinishId,
        surfaceType,
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر حساب التقدير");
    else {
      const warnText =
        data.warnings?.length > 0
          ? ` (تنبيه: ${data.warnings.length} مادة تنقصها بيانات فنية)`
          : "";
      setMsg(`تم توليد ${data.lines?.length ?? 0} أسطر تقدير كمي${warnText}`);
      await refreshProjectData();
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            حاسبة تقدير الكميات من الفراغات والربط بـ BOQ
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            حساب المساحات وخصم الفتحات، تطبيق أنظمة التشطيب والهالك، وتقريب العبوات للأعلى بدون اختلاق قيم فنية
          </p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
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
      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {msg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab("spaces")}
          className={`px-4 py-2 rounded-lg font-medium cursor-pointer ${
            activeTab === "spaces"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          حصر الفراغات والتشطيبات المعمارية
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("structural")}
          className={`px-4 py-2 rounded-lg font-medium cursor-pointer ${
            activeTab === "structural"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          حصر العناصر الإنشائية (خرسانة وشدة)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("reconciliation")}
          className={`px-4 py-2 rounded-lg font-medium cursor-pointer ${
            activeTab === "reconciliation"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          مطابقة الحصر النظري مع منصرف المخزن ({reconciliationRows.length})
        </button>
      </div>

      {activeTab === "spaces" && (
        <>
      {/* Add Space + Run Estimator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="font-bold text-slate-900 text-sm">إضافة فراغ أو مساحات متماثلة (حمام / مطبخ / غرفة / صالة / فراغ)</h2>
          <form onSubmit={handleAddSpace} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                value={floorName}
                onChange={(e) => setFloorName(e.target.value)}
                className="rounded border px-2.5 py-2 bg-white"
              >
                {FLOOR_LABEL_OPTIONS.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <select
                value={spaceType}
                onChange={(e) => {
                  const opt = SPACE_TYPE_OPTIONS.find((o) => o.value === e.target.value);
                  setSpaceType(e.target.value);
                  if (opt) setSpaceName(opt.label);
                }}
                className="rounded border px-2.5 py-2 bg-white"
              >
                {SPACE_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <input
                required
                type="number"
                min="1"
                max="50"
                value={identicalCount}
                onChange={(e) => setIdenticalCount(e.target.value)}
                placeholder="العدد المتماثل"
                title="عدد المساحات المتماثلة"
                className="rounded border px-2.5 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="الشقة / الوحدة"
                className="rounded border px-3 py-2"
              />
              <input
                required
                value={spaceName}
                onChange={(e) => setSpaceName(e.target.value)}
                placeholder="اسم الفراغ"
                className="rounded border px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">الطول (م)</label>
                <input required type="number" step="0.01" min="0" value={lengthM} onChange={(e) => setLengthM(e.target.value)} className="w-full rounded border px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">العرض (م)</label>
                <input required type="number" step="0.01" min="0" value={widthM} onChange={(e) => setWidthM(e.target.value)} className="w-full rounded border px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">الارتفاع (م)</label>
                <input required type="number" step="0.01" min="0" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="w-full rounded border px-2.5 py-1.5" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">عدد الأبواب</label>
                <input type="number" min="0" value={doorCount} onChange={(e) => setDoorCount(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">عرض الباب (م)</label>
                <input type="number" step="0.05" min="0" value={doorWidthM} onChange={(e) => setDoorWidthM(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">ارتفاع الباب (م)</label>
                <input type="number" step="0.05" min="0" value={doorHeightM} onChange={(e) => setDoorHeightM(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">عدد الشبابيك</label>
                <input type="number" min="0" value={windowCount} onChange={(e) => setWindowCount(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">عرض الشباك (م)</label>
                <input type="number" step="0.05" min="0" value={windowWidthM} onChange={(e) => setWindowWidthM(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">ارتفاع الشباك (م)</label>
                <input type="number" step="0.05" min="0" value={windowHeightM} onChange={(e) => setWindowHeightM(e.target.value)} className="w-full rounded border px-2 py-1.5" />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 text-white font-semibold px-4 py-2 cursor-pointer"
            >
              حفظ الفراغ / المساحات وحساب الفتحات
            </button>
          </form>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="font-bold text-slate-900 text-sm">توليد تقدير كميات الخامات والعبوات</h2>
          <div className="space-y-3 text-xs">
            <select
              value={selectedSpaceId}
              onChange={(e) => setSelectedSpaceId(e.target.value)}
              className="w-full rounded border px-3 py-2"
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.unitName} — {s.spaceName} (صافي الجدران: {s.geometry.effectiveWallArea} م²)
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={selectedFinishId}
                onChange={(e) => setSelectedFinishId(e.target.value)}
                className="rounded border px-3 py-2"
              >
                {finishSystems.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
              <select
                value={surfaceType}
                onChange={(e) => setSurfaceType(e.target.value)}
                className="rounded border px-3 py-2"
              >
                <option value="WALL">الجدران (صافي بعد الفتحات)</option>
                <option value="FLOOR">الأرضية</option>
                <option value="CEILING">السقف</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleCalculateEstimate}
              disabled={!selectedSpaceId || !selectedFinishId}
              className="rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold px-4 py-2 disabled:opacity-50 cursor-pointer"
            >
              احسب التقدير الكمي والعبوات
            </button>
          </div>
        </div>
      </div>

      {/* Spaces Geometry Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {spaces.map((s) => (
          <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 text-sm">
                {s.buildingName} • {s.unitName} • {s.spaceName}
              </div>
              <button
                type="button"
                onClick={() => handleDeleteSpace(s.id)}
                className="text-rose-600 hover:underline text-[11px] cursor-pointer"
              >
                حذف
              </button>
            </div>
            <div>الأرضية والسقف: {s.geometry.formulas.floor}</div>
            <div>الجدران الإجمالية: {s.geometry.formulas.grossWalls}</div>
            <div className="text-rose-700">خصم الفتحات: {s.geometry.formulas.openings}</div>
            <div className="font-bold text-emerald-700">صافي الجدران: {s.geometry.formulas.netWalls}</div>
          </div>
        ))}
      </div>

      {/* Estimates Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900 text-sm">
            أسطر التقدير الكمي والربط بـ BOQ ({estimates.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr>
                <th className="py-2.5 px-3">الفراغ</th>
                <th className="py-2.5 px-3">المادة / المنتج</th>
                <th className="py-2.5 px-3">المعادلة</th>
                <th className="py-2.5 px-3">الكمية النظرية</th>
                <th className="py-2.5 px-3">بعد الهالك</th>
                <th className="py-2.5 px-3">العبوات (سقف)</th>
                <th className="py-2.5 px-3">بند BOQ</th>
                <th className="py-2.5 px-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {estimates.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/50 text-xs">
                  <td className="py-2.5 px-3">
                    {e.space ? `${e.space.unitName} - ${e.space.spaceName}` : "—"}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{e.spec.name}</div>
                    {e.product && <div className="text-slate-500">{e.product.name}</div>}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                    {e.calculationFormula}
                  </td>
                  <td className="py-2.5 px-3">
                    {formatNumber(Number(e.theoreticalQty))} {e.spec.baseUnit}
                  </td>
                  <td className="py-2.5 px-3 font-semibold">
                    {formatNumber(Number(e.totalWithWasteQty))} {e.spec.baseUnit}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-amber-700">
                    {e.packCountCeil} {e.product?.packUnit || "عبوة"}
                  </td>
                  <td className="py-2.5 px-3">{e.boqItem ? e.boqItem.itemNo : "غير مربوط"}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          e.approvalStatus === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : e.approvalStatus === "INCOMPLETE_DATA"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {e.approvalStatus}
                      </span>
                      {e.approvalStatus === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => handleApproveEstimate(e.id, Number(e.totalWithWasteQty))}
                          className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          اعتماد
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteEstimate(e.id)}
                        className="rounded bg-rose-50 px-2 py-0.5 text-[11px] text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {activeTab === "structural" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddStructuralElement}
            className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs"
          >
            <div className="col-span-2">
              <label className="block text-slate-600 mb-1">اسم العنصر</label>
              <input
                required
                value={structDraft.elementName}
                onChange={(e) => setStructDraft({ ...structDraft, elementName: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">النوع</label>
              <select
                value={structDraft.elementType}
                onChange={(e) =>
                  setStructDraft({
                    ...structDraft,
                    elementType: e.target.value as StructuralElementType,
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              >
                <option value="FOOTING">قواعد (FOOTING)</option>
                <option value="COLUMN">أعمدة (COLUMN)</option>
                <option value="BEAM">كمرات/ميدات (BEAM)</option>
                <option value="SLAB">بلاطات (SLAB)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">الطول (م)</label>
              <input
                required
                type="number"
                step="0.01"
                value={structDraft.lengthM}
                onChange={(e) => setStructDraft({ ...structDraft, lengthM: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">العرض (م)</label>
              <input
                required
                type="number"
                step="0.01"
                value={structDraft.widthM}
                onChange={(e) => setStructDraft({ ...structDraft, widthM: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">الارتفاع / السماكة (م)</label>
              <input
                required
                type="number"
                step="0.01"
                value={structDraft.heightOrThicknessM}
                onChange={(e) =>
                  setStructDraft({ ...structDraft, heightOrThicknessM: e.target.value })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">العدد</label>
              <input
                required
                type="number"
                min="1"
                value={structDraft.count}
                onChange={(e) => setStructDraft({ ...structDraft, count: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
              >
                + إضافة عنصر
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">إجمالي حجم الخرسانة</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {formatNumber(structSummary.totalConcreteM3)} م³
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">إجمالي مساحة الشدة الخشبية (Formwork)</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {formatNumber(structSummary.totalFormworkM2)} م²
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">العنصر</th>
                  <th className="py-2.5 px-3">النوع</th>
                  <th className="py-2.5 px-3">العدد</th>
                  <th className="py-2.5 px-3">المعادلة</th>
                  <th className="py-2.5 px-3">الخرسانة (م³)</th>
                  <th className="py-2.5 px-3">الشدة (م²)</th>
                  <th className="py-2.5 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {structSummary.lines.map((l, idx) => (
                  <tr key={`${l.elementName}-${idx}`}>
                    <td className="py-2.5 px-3 font-medium">{l.elementName}</td>
                    <td className="py-2.5 px-3">{l.elementType}</td>
                    <td className="py-2.5 px-3">{l.count}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                      {l.formulaText}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {formatNumber(l.concreteVolumeM3)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-amber-700">
                      {formatNumber(l.formworkAreaM2)}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          setStructElements((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 hover:underline cursor-pointer"
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "reconciliation" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="py-2.5 px-3">كود التكلفة</th>
                <th className="py-2.5 px-3">البند / المواصفة</th>
                <th className="py-2.5 px-3">الحصر النظري (+الهالك)</th>
                <th className="py-2.5 px-3">المنصرف الفعلي من المخزن</th>
                <th className="py-2.5 px-3">الفرق</th>
                <th className="py-2.5 px-3">نسبة الانحراف</th>
                <th className="py-2.5 px-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reconciliationRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    لا توجد تقديرات كمية أو حركات صرف مخزنية لهذا المشروع بعد.
                  </td>
                </tr>
              ) : (
                reconciliationRows.map((r) => (
                  <tr key={r.costCode}>
                    <td className="py-2.5 px-3 font-mono">{r.costCode}</td>
                    <td className="py-2.5 px-3 font-medium">{r.label}</td>
                    <td className="py-2.5 px-3">{formatNumber(r.theoreticalWithWasteQty)}</td>
                    <td className="py-2.5 px-3 font-semibold">{formatNumber(r.actualIssuedQty)}</td>
                    <td className="py-2.5 px-3">{formatNumber(r.varianceQty)}</td>
                    <td className="py-2.5 px-3">
                      {r.variancePct !== null ? `${r.variancePct}%` : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          r.status === "OVER_CONSUMPTION"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : r.status === "WITHIN_ALLOWANCE"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
