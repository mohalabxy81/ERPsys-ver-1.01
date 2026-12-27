"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { EvmResult } from "@/lib/math/calculations";
import type { ScheduleIntegrityReport } from "@/lib/math/cpm";
import { EditModalButton } from "@/components/EditModalButton";
import {
  ALL_DISCIPLINES,
  FLOOR_LABEL_OPTIONS,
  SPACE_TYPE_OPTIONS,
  VILLA_ACTIVITY_TEMPLATES,
  VILLA_WBS_PACKAGES,
  calculateSpaceMetricsSummary,
  generateCustomSchedulePlan,
  type SpaceScheduleItem,
} from "@/lib/schedule/villa-blueprint";

interface ProjectOpt {
  id: string;
  code: string;
  name: string;
  contractValue?: number;
}

interface WbsOpt {
  id: string;
  code: string;
  name: string;
}

interface DepOpt {
  predecessorId: string;
  type: "FS" | "SS" | "FF" | "SF";
  lagDays: number;
}

interface SuccOpt {
  successorId: string;
  type: "FS" | "SS" | "FF" | "SF";
  lagDays: number;
}

interface ScheduleActivityRow {
  id: string;
  activityCode: string;
  name: string;
  wbs?: { id: string; code: string; name: string } | null;
  durationDays: number;
  progressPct: number;
  plannedCost: number;
  weightPct?: number;
  leadTimeAlertDays: number;
  requiredOrderDay?: number;
  leadTimeSlackDays?: number;
  dependencies?: DepOpt[];
  successors?: SuccOpt[];
  parallelIds?: string[];
  hasLeadTimeRisk: boolean;
  cpm: {
    es: number;
    ef: number;
    ls: number;
    lf: number;
    totalFloat: number;
    freeFloat: number;
    isCritical: boolean;
    isMilestone: boolean;
  } | null;
}

type ActiveTab = "gantt" | "builder" | "spaces" | "primavera";
type ScheduleFilter = "ALL" | "CRITICAL" | "LEAD_RISK" | "MILESTONES" | "INSPECTIONS";

const INSPECTION_KEYWORDS = ["استلام", "فحص", "اختبار", "اعتماد", "محضر"];

function isInspectionName(name: string): boolean {
  return INSPECTION_KEYWORDS.some((kw) => name.includes(kw));
}

function makeDefaultSpaces(): SpaceScheduleItem[] {
  return [
    {
      id: "sp-1",
      floorLabel: "الدور الأرضي",
      spaceType: "HALL",
      spaceName: "صالة المعيشة",
      identicalCount: 1,
      lengthM: 6,
      widthM: 5,
      heightM: 3.4,
      doorCount: 1,
      doorWidthM: 1.2,
      doorHeightM: 2.2,
      windowCount: 2,
      windowWidthM: 1.8,
      windowHeightM: 1.6,
    },
    {
      id: "sp-2",
      floorLabel: "الدور المتكرر",
      spaceType: "BEDROOM",
      spaceName: "غرفة نوم",
      identicalCount: 3,
      lengthM: 4.5,
      widthM: 4,
      heightM: 3.2,
      doorCount: 1,
      doorWidthM: 0.9,
      doorHeightM: 2.1,
      windowCount: 1,
      windowWidthM: 1.5,
      windowHeightM: 1.5,
    },
    {
      id: "sp-3",
      floorLabel: "الدور المتكرر",
      spaceType: "BATHROOM",
      spaceName: "حمام",
      identicalCount: 3,
      lengthM: 2.5,
      widthM: 2,
      heightM: 3,
      doorCount: 1,
      doorWidthM: 0.8,
      doorHeightM: 2.1,
      windowCount: 1,
      windowWidthM: 0.7,
      windowHeightM: 0.8,
    },
    {
      id: "sp-4",
      floorLabel: "الدور الأرضي",
      spaceType: "KITCHEN",
      spaceName: "مطبخ",
      identicalCount: 1,
      lengthM: 4.5,
      widthM: 3.5,
      heightM: 3.2,
      doorCount: 1,
      doorWidthM: 0.9,
      doorHeightM: 2.1,
      windowCount: 1,
      windowWidthM: 1.5,
      windowHeightM: 1.2,
    },
  ];
}

