"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/format";
import { EditModalButton } from "@/components/EditModalButton";

interface CategoryRow {
  id: string;
  code: string;
  name: string;
  nameEn?: string | null;
  gs1GpcCode?: string | null;
  level: number;
  parent?: { name: string } | null;
}

interface SpecRow {
  id: string;
  code: string;
  name: string;
  baseUnit: string;
  category: { name: string };
  _count: { products: number; offers: number };
}

interface EvaluatedOfferRow {
  offerId: string;
  partyName: string;
  productName: string;
  brandName: string;
  saleUnit: string;
  baseUnit: string;
  packContentQty: number;
  packPricePreTax: number;
  taxAmount: number;
  packPricePostTax: number;
  deliveryFee: number;
  baseUnitPricePreTax: number;
  baseUnitPricePostTax: number;
  landedUnitPricePreTax: number;
  landedUnitPricePostTax: number;
  validityStatus: "VALID" | "EXPIRED" | "NOT_STARTED" | "INVALID_DATE";
  isExactProduct: boolean;
  isAlternative: boolean;
  isEligibleForAward: boolean;
  exclusionReasons: string[];
}

export function CatalogStudioClient({
  categories,
  specs,
}: {
  categories: CategoryRow[];
  specs: SpecRow[];
}) {
  const router = useRouter();
  const [selectedSpecId, setSelectedSpecId] = useState(specs[0]?.id ?? "");
  const [compareBy, setCompareBy] = useState<"UNIT_PRICE" | "LANDED_COST">("UNIT_PRICE");
  const [orderPackQty, setOrderPackQty] = useState("10");
  const [comparison, setComparison] = useState<{
    offers: EvaluatedOfferRow[];
    lowestValidOfferId: string | null;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [catName, setCatName] = useState("");
  const [catCode, setCatCode] = useState("");
  const [gs1Code, setGs1Code] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!selectedSpecId) return;
    let cancelled = false;
    fetch(
      `/api/catalog/offers?specId=${selectedSpecId}&compare=1&compareBy=${compareBy}&orderPackQty=${Number(orderPackQty || 1)}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.offers) setComparison(d);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل مقارنة العروض");
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSpecId, compareBy, orderPackQty]);

  async function handleApproveOffer(offerId: string) {
    setError("");
    setMsg("");
    const res = await fetch("/api/catalog/offers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId, isApproved: true, documentStatus: "APPROVED" }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر اعتماد العرض");
    else {
      setMsg("تم اعتماد عرض المورد بنجاح");
      const refRes = await fetch(
        `/api/catalog/offers?specId=${selectedSpecId}&compare=1&compareBy=${compareBy}&orderPackQty=${Number(orderPackQty || 1)}`
      );
      const refData = await refRes.json();
      if (refData.offers) setComparison(refData);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/catalog/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: catCode,
        name: catName,
        gs1GpcCode: gs1Code || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "تعذر إضافة التصنيف");
    else {
      setMsg("تمت إضافة التصنيف بنجاح");
      setCatCode("");
      setCatName("");
      setGs1Code("");
      router.refresh();
    }
  }

  const filteredCategories = categories.filter(
    (c) =>
      c.name.includes(search) ||
      c.code.toLowerCase().includes(search.toLowerCase()) ||
      (c.gs1GpcCode && c.gs1GpcCode.includes(search))
  );

  const filteredSpecs = specs.filter(
    (s) =>
      s.name.includes(search) ||
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.category.name.includes(search) ||
      s.baseUnit.includes(search)
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            دليل الموردين والمواد والعلامات التجارية ومقارنة الأسعار
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            تصنيف هرمي قابل للتوسعة (GS1 GPC)، منتجات تجارية بعبواتها، ومقارنة عروض الموردين على وحدة قياس موحدة
          </p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث في التصنيفات أو GS1..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-64"
        />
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

      {/* Price Comparison Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900 text-base">
              شاشة مقارنة عروض الموردين للمواصفة نفسها (وحدة أساسية موحدة)
            </h2>
            <p className="text-xs text-slate-500">
              يستبعد النظام تلقائياً العروض منتهية الصلاحية أو غير المطابقة للمواصفات مع توضيح السبب
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={compareBy}
              onChange={(e) =>
                setCompareBy(e.target.value as "UNIT_PRICE" | "LANDED_COST")
              }
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            >
              <option value="UNIT_PRICE">الترتيب: سعر الوحدة الأساسي</option>
              <option value="LANDED_COST">الترتيب: التكلفة الواصلة للموقع</option>
            </select>
            <input
              type="number"
              min="1"
              value={orderPackQty}
              onChange={(e) => setOrderPackQty(e.target.value)}
              title="كمية العبوات المطلوبة لحساب تكلفة التوصيل"
              className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
            />
            <select
              value={selectedSpecId}
              onChange={(e) => setSelectedSpecId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {specs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name} ({s.baseUnit}) [{s._count.offers} عروض]
                </option>
              ))}
            </select>
          </div>
        </div>

        {comparison && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 text-slate-500 text-xs">
                <tr>
                  <th className="py-2.5 px-3">المورد</th>
                  <th className="py-2.5 px-3">المنتج والعلامة</th>
                  <th className="py-2.5 px-3">العبوة</th>
                  <th className="py-2.5 px-3">سعر العبوة (قبل الضريبة)</th>
                  <th className="py-2.5 px-3">بعد الضريبة + التوصيل</th>
                  <th className="py-2.5 px-3">السعر الموحد / {comparison.offers[0]?.baseUnit || "وحدة"}</th>
                  <th className="py-2.5 px-3">الصلاحية</th>
                  <th className="py-2.5 px-3">الحالة وأسباب الاستبعاد</th>
                  <th className="py-2.5 px-3">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparison.offers.map((o) => {
                  const isLowest = o.offerId === comparison.lowestValidOfferId;
                  return (
                    <tr
                      key={o.offerId}
                      className={isLowest ? "bg-emerald-50/50" : "hover:bg-slate-50/50"}
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {o.partyName}
                        {isLowest && (
                          <span className="mr-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            الأقل صالحاً
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{o.productName}</div>
                        <div className="text-xs text-slate-500">
                          {o.brandName} • {o.isAlternative ? "منتج بديل" : "مطابق"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {o.saleUnit} ({o.packContentQty} {o.baseUnit})
                      </td>
                      <td className="py-2.5 px-3">{formatCurrency(o.packPricePreTax)}</td>
                      <td className="py-2.5 px-3 text-xs">
                        {formatCurrency(o.packPricePostTax)} + توصيل {formatCurrency(o.deliveryFee)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {compareBy === "LANDED_COST"
                          ? `${o.landedUnitPricePreTax.toFixed(2)} ر.س (واصل)`
                          : `${o.baseUnitPricePreTax.toFixed(2)} ر.س`}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-full border ${
                            o.validityStatus === "VALID"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-rose-50 text-rose-700 border-rose-200"
                          }`}
                        >
                          {o.validityStatus === "VALID" ? "ساري" : "منتهي"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {o.isEligibleForAward ? (
                          <span className="text-emerald-700 font-semibold">مؤهل للترسية</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-rose-700">{o.exclusionReasons.join(" • ")}</span>
                            {o.exclusionReasons.includes("العرض غير معتمد بعد") && (
                              <button
                                type="button"
                                onClick={() => handleApproveOffer(o.offerId)}
                                className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] hover:bg-emerald-700 cursor-pointer"
                              >
                                اعتماد
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <EditModalButton
                          title={`تعديل عرض: ${o.partyName}`}
                          endpoint="/api/catalog/offers"
                          basePayload={{ offerId: o.offerId }}
                          deleteUrl={`/api/catalog/offers?offerId=${o.offerId}`}
                          onSaved={() => {
                            fetch(
                              `/api/catalog/offers?specId=${selectedSpecId}&compare=1&compareBy=${compareBy}&orderPackQty=${Number(orderPackQty || 1)}`
                            )
                              .then((r) => r.json())
                              .then((d) => {
                                if (d.offers) setComparison(d);
                              });
                          }}
                          fields={[
                            { name: "unitPrice", label: "سعر العبوة (قبل الضريبة)", type: "number", value: o.packPricePreTax },
                            { name: "deliveryFee", label: "رسوم التوصيل", type: "number", value: o.deliveryFee },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Categories & Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="font-bold text-slate-900 text-sm mb-3">
            شجرة تصنيفات المواد القابلة للتوسعة ({filteredCategories.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredCategories.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-100 p-3 text-xs flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-slate-400 font-mono">
                    <span>{c.code}</span>
                    {c.gs1GpcCode && <span>GS1: {c.gs1GpcCode}</span>}
                  </div>
                  <div className="font-bold text-slate-900 mt-1">{c.name}</div>
                  {c.parent && (
                    <div className="text-[11px] text-slate-500">تحت: {c.parent.name}</div>
                  )}
                </div>
                <EditModalButton
                  title={`تعديل التصنيف: ${c.code}`}
                  endpoint="/api/catalog/categories"
                  basePayload={{ categoryId: c.id }}
                  deleteUrl={`/api/catalog/categories?categoryId=${c.id}`}
                  fields={[
                    { name: "name", label: "اسم التصنيف", type: "text", value: c.name },
                    { name: "gs1GpcCode", label: "رمز GS1 GPC", type: "text", value: c.gs1GpcCode || "" },
                    { name: "level", label: "المستوى", type: "number", value: c.level },
                  ]}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="font-bold text-slate-900 text-sm">إضافة تصنيف مواد جديد</h2>
          <form onSubmit={handleAddCategory} className="space-y-3 text-xs">
            <input
              required
              placeholder="كود التصنيف (مثال: CAT-HVAC-01)"
              value={catCode}
              onChange={(e) => setCatCode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              required
              placeholder="اسم التصنيف (مثال: التكييف والتهوية)"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="رمز GS1 GPC (اختياري)"
              value={gs1Code}
              onChange={(e) => setGs1Code(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold py-2 cursor-pointer"
            >
              حفظ التصنيف
            </button>
          </form>
        </div>
      </div>

      {/* Material Specs Management */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">
          المواصفات الفنية العامة المسجلة ({filteredSpecs.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredSpecs.map((s) => (
            <div
              key={s.id}
              className="rounded-lg border border-slate-100 p-3 text-xs flex items-start justify-between gap-2"
            >
              <div>
                <div className="font-mono text-slate-400">
                  {s.code} • {s.baseUnit}
                </div>
                <div className="font-bold text-slate-900 mt-0.5">{s.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {s.category.name} • {s._count.products} منتج • {s._count.offers} عرض
                </div>
              </div>
              <EditModalButton
                title={`تعديل المواصفة: ${s.code}`}
                endpoint="/api/catalog/specs"
                basePayload={{ specId: s.id }}
                deleteUrl={`/api/catalog/specs?specId=${s.id}`}
                fields={[
                  { name: "name", label: "اسم المواصفة", type: "text", value: s.name },
                  { name: "baseUnit", label: "الوحدة الأساسية", type: "text", value: s.baseUnit },
                ]}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
