"use client";

import { useState } from "react";
import { Download, FileText, Paperclip, Trash2, Upload, X } from "lucide-react";

interface AttachmentRow {
  id: string;
  version: number;
  filename: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  scanStatus: string;
  uploadedBy: string;
  createdAt: string;
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentAttachmentsPanel({
  documentId,
  docNumber,
  docTitle,
  initialCount = 0,
}: {
  documentId: string;
  docNumber: string;
  docTitle: string;
  initialCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AttachmentRow[]>([]);
  const [count, setCount] = useState(initialCount);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAttachments() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/field/documents/${documentId}/attachments?limit=50`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر جلب المرفقات");
        return;
      }
      const list = Array.isArray(data) ? (data as AttachmentRow[]) : [];
      setItems(list);
      setCount(list.length);
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleOpen() {
    setOpen(true);
    setNotice("");
    await loadAttachments();
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/field/documents/${documentId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر رفع المرفق");
      } else {
        setNotice(
          IMAGE_EXTS.has(String(data.extension ?? "").toLowerCase())
            ? `تم رفع الصورة وتحسينها إلى WebP (${formatBytes(Number(data.sizeBytes ?? 0))})`
            : `تم رفع الملف بنجاح (${data.filename})`
        );
        await loadAttachments();
      }
    } catch {
      setError("تعذر رفع الملف");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDelete(attachmentId: string, filename: string) {
    if (!window.confirm(`هل أنت متأكد من حذف المرفق "${filename}"؟`)) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/field/documents/${documentId}/attachments/${attachmentId}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "تعذر حذف المرفق");
        return;
      }
      setNotice("تم حذف المرفق والمصغّرة بنجاح");
      await loadAttachments();
    } catch {
      setError("تعذر الاتصال بالخادم");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleOpen()}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium cursor-pointer"
        title="المرفقات والصور"
      >
        <Paperclip className="size-3" />
        <span>{count}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono text-slate-500">{docNumber}</div>
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  مرفقات وصور الوثيقة: {docTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300">
                <div className="text-xs text-slate-600">
                  الصور (PNG/JPG/WEBP) تُضغط تلقائياً إلى <b>WebP</b> مع مصغّرة سريعة. يدعم PDF / DWG / DXF / Office.
                </div>
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer ${
                    uploading ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <Upload className="size-3.5" />
                  <span>{uploading ? "جاري الرفع والفحص..." : "رفع مرفق"}</span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.docx,.xls,.doc,.dwg,.dxf,.csv,.txt"
                    onChange={(e) => void handleUpload(e)}
                  />
                </label>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
                  {notice}
                </div>
              )}

              {loading ? (
                <div className="space-y-2 animate-pulse">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-16 rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  لا توجد مرفقات لهذه الوثيقة بعد.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {items.map((att) => {
                    const isImg = IMAGE_EXTS.has(att.extension.toLowerCase());
                    const downloadUrl = `/api/field/documents/${documentId}/attachments/${att.id}/download`;
                    return (
                      <div
                        key={att.id}
                        className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isImg ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`${downloadUrl}?variant=thumb`}
                              alt={att.filename}
                              width={64}
                              height={48}
                              loading="lazy"
                              className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                            />
                          ) : (
                            <div className="w-16 h-12 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                              <FileText className="size-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {att.filename}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-2 mt-0.5">
                              <span>v{att.version}</span>
                              <span>{formatBytes(att.sizeBytes)}</span>
                              <span
                                className={
                                  att.scanStatus === "CLEAN"
                                    ? "text-emerald-700"
                                    : att.scanStatus === "INFECTED"
                                      ? "text-rose-700"
                                      : "text-amber-700"
                                }
                              >
                                {att.scanStatus === "CLEAN"
                                  ? "مفحوص وسليم"
                                  : "لم يُفحص (ClamAV غير متاح)"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={downloadUrl}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                            title="تنزيل الملف الأصلي"
                          >
                            <Download className="size-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleDelete(att.id, att.filename)}
                            className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            title="حذف المرفق"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
