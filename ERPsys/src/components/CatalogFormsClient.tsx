"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, X } from "lucide-react";

interface OptionItem {
  id: string;
  label: string;
}

export function CatalogFormsClient({
  categories,
  specs,
  brands,
  products,
  suppliers,
}: {
  categories: OptionItem[];
  specs: OptionItem[];
  brands: OptionItem[];
  products: OptionItem[];
  suppliers: OptionItem[];
}) {
  const router = useRouter();
  const [modal, setModal] = useState<"brand" | "spec" | "product" | "offer" | "importOffers" | null>(null);
  const [importText, setImportText] = useState(`[
  {
    "supplierCode": "SUP-001",
    "brandCode": "JOTUN",
    "manufacturerSku": "SKU-001",
    "unitPrice": 120,
    "saleUnit": "برميل",
    "packContentQty": 18,
    "validFrom": "2026-01-01",
    "validTo": "2026-12-31"
  }
]`);
  const [importResult, setImportResult] = useState<{
    canCommit?: boolean;
    committed?: boolean;
    validCount?: number;
    errorCount?: number;
    importedCount?: number;
    errors?: Array<{ rowNumber: number; ref: string; message: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [brandForm, setBrandForm] = useState({
    code: "",
    name: "",
    manufacturer: "",
    country: "SA",
  });

  const [specForm, setSpecForm] = useState({
    categoryId: categories[0]?.id ?? "",
    code: "",
    name: "",
    baseUnit: "لتر",
    technicalNotes: "",
  });

  const [productForm, setProductForm] = useState({
    specId: specs[0]?.id ?? "",
    brandId: brands[0]?.id ?? "",
    manufacturerSku: "",
    name: "",
    baseUnit: "لتر",
    packUnit: "برميل",
    packContentQty: "18",
  });

  const [offerForm, setOfferForm] = useState(() => {
    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    return {
      partyId: suppliers[0]?.id ?? "",
      specId: specs[0]?.id ?? "",
      productId: products[0]?.id ?? "",
      unitPrice: "",
      saleUnit: "برميل",
      packContentQty: "18",
      discountPct: "0",
      deliveryFee: "0",
      minOrderQty: "1",
      leadTimeDays: "3",
      validFrom: now.toISOString().slice(0, 10),
      validTo: later.toISOString().slice(0, 10),
      isSpecCompliant: true,
    };
  });

  async function submitJson(url: string, body: Record<string, unknown>, successMsg: string) {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر الحفظ");
      } else {
        setModal(null);
        setMsg(successMsg);
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setError("");
            setModal("brand");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>علامة تجارية</span>
        </button>

        <button
          type="button"
          disabled={categories.length === 0}
          onClick={() => {
            setError("");
            setModal("spec");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>مواصفة فنية (Spec)</span>
        </button>

        <button
          type="button"
          disabled={specs.length === 0 || brands.length === 0}
          onClick={() => {
            setError("");
            setModal("product");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>منتج تجاري</span>
        </button>

        <button
          type="button"
          disabled={suppliers.length === 0 || specs.length === 0 || products.length === 0}
          onClick={() => {
            setError("");
            setModal("offer");
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>عرض سعر مورد</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setError("");
            setImportResult(null);
            setModal("importOffers");
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>استيراد عروض (JSON)</span>
        </button>
      </div>

      {msg && (
        <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs border border-emerald-200">
          {msg}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 shadow-xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {modal === "brand"
                  ? "إضافة علامة تجارية"
                  : modal === "spec"
                    ? "إضافة مواصفة فنية عامة"
                    : modal === "product"
                      ? "إضافة منتج تجاري"
                      : "إضافة عرض سعر مورد"}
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

            {modal === "brand" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitJson("/api/catalog/brands", brandForm, "تمت إضافة العلامة التجارية بنجاح");
                }}
                className="mt-4 space-y-3 text-xs"
              >
                <input
                  required
                  placeholder="الكود (مثال: BRD-JOTUN)"
                  value={brandForm.code}
                  onChange={(e) => setBrandForm({ ...brandForm, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  required
                  placeholder="اسم العلامة التجارية"
                  value={brandForm.name}
                  onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  required
                  placeholder="المصنّع"
                  value={brandForm.manufacturer}
                  onChange={(e) => setBrandForm({ ...brandForm, manufacturer: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  placeholder="البلد"
                  value={brandForm.country}
                  onChange={(e) => setBrandForm({ ...brandForm, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "حفظ العلامة التجارية"}
                </button>
              </form>
            )}

            {modal === "spec" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitJson("/api/catalog/specs", specForm, "تمت إضافة المواصفة الفنية بنجاح");
                }}
                className="mt-4 space-y-3 text-xs"
              >
                <select
                  value={specForm.categoryId}
                  onChange={(e) => setSpecForm({ ...specForm, categoryId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="الكود (مثال: SPEC-PNT-INT)"
                  value={specForm.code}
                  onChange={(e) => setSpecForm({ ...specForm, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  required
                  placeholder="اسم المواصفة الفنية"
                  value={specForm.name}
                  onChange={(e) => setSpecForm({ ...specForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  required
                  placeholder="الوحدة الأساسية (لتر / كجم / م)"
                  value={specForm.baseUnit}
                  onChange={(e) => setSpecForm({ ...specForm, baseUnit: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "حفظ المواصفة"}
                </button>
              </form>
            )}

            {modal === "product" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitJson(
                    "/api/catalog/products",
                    {
                      ...productForm,
                      packContentQty: Number(productForm.packContentQty),
                    },
                    "تمت إضافة المنتج التجاري بنجاح"
                  );
                }}
                className="mt-4 space-y-3 text-xs"
              >
                <select
                  value={productForm.specId}
                  onChange={(e) => setProductForm({ ...productForm, specId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {specs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select
                  value={productForm.brandId}
                  onChange={(e) => setProductForm({ ...productForm, brandId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="رمز المصنّع (SKU)"
                  value={productForm.manufacturerSku}
                  onChange={(e) =>
                    setProductForm({ ...productForm, manufacturerSku: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  required
                  placeholder="اسم المنتج التجاري"
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    placeholder="الوحدة الأساسية"
                    value={productForm.baseUnit}
                    onChange={(e) => setProductForm({ ...productForm, baseUnit: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    placeholder="وحدة العبوة"
                    value={productForm.packUnit}
                    onChange={(e) => setProductForm({ ...productForm, packUnit: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    type="number"
                    step="0.001"
                    min="0.001"
                    placeholder="محتوى العبوة"
                    value={productForm.packContentQty}
                    onChange={(e) =>
                      setProductForm({ ...productForm, packContentQty: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "حفظ المنتج"}
                </button>
              </form>
            )}

            {modal === "offer" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitJson(
                    "/api/catalog/offers",
                    {
                      ...offerForm,
                      unitPrice: Number(offerForm.unitPrice),
                      packContentQty: Number(offerForm.packContentQty),
                      discountPct: Number(offerForm.discountPct || 0) / 100,
                      deliveryFee: Number(offerForm.deliveryFee || 0),
                      minOrderQty: Number(offerForm.minOrderQty || 1),
                      leadTimeDays: Number(offerForm.leadTimeDays || 3),
                    },
                    "تمت إضافة عرض سعر المورد بنجاح (قيد الاعتماد)"
                  );
                }}
                className="mt-4 space-y-2.5 text-xs"
              >
                <select
                  value={offerForm.partyId}
                  onChange={(e) => setOfferForm({ ...offerForm, partyId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select
                  value={offerForm.specId}
                  onChange={(e) => setOfferForm({ ...offerForm, specId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {specs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <select
                  value={offerForm.productId}
                  onChange={(e) => setOfferForm({ ...offerForm, productId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="سعر العبوة"
                    value={offerForm.unitPrice}
                    onChange={(e) => setOfferForm({ ...offerForm, unitPrice: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    placeholder="وحدة البيع"
                    value={offerForm.saleUnit}
                    onChange={(e) => setOfferForm({ ...offerForm, saleUnit: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    type="number"
                    step="0.001"
                    min="0.001"
                    placeholder="محتوى العبوة"
                    value={offerForm.packContentQty}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, packContentQty: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    placeholder="خصم %"
                    value={offerForm.discountPct}
                    onChange={(e) => setOfferForm({ ...offerForm, discountPct: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="رسوم التوصيل"
                    value={offerForm.deliveryFee}
                    onChange={(e) => setOfferForm({ ...offerForm, deliveryFee: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="التوريد (يوم)"
                    value={offerForm.leadTimeDays}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, leadTimeDays: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="date"
                    value={offerForm.validFrom}
                    onChange={(e) => setOfferForm({ ...offerForm, validFrom: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    required
                    type="date"
                    value={offerForm.validTo}
                    onChange={(e) => setOfferForm({ ...offerForm, validTo: e.target.value })}
                    className="px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold cursor-pointer"
                >
                  {loading ? "جاري الحفظ..." : "حفظ عرض السعر"}
                </button>
              </form>
            )}

            {modal === "importOffers" && (
              <div className="space-y-3 text-xs">
                <p className="text-slate-600">
                  الصق مصفوفة JSON لعروض الموردين للمعاينة والتحقق قبل الحفظ دفعة واحدة (<code>createMany</code>).
                </p>
                <textarea
                  rows={8}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  dir="ltr"
                  className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                />
                {importResult && (
                  <div className="p-2.5 rounded-lg border bg-slate-50 space-y-1">
                    <div>
                      صالح: <b>{importResult.validCount ?? importResult.importedCount ?? 0}</b> • أخطاء:{" "}
                      <b>{importResult.errorCount ?? 0}</b>
                    </div>
                    {importResult.errors?.slice(0, 5).map((err, i) => (
                      <div key={i} className="text-rose-700">
                        صف {err.rowNumber} ({err.ref}): {err.message}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={async () => {
                      setLoading(true);
                      setError("");
                      try {
                        const rows = JSON.parse(importText);
                        const res = await fetch("/api/catalog/import-preview", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mode: "preview", rows }),
                        });
                        const data = await res.json();
                        if (!res.ok) setError(data.error || "فشلت المعاينة");
                        else setImportResult(data);
                      } catch {
                        setError("صيغة JSON غير صالحة");
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="flex-1 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    معاينة والتحقق
                  </button>
                  <button
                    type="button"
                    disabled={loading || !importResult?.canCommit}
                    onClick={async () => {
                      setLoading(true);
                      setError("");
                      try {
                        const rows = JSON.parse(importText);
                        const res = await fetch("/api/catalog/import-preview", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mode: "commit", rows }),
                        });
                        const data = await res.json();
                        if (!res.ok) setError(data.error || "فشل الاستيراد");
                        else {
                          setMsg(`تم استيراد ${data.importedCount ?? 0} عرض سعر بنجاح`);
                          setModal(null);
                          setImportResult(null);
                          router.refresh();
                        }
                      } catch {
                        setError("تعذر تنفيذ الاستيراد");
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="flex-1 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    تأكيد الحفظ
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
