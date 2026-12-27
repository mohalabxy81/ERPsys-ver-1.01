"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, X } from "lucide-react";

export interface EditFieldConfig {
  name: string;
  label: string;
  type: "text" | "number" | "date" | "select" | "textarea";
  value: string | number;
  options?: Array<{ value: string; label: string }>;
  step?: string;
}

export function EditModalButton({
  title,
  endpoint,
  basePayload,
  fields,
  deleteUrl,
  buttonLabel,
  onSaved,
}: {
  title: string;
  endpoint: string;
  basePayload: Record<string, string | number | boolean | null>;
  fields: EditFieldConfig[];
  deleteUrl?: string;
  buttonLabel?: string;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState<Record<string, string | number>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""]))
  );

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function handleOpen() {
    setValues(Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""])));
    setError("");
    setOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload: Record<string, unknown> = { ...basePayload };
      for (const f of fields) {
        const raw = values[f.name];
        if (f.type === "number") {
          payload[f.name] = Number(raw);
        } else {
          payload[f.name] = typeof raw === "string" ? raw.trim() : raw;
        }
      }

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر حفظ التعديلات");
      } else {
        setOpen(false);
        if (onSaved) onSaved();
        else router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteUrl) return;
    if (!window.confirm("هل أنت متأكد من الحذف؟")) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(deleteUrl, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر الحذف");
      } else {
        setOpen(false);
        if (onSaved) onSaved();
        else router.refresh();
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
        onClick={handleOpen}
        title={title}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
      >
        <Pencil className="w-3 h-3" />
        {buttonLabel && <span>{buttonLabel}</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 shadow-xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">{title}</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                  {error}
                </div>
              )}

              {fields.map((f) => (
                <div key={f.name}>
                  <label className="block font-medium text-slate-700 mb-1">
                    {f.label}
                  </label>
                  {f.type === "select" ? (
                    <select
                      value={values[f.name] ?? ""}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      {(f.options ?? []).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      rows={3}
                      value={values[f.name] ?? ""}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  ) : (
                    <input
                      type={f.type}
                      step={f.step ?? (f.type === "number" ? "any" : undefined)}
                      value={values[f.name] ?? ""}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  )}
                </div>
              ))}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                {deleteUrl ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
                  >
                    {loading ? "جاري الحفظ..." : "حفظ التعديلات"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
