import Decimal from "decimal.js";
import { toDecimal, roundMoney } from "@/lib/math/calculations";
import { calculateCpmSchedule, type CpmDependency } from "@/lib/math/cpm";

export type InsightSeverity = "CRITICAL" | "WARNING" | "INFO";

export type InsightCategory =
  | "LEAD_TIME"
  | "COST"
  | "SCHEDULE"
  | "INVENTORY"
  | "QUALITY"
  | "APPROVAL"
  | "READINESS";

export interface SmartInsight {
  id: string;
  severity: InsightSeverity;
  category: InsightCategory;
  title: string;
  description: string;
  projectCode?: string;
  metricLabel?: string;
  actionLabel: string;
  actionHref: string;
}

export interface HealthFactor {
  key: string;
  label: string;
  score: number; // 0..100
  weight: number; // sum to 100
  detail: string;
}

export interface SmartInsightsResponse {
  data: {
    generatedAt: string;
    healthScore: number;
    healthGrade: "EXCELLENT" | "GOOD" | "ATTENTION" | "CRITICAL";
    factors: HealthFactor[];
    summary: {
      totalInsights: number;
      criticalCount: number;
      warningCount: number;
      infoCount: number;
      leadTimeRiskCount: number;
      lowStockCount: number;
      openNcrCount: number;
      overdueRfiCount: number;
      pendingApprovalCount: number;
      pendingApprovalAmount: number;
      projectsMissingSchedule: number;
    };
    insights: SmartInsight[];
  };
}

export interface InsightsEngineInput {
  now?: Date;
  projects: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
    contractValue: string | number;
    actualCost: string | number;
    wbsCount: number;
    boqCount: number;
    activities: Array<{
      id: string;
      activityCode: string;
      name: string;
      durationDays: number;
      progressPct: number;
      leadTimeAlertDays: number;
      dependencies: CpmDependency[];
    }>;
  }>;
  materials: Array<{
    id: string;
    sku: string;
    name: string;
    unit: string;
    stockQty: string | number;
    minStock: string | number;
  }>;
  ncrs: Array<{
    id: string;
    severity: string;
    status: string;
    description: string;
    projectCode?: string;
  }>;
  rfis: Array<{
    id: string;
    status: string;
    dueDate: Date | string;
    subject: string;
    projectCode?: string;
  }>;
  pendingIpcs: Array<{ id: string; ipcNo: string; netAmount: string | number }>;
  pendingVos: Array<{ id: string; voNumber: string; amount: string | number }>;
}

const SEVERITY_ORDER: Record<InsightSeverity, number> = {
  CRITICAL: 0,
  WARNING: 1,
  INFO: 2,
};

/**
 * Deterministic, zero-hallucination construction advisor.
 * Computes actionable alerts and a transparent 0-100 portfolio health score
 * strictly from persisted ERP data and real CPM / Decimal math.
 */
