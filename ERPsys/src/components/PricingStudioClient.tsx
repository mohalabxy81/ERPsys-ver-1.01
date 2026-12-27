"use client";

import { useEffect, useState, useCallback } from "react";
import { Calculator, Layers, PackageCheck, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { formatCurrency, formatNumber } from "@/lib/format";
import { summarizeBbsSchedule, type BbsLineInput } from "@/lib/math/pricing";

interface ProjectOption {
  id: string;
  code: string;
  name: string;
}

interface RateLine {
  id: string;
  resourceType: string;
  resourceName: string;
  qtyPerUnit: number;
  unitCost: number;
  wastePct: number;
  netCost: number;
}

interface BoqPricingItem {
  id: string;
  itemNo: string;
  description: string;
  unit: string;
  qty: number;
  unitRate: number;
  totalAmount: number;
  costCode: string;
  rates: RateLine[];
  pricing: {
    directCostPerUnit: number;
    overheadAmount: number;
    costWithOverhead: number;
    profitAmount: number;
    recommendedUnitRate: number;
    varianceVsCurrent: number | null;
    effectiveMarginPct: number | null;
  };
}

interface WorkRateBenchmark {
  id: string;
  rateCode: string;
  specialty: string;
  activityDescription: string;
  unit: string;
  unitRate: number;
  partyName: string;
}

interface OfferBenchmark {
  id: string;
  partyName: string;
  specName: string;
  productName: string;
  saleUnit: string;
  baseUnit: string;
  baseUnitPrice: number;
}

interface BoqTemplateRecord {
  id: string;
  code: string;
  name: string;
  standard: string;
  _count?: { items: number };
  items: Array<{
    id: string;
    itemNo: string;
    description: string;
    unit: string;
    defaultQty: number;
    defaultRate: number;
  }>;
}

const REBAR_DIAMETERS = [8, 10, 12, 14, 16, 18, 20, 22, 25, 32];

export function PricingStudioClient({ projects }: { projects: ProjectOption[] }) {
  const [tab, setTab] = useState<"rate-analysis" | "bbs" | "templates">("rate-analysis");
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "");
  const [overheadPct, setOverheadPct] = useState("10");
  const [profitPct, setProfitPct] = useState("15");

  const [items, setItems] = useState<BoqPricingItem[]>([]);
  const [selectedBoqId, setSelectedBoqId] = useState("");
  const [workRates, setWorkRates] = useState<WorkRateBenchmark[]>([]);
  const [marketOffers, setMarketOffers] = useState<OfferBenchmark[]>([]);
  const [templates, setTemplates] = useState<BoqTemplateRecord[]>([]);

  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Rate analysis form
  const [rateForm, setRateForm] = useState({
    resourceType: "MATERIAL",
    resourceName: "",
    qtyPerUnit: "1",
    unitCost: "",
    wastePct: "5",
  });

  // Template save form
  const [tplForm, setTplForm] = useState({ code: "", name: "" });

  // BBS interactive rows
  const [bbsLines, setBbsLines] = useState<BbsLineInput[]>([
    {
      barMark: "B1",
      elementName: "قواعد منفصلة F1",
      diameterMm: 16,
      lengthM: 2.4,
      countPerMember: 12,
      membersCount: 8,
      wastePct: 0.05,
    },
  ]);
  const [bbsDraft, setBbsDraft] = useState({
    barMark: "B2",
    elementName: "أعمدة الدور الأرضي C1",
    diameterMm: 16,
    lengthM: 3.8,
    countPerMember: 8,
    membersCount: 10,
    wastePctPct: 5,
  });

  const loadRateAnalysis = useCallback(async () => {
    if (!selectedProjectId) return;
    setLoading(true);
    setError("");
    try {
      const ov = Number(overheadPct) / 100;
      const pr = Number(profitPct) / 100;
      const res = await fetch(
        `/api/projects/${selectedProjectId}/rate-analysis?overheadPct=${ov}&profitPct=${pr}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر تحميل تحليل الأسعار");
        return;
      }
      const fetchedItems: BoqPricingItem[] = Array.isArray(data.items) ? data.items : [];
      setItems(fetchedItems);
      setWorkRates(Array.isArray(data.workRates) ? data.workRates : []);
      setMarketOffers(Array.isArray(data.marketOffers) ? data.marketOffers : []);
      setSelectedBoqId((prev) =>
        fetchedItems.some((i) => i.id === prev) ? prev : fetchedItems[0]?.id ?? ""
      );
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, overheadPct, profitPct]);

  const loadTemplates = useCallback(async () => {
    try {
      const res = await fetch("/api/boq/templates");
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setTemplates(data);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    const ov = Number(overheadPct) / 100;
    const pr = Number(profitPct) / 100;
    fetch(`/api/projects/${selectedProjectId}/rate-analysis?overheadPct=${ov}&profitPct=${pr}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok) {
          setError(d.error || "تعذر تحميل تحليل الأسعار");
          return;
        }
        const fetchedItems: BoqPricingItem[] = Array.isArray(d.items) ? d.items : [];
        setItems(fetchedItems);
        setWorkRates(Array.isArray(d.workRates) ? d.workRates : []);
        setMarketOffers(Array.isArray(d.marketOffers) ? d.marketOffers : []);
        setSelectedBoqId((prev) =>
          fetchedItems.some((i) => i.id === prev) ? prev : fetchedItems[0]?.id ?? ""
        );
      })
      .catch(() => {
        if (!cancelled) setError("تعذر الاتصال بالخادم");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, overheadPct, profitPct]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/boq/templates")
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!cancelled && ok && Array.isArray(d)) {
          setTemplates(d);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedItem = items.find((i) => i.id === selectedBoqId) ?? null;

  async function handleAddRateLine(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId || !selectedBoqId) return;
    setError("");
    setMsg("");
    const res = await fetch(`/api/projects/${selectedProjectId}/rate-analysis`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        boqId: selectedBoqId,
        resourceType: rateForm.resourceType,
        resourceName: rateForm.resourceName,
        qtyPerUnit: Number(rateForm.qtyPerUnit),
        unitCost: Number(rateForm.unitCost),
        wastePct: Number(rateForm.wastePct) / 100,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر إضافة مكون التكلفة");
    } else {
      setMsg("تمت إضافة مكون التكلفة بنجاح");
      setRateForm({ ...rateForm, resourceName: "", unitCost: "" });
      await loadRateAnalysis();
    }
  }

  async function handleDeleteRateLine(rateId: string) {
    if (!selectedProjectId) return;
    setError("");
    const res = await fetch(
      `/api/projects/${selectedProjectId}/rate-analysis?rateId=${rateId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadRateAnalysis();
    }
  }

  async function handleApplyRecommendedRate(boqId: string, recommendedRate: number) {
    if (!selectedProjectId) return;
    setError("");
    setMsg("");
    const res = await fetch(`/api/projects/${selectedProjectId}/rate-analysis`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ boqId, newUnitRate: recommendedRate }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر تحديث سعر البند");
    } else {
      setMsg("تم اعتماد السعر المقترح وتحديث بند المقايسة");
      await loadRateAnalysis();
    }
  }

  function handleAddBbsLine(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (
      !bbsDraft.barMark ||
      !bbsDraft.elementName ||
      Number(bbsDraft.lengthM) <= 0 ||
      Number(bbsDraft.countPerMember) <= 0 ||
      Number(bbsDraft.membersCount) <= 0
    ) {
      setError("بيانات سيخ التسليح غير صالحة");
      return;
    }
    setBbsLines((prev) => [
      ...prev,
      {
        barMark: bbsDraft.barMark,
        elementName: bbsDraft.elementName,
        diameterMm: Number(bbsDraft.diameterMm),
        lengthM: Number(bbsDraft.lengthM),
        countPerMember: Math.floor(Number(bbsDraft.countPerMember)),
        membersCount: Math.floor(Number(bbsDraft.membersCount)),
        wastePct: Number(bbsDraft.wastePctPct) / 100,
      },
    ]);
  }

  async function handleSaveProjectAsTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: tplForm.code,
        name: tplForm.name,
        sourceProjectId: selectedProjectId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر حفظ القالب");
    } else {
      setMsg(`تم حفظ القالب "${data.name}" بنجاح`);
      setTplForm({ code: "", name: "" });
      await loadTemplates();
    }
  }

  async function handleApplyTemplate(templateId: string) {
    if (!selectedProjectId) return;
    setError("");
    setMsg("");
    const res = await fetch("/api/boq/templates/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, targetProjectId: selectedProjectId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر تطبيق القالب");
    } else {
      setMsg(`تمت إضافة ${data.appliedCount} بند من القالب إلى المشروع`);
      await loadRateAnalysis();
    }
  }

  const bbsSummary = (() => {
    try {
      return summarizeBbsSchedule(bbsLines);
    } catch {
      return { lines: [], totalWeightKg: 0, totalWeightTon: 0, byDiameter: [] };
    }
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            استوديو التسعير وتحليل الأسعار (Pricing & BBS)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            تحليل التكلفة المباشرة والربط بأسعار السوق، تفريد حديد التسليح (d²/162)، ومكتبة القوالب
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab("rate-analysis")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
            tab === "rate-analysis"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>تحليل الأسعار والربحية</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("bbs")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
            tab === "bbs"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>تفريد حديد التسليح (BBS)</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("templates")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${
            tab === "templates"
              ? "bg-amber-500 text-slate-950"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>قوالب البنود القياسية ({templates.length})</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-sm border border-rose-200">
          {error}
        </div>
      )}
      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-sm border border-emerald-200">
          {msg}
        </div>
      )}

      {/* TAB 1: Rate Analysis */}
      {tab === "rate-analysis" && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                المصاريف غير المباشرة (Overhead %)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={overheadPct}
                onChange={(e) => setOverheadPct(e.target.value)}
                className="w-32 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                هامش الربح المستهدف (Profit %)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={profitPct}
                onChange={(e) => setProfitPct(e.target.value)}
                className="w-32 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="text-xs text-slate-500 pt-4">
              {loading ? "جاري التحديث..." : `إجمالي البنود القابلة للتحليل: ${items.length}`}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* BOQ Items List */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 max-h-[520px] overflow-y-auto">
              <h2 className="font-bold text-sm text-slate-900 mb-2">بنود المقايسة</h2>
              {items.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد بنود في هذا المشروع.</p>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedBoqId(item.id)}
                    className={`w-full text-right p-3 rounded-lg border text-xs transition-colors cursor-pointer ${
                      selectedBoqId === item.id
                        ? "border-amber-500 bg-amber-50"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>
                        {item.itemNo} — {item.description}
                      </span>
                      <span className="text-slate-500">{item.unit}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-slate-600">
                      <span>التكلفة المباشرة: {formatCurrency(item.pricing.directCostPerUnit)}</span>
                      <span>السعر الحالي: {formatCurrency(item.unitRate)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Selected BOQ Item Breakdown */}
            <div className="lg:col-span-2 space-y-4">
              {selectedItem ? (
                <>
                  <div className="bg-white rounded-xl border border-slate-200 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span className="text-xs font-mono text-slate-500">
                          {selectedItem.itemNo} • {selectedItem.costCode}
                        </span>
                        <h3 className="text-lg font-bold text-slate-900">
                          {selectedItem.description}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyRecommendedRate(
                            selectedItem.id,
                            selectedItem.pricing.recommendedUnitRate
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          اعتماد السعر المقترح (
                          {formatCurrency(selectedItem.pricing.recommendedUnitRate)})
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-slate-500">التكلفة المباشرة</div>
                        <div className="font-bold text-slate-900 mt-1">
                          {formatCurrency(selectedItem.pricing.directCostPerUnit)}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-slate-500">بعد المصاريف غير المباشرة</div>
                        <div className="font-bold text-slate-900 mt-1">
                          {formatCurrency(selectedItem.pricing.costWithOverhead)}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <div className="text-amber-800">السعر المقترح للبيع</div>
                        <div className="font-bold text-amber-900 mt-1">
                          {formatCurrency(selectedItem.pricing.recommendedUnitRate)}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-slate-500">الهامش الفعلي الحالي</div>
                        <div className="font-bold text-slate-900 mt-1">
                          {selectedItem.pricing.effectiveMarginPct !== null
                            ? `${selectedItem.pricing.effectiveMarginPct}%`
                            : "—"}
                        </div>
                      </div>
                    </div>

                    {/* Resource Lines Table */}
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="py-2 px-3">النوع</th>
                            <th className="py-2 px-3">المورد / المكون</th>
                            <th className="py-2 px-3">الكمية/وحدة</th>
                            <th className="py-2 px-3">تكلفة الوحدة</th>
                            <th className="py-2 px-3">الهالك %</th>
                            <th className="py-2 px-3">الصافي</th>
                            <th className="py-2 px-3"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedItem.rates.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2 px-3">{r.resourceType}</td>
                              <td className="py-2 px-3 font-medium">{r.resourceName}</td>
                              <td className="py-2 px-3">{formatNumber(r.qtyPerUnit)}</td>
                              <td className="py-2 px-3">{formatCurrency(r.unitCost)}</td>
                              <td className="py-2 px-3">
                                {(r.wastePct * 100).toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 font-semibold">
                                {formatCurrency(r.netCost)}
                              </td>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRateLine(r.id)}
                                  className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                  title="حذف المكون"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Add resource form */}
                    <form
                      onSubmit={handleAddRateLine}
                      className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
                    >
                      <select
                        value={rateForm.resourceType}
                        onChange={(e) =>
                          setRateForm({ ...rateForm, resourceType: e.target.value })
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-300"
                      >
                        <option value="MATERIAL">مواد (MATERIAL)</option>
                        <option value="LABOR">عمالة (LABOR)</option>
                        <option value="EQUIPMENT">معدات (EQUIPMENT)</option>
                        <option value="SUBCONTRACT">مقاول باطن</option>
                      </select>
                      <input
                        required
                        placeholder="اسم المورد / المكون"
                        value={rateForm.resourceName}
                        onChange={(e) =>
                          setRateForm({ ...rateForm, resourceName: e.target.value })
                        }
                        className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-300"
                      />
                      <input
                        required
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        placeholder="الكمية/وحدة"
                        value={rateForm.qtyPerUnit}
                        onChange={(e) =>
                          setRateForm({ ...rateForm, qtyPerUnit: e.target.value })
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-300"
                      />
                      <input
                        required
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="السعر"
                        value={rateForm.unitCost}
                        onChange={(e) =>
                          setRateForm({ ...rateForm, unitCost: e.target.value })
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-300"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة</span>
                      </button>
                    </form>
                  </div>

                  {/* Market Benchmarks */}
                  {(marketOffers.length > 0 || workRates.length > 0) && (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        استيراد سريع من أسعار السوق والمصنعيات المعتمدة
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {marketOffers.slice(0, 6).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() =>
                              setRateForm({
                                ...rateForm,
                                resourceType: "MATERIAL",
                                resourceName: `${o.productName} (${o.partyName})`,
                                unitCost: String(o.baseUnitPrice),
                              })
                            }
                            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
                          >
                            {o.productName}: {formatCurrency(o.baseUnitPrice)} / {o.baseUnit}
                          </button>
                        ))}
                        {workRates.slice(0, 6).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() =>
                              setRateForm({
                                ...rateForm,
                                resourceType: "LABOR",
                                resourceName: `${w.activityDescription} (${w.partyName})`,
                                unitCost: String(w.unitRate),
                              })
                            }
                            className="text-xs px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 cursor-pointer"
                          >
                            {w.activityDescription}: {formatCurrency(w.unitRate)} / {w.unit}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  اختر بند مقايسة من القائمة لعرض مكونات السعر وتحليل الربحية.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Bar Bending Schedule (BBS) */}
      {tab === "bbs" && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddBbsLine}
            className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs"
          >
            <div>
              <label className="block text-slate-600 mb-1">رمز السيخ</label>
              <input
                required
                value={bbsDraft.barMark}
                onChange={(e) => setBbsDraft({ ...bbsDraft, barMark: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-600 mb-1">العنصر الإنشائي</label>
              <input
                required
                value={bbsDraft.elementName}
                onChange={(e) => setBbsDraft({ ...bbsDraft, elementName: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">القطر (مم)</label>
              <select
                value={bbsDraft.diameterMm}
                onChange={(e) =>
                  setBbsDraft({ ...bbsDraft, diameterMm: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              >
                {REBAR_DIAMETERS.map((d) => (
                  <option key={d} value={d}>
                    Ø{d} مم
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">طول السيخ (م)</label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={bbsDraft.lengthM}
                onChange={(e) => setBbsDraft({ ...bbsDraft, lengthM: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">عدد بالعنصر</label>
              <input
                required
                type="number"
                min="1"
                value={bbsDraft.countPerMember}
                onChange={(e) =>
                  setBbsDraft({ ...bbsDraft, countPerMember: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">عدد العناصر</label>
              <input
                required
                type="number"
                min="1"
                value={bbsDraft.membersCount}
                onChange={(e) =>
                  setBbsDraft({ ...bbsDraft, membersCount: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
              >
                + إضافة سيخ
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">إجمالي الوزن (شامل الهالك)</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {formatNumber(bbsSummary.totalWeightTon)} طن
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                ({formatNumber(bbsSummary.totalWeightKg)} كجم)
              </div>
            </div>
            {bbsSummary.byDiameter.map((d) => (
              <div key={d.diameterMm} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">قطر Ø{d.diameterMm} مم</div>
                <div className="text-lg font-bold text-slate-900 mt-1">
                  {formatNumber(d.totalWeightTon)} طن
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  الطول: {formatNumber(d.totalLengthM)} م
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">الرمز</th>
                  <th className="py-2.5 px-3">العنصر الإنشائي</th>
                  <th className="py-2.5 px-3">القطر</th>
                  <th className="py-2.5 px-3">وزن المتر (d²/162)</th>
                  <th className="py-2.5 px-3">إجمالي الطول</th>
                  <th className="py-2.5 px-3">الوزن النظري (كجم)</th>
                  <th className="py-2.5 px-3">الإجمالي شامل الهالك (كجم)</th>
                  <th className="py-2.5 px-3">بالطن</th>
                  <th className="py-2.5 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bbsSummary.lines.map((l, idx) => (
                  <tr key={`${l.barMark}-${idx}`}>
                    <td className="py-2.5 px-3 font-mono font-semibold">{l.barMark}</td>
                    <td className="py-2.5 px-3">{l.elementName}</td>
                    <td className="py-2.5 px-3">Ø{l.diameterMm}</td>
                    <td className="py-2.5 px-3">{l.weightPerMeterKg} كجم/م</td>
                    <td className="py-2.5 px-3">{formatNumber(l.totalLengthM)} م</td>
                    <td className="py-2.5 px-3">{formatNumber(l.theoreticalWeightKg)}</td>
                    <td className="py-2.5 px-3 font-semibold">{formatNumber(l.totalWeightKg)}</td>
                    <td className="py-2.5 px-3 font-bold text-amber-700">
                      {l.totalWeightTon}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() =>
                          setBbsLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BOQ Templates */}
      {tab === "templates" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveProjectAsTemplate}
            className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-end gap-3 text-xs"
          >
            <div>
              <label className="block text-slate-600 mb-1">كود القالب</label>
              <input
                required
                placeholder="TPL-VILLA-01"
                value={tplForm.code}
                onChange={(e) => setTplForm({ ...tplForm, code: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex-1 min-w-52">
              <label className="block text-slate-600 mb-1">
                اسم القالب (يُحفظ من بنود المشروع الحالي)
              </label>
              <input
                required
                placeholder="قالب أعمال عظم وتشطيبات فيلا سكنية"
                value={tplForm.name}
                onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
            >
              حفظ مقايسة المشروع كقالب قياسي
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.length === 0 ? (
              <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                لا توجد قوالب محفوظة بعد. يمكنك حفظ مقايسة أي مشروع أعلاه كقالب قابل لإعادة الاستخدام.
              </div>
            ) : (
              templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-500">{tpl.code}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {tpl._count?.items ?? tpl.items.length} بند
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 mt-1">{tpl.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.id)}
                    className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    تطبيق القالب وإضافة بنوده للمشروع المختار
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
