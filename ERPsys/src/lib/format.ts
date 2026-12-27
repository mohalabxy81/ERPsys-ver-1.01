export function formatCurrency(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "0 ر.س";
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(num)} ر.س`;
}

export function formatNumber(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "0";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-SA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}

export const PROJECT_STATUS_MAP: Record<string, { label: string; color: string }> = {
  PLANNING: { label: "قيد التخطيط", color: "bg-slate-100 text-slate-700 border-slate-200" },
  ACTIVE: { label: "قيد التنفيذ", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ON_HOLD: { label: "متوقف مؤقتاً", color: "bg-amber-50 text-amber-700 border-amber-200" },
  COMPLETED: { label: "مكتمل", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "ملغي", color: "bg-rose-50 text-rose-700 border-rose-200" },
};

export const SUPPLIER_TYPE_MAP: Record<string, { label: string; color: string }> = {
  MATERIAL_SUPPLIER: { label: "مورد مواد", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  SUBCONTRACTOR: { label: "مقاول باطن", color: "bg-amber-50 text-amber-700 border-amber-200" },
  EQUIPMENT_RENTAL: { label: "تأجير معدات", color: "bg-cyan-50 text-cyan-700 border-cyan-200" },
};

export const PO_STATUS_MAP: Record<string, { label: string; color: string }> = {
  DRAFT: { label: "مسودة", color: "bg-slate-100 text-slate-700 border-slate-200" },
  SENT: { label: "مرسل للمورد", color: "bg-blue-50 text-blue-700 border-blue-200" },
  PARTIAL: { label: "توريد جزئي", color: "bg-amber-50 text-amber-700 border-amber-200" },
  RECEIVED: { label: "مستلم بالكامل", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "ملغي", color: "bg-rose-50 text-rose-700 border-rose-200" },
};

export const CERTIFICATE_STATUS_MAP: Record<string, { label: string; color: string }> = {
  DRAFT: { label: "مسودة", color: "bg-slate-100 text-slate-700 border-slate-200" },
  SUBMITTED: { label: "مقدم للمراجعة", color: "bg-amber-50 text-amber-700 border-amber-200" },
  REVIEWED: { label: "تمت المراجعة", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  PENDING: { label: "قيد المراجعة", color: "bg-amber-50 text-amber-700 border-amber-200" },
  APPROVED: { label: "معتمد", color: "bg-blue-50 text-blue-700 border-blue-200" },
  REJECTED: { label: "مرفوض", color: "bg-rose-50 text-rose-700 border-rose-200" },
  PAID: { label: "مصروف", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};