export function computeSmartInsights(input: InsightsEngineInput): SmartInsightsResponse {
  const now = input.now ?? new Date();
  const insights: SmartInsight[] = [];

  let leadTimeRiskCount = 0;
  let projectsMissingSchedule = 0;
  let costOverrunCount = 0;
  let costWarningCount = 0;
  let scheduleCycleErrors = 0;

  for (const proj of input.projects) {
    const budget = toDecimal(proj.contractValue);
    const actual = toDecimal(proj.actualCost);

    // 1. Cost Discipline
    if (budget.gt(0) && actual.gt(budget)) {
      costOverrunCount += 1;
      const pct = actual.div(budget).mul(100).toDecimalPlaces(1).toNumber();
      insights.push({
        id: `cost-overrun-${proj.id}`,
        severity: "CRITICAL",
        category: "COST",
        title: `تجاوز الميزانية في ${proj.name}`,
        description: `التكلفة الفعلية بلغت ${pct}% من قيمة العقد. يوصى بمراجعة أوامر التغيير والمستخلصات فوراً.`,
        projectCode: proj.code,
        metricLabel: `${pct}%`,
        actionLabel: "مراجعة التكاليف",
        actionHref: "/finance",
      });
    } else if (budget.gt(0) && actual.div(budget).gte(0.8)) {
      costWarningCount += 1;
      const pct = actual.div(budget).mul(100).toDecimalPlaces(1).toNumber();
      insights.push({
        id: `cost-warn-${proj.id}`,
        severity: "WARNING",
        category: "COST",
        title: `اقتراب استنزاف الميزانية في ${proj.name}`,
        description: `تم صرف ${pct}% من الميزانية التعاقدية للمشروع.`,
        projectCode: proj.code,
        metricLabel: `${pct}%`,
        actionLabel: "فتح المالية",
        actionHref: "/finance",
      });
    }

    // 2. Project Readiness (WBS / BOQ / Schedule)
    if (proj.status === "ACTIVE" && proj.activities.length === 0) {
      projectsMissingSchedule += 1;
      insights.push({
        id: `ready-sched-${proj.id}`,
        severity: "INFO",
        category: "READINESS",
        title: `مشروع نشط بدون جدول زمني: ${proj.name}`,
        description:
          proj.wbsCount === 0
            ? "لا يوجد هيكل WBS أو أنشطة CPM. يمكنك توليد خطة الـ 23 حزمة القياسية بضغطة واحدة."
            : "تم إعداد WBS لكن لا توجد أنشطة مجدولة لحساب المسار الحرج.",
        projectCode: proj.code,
        actionLabel: "إنشاء الجدول الزمني",
        actionHref: `/schedule?projectId=${proj.id}`,
      });
    } else if (proj.status === "ACTIVE" && proj.boqCount === 0) {
      insights.push({
        id: `ready-boq-${proj.id}`,
        severity: "INFO",
        category: "READINESS",
        title: `لا توجد بنود مقايسة (BOQ) لمشروع ${proj.name}`,
        description: "إدراج بنود BOQ يتيح ربط المستخلصات وحساب القيمة المكتسبة بدقة.",
        projectCode: proj.code,
        actionLabel: "إضافة بنود BOQ",
        actionHref: `/projects/${proj.id}`,
      });
    }

    // 3. CPM Schedule & Procurement Lead-Time Alerts
    if (proj.activities.length > 0) {
      try {
        const cpm = calculateCpmSchedule(
          proj.activities.map((a) => ({
            id: a.id,
            name: a.name,
            durationDays: a.durationDays,
            dependencies: a.dependencies,
          }))
        );
        const cpmMap = new Map(cpm.activities.map((c) => [c.id, c]));

        const projLeadRisks = proj.activities.filter((a) => {
          const es = cpmMap.get(a.id)?.es ?? 0;
          return a.leadTimeAlertDays > 0 && a.progressPct < 100 && es < a.leadTimeAlertDays;
        });

        leadTimeRiskCount += projLeadRisks.length;

        if (projLeadRisks.length > 0) {
          const topRisk = projLeadRisks[0];
          const topEs = cpmMap.get(topRisk.id)?.es ?? 0;
          insights.push({
            id: `lead-time-${proj.id}`,
            severity: "WARNING",
            category: "LEAD_TIME",
            title: `${projLeadRisks.length} بنود توريد طويل تحتاج أمر شراء مبكر (${proj.code})`,
            description: `أقرب بند: ${topRisk.activityCode} — ${topRisk.name} (البداية ES: يوم ${topEs} مقابل توريد ${topRisk.leadTimeAlertDays} يوماً).`,
            projectCode: proj.code,
            metricLabel: `${projLeadRisks.length} بند`,
            actionLabel: "عرض مخاطر التوريد",
            actionHref: `/schedule?projectId=${proj.id}`,
          });
        }
      } catch {
        scheduleCycleErrors += 1;
        insights.push({
          id: `cpm-err-${proj.id}`,
          severity: "CRITICAL",
          category: "SCHEDULE",
          title: `تعارض اعتماديات في الجدول الزمني: ${proj.name}`,
          description: "اكتشف محرك CPM حلقة تكرار أو علاقة غير صالحة تمنع حساب المسار الحرج.",
          projectCode: proj.code,
          actionLabel: "إصلاح العلاقات",
          actionHref: `/schedule?projectId=${proj.id}`,
        });
      }
    }
  }

  // 4. Inventory Low Stock
  const lowStock = input.materials.filter(
    (m) => toDecimal(m.stockQty).lte(toDecimal(m.minStock))
  );
  if (lowStock.length > 0) {
    const outOfStock = lowStock.filter((m) => toDecimal(m.stockQty).lte(0)).length;
    const sample = lowStock
      .slice(0, 2)
      .map((m) => `${m.name} (${toDecimal(m.stockQty).toNumber()} ${m.unit})`)
      .join("، ");
    insights.push({
      id: "inventory-low-stock",
      severity: outOfStock > 0 ? "CRITICAL" : "WARNING",
      category: "INVENTORY",
      title: `${lowStock.length} مواد وصلت للحد الأدنى للطلب`,
      description: `منها ${outOfStock} رصيد صفري. أمثلة: ${sample}.`,
      metricLabel: `${lowStock.length} مادة`,
      actionLabel: "فتح المستودع والمشتريات",
      actionHref: "/procurement",
    });
  }

  // 5. Quality NCRs
  const openNcrs = input.ncrs.filter((n) => n.status !== "CLOSED");
  const highNcrs = openNcrs.filter(
    (n) => n.severity === "HIGH" || n.severity === "CRITICAL"
  );
  if (openNcrs.length > 0) {
    insights.push({
      id: "quality-open-ncrs",
      severity: highNcrs.length > 0 ? "CRITICAL" : "WARNING",
      category: "QUALITY",
      title: `${openNcrs.length} تقارير عدم مطابقة (NCR) مفتوحة`,
      description:
        highNcrs.length > 0
          ? `${highNcrs.length} منها عالية الخطورة وتمنع اجتياز بوابات التسليم.`
          : "يوصى بمتابعة إغلاق الملاحظات الميدانية قبل تسليم المراحل.",
      metricLabel: `${openNcrs.length} NCR`,
      actionLabel: "إدارة الجودة الميدانية",
      actionHref: "/field",
    });
  }

  // 6. Overdue RFIs
  const openRfis = input.rfis.filter(
    (r) => r.status === "OPEN" || r.status === "SUBMITTED"
  );
  const overdueRfis = openRfis.filter((r) => {
    const due = typeof r.dueDate === "string" ? new Date(r.dueDate) : r.dueDate;
    return !Number.isNaN(due.getTime()) && due.getTime() < now.getTime();
  });
  if (overdueRfis.length > 0) {
    insights.push({
      id: "quality-overdue-rfis",
      severity: "WARNING",
      category: "QUALITY",
      title: `${overdueRfis.length} استفسارات فنية (RFI) متأخرة عن الموعد`,
      description: "تأخر الرد على الاستفسارات الفنية قد يسبب تعطلاً في الأنشطة الحرجة.",
      metricLabel: `${overdueRfis.length} RFI`,
      actionLabel: "متابعة RFIs",
      actionHref: "/field",
    });
  }

  // 7. Pending Financial Approvals (IPC + VO)
  const pendingApprovalCount = input.pendingIpcs.length + input.pendingVos.length;
  const pendingAmountDec = input.pendingIpcs
    .reduce((s, i) => s.plus(toDecimal(i.netAmount)), new Decimal(0))
    .plus(
      input.pendingVos.reduce((s, v) => s.plus(toDecimal(v.amount)), new Decimal(0))
    );
  const pendingApprovalAmount = roundMoney(pendingAmountDec);

  if (pendingApprovalCount > 0) {
    insights.push({
      id: "approvals-pending",
      severity: "INFO",
      category: "APPROVAL",
      title: `${pendingApprovalCount} اعتمادات مالية معلقة (${input.pendingIpcs.length} مستخلص، ${input.pendingVos.length} أمر تغيير)`,
      description: "إجمالي الالتزامات قيد المراجعة والاعتماد يتطلب قرار مدير المشروع أو المحاسب.",
      metricLabel: `${pendingApprovalAmount.toLocaleString("en-US")} ر.س`,
      actionLabel: "مراجعة واعتماد",
      actionHref: "/subcontracts",
    });
  }

  // Sort insights by severity
  insights.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  // Transparent Portfolio Health Score (0..100)
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const activeProjectsCount = Math.max(
    1,
    input.projects.filter((p) => p.status === "ACTIVE").length
  );

  const scheduleScore = clamp(
    100 -
      scheduleCycleErrors * 40 -
      Math.min(40, leadTimeRiskCount * 6) -
      Math.min(30, (projectsMissingSchedule / activeProjectsCount) * 30)
  );
  const costScore = clamp(
    100 - costOverrunCount * 35 - costWarningCount * 12
  );
  const qualityScore = clamp(
    100 - highNcrs.length * 25 - (openNcrs.length - highNcrs.length) * 8 - overdueRfis.length * 8
  );
  const inventoryScore = clamp(
    input.materials.length === 0
      ? 100
      : 100 - (lowStock.length / input.materials.length) * 70
  );
  const governanceScore = clamp(100 - Math.min(40, pendingApprovalCount * 8));

  const factors: HealthFactor[] = [
    {
      key: "schedule",
      label: "الجدولة والتوريد",
      score: scheduleScore,
      weight: 30,
      detail:
        scheduleCycleErrors > 0
          ? `${scheduleCycleErrors} خطأ CPM`
          : `${leadTimeRiskCount} مخاطر توريد`,
    },
    {
      key: "cost",
      label: "انضباط التكلفة",
      score: costScore,
      weight: 25,
      detail:
        costOverrunCount > 0
          ? `${costOverrunCount} تجاوز ميزانية`
          : `${costWarningCount} تنبيه إنفاق`,
    },
    {
      key: "quality",
      label: "الجودة والسلامة",
      score: qualityScore,
      weight: 20,
      detail: `${openNcrs.length} NCR • ${overdueRfis.length} RFI متأخر`,
    },
    {
      key: "inventory",
      label: "جاهزية المخزون",
      score: inventoryScore,
      weight: 15,
      detail: `${lowStock.length} مواد تحت الحد الأدنى`,
    },
    {
      key: "governance",
      label: "سرعة الاعتمادات",
      score: governanceScore,
      weight: 10,
      detail: `${pendingApprovalCount} معلق`,
    },
  ];

  const healthScore = clamp(
    factors.reduce((sum, f) => sum + (f.score * f.weight) / 100, 0)
  );
  const healthGrade: SmartInsightsResponse["data"]["healthGrade"] =
    healthScore >= 85
      ? "EXCELLENT"
      : healthScore >= 70
        ? "GOOD"
        : healthScore >= 50
          ? "ATTENTION"
          : "CRITICAL";

  return {
    data: {
      generatedAt: now.toISOString(),
      healthScore,
      healthGrade,
      factors,
      summary: {
        totalInsights: insights.length,
        criticalCount: insights.filter((i) => i.severity === "CRITICAL").length,
        warningCount: insights.filter((i) => i.severity === "WARNING").length,
        infoCount: insights.filter((i) => i.severity === "INFO").length,
        leadTimeRiskCount,
        lowStockCount: lowStock.length,
        openNcrCount: openNcrs.length,
        overdueRfiCount: overdueRfis.length,
        pendingApprovalCount,
        pendingApprovalAmount,
        projectsMissingSchedule,
      },
      insights,
    },
  };
}