export function ScheduleStudioClient({
  projects,
  initialProjectId,
}: {
  projects: ProjectOpt[];
  initialProjectId?: string;
}) {
  const validInitial =
    initialProjectId && projects.some((p) => p.id === initialProjectId)
      ? initialProjectId
      : projects[0]?.id ?? "";
  const [selectedProjectId, setSelectedProjectId] = useState(validInitial);
  const currentProject = projects.find((p) => p.id === selectedProjectId);

  const [activeTab, setActiveTab] = useState<ActiveTab>("gantt");
  const [activities, setActivities] = useState<ScheduleActivityRow[]>([]);
  const [wbsNodes, setWbsNodes] = useState<WbsOpt[]>([]);
  const [projectDuration, setProjectDuration] = useState(0);
  const [integrity, setIntegrity] = useState<ScheduleIntegrityReport | null>(null);
  const [evm, setEvm] = useState<EvmResult | null>(null);
  const [filter, setFilter] = useState<ScheduleFilter>("ALL");
  const [wbsFilter, setWbsFilter] = useState("");
  const [applyingPlan, setApplyingPlan] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  // Quick Add Activity Form
  const [form, setForm] = useState({
    activityCode: "",
    name: "",
    wbsId: "",
    durationDays: "5",
    plannedCost: "0",
    leadTimeAlertDays: "0",
    predecessorId: "",
    depType: "FS",
    lagDays: "0",
  });

  // Blueprint Builder State
  const [rangeMode, setRangeMode] = useState<"WBS" | "ACTIVITY">("WBS");
  const [startWbsCode, setStartWbsCode] = useState("VIL.01");
  const [endWbsCode, setEndWbsCode] = useState("VIL.23");
  const [startActivityCode, setStartActivityCode] = useState("P01-000");
  const [endActivityCode, setEndActivityCode] = useState("P23-007");
  const [floors, setFloors] = useState({
    basement: true,
    ground: true,
    repeatedCount: 1,
    roof: true,
    annex: true,
  });
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>([...ALL_DISCIPLINES]);
  const [useCustomActivitySelection, setUseCustomActivitySelection] = useState(false);
  const [selectedTemplateCodes, setSelectedTemplateCodes] = useState<string[]>(
    VILLA_ACTIVITY_TEMPLATES.map((t) => t.code)
  );
  const [totalBudget, setTotalBudget] = useState(
    String(currentProject?.contractValue && currentProject.contractValue > 0 ? currentProject.contractValue : 1500000)
  );
  const [replaceExistingOnApply, setReplaceExistingOnApply] = useState(true);
  const [linkSpacesToWeights, setLinkSpacesToWeights] = useState(true);

  // Spaces & Openings State (shared with Builder!)
  const [spaces, setSpaces] = useState<SpaceScheduleItem[]>(makeDefaultSpaces);
  const [spaceDraft, setSpaceDraft] = useState<Omit<SpaceScheduleItem, "id">>({
    floorLabel: "الدور المتكرر",
    spaceType: "ROOM",
    spaceName: "غرفة إضافية",
    identicalCount: 2,
    lengthM: 4,
    widthM: 4,
    heightM: 3.2,
    doorCount: 1,
    doorWidthM: 0.9,
    doorHeightM: 2.1,
    windowCount: 1,
    windowWidthM: 1.5,
    windowHeightM: 1.4,
  });
  const [savingSpaces, setSavingSpaces] = useState(false);

  // Primavera Import/Launch State
  const [primaveraExePath, setPrimaveraExePath] = useState(
    "C:\\Program Files\\Oracle\\Primavera P6\\P6 Professional\\PM.exe"
  );
  const [detectedPrimaveraPaths, setDetectedPrimaveraPaths] = useState<string[]>([]);
  const [primaveraFile, setPrimaveraFile] = useState<File | null>(null);
  const [importReplaceExisting, setImportReplaceExisting] = useState(false);
  const [primaveraBusy, setPrimaveraBusy] = useState(false);
  const [launchInfo, setLaunchInfo] = useState<{ message: string; launched: boolean; xerPath?: string } | null>(null);

  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    fetch(`/api/projects/${selectedProjectId}/schedule`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok) {
          setError(d.error || "تعذر تحميل الجدول الزمني");
          return;
        }
        setActivities(Array.isArray(d.activities) ? d.activities : []);
        setWbsNodes(Array.isArray(d.wbsNodes) ? d.wbsNodes : []);
        setProjectDuration(Number(d.projectDuration ?? 0));
        setIntegrity(d.integrity ?? null);
        setEvm(d.evm ?? null);
        const cv = Number(d.project?.contractValue ?? 0);
        if (cv > 0) setTotalBudget(String(cv));
      })
      .catch(() => {
        if (!cancelled) setError("تعذر الاتصال بالخادم");
      });

    fetch(`/api/projects/${selectedProjectId}/schedule/primavera/launch`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        if (Array.isArray(d.detectedPaths) && d.detectedPaths.length > 0) {
          setDetectedPrimaveraPaths(d.detectedPaths);
          setPrimaveraExePath(d.detectedPaths[0]);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selectedProjectId]);

  async function refreshSchedule() {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/schedule`);
    const d = await res.json();
    if (res.ok) {
      setActivities(Array.isArray(d.activities) ? d.activities : []);
      setWbsNodes(Array.isArray(d.wbsNodes) ? d.wbsNodes : []);
      setProjectDuration(Number(d.projectDuration ?? 0));
      setIntegrity(d.integrity ?? null);
      setEvm(d.evm ?? null);
    }
  }

  const spaceMetrics = useMemo(() => calculateSpaceMetricsSummary(spaces), [spaces]);

  const blueprintPreview = useMemo(() => {
    try {
      const plan = generateCustomSchedulePlan({
        startWbsCode,
        endWbsCode,
        startActivityCode: rangeMode === "ACTIVITY" ? startActivityCode : undefined,
        endActivityCode: rangeMode === "ACTIVITY" ? endActivityCode : undefined,
        floors,
        disciplines: selectedDisciplines,
        selectedTemplateCodes: useCustomActivitySelection ? selectedTemplateCodes : undefined,
        totalBudget: Number(totalBudget) || 0,
        spaceMetrics: linkSpacesToWeights ? spaceMetrics : null,
      });
      return { plan, error: "" };
    } catch (err) {
      return {
        plan: null,
        error: err instanceof Error ? err.message : "خطأ في توليد الخطة",
      };
    }
  }, [
    rangeMode,
    startWbsCode,
    endWbsCode,
    startActivityCode,
    endActivityCode,
    floors,
    selectedDisciplines,
    useCustomActivitySelection,
    selectedTemplateCodes,
    totalBudget,
    linkSpacesToWeights,
    spaceMetrics,
  ]);

  async function handleAddActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) return;
    setError("");
    setMsg("");
    const dependencies = form.predecessorId
      ? [
          {
            predecessorId: form.predecessorId,
            type: form.depType,
            lagDays: Number(form.lagDays || 0),
          },
        ]
      : [];
    const res = await fetch(`/api/projects/${selectedProjectId}/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activityCode: form.activityCode,
        name: form.name,
        wbsId: form.wbsId || null,
        durationDays: Number(form.durationDays),
        plannedCost: Number(form.plannedCost || 0),
        leadTimeAlertDays: Number(form.leadTimeAlertDays || 0),
        dependencies,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "تعذر إضافة النشاط");
    } else {
      setMsg("تمت إضافة النشاط وحساب المسار الحرج بنجاح");
      setForm({ ...form, activityCode: "", name: "", predecessorId: "" });
      await refreshSchedule();
    }
  }

  async function handleUpdateProgress(activityId: string, progressPct: number) {
    if (!selectedProjectId) return;
    setError("");
    const res = await fetch(`/api/projects/${selectedProjectId}/schedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activityId, progressPct }),
    });
    if (res.ok) {
      await refreshSchedule();
    } else {
      const d = await res.json();
      setError(d.error || "تعذر تحديث نسبة الإنجاز");
    }
  }

  async function handleApplyBlueprintPlan() {
    if (!selectedProjectId || !blueprintPreview.plan) return;
    if (blueprintPreview.plan.activities.length === 0) {
      setError("لا توجد أنشطة في المعاينة الحالية. تأكد من اختيار الأدوار والتخصصات.");
      return;
    }
    setApplyingPlan(true);
    setError("");
    setMsg("");
    try {
      const p = blueprintPreview.plan;
      const res = await fetch(`/api/projects/${selectedProjectId}/schedule/primavera`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replaceExisting: replaceExistingOnApply,
          rootWbs: p.rootWbs,
          wbsNodes: p.wbsNodes,
          activities: p.activities.map((a) => ({
            activityCode: a.activityCode,
            name: a.name,
            wbsCode: a.wbsCode,
            durationDays: a.durationDays,
            plannedCost: a.plannedCost,
            leadTimeAlertDays: a.leadTimeAlertDays,
            progressPct: 0,
            dependencies: a.dependencies,
          })),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "تعذر تطبيق الخطة داخل ERPsys");
      } else {
        setMsg(
          `تم إنشاء ${d.wbsCount} عنصر WBS واستيراد ${d.importedCount} نشاطاً (المدة الكلية CPM: ${d.projectDuration} يوماً)`
        );
        await refreshSchedule();
        setActiveTab("gantt");
      }
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setApplyingPlan(false);
    }
  }

  function handleAddSpaceItem(e: React.FormEvent) {
    e.preventDefault();
    setSpaces((prev) => [
      ...prev,
      {
        ...spaceDraft,
        id: `sp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      },
    ]);
  }

  async function handleSaveSpacesToDb() {
    if (!selectedProjectId || spaces.length === 0) return;
    setSavingSpaces(true);
    setError("");
    setMsg("");
    try {
      let totalCreated = 0;
      for (const s of spaces) {
        const openings = [];
        if (s.doorCount > 0) {
          openings.push({
            openingType: "DOOR",
            label: "باب",
            widthM: s.doorWidthM,
            heightM: s.doorHeightM,
            count: s.doorCount,
          });
        }
        if (s.windowCount > 0) {
          openings.push({
            openingType: "WINDOW",
            label: "شباك",
            widthM: s.windowWidthM,
            heightM: s.windowHeightM,
            count: s.windowCount,
          });
        }
        const res = await fetch("/api/estimation/spaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: selectedProjectId,
            floorName: s.floorLabel,
            spaceType: s.spaceType,
            spaceName: s.spaceName,
            identicalCount: s.identicalCount,
            lengthM: s.lengthM,
            widthM: s.widthM,
            heightM: s.heightM,
            openings,
          }),
        });
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.error || `تعذر حفظ الفراغ: ${s.spaceName}`);
        }
        totalCreated += s.identicalCount;
      }
      setMsg(`تم حفظ ${totalCreated} فراغاً مع الفتحات (الأبواب والشبابيك) في قاعدة البيانات بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ الفراغات");
    } finally {
      setSavingSpaces(false);
    }
  }

  async function handleImportPrimaveraFile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId || !primaveraFile) {
      setError("يرجى اختيار ملف Primavera (.xer) أو Excel (.xlsx) أولاً");
      return;
    }
    setPrimaveraBusy(true);
    setError("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", primaveraFile);
      fd.append("replaceExisting", String(importReplaceExisting));
      const res = await fetch(`/api/projects/${selectedProjectId}/schedule/primavera`, {
        method: "POST",
        body: fd,
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "تعذر استيراد ملف Primavera");
      } else {
        setMsg(
          `تم استيراد ${d.importedCount} نشاطاً و${d.wbsCount} عنصر WBS (المدة CPM: ${d.projectDuration} يوم)`
        );
        setPrimaveraFile(null);
        await refreshSchedule();
        setActiveTab("gantt");
      }
    } catch {
      setError("تعذر رفع الملف للخادم");
    } finally {
      setPrimaveraBusy(false);
    }
  }

  async function handleLaunchPrimavera() {
    if (!selectedProjectId) return;
    setPrimaveraBusy(true);
    setError("");
    setLaunchInfo(null);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/schedule/primavera/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ executablePath: primaveraExePath }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "تعذر تشغيل برنامج Primavera");
      } else {
        setLaunchInfo({
          launched: Boolean(d.launched),
          message: d.message,
          xerPath: d.xerPath,
        });
      }
    } catch {
      setError("تعذر الاتصال بالخادم لتشغيل Primavera");
    } finally {
      setPrimaveraBusy(false);
    }
  }

  function handleExportCsv() {
    const header = [
      "الكود",
      "النشاط",
      "WBS",
      "المدة",
      "الوزن%",
      "ES",
      "EF",
      "LS",
      "LF",
      "TotalFloat",
      "FreeFloat",
      "حرج",
      "الإنجاز%",
      "التكلفة المخططة",
      "التوريد(ي)",
      "يوم الطلب",
    ];
    const rows = activities.map((a) => [
      a.activityCode,
      `"${a.name.replace(/"/g, '""')}"`,
      a.wbs ? `${a.wbs.code}` : "",
      a.durationDays,
      a.weightPct ?? 0,
      a.cpm?.es ?? 0,
      a.cpm?.ef ?? a.durationDays,
      a.cpm?.ls ?? 0,
      a.cpm?.lf ?? a.durationDays,
      a.cpm?.totalFloat ?? 0,
      a.cpm?.freeFloat ?? 0,
      a.cpm?.isCritical ? "نعم" : "لا",
      a.progressPct,
      a.plannedCost,
      a.leadTimeAlertDays,
      a.requiredOrderDay ?? 0,
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `schedule-cpm-${currentProject?.code ?? selectedProjectId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleDiscipline(d: string) {
    setSelectedDisciplines((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    );
  }

  function toggleTemplateCode(code: string) {
    setUseCustomActivitySelection(true);
    setSelectedTemplateCodes((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  }

  const maxTimeline = Math.max(projectDuration, 1);
  const codeMap = new Map(activities.map((a) => [a.id, a.activityCode]));
  const criticalActivities = activities
    .filter((a) => a.cpm?.isCritical)
    .sort((a, b) => (a.cpm?.es ?? 0) - (b.cpm?.es ?? 0));

  const filteredActivities = activities.filter((a) => {
    if (wbsFilter && a.wbs?.code !== wbsFilter) return false;
    if (filter === "CRITICAL") return Boolean(a.cpm?.isCritical);
    if (filter === "LEAD_RISK") return a.hasLeadTimeRisk;
    if (filter === "MILESTONES") return Boolean(a.cpm?.isMilestone);
    if (filter === "INSPECTIONS") return isInspectionName(a.name);
    return true;
  });

  const totalWeightsDisplayed = activities.reduce((s, a) => s + (a.weightPct ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            استوديو WBS والجدول الزمني (CPM / Gantt / Primavera) والقيمة المكتسبة (EVM)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            هيكل الـ 23 حزمة القياسي، اختيار نطاق البداية والنهاية، الأدوار والتخصصات، حاسبة المساحات المتماثلة والفتحات، وتكامل بريمافيرا P6
          </p>
        </div>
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

      {/* EVM KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs tabular-nums">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">مدة المشروع (CPM)</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{projectDuration} يوم</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">الميزانية (BAC)</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {evm ? formatCurrency(evm.bac) : "—"}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">القيمة المخططة (PV)</div>
          <div className="text-base font-bold text-blue-700 mt-1">
            {evm ? formatCurrency(evm.pv) : "—"}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">القيمة المكتسبة (EV)</div>
          <div className="text-base font-bold text-emerald-700 mt-1">
            {evm ? formatCurrency(evm.ev) : "—"}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">التكلفة الفعلية (AC)</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {evm ? formatCurrency(evm.ac) : "—"}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-slate-500">التكلفة المقدرة (EAC)</div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {evm?.status === "OK" && evm.eac !== null ? formatCurrency(evm.eac) : "NO_DATA"}
          </div>
        </div>
      </div>

      {/* EVM Indices + Relationship Integrity Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500">مؤشر التكلفة (CPI)</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {evm?.status === "OK" && evm.cpi !== null ? evm.cpi : "NO_DATA"}
            </div>
          </div>
          {evm?.status === "OK" && evm.cpi !== null && (
            <span
              className={`px-2 py-0.5 rounded-full border ${
                evm.cpi >= 1
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              {evm.cpi >= 1 ? "ضمن الميزانية" : "تجاوز تكلفة"}
            </span>
          )}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500">مؤشر الجدول (SPI)</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {evm?.status === "OK" && evm.spi !== null ? evm.spi : "NO_DATA"}
            </div>
          </div>
          {evm?.status === "OK" && evm.spi !== null && (
            <span
              className={`px-2 py-0.5 rounded-full border ${
                evm.spi >= 1
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              {evm.spi >= 1 ? "متقدم زمنياً" : "متأخر زمنياً"}
            </span>
          )}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-slate-500">العلاقات المنطقية (FS / SS / FF / SF)</div>
          <div className="font-mono font-bold text-slate-900 mt-1 flex flex-wrap gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-slate-100">FS:{integrity?.dependencyCounts.FS ?? 0}</span>
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">SS:{integrity?.dependencyCounts.SS ?? 0}</span>
            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">FF:{integrity?.dependencyCounts.FF ?? 0}</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800">SF:{integrity?.dependencyCounts.SF ?? 0}</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-slate-500">التوازي ومجموع الأوزان</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {integrity?.parallelPairsCount ?? 0} تداخل متوازي •{" "}
            <span className="text-emerald-700">{totalWeightsDisplayed.toFixed(1)}%</span>
          </div>
        </div>
      </div>

      {/* Main Studio Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-xs sm:text-sm">
        {[
          { id: "gantt", label: "الجدول الزمني ومخطط جانت", icon: CalendarClock },
          { id: "builder", label: "مولد خطة الـ 23 حزمة (WBS)", icon: Wand2 },
          { id: "spaces", label: `حاسبة المساحات المتماثلة (${spaceMetrics.totalSpacesCount})`, icon: Ruler },
          { id: "primavera", label: "تكامل بريمافيرا P6", icon: FileSpreadsheet },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer ${
                active
                  ? "bg-amber-500 text-slate-950"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================== TAB 1: CPM / GANTT ===================== */}
      {activeTab === "gantt" && (
        <div className="space-y-4">
          {/* Add Activity Form */}
          <form
            onSubmit={handleAddActivity}
            className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs"
          >
            <div>
              <label className="block text-slate-600 mb-1">كود النشاط</label>
              <input
                required
                placeholder="ACT-01"
                value={form.activityCode}
                onChange={(e) => setForm({ ...form, activityCode: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-600 mb-1">اسم النشاط (0 يوم = معلم)</label>
              <input
                required
                placeholder="صب خرسانة الأساسات"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">المدة (يوم)</label>
              <input
                required
                type="number"
                min="0"
                value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">التكلفة المخططة</label>
              <input
                type="number"
                min="0"
                value={form.plannedCost}
                onChange={(e) => setForm({ ...form, plannedCost: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">مدة التوريد (يوم)</label>
              <input
                type="number"
                min="0"
                value={form.leadTimeAlertDays}
                onChange={(e) => setForm({ ...form, leadTimeAlertDays: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">النشاط السابق</label>
              <select
                value={form.predecessorId}
                onChange={(e) => setForm({ ...form, predecessorId: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">بدون</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.activityCode} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
            <div className="col-span-2 flex gap-2">
              <div className="flex-1">
                <label className="block text-slate-500 mb-1">نوع العلاقة</label>
                <select
                  value={form.depType}
                  onChange={(e) => setForm({ ...form, depType: e.target.value })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 bg-white"
                >
                  <option value="FS">FS (نهاية لبداية)</option>
                  <option value="SS">SS (بداية لبداية)</option>
                  <option value="FF">FF (نهاية لنهاية)</option>
                  <option value="SF">SF (بداية لنهاية)</option>
                </select>
              </div>
              <div className="w-24">
                <label className="block text-slate-500 mb-1">Lag / Lead</label>
                <input
                  type="number"
                  value={form.lagDays}
                  onChange={(e) => setForm({ ...form, lagDays: e.target.value })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700"
                />
              </div>
            </div>
            {wbsNodes.length > 0 && (
              <div className="col-span-3 flex items-end">
                <select
                  value={form.wbsId}
                  onChange={(e) => setForm({ ...form, wbsId: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 bg-white"
                >
                  <option value="">ربط اختياري بعنصر WBS...</option>
                  {wbsNodes.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </form>

          {/* Filters & Actions */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700">تصفية:</span>
              {[
                { id: "ALL", label: `الكل (${activities.length})` },
                { id: "CRITICAL", label: `المسار الحرج (${criticalActivities.length})` },
                { id: "INSPECTIONS", label: `التفتيش والاستلام (${activities.filter((a) => isInspectionName(a.name)).length})` },
                { id: "LEAD_RISK", label: `مخاطر التوريد (${activities.filter((a) => a.hasLeadTimeRisk).length})` },
                { id: "MILESTONES", label: `المعالم (${activities.filter((a) => a.cpm?.isMilestone).length})` },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilter(btn.id as ScheduleFilter)}
                  className={`px-3 py-1.5 rounded-full border font-medium cursor-pointer ${
                    filter === btn.id
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              {wbsNodes.length > 0 && (
                <select
                  value={wbsFilter}
                  onChange={(e) => setWbsFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-full border border-slate-200 bg-white text-slate-700"
                >
                  <option value="">كل حزم WBS</option>
                  {wbsNodes.map((w) => (
                    <option key={w.id} value={w.code}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("builder")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>توليد خطة الـ 23 حزمة</span>
              </button>
              {activities.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير CSV</span>
                </button>
              )}
            </div>
          </div>

          {criticalActivities.length > 0 && (
            <div className="bg-rose-50/70 border border-rose-200 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center gap-2">
              <span className="font-bold text-rose-800">تسلسل المسار الحرج (Critical Path):</span>
              <span className="font-mono text-rose-700">
                {criticalActivities.map((a) => a.activityCode).join(" ← ")}
              </span>
            </div>
          )}

          {/* Gantt & CPM Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-2.5 px-2.5">الكود</th>
                  <th className="py-2.5 px-2.5 min-w-52">النشاط / السابقة / التالية</th>
                  <th className="py-2.5 px-2">المدة</th>
                  <th className="py-2.5 px-2">الوزن%</th>
                  <th className="py-2.5 px-2">ES→EF</th>
                  <th className="py-2.5 px-2">LS→LF</th>
                  <th className="py-2.5 px-2">TF / FF</th>
                  <th className="py-2.5 px-3 min-w-52">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>ي 0</span>
                      <span>مخطط جانت (Gantt)</span>
                      <span>ي {projectDuration}</span>
                    </div>
                  </th>
                  <th className="py-2.5 px-2">الإنجاز%</th>
                  <th className="py-2.5 px-2">التوريد / متوازي</th>
                  <th className="py-2.5 px-2">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredActivities.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500">
                      <CalendarClock className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                      لا توجد أنشطة مطابقة. يمكنك توليد خطة الـ 23 حزمة القياسية من تبويب «مولد خطة الـ 23 حزمة».
                    </td>
                  </tr>
                ) : (
                  filteredActivities.map((act) => {
                    const es = act.cpm?.es ?? 0;
                    const ef = act.cpm?.ef ?? act.durationDays;
                    const ls = act.cpm?.ls ?? 0;
                    const lf = act.cpm?.lf ?? act.durationDays;
                    const leftPct = (es / maxTimeline) * 100;
                    const widthPct = Math.max(
                      act.durationDays === 0 ? 2 : (act.durationDays / maxTimeline) * 100,
                      2
                    );
                    const predLabel =
                      act.dependencies && act.dependencies.length > 0
                        ? act.dependencies
                            .map(
                              (d) =>
                                `${codeMap.get(d.predecessorId) ?? "?"}(${d.type}${
                                  d.lagDays ? (d.lagDays > 0 ? `+${d.lagDays}` : d.lagDays) : ""
                                })`
                            )
                            .join("، ")
                        : "";
                    const succLabel =
                      act.successors && act.successors.length > 0
                        ? act.successors
                            .map(
                              (s) =>
                                `${codeMap.get(s.successorId) ?? "?"}(${s.type}${
                                  s.lagDays ? (s.lagDays > 0 ? `+${s.lagDays}` : s.lagDays) : ""
                                })`
                            )
                            .join("، ")
                        : "";
                    const inspect = isInspectionName(act.name);

                    return (
                      <tr key={act.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-2.5 font-mono font-semibold whitespace-nowrap">
                          {act.activityCode}
                        </td>
                        <td className="py-2.5 px-2.5 font-medium">
                          <div className="flex flex-wrap items-center gap-1">
                            <span>{act.name}</span>
                            {act.cpm?.isMilestone && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                معلم
                              </span>
                            )}
                            {inspect && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                فحص/استلام
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 space-x-2 space-x-reverse">
                            {act.wbs && <span>WBS:{act.wbs.code}</span>}
                            {predLabel && <span>• سابق: {predLabel}</span>}
                            {succLabel && <span className="text-blue-500">• تالي: {succLabel}</span>}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">{act.durationDays} ي</td>
                        <td className="py-2.5 px-2 font-mono whitespace-nowrap">
                          {(act.weightPct ?? 0).toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 font-mono whitespace-nowrap text-slate-700">
                          {es}→{ef}
                        </td>
                        <td className="py-2.5 px-2 font-mono whitespace-nowrap text-slate-500">
                          {ls}→{lf}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full border font-mono ${
                              act.cpm?.isCritical
                                ? "bg-rose-50 text-rose-700 border-rose-200 font-semibold"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            {act.cpm?.isCritical
                              ? "0 / 0"
                              : `${act.cpm?.totalFloat ?? 0} / ${act.cpm?.freeFloat ?? 0}`}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="w-full h-5 bg-slate-100 rounded relative overflow-hidden">
                            <div
                              style={{
                                right: `${Math.min(leftPct, 98)}%`,
                                width: `${Math.min(widthPct, 100 - leftPct)}%`,
                              }}
                              className={`absolute top-0.5 bottom-0.5 rounded overflow-hidden ${
                                act.cpm?.isMilestone
                                  ? "bg-purple-600"
                                  : act.cpm?.isCritical
                                    ? "bg-rose-200"
                                    : "bg-blue-200"
                              }`}
                            >
                              {!act.cpm?.isMilestone && (
                                <div
                                  style={{
                                    width: `${Math.min(100, Math.max(0, act.progressPct))}%`,
                                  }}
                                  className={`h-full ${
                                    act.cpm?.isCritical ? "bg-rose-600" : "bg-blue-600"
                                  }`}
                                />
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            defaultValue={act.progressPct}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (val !== act.progressPct) handleUpdateProgress(act.id, val);
                            }}
                            className="w-14 px-1.5 py-1 rounded border border-slate-300 text-center"
                          />
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5 items-start">
                            {act.leadTimeAlertDays > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${
                                  act.hasLeadTimeRisk
                                    ? "text-amber-800 bg-amber-50 border-amber-300 font-semibold"
                                    : "text-slate-600 bg-slate-50 border-slate-200"
                                }`}
                              >
                                {act.hasLeadTimeRisk && <AlertTriangle className="w-2.5 h-2.5" />}
                                توريد {act.leadTimeAlertDays}ي • اطلب ي {act.requiredOrderDay ?? 0}
                              </span>
                            )}
                            {(act.parallelIds?.length ?? 0) > 0 && (
                              <span className="text-[10px] text-blue-600">
                                متوازي مع {act.parallelIds?.length} نشاط
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <EditModalButton
                            title={`تعديل النشاط: ${act.activityCode}`}
                            endpoint={`/api/projects/${selectedProjectId}/schedule`}
                            basePayload={{ activityId: act.id }}
                            deleteUrl={`/api/projects/${selectedProjectId}/schedule?activityId=${act.id}`}
                            onSaved={refreshSchedule}
                            fields={[
                              { name: "name", label: "اسم النشاط", type: "text", value: act.name },
                              { name: "durationDays", label: "المدة (يوم)", type: "number", value: act.durationDays },
                              { name: "progressPct", label: "الإنجاز %", type: "number", value: act.progressPct },
                              { name: "plannedCost", label: "التكلفة المخططة", type: "number", value: act.plannedCost },
                              { name: "leadTimeAlertDays", label: "مدة التوريد (يوم)", type: "number", value: act.leadTimeAlertDays },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: 23-PACKAGE WBS BUILDER ===================== */}
      {activeTab === "builder" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Range + Floors + Budget */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600" />
                <span>1. اختيار نطاق التنفيذ والأدوار والميزانية</span>
              </h2>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRangeMode("WBS")}
                  className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    rangeMode === "WBS"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  نطاق حسب حزم WBS
                </button>
                <button
                  type="button"
                  onClick={() => setRangeMode("ACTIVITY")}
                  className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    rangeMode === "ACTIVITY"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  نطاق من نشاط بداية إلى نشاط نهاية
                </button>
              </div>

              {rangeMode === "WBS" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">حزمة البداية</label>
                    <select
                      value={startWbsCode}
                      onChange={(e) => setStartWbsCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      {VILLA_WBS_PACKAGES.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">حزمة النهاية</label>
                    <select
                      value={endWbsCode}
                      onChange={(e) => setEndWbsCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      {VILLA_WBS_PACKAGES.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">نشاط البداية</label>
                    <select
                      value={startActivityCode}
                      onChange={(e) => setStartActivityCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      {VILLA_ACTIVITY_TEMPLATES.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.code} — {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">نشاط النهاية</label>
                    <select
                      value={endActivityCode}
                      onChange={(e) => setEndActivityCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      {VILLA_ACTIVITY_TEMPLATES.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.code} — {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <div className="text-slate-600 font-semibold mb-2 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>الأدوار المراد العمل عليها:</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { key: "basement", label: "بدروم" },
                    { key: "ground", label: "أرضي" },
                    { key: "roof", label: "رووف / سطح" },
                    { key: "annex", label: "ملحق علوي" },
                  ].map((f) => (
                    <label
                      key={f.key}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(floors[f.key as keyof typeof floors])}
                        onChange={(e) =>
                          setFloors((prev) => ({ ...prev, [f.key]: e.target.checked }))
                        }
                      />
                      <span>{f.label}</span>
                    </label>
                  ))}
                  <label className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50">
                    <span>عدد المتكرر</span>
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={floors.repeatedCount}
                      onChange={(e) =>
                        setFloors((prev) => ({
                          ...prev,
                          repeatedCount: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-12 px-1.5 py-0.5 border border-slate-300 rounded text-center bg-white"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-slate-600 mb-1">الميزانية الإجمالية (لتوزيع التكاليف المخططة)</label>
                  <input
                    type="number"
                    min="0"
                    value={totalBudget}
                    onChange={(e) => setTotalBudget(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkSpacesToWeights}
                      onChange={(e) => setLinkSpacesToWeights(e.target.checked)}
                    />
                    <span>دمج المساحات والفتحات في الأوزان ({spaceMetrics.totalSpacesCount} فراغ)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceExistingOnApply}
                      onChange={(e) => setReplaceExistingOnApply(e.target.checked)}
                    />
                    <span>استبدال الأنشطة الحالية بالخطة الجديدة</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Disciplines Checkboxes */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900 text-sm">
                  2. المسؤولون / التخصصات (اختر تخصصاً أو أكثر)
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDisciplines([...ALL_DISCIPLINES])}
                    className="text-amber-700 hover:underline cursor-pointer"
                  >
                    تحديد الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDisciplines([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    مسح
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALL_DISCIPLINES.map((disc) => (
                  <label
                    key={disc}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer ${
                      selectedDisciplines.includes(disc)
                        ? "border-amber-400 bg-amber-50/70 text-amber-950 font-semibold"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDisciplines.includes(disc)}
                      onChange={() => toggleDiscipline(disc)}
                    />
                    <span>{disc}</span>
                  </label>
                ))}
              </div>

              {/* Optional Custom Activity Selector */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomActivitySelection}
                      onChange={(e) => setUseCustomActivitySelection(e.target.checked)}
                    />
                    <span>تحديد أنشطة معينة فقط ({selectedTemplateCodes.length} من {VILLA_ACTIVITY_TEMPLATES.length})</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomActivitySelection(true);
                        setSelectedTemplateCodes(VILLA_ACTIVITY_TEMPLATES.map((t) => t.code));
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomActivitySelection(true);
                        setSelectedTemplateCodes(
                          VILLA_ACTIVITY_TEMPLATES.filter((t) => t.isInspection).map((t) => t.code)
                        );
                      }}
                      className="text-emerald-700 hover:underline cursor-pointer"
                    >
                      نقاط التفتيش
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomActivitySelection(true);
                        setSelectedTemplateCodes(
                          VILLA_ACTIVITY_TEMPLATES.filter((t) => t.isMilestone).map((t) => t.code)
                        );
                      }}
                      className="text-purple-700 hover:underline cursor-pointer"
                    >
                      المعالم فقط
                    </button>
                  </div>
                </div>
                {useCustomActivitySelection && (
                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1 bg-slate-50/40">
                    {VILLA_ACTIVITY_TEMPLATES.map((tpl) => (
                      <label
                        key={tpl.code}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-white cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedTemplateCodes.includes(tpl.code)}
                            onChange={() => toggleTemplateCode(tpl.code)}
                          />
                          <span className="font-mono text-[11px] text-slate-500">{tpl.code}</span>
                          <span>{tpl.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          {tpl.discipline} • {tpl.durationDays}ي
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Preview & Apply */}
          {blueprintPreview.error ? (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {blueprintPreview.error}
            </div>
          ) : (
            blueprintPreview.plan && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      معاينة حية للخطة المولدة — {blueprintPreview.plan.wbsNodes.length} حزمة WBS •{" "}
                      {blueprintPreview.plan.activities.length} نشاطاً • المدة:{" "}
                      {blueprintPreview.plan.cpm.projectDuration} يوم
                    </h3>
                    <div className="text-slate-500 mt-1 flex flex-wrap gap-2 font-mono">
                      <span>FS: {blueprintPreview.plan.integrity.dependencyCounts.FS}</span>
                      <span>SS: {blueprintPreview.plan.integrity.dependencyCounts.SS}</span>
                      <span>FF: {blueprintPreview.plan.integrity.dependencyCounts.FF}</span>
                      <span>SF: {blueprintPreview.plan.integrity.dependencyCounts.SF}</span>
                      <span>• حرج: {blueprintPreview.plan.integrity.criticalCount}</span>
                      <span>• معالم: {blueprintPreview.plan.integrity.milestonesCount}</span>
                      <span>• متوازي: {blueprintPreview.plan.integrity.parallelPairsCount}</span>
                      <span className="text-emerald-700 font-bold">
                        • مجموع الأوزان: {blueprintPreview.plan.totalWeightPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={applyingPlan || blueprintPreview.plan.activities.length === 0}
                    onClick={handleApplyBlueprintPlan}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {applyingPlan
                        ? "جاري الإنشاء والحساب..."
                        : "تطبيق واعتماد الخطة داخل ERPsys"}
                    </span>
                  </button>
                </div>

                {(blueprintPreview.plan.integrity.openStartWarnings.length > 0 ||
                  blueprintPreview.plan.integrity.openEndWarnings.length > 0) && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                    تنبيه نطاق جزئي: بداية مفتوحة ({blueprintPreview.plan.integrity.openStartWarnings.join(", ") || "—"}) • نهاية مفتوحة ({blueprintPreview.plan.integrity.openEndWarnings.join(", ") || "—"})
                  </div>
                )}

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-right">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">الكود</th>
                        <th className="py-2 px-3">حزمة العمل (WBS)</th>
                        <th className="py-2 px-3">التخصص</th>
                        <th className="py-2 px-3">الأنشطة</th>
                        <th className="py-2 px-3">نقاط التفتيش</th>
                        <th className="py-2 px-3">الوزن %</th>
                        <th className="py-2 px-3">التكلفة المخططة</th>
                        <th className="py-2 px-3">ES → EF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {blueprintPreview.plan.packageSummaries.map((pkg) => (
                        <tr key={pkg.code}>
                          <td className="py-2 px-3 font-mono font-semibold">{pkg.code}</td>
                          <td className="py-2 px-3 font-medium">{pkg.name}</td>
                          <td className="py-2 px-3">{pkg.discipline}</td>
                          <td className="py-2 px-3">{pkg.activityCount}</td>
                          <td className="py-2 px-3">{pkg.inspectionCount}</td>
                          <td className="py-2 px-3 font-mono">{pkg.weightPct.toFixed(2)}%</td>
                          <td className="py-2 px-3 font-mono">{formatCurrency(pkg.plannedCost)}</td>
                          <td className="py-2 px-3 font-mono">
                            {pkg.es} → {pkg.ef}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 font-bold">
                      <tr>
                        <td colSpan={5} className="py-2 px-3">الإجمالي</td>
                        <td className="py-2 px-3 font-mono text-emerald-700">
                          {blueprintPreview.plan.totalWeightPct.toFixed(2)}%
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {formatCurrency(blueprintPreview.plan.totalPlannedCost)}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          0 → {blueprintPreview.plan.cpm.projectDuration}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* ===================== TAB 3: SPACES & OPENINGS ===================== */}
      {activeTab === "spaces" && (
        <div className="space-y-5">
          {/* Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">إجمالي الفراغات</div>
              <div className="text-lg font-bold mt-1">{spaceMetrics.totalSpacesCount}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">مساحة الأرضيات</div>
              <div className="text-lg font-bold mt-1">{formatNumber(spaceMetrics.totalFloorAreaM2)} م²</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">مساحة الأسقف</div>
              <div className="text-lg font-bold mt-1">{formatNumber(spaceMetrics.totalCeilingAreaM2)} م²</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">صافي الجدران</div>
              <div className="text-lg font-bold text-emerald-700 mt-1">
                {formatNumber(spaceMetrics.totalNetWallAreaM2)} م²
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">الأبواب / الشبابيك</div>
              <div className="text-base font-bold mt-1">
                {spaceMetrics.totalDoorsCount} باب • {spaceMetrics.totalWindowsCount} شباك
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-slate-500">مساحة المناطق الرطبة</div>
              <div className="text-lg font-bold text-blue-700 mt-1">
                {formatNumber(spaceMetrics.wetAreaM2)} م²
              </div>
            </div>
          </div>

          {spaceMetrics.warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs space-y-1">
              {spaceMetrics.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Add Identical Spaces Form */}
          <form
            onSubmit={handleAddSpaceItem}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs"
          >
            <h2 className="font-bold text-slate-900 text-sm">
              إضافة مساحة / عدد مساحات متماثلة مع الأبعاد والأبواب والشبابيك
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">الدور</label>
                <select
                  value={spaceDraft.floorLabel}
                  onChange={(e) => setSpaceDraft({ ...spaceDraft, floorLabel: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {FLOOR_LABEL_OPTIONS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">نوع الفراغ</label>
                <select
                  value={spaceDraft.spaceType}
                  onChange={(e) => {
                    const opt = SPACE_TYPE_OPTIONS.find((o) => o.value === e.target.value);
                    setSpaceDraft({
                      ...spaceDraft,
                      spaceType: e.target.value,
                      spaceName: opt ? opt.label : spaceDraft.spaceName,
                    });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {SPACE_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">الاسم</label>
                <input
                  required
                  value={spaceDraft.spaceName}
                  onChange={(e) => setSpaceDraft({ ...spaceDraft, spaceName: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">العدد المتماثل</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={spaceDraft.identicalCount}
                  onChange={(e) =>
                    setSpaceDraft({ ...spaceDraft, identicalCount: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">الطول × العرض × الارتفاع (م)</label>
                <div className="flex gap-1">
                  <input type="number" step="0.05" min="0" value={spaceDraft.lengthM} onChange={(e) => setSpaceDraft({ ...spaceDraft, lengthM: Number(e.target.value) })} className="w-1/3 px-1.5 py-2 rounded border border-slate-300" placeholder="ط" />
                  <input type="number" step="0.05" min="0" value={spaceDraft.widthM} onChange={(e) => setSpaceDraft({ ...spaceDraft, widthM: Number(e.target.value) })} className="w-1/3 px-1.5 py-2 rounded border border-slate-300" placeholder="ع" />
                  <input type="number" step="0.05" min="0" value={spaceDraft.heightM} onChange={(e) => setSpaceDraft({ ...spaceDraft, heightM: Number(e.target.value) })} className="w-1/3 px-1.5 py-2 rounded border border-slate-300" placeholder="إ" />
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                >
                  + إضافة الفراغ
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-1">
              <div>
                <label className="block text-slate-500 mb-1">عدد الأبواب</label>
                <input type="number" min="0" value={spaceDraft.doorCount} onChange={(e) => setSpaceDraft({ ...spaceDraft, doorCount: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">عرض الباب (م)</label>
                <input type="number" step="0.05" min="0" value={spaceDraft.doorWidthM} onChange={(e) => setSpaceDraft({ ...spaceDraft, doorWidthM: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">ارتفاع الباب (م)</label>
                <input type="number" step="0.05" min="0" value={spaceDraft.doorHeightM} onChange={(e) => setSpaceDraft({ ...spaceDraft, doorHeightM: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">عدد الشبابيك</label>
                <input type="number" min="0" value={spaceDraft.windowCount} onChange={(e) => setSpaceDraft({ ...spaceDraft, windowCount: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">عرض الشباك (م)</label>
                <input type="number" step="0.05" min="0" value={spaceDraft.windowWidthM} onChange={(e) => setSpaceDraft({ ...spaceDraft, windowWidthM: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">ارتفاع الشباك (م)</label>
                <input type="number" step="0.05" min="0" value={spaceDraft.windowHeightM} onChange={(e) => setSpaceDraft({ ...spaceDraft, windowHeightM: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded border border-slate-200" />
              </div>
            </div>
          </form>

          {/* Spaces Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto text-xs">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900">قائمة المساحات المتماثلة والفتحات</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLinkSpacesToWeights(true);
                    setActiveTab("builder");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold cursor-pointer"
                >
                  ربط بالجدول الزمني وتحديث الأوزان
                </button>
                <button
                  type="button"
                  disabled={savingSpaces || spaces.length === 0}
                  onClick={handleSaveSpacesToDb}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingSpaces ? "جاري الحفظ..." : "حفظ في قاعدة البيانات (/estimation)"}
                </button>
              </div>
            </div>
            <table className="w-full text-right">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-2 px-3">الدور</th>
                  <th className="py-2 px-3">النوع / الاسم</th>
                  <th className="py-2 px-3">العدد</th>
                  <th className="py-2 px-3">الأبعاد (ط×ع×إ)</th>
                  <th className="py-2 px-3">الباب</th>
                  <th className="py-2 px-3">الشباك</th>
                  <th className="py-2 px-3">إجمالي الأرضية</th>
                  <th className="py-2 px-3">صافي الجدران</th>
                  <th className="py-2 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {spaces.map((s) => {
                  const floorArea = s.lengthM * s.widthM * s.identicalCount;
                  const grossWall = 2 * (s.lengthM + s.widthM) * s.heightM * s.identicalCount;
                  const openArea =
                    (s.doorCount * s.doorWidthM * s.doorHeightM +
                      s.windowCount * s.windowWidthM * s.windowHeightM) *
                    s.identicalCount;
                  const netWall = Math.max(0, grossWall - openArea);
                  const typeLabel =
                    SPACE_TYPE_OPTIONS.find((o) => o.value === s.spaceType)?.label ?? s.spaceType;
                  return (
                    <tr key={s.id}>
                      <td className="py-2 px-3">{s.floorLabel}</td>
                      <td className="py-2 px-3 font-medium">
                        {s.spaceName} <span className="text-slate-400">({typeLabel})</span>
                      </td>
                      <td className="py-2 px-3 font-bold">×{s.identicalCount}</td>
                      <td className="py-2 px-3 font-mono">
                        {s.lengthM}×{s.widthM}×{s.heightM}
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {s.doorCount}×({s.doorWidthM}×{s.doorHeightM})
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {s.windowCount}×({s.windowWidthM}×{s.windowHeightM})
                      </td>
                      <td className="py-2 px-3 font-mono">{floorArea.toFixed(2)} م²</td>
                      <td className="py-2 px-3 font-mono text-emerald-700 font-semibold">
                        {netWall.toFixed(2)} م²
                      </td>
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => setSpaces((prev) => prev.filter((x) => x.id !== s.id))}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== TAB 4: PRIMAVERA P6 ===================== */}
      {activeTab === "primavera" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Export & Auto-Launch */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Download className="w-4 h-4 text-amber-600" />
              <span>تصدير إلى Primavera P6 وفتحه تلقائياً</span>
            </h2>
            <p className="text-slate-500">
              يُصدّر النظام هيكل WBS بالكامل، الأنشطة، المدد، نسب الإنجاز، وعلاقات FS / SS / FF / SF + Lag متوافقة مع Primavera P6 بصيغتي XER وExcelJS (.xlsx).
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/projects/${selectedProjectId}/schedule/primavera?format=xer`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل ملف Primavera (.xer)</span>
              </a>
              <a
                href={`/api/projects/${selectedProjectId}/schedule/primavera?format=xlsx`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تحميل Excel متوافق (.xlsx)</span>
              </a>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <label className="block font-semibold text-slate-700">
                تحديد مسار برنامج Primavera P6 (PM.exe) للفتح التلقائي:
              </label>
              {detectedPrimaveraPaths.length > 0 && (
                <div className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                  تم اكتشاف Primavera P6 تلقائياً على هذا الجهاز: {detectedPrimaveraPaths[0]}
                </div>
              )}
              <input
                type="text"
                dir="ltr"
                value={primaveraExePath}
                onChange={(e) => setPrimaveraExePath(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-[11px]"
                placeholder="C:\Program Files\Oracle\Primavera P6\P6 Professional\PM.exe"
              />
              <button
                type="button"
                disabled={primaveraBusy || activities.length === 0}
                onClick={handleLaunchPrimavera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{primaveraBusy ? "جاري التصدير..." : "تصدير .xer وفتح Primavera تلقائياً"}</span>
              </button>

              {launchInfo && (
                <div
                  className={`p-3 rounded-lg border space-y-1 ${
                    launchInfo.launched
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  <div>{launchInfo.message}</div>
                  {launchInfo.xerPath && (
                    <div className="font-mono text-[11px]" dir="ltr">
                      {launchInfo.xerPath}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Import */}
          <form
            onSubmit={handleImportPrimaveraFile}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
          >
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Upload className="w-4 h-4 text-blue-600" />
              <span>استيراد من Primavera P6 (.xer / .xlsx)</span>
            </h2>
            <p className="text-slate-500">
              يقرأ النظام جداول PROJWBS وTASK وTASKPRED (من XER) أو أوراق WBS / Activities / Activity Relationships (من Excel) ويتحقق من عدم وجود دورات قبل الحفظ.
            </p>
            <input
              type="file"
              accept=".xer,.xlsx"
              onChange={(e) => setPrimaveraFile(e.target.files?.[0] ?? null)}
              className="w-full px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50"
            />
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={importReplaceExisting}
                onChange={(e) => setImportReplaceExisting(e.target.checked)}
              />
              <span>استبدال الأنشطة الحالية في المشروع بالملف المستورد</span>
            </label>
            <button
              type="submit"
              disabled={primaveraBusy || !primaveraFile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{primaveraBusy ? "جاري الاستيراد..." : "استيراد وتحديث الجدول وCPM"}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
