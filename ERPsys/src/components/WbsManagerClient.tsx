"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GitFork, Layers, Plus, Sparkles, CalendarClock } from "lucide-react";
import { EditModalButton } from "@/components/EditModalButton";

interface WbsRow {
  id: string;
  parentId?: string | null;
  code: string;
  name: string;
  level: number;
  boqCount?: number;
  activityCount?: number;
}

const STANDARD_WBS_TEMPLATE = [
  { code: "01", name: "الأعمال التحضيرية والحفر والردم", level: 1 },
  { code: "02", name: "الأساسات والهيكل الخرساني", level: 1 },
  { code: "03", name: "أعمال المباني والعزل", level: 1 },
  { code: "04", name: "التشطيبات المعمارية والدهانات", level: 1 },
  { code: "05", name: "الأعمال الكهروميكانيكية (MEP)", level: 1 },
];

export function WbsManagerClient({
  projectId,
  nodes,
}: {
  projectId: string;
  nodes: WbsRow[];
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [level, setLevel] = useState("1");
  const [parentId, setParentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [error, setError] = useState("");

  const orderedNodes = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const childrenMap = new Map<string | null, WbsRow[]>();
    for (const n of nodes) {
      const pid = n.parentId && byId.has(n.parentId) ? n.parentId : null;
      const list = childrenMap.get(pid) ?? [];
      list.push(n);
      childrenMap.set(pid, list);
    }
    const flat: Array<WbsRow & { depth: number; parentName?: string }> = [];
    function walk(pid: string | null, depth: number) {
      const list = (childrenMap.get(pid) ?? []).sort((a, b) =>
        a.code.localeCompare(b.code)
      );
      for (const item of list) {
        const parent = item.parentId ? byId.get(item.parentId) : undefined;
        flat.push({ ...item, depth, parentName: parent ? `${parent.code} — ${parent.name}` : undefined });
        walk(item.id, depth + 1);
      }
    }
    walk(null, 0);
    return flat;
  }, [nodes]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/wbs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name,
          level: Number(level),
          parentId: parentId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر إضافة عنصر WBS");
      } else {
        setCode("");
        setName("");
        setParentId("");
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  async function handleApplyStandard23Wbs() {
    setTemplateLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/wbs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applyStandard23: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "تعذر إنشاء هيكل الـ 23 حزمة القياسي");
      } else {
        router.refresh();
      }
    } catch {
      setError("تعذر الاتصال بالخادم أثناء إنشاء هيكل الـ 23 حزمة");
    } finally {
      setTemplateLoading(false);
    }
  }

  async function handleApplyStandardWbs() {
    setTemplateLoading(true);
    setError("");
    try {
      for (const item of STANDARD_WBS_TEMPLATE) {
        if (nodes.some((n) => n.code === item.code)) continue;
        await fetch(`/api/projects/${projectId}/wbs`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
      }
      router.refresh();
    } catch {
      setError("تعذر تطبيق هيكل WBS القياسي");
    } finally {
      setTemplateLoading(false);
    }
  }

  const parentOptions = [
    { value: "", label: "بدون (عنصر رئيسي)" },
    ...nodes.map((n) => ({ value: n.id, label: `${n.code} — ${n.name}` })),
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <GitFork className="w-4 h-4 text-amber-600" />
            <span>هيكل تجزئة العمل الشجري (WBS)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            إدارة المستويات الأبوية والفرعية لربط بنود المقايسة والجدول الزمني ومراكز التكلفة
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleApplyStandard23Wbs}
            disabled={templateLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{templateLoading ? "جاري الإنشاء..." : "استيراد هيكل الـ 23 حزمة القياسي"}</span>
          </button>
          <button
            type="button"
            onClick={handleApplyStandardWbs}
            disabled={templateLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <span>هيكل مختصر (5)</span>
          </button>
          <Link
            href={`/schedule?projectId=${projectId}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>الجدول الزمني</span>
          </Link>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {error && (
          <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label className="block text-slate-600 mb-1">الكود</label>
            <input
              required
              placeholder="01.02"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-24 px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="flex-1 min-w-44">
            <label className="block text-slate-600 mb-1">اسم العنصر</label>
            <input
              required
              placeholder="أعمال التشطيبات المعمارية"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="min-w-44">
            <label className="block text-slate-600 mb-1">العنصر الأب (اختياري)</label>
            <select
              value={parentId}
              onChange={(e) => {
                const pid = e.target.value;
                setParentId(pid);
                const p = nodes.find((n) => n.id === pid);
                setLevel(p ? String(Math.min(5, p.level + 1)) : "1");
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="">رئيسي (بدون أب)</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.code} — {n.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">المستوى</label>
            <input
              type="number"
              min="1"
              max="5"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-16 px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{loading ? "جاري الحفظ..." : "إضافة"}</span>
          </button>
        </form>

        {orderedNodes.length === 0 ? (
          <p className="text-xs text-slate-500">لا توجد عناصر WBS مسجلة بعد.</p>
        ) : (
          <div className="space-y-2">
            {orderedNodes.map((node) => (
              <div
                key={node.id}
                style={{ marginRight: `${Math.min(node.depth, 4) * 20}px` }}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/50 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      {node.code}
                    </span>
                    <span className="font-semibold text-slate-900">{node.name}</span>
                    <span className="text-[11px] text-slate-500">مستوى {node.level}</span>
                    {node.parentName && (
                      <span className="text-[11px] text-slate-400">
                        يتبع: {node.parentName}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                    <Layers className="w-3 h-3 text-slate-400" />
                    {node.boqCount ?? 0} بند • {node.activityCount ?? 0} نشاط
                  </span>
                  <EditModalButton
                    title={`تعديل WBS: ${node.code}`}
                    endpoint={`/api/projects/${projectId}/wbs`}
                    basePayload={{ wbsId: node.id }}
                    deleteUrl={`/api/projects/${projectId}/wbs?wbsId=${node.id}`}
                    fields={[
                      { name: "code", label: "الكود", type: "text", value: node.code },
                      { name: "name", label: "اسم العنصر", type: "text", value: node.name },
                      { name: "level", label: "المستوى", type: "number", value: node.level },
                      {
                        name: "parentId",
                        label: "العنصر الأب",
                        type: "select",
                        value: node.parentId || "",
                        options: parentOptions.filter((o) => o.value !== node.id),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
