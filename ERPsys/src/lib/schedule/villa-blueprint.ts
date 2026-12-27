import {
  analyzeScheduleIntegrity,
  calculateCpmSchedule,
  type CpmScheduleResult,
  type DependencyType,
  type ScheduleIntegrityReport,
} from "@/lib/math/cpm";

export type FloorScope =
  | "SITE"
  | "FOUNDATION"
  | "BASEMENT"
  | "GROUND"
  | "REPEATED"
  | "ROOF"
  | "ANNEX"
  | "ALL"
  | "GENERAL";

export interface BlueprintWbsPackage {
  code: string;
  name: string;
  discipline: string;
  baseWeightPct: number;
  floorScope: FloorScope;
  complexityFactor: number;
}

export interface BlueprintDependencySpec {
  predecessorCode: string;
  type: DependencyType;
  lagDays: number;
}

export interface BlueprintActivityTemplate {
  code: string;
  wbsCode: string;
  name: string;
  discipline: string;
  floorScope: FloorScope;
  durationDays: number;
  leadTimeAlertDays?: number;
  isInspection?: boolean;
  isMilestone?: boolean;
  chainMode?: "STRUCTURAL" | "PARALLEL_FLOOR";
  areaDriver?: "FLOOR" | "WALL" | "CEILING" | "OPENINGS" | "WET_AREA";
  dependencies: BlueprintDependencySpec[];
}

export interface SpaceScheduleItem {
  id: string;
  floorLabel: string;
  spaceType: string;
  spaceName: string;
  identicalCount: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  doorCount: number;
  doorWidthM: number;
  doorHeightM: number;
  windowCount: number;
  windowWidthM: number;
  windowHeightM: number;
}

export interface SpaceMetricsSummary {
  totalSpacesCount: number;
  totalFloorAreaM2: number;
  totalCeilingAreaM2: number;
  totalGrossWallAreaM2: number;
  totalOpeningAreaM2: number;
  totalNetWallAreaM2: number;
  totalDoorsCount: number;
  totalWindowsCount: number;
  wetAreaM2: number;
  byFloor: Array<{
    floorLabel: string;
    spacesCount: number;
    floorAreaM2: number;
    netWallAreaM2: number;
    openingAreaM2: number;
  }>;
  hasGeometryConflict: boolean;
  warnings: string[];
}

export interface ScheduleGeneratorOptions {
  startWbsCode: string;
  endWbsCode: string;
  startActivityCode?: string;
  endActivityCode?: string;
  floors: {
    basement: boolean;
    ground: boolean;
    repeatedCount: number; // 0..20
    roof: boolean;
    annex?: boolean;
  };
  disciplines: string[];
  selectedTemplateCodes?: string[];
  totalBudget: number;
  spaceMetrics?: SpaceMetricsSummary | null;
}

export interface GeneratedActivity {
  activityCode: string;
  templateCode: string;
  wbsCode: string;
  wbsName: string;
  name: string;
  discipline: string;
  floorLabel: string;
  durationDays: number;
  leadTimeAlertDays: number;
  isInspection: boolean;
  isMilestone: boolean;
  weightPct: number;
  plannedCost: number;
  dependencies: BlueprintDependencySpec[];
}

export interface WbsPackageSummary {
  code: string;
  name: string;
  discipline: string;
  activityCount: number;
  inspectionCount: number;
  weightPct: number;
  plannedCost: number;
  es: number;
  ef: number;
}

export const SPACE_TYPE_OPTIONS = [
  { value: "ROOM", label: "غرفة", isWet: false },
  { value: "BEDROOM", label: "غرفة نوم", isWet: false },
  { value: "HALL", label: "صالة / معيشة", isWet: false },
  { value: "MAJLIS", label: "مجلس", isWet: false },
  { value: "BATHROOM", label: "حمام", isWet: true },
  { value: "KITCHEN", label: "مطبخ", isWet: true },
  { value: "LAUNDRY", label: "غرفة غسيل", isWet: true },
  { value: "CORRIDOR", label: "ممر / فراغ حركة", isWet: false },
  { value: "VOID", label: "فراغ / دبل هايت", isWet: false },
  { value: "STORAGE", label: "مخزن", isWet: false },
  { value: "STAIRCASE", label: "بيت درج", isWet: false },
  { value: "BALCONY", label: "بلكونة / تراس", isWet: false },
  { value: "ANNEX", label: "ملحق", isWet: false },
  { value: "OFFICE", label: "مكتب", isWet: false },
] as const;

export const FLOOR_LABEL_OPTIONS = [
  "البدروم",
  "الدور الأرضي",
  "الدور المتكرر",
  "الدور الأول",
  "الدور الثاني",
  "الرووف",
  "الملحق",
] as const;

export const ALL_DISCIPLINES = [
  "مشترك",
  "مدني",
  "معماري",
  "كهرباء",
  "سباكة",
  "تكييف",
  "تيار خفيف",
  "خارجي",
  "كهروميكانيك",
] as const;

export function calculateSpaceMetricsSummary(
  items: SpaceScheduleItem[]
): SpaceMetricsSummary {
  let totalSpacesCount = 0;
  let totalFloorAreaM2 = 0;
  let totalCeilingAreaM2 = 0;
  let totalGrossWallAreaM2 = 0;
  let totalOpeningAreaM2 = 0;
  let totalNetWallAreaM2 = 0;
  let totalDoorsCount = 0;
  let totalWindowsCount = 0;
  let wetAreaM2 = 0;
  const warnings: string[] = [];
  const floorMap = new Map<
    string,
    { spacesCount: number; floorAreaM2: number; netWallAreaM2: number; openingAreaM2: number }
  >();

  const wetTypes = new Set<string>(
    SPACE_TYPE_OPTIONS.filter((s) => s.isWet).map((s) => s.value)
  );

  for (const item of items) {
    const cnt = Math.max(0, Math.floor(Number(item.identicalCount) || 0));
    if (cnt === 0) continue;
    const L = Math.max(0, Number(item.lengthM) || 0);
    const W = Math.max(0, Number(item.widthM) || 0);
    const H = Math.max(0, Number(item.heightM) || 0);
    const floorArea = L * W;
    const grossWall = 2 * (L + W) * H;
    const dCnt = Math.max(0, Math.floor(Number(item.doorCount) || 0));
    const wCnt = Math.max(0, Math.floor(Number(item.windowCount) || 0));
    const dArea = dCnt * Math.max(0, Number(item.doorWidthM) || 0) * Math.max(0, Number(item.doorHeightM) || 0);
    const wArea = wCnt * Math.max(0, Number(item.windowWidthM) || 0) * Math.max(0, Number(item.windowHeightM) || 0);
    const openArea = dArea + wArea;
    const netWall = grossWall - openArea;

    if (netWall < 0) {
      warnings.push(
        `تعارض أبعاد في "${item.spaceName}": مساحة الفتحات (${openArea.toFixed(2)} م²) أكبر من مساحة الجدران (${grossWall.toFixed(2)} م²)`
      );
    }

    totalSpacesCount += cnt;
    totalFloorAreaM2 += floorArea * cnt;
    totalCeilingAreaM2 += floorArea * cnt;
    totalGrossWallAreaM2 += grossWall * cnt;
    totalOpeningAreaM2 += openArea * cnt;
    totalNetWallAreaM2 += Math.max(0, netWall) * cnt;
    totalDoorsCount += dCnt * cnt;
    totalWindowsCount += wCnt * cnt;
    if (wetTypes.has(item.spaceType)) {
      wetAreaM2 += floorArea * cnt;
    }

    const fKey = item.floorLabel || "غير محدد";
    const cur = floorMap.get(fKey) ?? {
      spacesCount: 0,
      floorAreaM2: 0,
      netWallAreaM2: 0,
      openingAreaM2: 0,
    };
    cur.spacesCount += cnt;
    cur.floorAreaM2 += floorArea * cnt;
    cur.netWallAreaM2 += Math.max(0, netWall) * cnt;
    cur.openingAreaM2 += openArea * cnt;
    floorMap.set(fKey, cur);
  }

  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    totalSpacesCount,
    totalFloorAreaM2: r2(totalFloorAreaM2),
    totalCeilingAreaM2: r2(totalCeilingAreaM2),
    totalGrossWallAreaM2: r2(totalGrossWallAreaM2),
    totalOpeningAreaM2: r2(totalOpeningAreaM2),
    totalNetWallAreaM2: r2(totalNetWallAreaM2),
    totalDoorsCount,
    totalWindowsCount,
    wetAreaM2: r2(wetAreaM2),
    byFloor: Array.from(floorMap.entries()).map(([floorLabel, v]) => ({
      floorLabel,
      spacesCount: v.spacesCount,
      floorAreaM2: r2(v.floorAreaM2),
      netWallAreaM2: r2(v.netWallAreaM2),
      openingAreaM2: r2(v.openingAreaM2),
    })),
    hasGeometryConflict: warnings.length > 0,
    warnings,
  };
}

