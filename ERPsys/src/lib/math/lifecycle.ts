export type LifecycleStageStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";

export interface LifecycleStageDefinition {
  order: number;
  code: string;
  titleAr: string;
  titleEn: string;
  href: string;
  deliverables: string[];
  gateCriteria: string;
}

export const CONSTRUCTION_LIFECYCLE_STAGES: LifecycleStageDefinition[] = [
  {
    order: 1,
    code: "STAGE_01_TENDER_AWARD",
    titleAr: "المناقصة والعطاء والترسية",
    titleEn: "Tendering, Bidding & Contract Award",
    href: "/projects",
    deliverables: ["كراسة الشروط RFP", "خطاب الترسية LOA", "العقد الرئيسي والضمان البنكي"],
    gateCriteria: "توقيع العقد الرئيسي وتسجيل المشروع والعميل في النظام",
  },
  {
    order: 2,
    code: "STAGE_02_MOBILIZATION_WBS",
    titleAr: "التأسيس وهيكل تجزئة العمل (WBS)",
    titleEn: "Project Setup, Mobilization & WBS",
    href: "/projects",
    deliverables: ["شجرة WBS المعتمدة", "مراكز التكلفة CBS", "مخططات التصميم الأولية CDE"],
    gateCriteria: "اكتمال تعريف WBS وربط مراكز التكلفة",
  },
  {
    order: 3,
    code: "STAGE_03_BOQ_RATE_ANALYSIS",
    titleAr: "المقايسة التعاقدية وتحليل الأسعار (BOQ)",
    titleEn: "BOQ Baseline & Rate Analysis",
    href: "/boq",
    deliverables: ["جدول الكميات BOQ المعتمد", "تحليل الأسعار Rate Analysis", "الإصدار المرجعي Rev 1"],
    gateCriteria: "اعتماد إصدار BOQ المرجعي بدون بنود معلقة",
  },
  {
    order: 4,
    code: "STAGE_04_PLANNING_CPM",
    titleAr: "التخطيط والجدولة الزمنية (CPM Baseline)",
    titleEn: "Planning, Scheduling & CPM Baseline",
    href: "/projects",
    deliverables: ["الجدول الزمني CPM", "المسار الحرج والمعالم الصفرية", "منحنى S-Curve المرجعي"],
    gateCriteria: "اعتماد الجدول الزمني الأساسي (Baseline) وخلوه من الدورات",
  },
  {
    order: 5,
    code: "STAGE_05_PROCUREMENT_SUBCONTRACTS",
    titleAr: "المشتريات وعقود الباطن (P2P)",
    titleEn: "Procurement, Suppliers & Subcontracts",
    href: "/procurement",
    deliverables: ["تأهيل الموردين والمقاولين", "أوامر الشراء PO", "سندات الاستلام GRN والمطابقة الثلاثية"],
    gateCriteria: "تغطية بنود التوريد بعقود وأوامر شراء معتمدة",
  },
  {
    order: 6,
    code: "STAGE_06_SITE_QA_HSE",
    titleAr: "التنفيذ الميداني والجودة والسلامة (QA/QC & HSE)",
    titleEn: "Site Execution, QA/QC & HSE",
    href: "/field",
    deliverables: ["التقارير اليومية للموقع", "طلبات الاستفسار RFI", "تقارير NCR وسجلات HSE"],
    gateCriteria: "استمرارية التقارير اليومية ومعالجة حالات عدم المطابقة",
  },
  {
    order: 7,
    code: "STAGE_07_IPC_VO_EVM",
    titleAr: "المستخلصات وأوامر التغيير وضبط التكاليف",
    titleEn: "IPCs, Variation Orders & EVM Control",
    href: "/subcontracts",
    deliverables: ["المستخلصات الدورية IPC", "أوامر التغيير VOs", "فواتير ZATCA وتقارير EVM"],
    gateCriteria: "مطابقة المستخلصات وإصدار فواتير ضريبية متوافقة مع ZATCA",
  },
  {
    order: 8,
    code: "STAGE_08_TOC_CLOSEOUT",
    titleAr: "الاستلام الابتدائي والنهائي والإغلاق المالي",
    titleEn: "TOC, Final Account & Financial Closeout",
    href: "/subcontracts",
    deliverables: ["إغلاق جميع NCRs", "مخططات As-Built", "المستخلص الختامي والإفراج عن الضمان"],
    gateCriteria: "صفر تقارير NCR مفتوحة واعتماد المستخلص الختامي وأرشفة الوثائق",
  },
];

export interface ProjectLifecycleMetrics {
  projectExists: boolean;
  projectStatus: string;
  wbsCount: number;
  boqItemCount: number;
  approvedBoqRevisionCount: number;
  contractCount: number;
  poCount: number;
  dailyReportCount: number;
  openNcrCount: number;
  ipcCount: number;
  documentCount: number;
}

export interface EvaluatedLifecycleStage extends LifecycleStageDefinition {
  status: LifecycleStageStatus;
  blockerReason?: string;
}

export function evaluateProjectLifecycleReadiness(m: ProjectLifecycleMetrics) {
  const stages: EvaluatedLifecycleStage[] = CONSTRUCTION_LIFECYCLE_STAGES.map((stage) => {
    let status: LifecycleStageStatus = "NOT_STARTED";
    let blockerReason: string | undefined;

    switch (stage.order) {
      case 1:
        status = m.projectExists ? "COMPLETED" : "NOT_STARTED";
        break;
      case 2:
        status = m.wbsCount > 0 ? "COMPLETED" : m.projectExists ? "IN_PROGRESS" : "NOT_STARTED";
        break;
      case 3:
        if (m.approvedBoqRevisionCount > 0) status = "COMPLETED";
        else if (m.boqItemCount > 0) status = "IN_PROGRESS";
        break;
      case 4:
        status = m.wbsCount > 0 && m.boqItemCount > 0 ? "IN_PROGRESS" : "NOT_STARTED";
        break;
      case 5:
        if (m.contractCount > 0 && m.poCount > 0) status = "COMPLETED";
        else if (m.contractCount > 0 || m.poCount > 0) status = "IN_PROGRESS";
        break;
      case 6:
        if (m.openNcrCount > 0) {
          status = "BLOCKED";
          blockerReason = `يوجد ${m.openNcrCount} تقرير عدم مطابقة (NCR) مفتوح`;
        } else if (m.dailyReportCount > 0) {
          status = "IN_PROGRESS";
        }
        break;
      case 7:
        if (m.ipcCount > 0) status = "IN_PROGRESS";
        break;
      case 8:
        if (m.projectStatus === "COMPLETED" && m.openNcrCount === 0) {
          status = "COMPLETED";
        } else if (m.openNcrCount > 0 && m.ipcCount > 0) {
          status = "BLOCKED";
          blockerReason = `لا يمكن الإغلاق قبل إغلاق ${m.openNcrCount} تقرير NCR مفتوح`;
        }
        break;
    }

    return { ...stage, status, blockerReason };
  });

  const completedCount = stages.filter((s) => s.status === "COMPLETED").length;
  const inProgressCount = stages.filter((s) => s.status === "IN_PROGRESS").length;
  const overallProgressPct = Math.round(
    ((completedCount + inProgressCount * 0.5) / stages.length) * 100
  );

  const firstIncomplete = stages.find((s) => s.status !== "COMPLETED");
  const currentStageOrder = firstIncomplete ? firstIncomplete.order : stages.length;

  return { overallProgressPct, currentStageOrder, stages };
}