export const VILLA_WBS_PACKAGES: BlueprintWbsPackage[] = [
  { code: "VIL.01", name: "الأعمال التحضيرية", discipline: "مشترك", baseWeightPct: 2, floorScope: "SITE", complexityFactor: 1.0 },
  { code: "VIL.02", name: "الحفر والإحلال", discipline: "مدني", baseWeightPct: 3, floorScope: "FOUNDATION", complexityFactor: 1.2 },
  { code: "VIL.03", name: "الأساسات والبدروم", discipline: "مدني", baseWeightPct: 8, floorScope: "FOUNDATION", complexityFactor: 1.5 },
  { code: "VIL.04", name: "الهيكل الخرساني للبدروم", discipline: "مدني", baseWeightPct: 5, floorScope: "BASEMENT", complexityFactor: 1.4 },
  { code: "VIL.05", name: "الهيكل الخرساني للدور الأرضي", discipline: "مدني", baseWeightPct: 6, floorScope: "GROUND", complexityFactor: 1.4 },
  { code: "VIL.06", name: "الهيكل الخرساني للدور المتكرر/الأول", discipline: "مدني", baseWeightPct: 6, floorScope: "REPEATED", complexityFactor: 1.4 },
  { code: "VIL.07", name: "الهيكل الخرساني للروف والملحق", discipline: "مدني", baseWeightPct: 4, floorScope: "ROOF", complexityFactor: 1.3 },
  { code: "VIL.08", name: "أعمال المباني", discipline: "معماري", baseWeightPct: 6, floorScope: "ALL", complexityFactor: 1.1 },
  { code: "VIL.09", name: "الأعمال الكهربائية الأولية", discipline: "كهرباء", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.1 },
  { code: "VIL.10", name: "أعمال السباكة الأولية", discipline: "سباكة", baseWeightPct: 5, floorScope: "ALL", complexityFactor: 1.2 },
  { code: "VIL.11", name: "التكييف وأنظمة التيار الخفيف", discipline: "تكييف", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.2 },
  { code: "VIL.12", name: "المحارة الداخلية والخارجية", discipline: "معماري", baseWeightPct: 6, floorScope: "ALL", complexityFactor: 1.1 },
  { code: "VIL.13", name: "العزل الحراري والمائي", discipline: "معماري", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.2 },
  { code: "VIL.14", name: "الأرضيات والكسوات", discipline: "معماري", baseWeightPct: 6, floorScope: "ALL", complexityFactor: 1.3 },
  { code: "VIL.15", name: "الأسقف الجبسية", discipline: "معماري", baseWeightPct: 3, floorScope: "ALL", complexityFactor: 1.0 },
  { code: "VIL.16", name: "الدهانات والتشطيبات النهائية", discipline: "معماري", baseWeightPct: 5, floorScope: "ALL", complexityFactor: 1.1 },
  { code: "VIL.17", name: "الأعمال الصحية النهائية", discipline: "سباكة", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.2 },
  { code: "VIL.18", name: "الأعمال الكهربائية النهائية", discipline: "كهرباء", baseWeightPct: 3, floorScope: "ALL", complexityFactor: 1.2 },
  { code: "VIL.19", name: "الأبواب والشبابيك", discipline: "معماري", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.3 },
  { code: "VIL.20", name: "الواجهات", discipline: "معماري", baseWeightPct: 4, floorScope: "ALL", complexityFactor: 1.3 },
  { code: "VIL.21", name: "اللاندسكيب والخدمات الخارجية", discipline: "خارجي", baseWeightPct: 4, floorScope: "SITE", complexityFactor: 1.1 },
  { code: "VIL.22", name: "الاختبارات والتشغيل", discipline: "كهروميكانيك", baseWeightPct: 2, floorScope: "GENERAL", complexityFactor: 1.2 },
  { code: "VIL.23", name: "التسليم النهائي", discipline: "مشترك", baseWeightPct: 2, floorScope: "GENERAL", complexityFactor: 1.0 },
];

export const VILLA_ACTIVITY_TEMPLATES: BlueprintActivityTemplate[] = [
  // VIL.01: الأعمال التحضيرية
  { code: "P01-000", wbsCode: "VIL.01", name: "معلم: انطلاق المشروع واستلام الموقع", discipline: "مشترك", floorScope: "SITE", durationDays: 0, isMilestone: true, dependencies: [] },
  { code: "P01-001", wbsCode: "VIL.01", name: "استلام الموقع ومحضر الحالة القائمة", discipline: "مشترك", floorScope: "SITE", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P01-000", type: "FS", lagDays: 0 }] },
  { code: "P01-002", wbsCode: "VIL.01", name: "تسوير الموقع وتجهيز المكاتب والخدمات المؤقتة", discipline: "مشترك", floorScope: "SITE", durationDays: 4, dependencies: [{ predecessorCode: "P01-001", type: "FS", lagDays: 0 }] },
  { code: "P01-007", wbsCode: "VIL.01", name: "اعتماد البرنامج التنفيذي وخطة الجودة والسلامة", discipline: "مشترك", floorScope: "GENERAL", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P01-001", type: "SS", lagDays: 1 }] },
  { code: "P01-009", wbsCode: "VIL.01", name: "اعتماد العينات والمواد طويلة التوريد", discipline: "مشترك", floorScope: "GENERAL", durationDays: 3, leadTimeAlertDays: 14, isInspection: true, dependencies: [{ predecessorCode: "P01-007", type: "FS", lagDays: 0 }] },

  // VIL.02: الحفر والإحلال (FOUNDATION -> يشمل جميع المشاريع حتى بدون بدروم)
  { code: "P02-001", wbsCode: "VIL.02", name: "مراجعة تقرير التربة وتحديد المحاور وحدود الحفر", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 2, dependencies: [{ predecessorCode: "P01-002", type: "FS", lagDays: 0 }] },
  { code: "P02-004", wbsCode: "VIL.02", name: "تنفيذ الحفر العام وتدعيم الجوانب وترحيل الناتج", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 6, dependencies: [{ predecessorCode: "P02-001", type: "FS", lagDays: 0 }] },
  { code: "P02-007", wbsCode: "VIL.02", name: "استلام منسوب قاع الحفر", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P02-004", type: "FS", lagDays: 0 }] },
  { code: "P02-009", wbsCode: "VIL.02", name: "فرش طبقة الإحلال والدمك على طبقات", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 3, dependencies: [{ predecessorCode: "P02-007", type: "FS", lagDays: 0 }] },
  { code: "P02-010", wbsCode: "VIL.02", name: "فحص الكثافة واستلام طبقة الإحلال", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P02-009", type: "FS", lagDays: 0 }] },

  // VIL.03: الأساسات والبدروم
  { code: "P03-002", wbsCode: "VIL.03", name: "توقيع المحاور وصب خرسانة النظافة والعزل", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 3, dependencies: [{ predecessorCode: "P02-010", type: "FS", lagDays: 0 }] },
  { code: "P03-004", wbsCode: "VIL.03", name: "نجارة وحدادة القواعد المنفصلة والمشتركة", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 5, leadTimeAlertDays: 7, dependencies: [{ predecessorCode: "P03-002", type: "FS", lagDays: 0 }] },
  { code: "P03-005", wbsCode: "VIL.03", name: "استلام حديد القواعد وأشاير الأعمدة", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P03-004", type: "FS", lagDays: 0 }] },
  { code: "P03-007", wbsCode: "VIL.03", name: "صب القواعد والمعالجة وفك الشدات", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 3, dependencies: [{ predecessorCode: "P03-005", type: "FS", lagDays: 0 }] },
  { code: "P03-011", wbsCode: "VIL.03", name: "تنفيذ الرقاب والميدات والجسور الأرضية", discipline: "مدني", floorScope: "FOUNDATION", durationDays: 5, dependencies: [{ predecessorCode: "P03-007", type: "FS", lagDays: 0 }] },
  { code: "P03-012", wbsCode: "VIL.03", name: "تمديدات الصرف المدفونة أسفل البلاطة", discipline: "سباكة", floorScope: "BASEMENT", durationDays: 2, dependencies: [{ predecessorCode: "P03-011", type: "SS", lagDays: 2 }] },
  { code: "P03-013", wbsCode: "VIL.03", name: "صب أرضية البدروم الخرسانية", discipline: "مدني", floorScope: "BASEMENT", durationDays: 2, dependencies: [{ predecessorCode: "P03-011", type: "FS", lagDays: 0 }, { predecessorCode: "P03-012", type: "FS", lagDays: 0 }] },
  { code: "P03-014", wbsCode: "VIL.03", name: "عزل الجدران الخارجية للبدروم واختباره وحمايته", discipline: "معماري", floorScope: "BASEMENT", durationDays: 4, isInspection: true, dependencies: [{ predecessorCode: "P03-013", type: "FS", lagDays: 1 }] },
  { code: "P03-018", wbsCode: "VIL.03", name: "ردم جوانب البدروم وفحص الدمك", discipline: "مدني", floorScope: "BASEMENT", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P03-014", type: "FS", lagDays: 0 }] },

  // VIL.04: الهيكل الخرساني للبدروم
  { code: "P04-002", wbsCode: "VIL.04", name: "حدادة وشدات أعمدة وجدران البدروم", discipline: "مدني", floorScope: "BASEMENT", durationDays: 5, dependencies: [{ predecessorCode: "P03-013", type: "FS", lagDays: 1 }] },
  { code: "P04-004", wbsCode: "VIL.04", name: "استلام وصب أعمدة وجدران البدروم", discipline: "مدني", floorScope: "BASEMENT", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P04-002", type: "FS", lagDays: 0 }] },
  { code: "P04-007", wbsCode: "VIL.04", name: "شدات وتسليح سقف وكمرات البدروم", discipline: "مدني", floorScope: "BASEMENT", durationDays: 6, dependencies: [{ predecessorCode: "P04-004", type: "FS", lagDays: 1 }] },
  { code: "P04-009", wbsCode: "VIL.04", name: "استلام وصب سقف البدروم ومعالجته", discipline: "مدني", floorScope: "BASEMENT", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P04-007", type: "FS", lagDays: 0 }] },

  // VIL.05: الهيكل الخرساني للدور الأرضي
  { code: "P05-002", wbsCode: "VIL.05", name: "حدادة وشدات أعمدة الدور الأرضي", discipline: "مدني", floorScope: "GROUND", durationDays: 5, dependencies: [{ predecessorCode: "P04-009", type: "FS", lagDays: 0 }] },
  { code: "P05-004", wbsCode: "VIL.05", name: "استلام وصب أعمدة الدور الأرضي", discipline: "مدني", floorScope: "GROUND", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P05-002", type: "FS", lagDays: 0 }] },
  { code: "P05-007", wbsCode: "VIL.05", name: "شدات وتسليح سقف وكمرات الدور الأرضي", discipline: "مدني", floorScope: "GROUND", durationDays: 6, dependencies: [{ predecessorCode: "P05-004", type: "FS", lagDays: 1 }] },
  { code: "P05-010", wbsCode: "VIL.05", name: "استلام وصب سقف الدور الأرضي ومعالجته", discipline: "مدني", floorScope: "GROUND", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P05-007", type: "FS", lagDays: 0 }] },

  // VIL.06: الهيكل الخرساني للدور المتكرر (يُستنسخ بتتابع إنشائي: أعمدة الدور f تنتظر سقف الدور f-1)
  { code: "P06-002", wbsCode: "VIL.06", name: "حدادة وشدات أعمدة الدور", discipline: "مدني", floorScope: "REPEATED", chainMode: "STRUCTURAL", durationDays: 5, dependencies: [{ predecessorCode: "P05-010", type: "FS", lagDays: 0 }] },
  { code: "P06-004", wbsCode: "VIL.06", name: "استلام وصب أعمدة الدور", discipline: "مدني", floorScope: "REPEATED", chainMode: "STRUCTURAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P06-002", type: "FS", lagDays: 0 }] },
  { code: "P06-007", wbsCode: "VIL.06", name: "شدات وتسليح سقف وكمرات الدور", discipline: "مدني", floorScope: "REPEATED", chainMode: "STRUCTURAL", durationDays: 6, dependencies: [{ predecessorCode: "P06-004", type: "FS", lagDays: 1 }] },
  { code: "P06-010", wbsCode: "VIL.06", name: "استلام وصب سقف الدور ومعالجته", discipline: "مدني", floorScope: "REPEATED", chainMode: "STRUCTURAL", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P06-007", type: "FS", lagDays: 0 }] },

  // VIL.07: الهيكل الخرساني للروف والملحق
  { code: "P07-002", wbsCode: "VIL.07", name: "حدادة وشدات أعمدة الروف وبيت الدرج", discipline: "مدني", floorScope: "ROOF", durationDays: 4, dependencies: [{ predecessorCode: "P06-010", type: "FS", lagDays: 0 }] },
  { code: "P07-005", wbsCode: "VIL.07", name: "الهيكل الخرساني للملحق العلوي", discipline: "مدني", floorScope: "ANNEX", durationDays: 5, dependencies: [{ predecessorCode: "P07-002", type: "FS", lagDays: 0 }] },
  { code: "P07-007", wbsCode: "VIL.07", name: "شدات وتسليح سقف الروف وبيت الدرج", discipline: "مدني", floorScope: "ROOF", durationDays: 5, dependencies: [{ predecessorCode: "P07-002", type: "FS", lagDays: 1 }, { predecessorCode: "P07-005", type: "SS", lagDays: 2 }] },
  { code: "P07-009", wbsCode: "VIL.07", name: "استلام وصب سقف الروف ومعالجته", discipline: "مدني", floorScope: "ROOF", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P07-007", type: "FS", lagDays: 0 }] },
  { code: "P07-END", wbsCode: "VIL.07", name: "معلم: انتهاء الهيكل الخرساني", discipline: "مدني", floorScope: "GENERAL", durationDays: 0, isMilestone: true, dependencies: [{ predecessorCode: "P07-009", type: "FS", lagDays: 0 }] },

  // VIL.08: أعمال المباني
  { code: "P08-003", wbsCode: "VIL.08", name: "مباني البدروم (داخلية وخارجية)", discipline: "معماري", floorScope: "BASEMENT", areaDriver: "WALL", durationDays: 5, dependencies: [{ predecessorCode: "P05-010", type: "FS", lagDays: 3 }] },
  { code: "P08-005", wbsCode: "VIL.08", name: "مباني الدور الأرضي والعتب", discipline: "معماري", floorScope: "GROUND", areaDriver: "WALL", durationDays: 6, dependencies: [{ predecessorCode: "P05-010", type: "FS", lagDays: 4 }, { predecessorCode: "P08-003", type: "SS", lagDays: 2 }] },
  { code: "P08-007", wbsCode: "VIL.08", name: "مباني الدور المتكرر والعتب", discipline: "معماري", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", areaDriver: "WALL", durationDays: 6, dependencies: [{ predecessorCode: "P06-010", type: "FS", lagDays: 4 }, { predecessorCode: "P08-005", type: "SS", lagDays: 2 }] },
  { code: "P08-008", wbsCode: "VIL.08", name: "مباني الملحق العلوي والتقسيمات", discipline: "معماري", floorScope: "ANNEX", areaDriver: "WALL", durationDays: 4, dependencies: [{ predecessorCode: "P07-005", type: "FS", lagDays: 3 }, { predecessorCode: "P08-007", type: "SS", lagDays: 2 }] },
  { code: "P08-009", wbsCode: "VIL.08", name: "مباني الروف والدروة واستلام المباني", discipline: "معماري", floorScope: "ROOF", areaDriver: "WALL", durationDays: 4, isInspection: true, dependencies: [{ predecessorCode: "P07-009", type: "FS", lagDays: 3 }, { predecessorCode: "P08-007", type: "FS", lagDays: 0 }, { predecessorCode: "P08-008", type: "FS", lagDays: 0 }] },

  // VIL.09: الأعمال الكهربائية الأولية (تداخل SS + FF)
  { code: "P09-002", wbsCode: "VIL.09", name: "مواسير وعلب الكهرباء - البدروم", discipline: "كهرباء", floorScope: "BASEMENT", durationDays: 3, dependencies: [{ predecessorCode: "P08-003", type: "SS", lagDays: 2 }] },
  { code: "P09-003", wbsCode: "VIL.09", name: "مواسير وعلب الكهرباء - الدور الأرضي", discipline: "كهرباء", floorScope: "GROUND", durationDays: 3, dependencies: [{ predecessorCode: "P08-005", type: "SS", lagDays: 2 }, { predecessorCode: "P09-002", type: "FS", lagDays: 0 }] },
  { code: "P09-004", wbsCode: "VIL.09", name: "مواسير وعلب الكهرباء - الدور المتكرر", discipline: "كهرباء", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", durationDays: 3, dependencies: [{ predecessorCode: "P08-007", type: "SS", lagDays: 2 }, { predecessorCode: "P09-003", type: "FS", lagDays: 0 }] },
  { code: "P09-010", wbsCode: "VIL.09", name: "فحص الاستمرارية واعتماد الكهرباء الأولية", discipline: "كهرباء", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P09-004", type: "FS", lagDays: 0 }, { predecessorCode: "P08-009", type: "FF", lagDays: 1 }] },

  // VIL.10: أعمال السباكة الأولية
  { code: "P10-002", wbsCode: "VIL.10", name: "تمديدات الصرف والتغذية - البدروم", discipline: "سباكة", floorScope: "BASEMENT", areaDriver: "WET_AREA", durationDays: 3, dependencies: [{ predecessorCode: "P08-003", type: "SS", lagDays: 2 }] },
  { code: "P10-003", wbsCode: "VIL.10", name: "تمديدات الصرف والتغذية - الدور الأرضي", discipline: "سباكة", floorScope: "GROUND", areaDriver: "WET_AREA", durationDays: 3, dependencies: [{ predecessorCode: "P08-005", type: "SS", lagDays: 2 }, { predecessorCode: "P10-002", type: "FS", lagDays: 0 }] },
  { code: "P10-004", wbsCode: "VIL.10", name: "تمديدات الصرف والتغذية - الدور المتكرر", discipline: "سباكة", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", areaDriver: "WET_AREA", durationDays: 3, dependencies: [{ predecessorCode: "P08-007", type: "SS", lagDays: 2 }, { predecessorCode: "P10-003", type: "FS", lagDays: 0 }] },
  { code: "P10-010", wbsCode: "VIL.10", name: "اختبار ضغط التغذية والصرف واعتماد السباكة", discipline: "سباكة", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P10-004", type: "FS", lagDays: 0 }] },

  // VIL.11: التكييف والتيار الخفيف (يشمل FF)
  { code: "P11-002", wbsCode: "VIL.11", name: "تأسيس مجاري التكييف والنحاس - البدروم والأرضي", discipline: "تكييف", floorScope: "GROUND", durationDays: 5, leadTimeAlertDays: 14, dependencies: [{ predecessorCode: "P08-005", type: "FS", lagDays: 0 }, { predecessorCode: "P01-009", type: "FS", lagDays: 0 }] },
  { code: "P11-004", wbsCode: "VIL.11", name: "تأسيس مجاري التكييف والنحاس - المتكرر والروف", discipline: "تكييف", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", durationDays: 5, dependencies: [{ predecessorCode: "P08-007", type: "FS", lagDays: 0 }, { predecessorCode: "P11-002", type: "SS", lagDays: 2 }] },
  { code: "P11-008", wbsCode: "VIL.11", name: "تمديد مواسير البيانات والكاميرات والاتصال الداخلي", discipline: "تيار خفيف", floorScope: "GENERAL", durationDays: 4, dependencies: [{ predecessorCode: "P09-010", type: "SS", lagDays: 0 }, { predecessorCode: "P09-010", type: "FF", lagDays: 2 }] },
  { code: "P11-012", wbsCode: "VIL.11", name: "اختبار واعتماد التكييف والتيار الخفيف الأولي", discipline: "تكييف", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P11-004", type: "FS", lagDays: 0 }, { predecessorCode: "P11-008", type: "FS", lagDays: 0 }] },

  // VIL.12: المحارة
  { code: "P12-001", wbsCode: "VIL.12", name: "طرطشة وبؤج وأوتار ومحارة البدروم والأرضي", discipline: "معماري", floorScope: "GROUND", areaDriver: "WALL", durationDays: 7, dependencies: [{ predecessorCode: "P08-005", type: "FS", lagDays: 0 }, { predecessorCode: "P09-010", type: "FS", lagDays: 0 }, { predecessorCode: "P10-010", type: "FS", lagDays: 0 }] },
  { code: "P12-005", wbsCode: "VIL.12", name: "محارة الدور المتكرر وبيت الدرج", discipline: "معماري", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", areaDriver: "WALL", durationDays: 6, dependencies: [{ predecessorCode: "P12-001", type: "SS", lagDays: 3 }, { predecessorCode: "P11-012", type: "FS", lagDays: 0 }] },
  { code: "P12-010", wbsCode: "VIL.12", name: "محارة الواجهات الخارجية واستلام المحارة", discipline: "معماري", floorScope: "GENERAL", areaDriver: "WALL", durationDays: 5, isInspection: true, dependencies: [{ predecessorCode: "P12-005", type: "FS", lagDays: 0 }, { predecessorCode: "P08-009", type: "FS", lagDays: 0 }] },

  // VIL.13: العزل الحراري والمائي
  { code: "P13-001", wbsCode: "VIL.13", name: "ميول وعزل مائي وحراري للروف واختبار الغمر", discipline: "معماري", floorScope: "ROOF", areaDriver: "FLOOR", durationDays: 6, isInspection: true, dependencies: [{ predecessorCode: "P07-009", type: "FS", lagDays: 0 }, { predecessorCode: "P08-009", type: "FS", lagDays: 0 }, { predecessorCode: "P12-005", type: "FS", lagDays: 0 }] },
  { code: "P13-006", wbsCode: "VIL.13", name: "عزل أرضيات الحمامات والمطابخ واختبار الغمر", discipline: "معماري", floorScope: "GENERAL", areaDriver: "WET_AREA", durationDays: 4, isInspection: true, dependencies: [{ predecessorCode: "P12-001", type: "FS", lagDays: 0 }, { predecessorCode: "P10-010", type: "FS", lagDays: 0 }] },

  // VIL.14: الأرضيات والكسوات
  { code: "P14-002", wbsCode: "VIL.14", name: "تركيب أرضيات وحوائط البدروم والأرضي", discipline: "معماري", floorScope: "GROUND", areaDriver: "FLOOR", durationDays: 7, dependencies: [{ predecessorCode: "P13-006", type: "FS", lagDays: 0 }, { predecessorCode: "P12-010", type: "SS", lagDays: 2 }] },
  { code: "P14-005", wbsCode: "VIL.14", name: "تركيب أرضيات وحوائط الدور المتكرر والروف", discipline: "معماري", floorScope: "REPEATED", chainMode: "PARALLEL_FLOOR", areaDriver: "FLOOR", durationDays: 7, dependencies: [{ predecessorCode: "P14-002", type: "SS", lagDays: 3 }, { predecessorCode: "P13-001", type: "FS", lagDays: 0 }] },
  { code: "P14-012", wbsCode: "VIL.14", name: "الوزرات والعتبات وفواصل التمدد واستلام البلاط", discipline: "معماري", floorScope: "GENERAL", areaDriver: "FLOOR", durationDays: 3, isInspection: true, dependencies: [{ predecessorCode: "P14-005", type: "FS", lagDays: 0 }] },

  // VIL.15: الأسقف الجبسية
  { code: "P15-002", wbsCode: "VIL.15", name: "تركيب الهيكل المعدني وألواح الجبس وفتحات MEP", discipline: "معماري", floorScope: "GENERAL", areaDriver: "CEILING", durationDays: 7, dependencies: [{ predecessorCode: "P11-012", type: "FS", lagDays: 0 }, { predecessorCode: "P12-005", type: "FS", lagDays: 0 }] },
  { code: "P15-008", wbsCode: "VIL.15", name: "استلام الأسقف الجبسية قبل الدهان", discipline: "معماري", floorScope: "GENERAL", areaDriver: "CEILING", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P15-002", type: "FS", lagDays: 0 }] },

  // VIL.16: الدهانات والتشطيبات النهائية
  { code: "P16-002", wbsCode: "VIL.16", name: "معجون وصنفرة وأساس ووجه أول دهانات", discipline: "معماري", floorScope: "GENERAL", areaDriver: "WALL", durationDays: 7, dependencies: [{ predecessorCode: "P15-008", type: "FS", lagDays: 0 }, { predecessorCode: "P14-012", type: "SS", lagDays: 0 }] },
  { code: "P16-010", wbsCode: "VIL.16", name: "الوجه النهائي والرتوش واستلام الدهانات", discipline: "معماري", floorScope: "GENERAL", areaDriver: "WALL", durationDays: 4, isInspection: true, dependencies: [{ predecessorCode: "P16-002", type: "FS", lagDays: 0 }, { predecessorCode: "P14-012", type: "FS", lagDays: 0 }] },

  // VIL.17: الأعمال الصحية النهائية
  { code: "P17-001", wbsCode: "VIL.17", name: "تركيب الأدوات الصحية والخلاطات والسخانات والمضخات", discipline: "سباكة", floorScope: "GENERAL", areaDriver: "WET_AREA", durationDays: 6, dependencies: [{ predecessorCode: "P14-012", type: "FS", lagDays: 0 }, { predecessorCode: "P16-002", type: "FS", lagDays: 0 }] },
  { code: "P17-009", wbsCode: "VIL.17", name: "اختبار التسرب وموازنة الشبكة واستلام الصحي", discipline: "سباكة", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P17-001", type: "FS", lagDays: 0 }] },

  // VIL.18: الأعمال الكهربائية النهائية
  { code: "P18-001", wbsCode: "VIL.18", name: "تركيب اللوحات وسحب الأسلاك والمفاتيح والإنارة", discipline: "كهرباء", floorScope: "GENERAL", durationDays: 7, dependencies: [{ predecessorCode: "P15-008", type: "FS", lagDays: 0 }, { predecessorCode: "P16-002", type: "FS", lagDays: 0 }] },
  { code: "P18-009", wbsCode: "VIL.18", name: "اختبار العزل والتأريض وترقيم الدوائر", discipline: "كهرباء", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P18-001", type: "FS", lagDays: 0 }] },

  // VIL.19: الأبواب والشبابيك (بند طويل التوريد + FF)
  { code: "P19-001", wbsCode: "VIL.19", name: "رفع المقاسات وتصنيع الأبواب والشبابيك", discipline: "معماري", floorScope: "GENERAL", areaDriver: "OPENINGS", durationDays: 10, leadTimeAlertDays: 21, dependencies: [{ predecessorCode: "P12-010", type: "SS", lagDays: 2 }, { predecessorCode: "P01-009", type: "FS", lagDays: 0 }] },
  { code: "P19-005", wbsCode: "VIL.19", name: "تركيب الشبابيك والزجاج والأبواب والإكسسوارات", discipline: "معماري", floorScope: "GENERAL", areaDriver: "OPENINGS", durationDays: 7, dependencies: [{ predecessorCode: "P19-001", type: "FS", lagDays: 0 }, { predecessorCode: "P16-002", type: "SS", lagDays: 3 }, { predecessorCode: "P16-002", type: "FF", lagDays: 2 }] },
  { code: "P19-010", wbsCode: "VIL.19", name: "ضبط الفتح والإغلاق واستلام الأبواب والشبابيك", discipline: "معماري", floorScope: "GENERAL", areaDriver: "OPENINGS", durationDays: 1, isInspection: true, dependencies: [{ predecessorCode: "P19-005", type: "FS", lagDays: 0 }, { predecessorCode: "P16-010", type: "FS", lagDays: 0 }] },

  // VIL.20: الواجهات (بها علاقة FF مع تركيب النوافذ)
  { code: "P20-001", wbsCode: "VIL.20", name: "سقالات وكسوة وحجر ودهانات الواجهات الخارجية", discipline: "معماري", floorScope: "GENERAL", areaDriver: "WALL", durationDays: 10, dependencies: [{ predecessorCode: "P12-010", type: "FS", lagDays: 0 }] },
  { code: "P20-010", wbsCode: "VIL.20", name: "عزل الفواصل وتنظيف واستلام الواجهة", discipline: "معماري", floorScope: "GENERAL", durationDays: 2, isInspection: true, dependencies: [{ predecessorCode: "P20-001", type: "FS", lagDays: 0 }, { predecessorCode: "P19-005", type: "FF", lagDays: 1 }] },

  // VIL.21: اللاندسكيب والخدمات الخارجية + فك الخدمات المؤقتة (علاقة SF)
  { code: "P21-001", wbsCode: "VIL.21", name: "مناسيب الموقع وتمديدات الصرف والمياه والكهرباء الخارجية", discipline: "خارجي", floorScope: "SITE", durationDays: 6, dependencies: [{ predecessorCode: "P07-END", type: "FS", lagDays: 0 }, { predecessorCode: "P03-018", type: "FS", lagDays: 0 }] },
  { code: "P21-007", wbsCode: "VIL.21", name: "السور والبوابات والممرات والزراعة وإنارة الحديقة", discipline: "خارجي", floorScope: "SITE", durationDays: 8, dependencies: [{ predecessorCode: "P21-001", type: "FS", lagDays: 0 }, { predecessorCode: "P20-001", type: "SS", lagDays: 4 }] },

  // VIL.22: الاختبارات والتشغيل
  { code: "P22-001", wbsCode: "VIL.22", name: "اختبار اللوحات والتأريض وشبكات المياه والصرف", discipline: "كهروميكانيك", floorScope: "GENERAL", durationDays: 4, isInspection: true, dependencies: [{ predecessorCode: "P17-009", type: "FS", lagDays: 0 }, { predecessorCode: "P18-009", type: "FS", lagDays: 0 }, { predecessorCode: "P19-010", type: "FS", lagDays: 0 }, { predecessorCode: "P20-010", type: "FS", lagDays: 0 }, { predecessorCode: "P21-007", type: "FS", lagDays: 0 }] },
  { code: "P22-005", wbsCode: "VIL.22", name: "تشغيل التكييف والتيار الخفيف ومعالجة الملاحظات", discipline: "كهروميكانيك", floorScope: "GENERAL", durationDays: 5, isInspection: true, dependencies: [{ predecessorCode: "P22-001", type: "FS", lagDays: 0 }] },

  // VIL.21/23: فك الخدمات المؤقتة مرتبط بـ SF بالتشغيل التجريبي (لا تُفك قبل بدء التشغيل)
  { code: "P21-008", wbsCode: "VIL.21", name: "فك السور والخدمات المؤقتة وتحويل التغذية الدائمة", discipline: "خارجي", floorScope: "SITE", durationDays: 2, dependencies: [{ predecessorCode: "P22-005", type: "SF", lagDays: 2 }] },

  // VIL.23: التسليم النهائي (بها SS + FF + FS)
  { code: "P23-001", wbsCode: "VIL.23", name: "التنظيف الشامل وإغلاق ملاحظات الاستشاري والمالك", discipline: "مشترك", floorScope: "GENERAL", durationDays: 6, dependencies: [{ predecessorCode: "P22-005", type: "FS", lagDays: 0 }] },
  { code: "P23-004", wbsCode: "VIL.23", name: "تسليم مخططات As-Built وكتيبات التشغيل والضمانات", discipline: "مشترك", floorScope: "GENERAL", durationDays: 3, dependencies: [{ predecessorCode: "P23-001", type: "SS", lagDays: 2 }, { predecessorCode: "P23-001", type: "FF", lagDays: 0 }] },
  { code: "P23-007", wbsCode: "VIL.23", name: "معلم: إصدار محضر الاستلام النهائي", discipline: "مشترك", floorScope: "GENERAL", durationDays: 0, isMilestone: true, isInspection: true, dependencies: [{ predecessorCode: "P23-001", type: "FS", lagDays: 0 }, { predecessorCode: "P23-004", type: "FS", lagDays: 0 }, { predecessorCode: "P21-008", type: "FS", lagDays: 0 }] },
];

export interface GeneratedSchedulePlan {
  rootWbs: { code: string; name: string; level: number };
  wbsNodes: Array<{ code: string; name: string; level: number; parentCode: string }>;
  packageSummaries: WbsPackageSummary[];
  activities: GeneratedActivity[];
  cpm: CpmScheduleResult;
  integrity: ScheduleIntegrityReport;
  totalWeightPct: number;
  totalPlannedCost: number;
}

/**
 * Generates a logically consistent WBS + Schedule + CPM + EVM weight plan
 * with transitive gap closing when nodes/floors/disciplines are filtered out.
 */
export function generateCustomSchedulePlan(
  options: ScheduleGeneratorOptions
): GeneratedSchedulePlan {
  const pkgIndexMap = new Map(VILLA_WBS_PACKAGES.map((p, idx) => [p.code, idx]));
  const startPkgIdx = pkgIndexMap.get(options.startWbsCode) ?? 0;
  const endPkgIdx = pkgIndexMap.get(options.endWbsCode) ?? VILLA_WBS_PACKAGES.length - 1;
  const loPkg = Math.min(startPkgIdx, endPkgIdx);
  const hiPkg = Math.max(startPkgIdx, endPkgIdx);

  const inRangePackages = VILLA_WBS_PACKAGES.slice(loPkg, hiPkg + 1);
  const inRangePkgCodes = new Set(inRangePackages.map((p) => p.code));
  const pkgByCode = new Map(VILLA_WBS_PACKAGES.map((p) => [p.code, p]));
  const tplByCode = new Map(VILLA_ACTIVITY_TEMPLATES.map((t) => [t.code, t]));

  // Optional start/end activity range slice
  let activityRangeCodes: Set<string> | null = null;
  if (options.startActivityCode || options.endActivityCode) {
    const actIdxMap = new Map(VILLA_ACTIVITY_TEMPLATES.map((t, i) => [t.code, i]));
    const sIdx = options.startActivityCode ? (actIdxMap.get(options.startActivityCode) ?? 0) : 0;
    const eIdx = options.endActivityCode
      ? (actIdxMap.get(options.endActivityCode) ?? VILLA_ACTIVITY_TEMPLATES.length - 1)
      : VILLA_ACTIVITY_TEMPLATES.length - 1;
    const loAct = Math.min(sIdx, eIdx);
    const hiAct = Math.max(sIdx, eIdx);
    activityRangeCodes = new Set(
      VILLA_ACTIVITY_TEMPLATES.slice(loAct, hiAct + 1).map((t) => t.code)
    );
  }

  const disciplineSet = new Set(options.disciplines);
  const selectedCodeSet =
    options.selectedTemplateCodes && options.selectedTemplateCodes.length > 0
      ? new Set(options.selectedTemplateCodes)
      : null;

  const repeatedCount = Math.max(0, Math.min(20, Math.floor(options.floors.repeatedCount || 0)));
  const hasAnyBuildingFloor =
    options.floors.basement ||
    options.floors.ground ||
    repeatedCount > 0 ||
    options.floors.roof ||
    Boolean(options.floors.annex);

  function floorMatches(scope: FloorScope): boolean {
    if (scope === "BASEMENT") return options.floors.basement;
    if (scope === "GROUND") return options.floors.ground;
    if (scope === "REPEATED") return repeatedCount > 0;
    if (scope === "ROOF") return options.floors.roof;
    if (scope === "ANNEX") return Boolean(options.floors.annex);
    if (scope === "FOUNDATION") return hasAnyBuildingFloor;
    return true;
  }

  // Determine which base templates are INCLUDED
  const includedTplCodes = new Set<string>();
  for (const tpl of VILLA_ACTIVITY_TEMPLATES) {
    if (activityRangeCodes) {
      if (!activityRangeCodes.has(tpl.code)) continue;
    } else if (!inRangePkgCodes.has(tpl.wbsCode)) {
      continue;
    }
    if (disciplineSet.size > 0 && !disciplineSet.has(tpl.discipline)) continue;
    if (selectedCodeSet && !selectedCodeSet.has(tpl.code)) continue;
    if (!floorMatches(tpl.floorScope)) continue;
    includedTplCodes.add(tpl.code);
  }

  // Transitive gap-closing resolver on the template DAG
  // Preserves direct edge (type + lag) if predecessor is included; otherwise bridges via FS+0
  const bridgeCache = new Map<string, BlueprintDependencySpec[]>();
  function resolveTemplateDeps(tplCode: string, visiting = new Set<string>()): BlueprintDependencySpec[] {
    if (bridgeCache.has(tplCode)) return bridgeCache.get(tplCode)!;
    if (visiting.has(tplCode)) return [];
    const tpl = tplByCode.get(tplCode);
    if (!tpl) return [];
    visiting.add(tplCode);

    const out: BlueprintDependencySpec[] = [];
    for (const d of tpl.dependencies) {
      if (includedTplCodes.has(d.predecessorCode)) {
        out.push({ ...d });
      } else {
        // Walk backwards across skipped node
        const bridged = resolveTemplateDeps(d.predecessorCode, new Set(visiting));
        for (const b of bridged) {
          out.push({
            predecessorCode: b.predecessorCode,
            type: "FS",
            lagDays: 0,
          });
        }
      }
    }

    // Deduplicate (keep exact direct edge with same predecessorId + type + max lag)
    const dedup = new Map<string, BlueprintDependencySpec>();
    for (const dep of out) {
      if (dep.predecessorCode === tplCode) continue;
      const key = `${dep.predecessorCode}|${dep.type}`;
      const existing = dedup.get(key);
      if (!existing || dep.lagDays > existing.lagDays) {
        dedup.set(key, dep);
      }
    }
    // If a direct non-FS or FS edge exists to the same predecessor from direct deps, prefer direct edge over bridged FS+0
    const hasDirectPred = new Map<string, boolean>();
    for (const d of tpl.dependencies) {
      if (includedTplCodes.has(d.predecessorCode)) hasDirectPred.set(d.predecessorCode, true);
    }
    const finalList = Array.from(dedup.values()).filter((dep) => {
      if (dep.type === "FS" && dep.lagDays === 0 && hasDirectPred.get(dep.predecessorCode)) {
        return tpl.dependencies.some(
          (orig) =>
            orig.predecessorCode === dep.predecessorCode && orig.type === "FS" && orig.lagDays === 0
        );
      }
      return true;
    });

    bridgeCache.set(tplCode, finalList);
    return finalList;
  }

  // Space area multiplier helper (gentle, realistic scaling clamped 0.6..2.5)
  const sm = options.spaceMetrics && options.spaceMetrics.totalSpacesCount > 0 ? options.spaceMetrics : null;
  function getAreaScale(driver?: BlueprintActivityTemplate["areaDriver"]): number {
    if (!sm || !driver) return 1.0;
    const clamp = (v: number) => Math.max(0.6, Math.min(2.5, v));
    if (driver === "FLOOR" || driver === "CEILING") return clamp(sm.totalFloorAreaM2 / 180);
    if (driver === "WALL") return clamp(sm.totalNetWallAreaM2 / 420);
    if (driver === "OPENINGS") {
      const openingsFactor = sm.totalOpeningAreaM2 / 35 + (sm.totalDoorsCount + sm.totalWindowsCount) / 20;
      return clamp(openingsFactor / 2);
    }
    if (driver === "WET_AREA") return clamp(Math.max(12, sm.wetAreaM2) / 28);
    return 1.0;
  }

  // Expand included templates (with proper REPEATED floor structural vs parallel chaining)
  const rawActivities: Array<
    Omit<GeneratedActivity, "weightPct" | "plannedCost"> & {
      rawScore: number;
      pkgBaseWeight: number;
    }
  > = [];

  const templateToGeneratedCodes = new Map<string, string[]>();

  for (const tpl of VILLA_ACTIVITY_TEMPLATES) {
    if (!includedTplCodes.has(tpl.code)) continue;
    const pkg = pkgByCode.get(tpl.wbsCode)!;
    const bridgedDeps = resolveTemplateDeps(tpl.code);
    const areaScale = getAreaScale(tpl.areaDriver);

    if (tpl.floorScope === "REPEATED") {
      const generatedCodes: string[] = [];
      for (let f = 1; f <= repeatedCount; f++) {
        const suffix = repeatedCount > 1 ? `-R${f}` : "";
        const floorLabel = repeatedCount > 1 ? `الدور المتكرر ${f}` : "الدور المتكرر";
        const code = `${tpl.code}${suffix}`;
        generatedCodes.push(code);

        const deps: BlueprintDependencySpec[] = [];
        for (const d of bridgedDeps) {
          const prevTpl = tplByCode.get(d.predecessorCode);
          if (prevTpl?.floorScope === "REPEATED") {
            deps.push({ ...d, predecessorCode: `${d.predecessorCode}${suffix}` });
          } else if (f === 1) {
            deps.push({ ...d });
          } else if (tpl.chainMode !== "STRUCTURAL") {
            // Parallel finishing floors still wait for previous floor's same task (SS+2)
            deps.push({ ...d });
          }
        }

        if (f > 1) {
          if (tpl.chainMode === "STRUCTURAL") {
            // Structural columns/first task of floor f MUST wait for previous floor's slab pour (P06-010)
            if (tpl.code === "P06-002") {
              if (includedTplCodes.has("P06-010")) {
                deps.push({
                  predecessorCode: `P06-010-R${f - 1}`,
                  type: "FS",
                  lagDays: 0,
                });
              } else {
                deps.push({
                  predecessorCode: `${tpl.code}-R${f - 1}`,
                  type: "FS",
                  lagDays: 0,
                });
              }
            }
          } else {
            // Non-structural repeated floor trades overlap logically (SS + 2)
            deps.push({
              predecessorCode: `${tpl.code}-R${f - 1}`,
              type: "SS",
              lagDays: 2,
            });
          }
        }

        // Deduplicate per activity
        const seen = new Set<string>();
        const uniqueDeps = deps.filter((d) => {
          const k = `${d.predecessorCode}|${d.type}`;
          if (d.predecessorCode === code || seen.has(k)) return false;
          seen.add(k);
          return true;
        });

        rawActivities.push({
          activityCode: code,
          templateCode: tpl.code,
          wbsCode: tpl.wbsCode,
          wbsName: pkg.name,
          name: repeatedCount > 1 ? `${tpl.name} (${floorLabel})` : tpl.name,
          discipline: tpl.discipline,
          floorLabel,
          durationDays: tpl.durationDays,
          leadTimeAlertDays: tpl.leadTimeAlertDays ?? 0,
          isInspection: Boolean(tpl.isInspection),
          isMilestone: Boolean(tpl.isMilestone),
          dependencies: uniqueDeps,
          rawScore: Math.max(0, tpl.durationDays) * pkg.complexityFactor * areaScale,
          pkgBaseWeight: pkg.baseWeightPct,
        });
      }
      templateToGeneratedCodes.set(tpl.code, generatedCodes);
    } else {
      const floorLabel =
        tpl.floorScope === "BASEMENT"
          ? "البدروم"
          : tpl.floorScope === "GROUND"
            ? "الأرضي"
            : tpl.floorScope === "ROOF"
              ? "الرووف"
              : tpl.floorScope === "ANNEX"
                ? "الملحق"
                : tpl.floorScope === "FOUNDATION"
                  ? "الأساسات"
                  : tpl.floorScope === "SITE"
                    ? "الموقع"
                    : "عام";

      rawActivities.push({
        activityCode: tpl.code,
        templateCode: tpl.code,
        wbsCode: tpl.wbsCode,
        wbsName: pkg.name,
        name: tpl.name,
        discipline: tpl.discipline,
        floorLabel,
        durationDays: tpl.durationDays,
        leadTimeAlertDays: tpl.leadTimeAlertDays ?? 0,
        isInspection: Boolean(tpl.isInspection),
        isMilestone: Boolean(tpl.isMilestone),
        dependencies: bridgedDeps,
        rawScore: Math.max(0, tpl.durationDays) * pkg.complexityFactor * areaScale,
        pkgBaseWeight: pkg.baseWeightPct,
      });
      templateToGeneratedCodes.set(tpl.code, [tpl.code]);
    }
  }

  // Final pass: map template-level REPEATED predecessors to the LAST generated repeated floor
  const validCodeSet = new Set(rawActivities.map((a) => a.activityCode));
  const cleanedActivities = rawActivities.map((act) => {
    const resolved: BlueprintDependencySpec[] = [];
    for (const d of act.dependencies) {
      if (validCodeSet.has(d.predecessorCode)) {
        resolved.push(d);
      } else {
        const mapped = templateToGeneratedCodes.get(d.predecessorCode);
        if (mapped && mapped.length > 0) {
          resolved.push({ ...d, predecessorCode: mapped[mapped.length - 1] });
        }
      }
    }
    const seen = new Set<string>();
    const uniqueDeps = resolved.filter((d) => {
      const k = `${d.predecessorCode}|${d.type}`;
      if (d.predecessorCode === act.activityCode || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { ...act, dependencies: uniqueDeps };
  });

  // Weight & Cost Distribution (combining base package weight + duration + complexity + space area factor)
  // Guarantees sum(weightPct) === 100.00 and sum(plannedCost) === totalBudget exactly.
  const pkgRawSum = new Map<string, number>();
  for (const a of cleanedActivities) {
    pkgRawSum.set(a.wbsCode, (pkgRawSum.get(a.wbsCode) ?? 0) + a.rawScore);
  }
  const activePkgWeights = new Map<string, number>();
  for (const a of cleanedActivities) {
    if (!activePkgWeights.has(a.wbsCode) && (pkgRawSum.get(a.wbsCode) ?? 0) > 0) {
      const pkgRepeats = cleanedActivities.filter(
        (x) => x.wbsCode === a.wbsCode && x.floorLabel.startsWith("الدور المتكرر")
      ).length;
      const repeatBoost =
        pkgRepeats > 0 && repeatedCount > 1 ? 1 + (repeatedCount - 1) * 0.35 : 1;
      activePkgWeights.set(a.wbsCode, a.pkgBaseWeight * repeatBoost);
    }
  }
  const totalActivePkgWeight = Array.from(activePkgWeights.values()).reduce((s, v) => s + v, 0);

  const budget = Math.max(0, Number(options.totalBudget) || 0);
  const rawWeights = cleanedActivities.map((a) => {
    if (a.rawScore <= 0 || totalActivePkgWeight <= 0) return 0;
    const pSum = pkgRawSum.get(a.wbsCode) ?? 0;
    const pShare = (activePkgWeights.get(a.wbsCode) ?? 0) / totalActivePkgWeight;
    return pSum > 0 ? pShare * (a.rawScore / pSum) : 0;
  });

  const roundedWeights = rawWeights.map((w) => Math.round(w * 10000) / 100);
  const roundedCosts = rawWeights.map((w) => Math.round(w * budget * 100) / 100);

  // Absorb rounding residual into the largest non-milestone activity
  let maxIdx = -1;
  let maxScore = -1;
  cleanedActivities.forEach((a, i) => {
    if (a.rawScore > maxScore) {
      maxScore = a.rawScore;
      maxIdx = i;
    }
  });
  if (maxIdx >= 0) {
    const wSum = roundedWeights.reduce((s, v) => s + v, 0);
    roundedWeights[maxIdx] = Math.round((roundedWeights[maxIdx] + (100 - wSum)) * 100) / 100;
    if (budget > 0) {
      const cSum = roundedCosts.reduce((s, v) => s + v, 0);
      roundedCosts[maxIdx] = Math.round((roundedCosts[maxIdx] + (budget - cSum)) * 100) / 100;
    }
  }

  const activities: GeneratedActivity[] = cleanedActivities.map((a, idx) => ({
    activityCode: a.activityCode,
    templateCode: a.templateCode,
    wbsCode: a.wbsCode,
    wbsName: a.wbsName,
    name: a.name,
    discipline: a.discipline,
    floorLabel: a.floorLabel,
    durationDays: a.durationDays,
    leadTimeAlertDays: a.leadTimeAlertDays,
    isInspection: a.isInspection,
    isMilestone: a.isMilestone,
    weightPct: roundedWeights[idx],
    plannedCost: roundedCosts[idx],
    dependencies: a.dependencies,
  }));

  // Compute live CPM preview
  const cpmInputs = activities.map((a) => ({
    id: a.activityCode,
    name: a.name,
    durationDays: a.durationDays,
    dependencies: a.dependencies.map((d) => ({
      predecessorId: d.predecessorCode,
      type: d.type,
      lagDays: d.lagDays,
    })),
  }));
  const cpm = calculateCpmSchedule(cpmInputs);
  const integrity = analyzeScheduleIntegrity(cpmInputs, cpm);
  const cpmMap = new Map(cpm.activities.map((c) => [c.id, c]));

  // Active WBS nodes + package summaries
  const usedWbsCodes = new Set(activities.map((a) => a.wbsCode));
  const wbsNodes = VILLA_WBS_PACKAGES.filter((p) => usedWbsCodes.has(p.code)).map((p) => ({
    code: p.code,
    name: p.name,
    level: 2,
    parentCode: "VIL",
  }));

  const packageSummaries: WbsPackageSummary[] = VILLA_WBS_PACKAGES.filter((p) =>
    usedWbsCodes.has(p.code)
  ).map((p) => {
    const pkgActs = activities.filter((a) => a.wbsCode === p.code);
    const es = Math.min(...pkgActs.map((a) => cpmMap.get(a.activityCode)?.es ?? 0));
    const ef = Math.max(...pkgActs.map((a) => cpmMap.get(a.activityCode)?.ef ?? 0));
    return {
      code: p.code,
      name: p.name,
      discipline: p.discipline,
      activityCount: pkgActs.length,
      inspectionCount: pkgActs.filter((a) => a.isInspection).length,
      weightPct: Math.round(pkgActs.reduce((s, a) => s + a.weightPct, 0) * 100) / 100,
      plannedCost: Math.round(pkgActs.reduce((s, a) => s + a.plannedCost, 0) * 100) / 100,
      es,
      ef,
    };
  });

  const totalWeightPct = Math.round(activities.reduce((s, a) => s + a.weightPct, 0) * 100) / 100;
  const totalPlannedCost = Math.round(activities.reduce((s, a) => s + a.plannedCost, 0) * 100) / 100;

  return {
    rootWbs: { code: "VIL", name: "هيكل المشروع القياسي (23 حزمة)", level: 1 },
    wbsNodes,
    packageSummaries,
    activities,
    cpm,
    integrity,
    totalWeightPct,
    totalPlannedCost,
  };
}
