import ExcelJS from "exceljs";
import { sanitizeExcelCell } from "@/lib/excel/safe-excel";
import {
  calculateCpmSchedule,
  type CpmDependency,
  type DependencyType,
} from "@/lib/math/cpm";

export interface PrimaveraWbsRow {
  code: string;
  name: string;
  level: number;
  parentCode?: string;
}

export interface PrimaveraActivityRow {
  activityCode: string;
  name: string;
  wbsCode?: string;
  durationDays: number;
  plannedCost?: number;
  leadTimeAlertDays?: number;
  progressPct?: number;
  dependencies: Array<{
    predecessorCode: string;
    type: DependencyType;
    lagDays: number;
  }>;
}

export interface PrimaveraProjectPayload {
  projectCode: string;
  projectName: string;
  startDateIso?: string;
  wbsNodes: PrimaveraWbsRow[];
  activities: PrimaveraActivityRow[];
}

export function toP6PredType(t: DependencyType): string {
  switch (t) {
    case "SS":
      return "PR_SS";
    case "FF":
      return "PR_FF";
    case "SF":
      return "PR_SF";
    default:
      return "PR_FS";
  }
}

export function fromP6PredType(raw: unknown): DependencyType {
  const s = String(raw ?? "FS").toUpperCase().replace(/^PR_/, "").trim();
  if (s === "SS" || s === "FF" || s === "SF") return s;
  return "FS";
}

function parseDurationDays(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw >= 24 && raw % 8 === 0
      ? Math.round(raw / 8)
      : Math.max(0, Math.round(raw));
  }
  const s = String(raw ?? "0").trim().toLowerCase();
  if (s.endsWith("d")) {
    const n = Number(s.slice(0, -1).trim());
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  }
  if (s.endsWith("h")) {
    const n = Number(s.slice(0, -1).trim());
    return Number.isFinite(n) && n >= 0 ? Math.round(n / 8) : 0;
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n >= 24 && n % 8 === 0 ? Math.round(n / 8) : Math.round(n);
}

function cleanXerField(val: string): string {
  return val.replace(/[\t\r\n]+/g, " ").trim();
}

export function buildPrimaveraXer(payload: PrimaveraProjectPayload): string {
  const startStr = payload.startDateIso
    ? `${payload.startDateIso.slice(0, 10)} 08:00`
    : "2026-01-01 08:00";
  const todayStr = new Date().toISOString().slice(0, 10);

  const lines: string[] = [];
  lines.push(`ERMHDR\t20.12\t${todayStr}\tProject\tadmin\tERPsys\tERPsys\tSAR`);
  lines.push("%T\tPROJECT");
  lines.push("%F\tproj_id\tproj_short_name\tplan_start_date");
  lines.push(`%R\t1000\t${cleanXerField(payload.projectCode)}\t${startStr}`);

  lines.push("%T\tPROJWBS");
  lines.push("%F\twbs_id\tproj_id\twbs_short_name\twbs_name\tparent_wbs_id");
  const wbsIdMap = new Map<string, number>();
  payload.wbsNodes.forEach((w, idx) => wbsIdMap.set(w.code, 2000 + idx));
  payload.wbsNodes.forEach((w, idx) => {
    const wid = 2000 + idx;
    const pwid = w.parentCode ? (wbsIdMap.get(w.parentCode) ?? "") : "";
    lines.push(
      `%R\t${wid}\t1000\t${cleanXerField(w.code)}\t${cleanXerField(w.name)}\t${pwid}`
    );
  });

  lines.push("%T\tTASK");
  lines.push(
    "%F\ttask_id\tproj_id\twbs_id\ttask_code\ttask_name\ttarget_drtn_hr_cnt\tphys_complete_pct\ttask_type\tremain_drtn_hr_cnt"
  );
  const taskIdMap = new Map<string, number>();
  payload.activities.forEach((a, idx) => taskIdMap.set(a.activityCode, 3000 + idx));
  payload.activities.forEach((a, idx) => {
    const tid = 3000 + idx;
    const wid = a.wbsCode ? (wbsIdMap.get(a.wbsCode) ?? "") : "";
    const taskType = a.durationDays === 0 ? "TT_Mile" : "TT_Task";
    const totalHrs = a.durationDays * 8;
    const pct = Math.min(100, Math.max(0, a.progressPct ?? 0));
    const remainHrs = Math.round(totalHrs * (1 - pct / 100));
    lines.push(
      `%R\t${tid}\t1000\t${wid}\t${cleanXerField(a.activityCode)}\t${cleanXerField(a.name)}\t${totalHrs}\t${pct}\t${taskType}\t${remainHrs}`
    );
  });

  lines.push("%T\tTASKPRED");
  lines.push(
    "%F\ttask_pred_id\ttask_id\tpred_task_id\tproj_id\tpred_proj_id\tpred_type\tlag_hr_cnt"
  );
  let predRowId = 4000;
  for (const a of payload.activities) {
    const tid = taskIdMap.get(a.activityCode);
    if (!tid) continue;
    for (const dep of a.dependencies) {
      const ptid = taskIdMap.get(dep.predecessorCode);
      if (!ptid || ptid === tid) continue;
      lines.push(
        `%R\t${predRowId++}\t${tid}\t${ptid}\t1000\t1000\t${toP6PredType(dep.type)}\t${(dep.lagDays ?? 0) * 8}`
      );
    }
  }
  lines.push("%E");
  return "\uFEFF" + lines.join("\r\n");
}

export function parsePrimaveraXer(text: string): {
  wbsNodes: PrimaveraWbsRow[];
  activities: PrimaveraActivityRow[];
} {
  const cleaned = text.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/);
  let currentTable = "";
  let fields: string[] = [];
  const wbsById = new Map<string, { code: string; name: string; parentId: string }>();
  const taskById = new Map<string, PrimaveraActivityRow>();
  const depsByTaskId = new Map<
    string,
    Array<{ predId: string; type: DependencyType; lagDays: number }>
  >();

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const parts = rawLine.split("\t");
    const tag = parts[0];
    if (tag === "%T") {
      currentTable = parts[1]?.trim() ?? "";
      fields = [];
    } else if (tag === "%F") {
      fields = parts.slice(1).map((f) => f.trim());
    } else if (tag === "%R") {
      const row: Record<string, string> = {};
      fields.forEach((f, idx) => {
        row[f] = (parts[idx + 1] ?? "").trim();
      });
      if (currentTable === "PROJWBS" && row.wbs_short_name) {
        wbsById.set(row.wbs_id, {
          code: row.wbs_short_name,
          name: row.wbs_name || row.wbs_short_name,
          parentId: row.parent_wbs_id || "",
        });
      } else if (currentTable === "TASK" && row.task_code) {
        const wbsInfo = wbsById.get(row.wbs_id);
        const hrs = Number(row.target_drtn_hr_cnt ?? 0);
        taskById.set(row.task_id, {
          activityCode: row.task_code,
          name: row.task_name || row.task_code,
          wbsCode: wbsInfo?.code,
          durationDays: Number.isFinite(hrs) && hrs > 0 ? Math.round(hrs / 8) : 0,
          progressPct: Math.min(
            100,
            Math.max(0, Math.round(Number(row.phys_complete_pct ?? 0)))
          ),
          plannedCost: 0,
          leadTimeAlertDays: 0,
          dependencies: [],
        });
      } else if (currentTable === "TASKPRED" && row.task_id && row.pred_task_id) {
        const list = depsByTaskId.get(row.task_id) ?? [];
        const lagHrs = Number(row.lag_hr_cnt ?? 0);
        list.push({
          predId: row.pred_task_id,
          type: fromP6PredType(row.pred_type),
          lagDays: Number.isFinite(lagHrs) ? Math.round(lagHrs / 8) : 0,
        });
        depsByTaskId.set(row.task_id, list);
      }
    }
  }

  const wbsNodes: PrimaveraWbsRow[] = Array.from(wbsById.values()).map((w) => ({
    code: w.code,
    name: w.name,
    level: w.parentId ? 2 : 1,
    parentCode: w.parentId ? wbsById.get(w.parentId)?.code : undefined,
  }));

  const activities: PrimaveraActivityRow[] = [];
  for (const [tid, act] of taskById.entries()) {
    const deps = depsByTaskId.get(tid) ?? [];
    act.dependencies = deps
      .map((d) => {
        const pred = taskById.get(d.predId);
        return pred
          ? { predecessorCode: pred.activityCode, type: d.type, lagDays: d.lagDays }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    activities.push(act);
  }

  return { wbsNodes, activities };
}

export async function buildPrimaveraExcelBuffer(
  payload: PrimaveraProjectPayload
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ERPsys Construction ERP";

  const cpm = calculateCpmSchedule(
    payload.activities.map((a) => ({
      id: a.activityCode,
      name: a.name,
      durationDays: a.durationDays,
      dependencies: a.dependencies.map(
        (d): CpmDependency => ({
          predecessorId: d.predecessorCode,
          type: d.type,
          lagDays: d.lagDays,
        })
      ),
    }))
  );
  const cpmMap = new Map(cpm.activities.map((c) => [c.id, c]));

  // Sheet 1: WBS
  const wbsSheet = wb.addWorksheet("WBS", { views: [{ rightToLeft: true }] });
  wbsSheet.addRow(["wbs_short_name", "wbs_name", "parent_wbs_short_name", "level"]);
  wbsSheet.getRow(1).font = { bold: true };
  for (const w of payload.wbsNodes) {
    wbsSheet.addRow([
      sanitizeExcelCell(w.code),
      sanitizeExcelCell(w.name),
      sanitizeExcelCell(w.parentCode ?? ""),
      w.level,
    ]);
  }
  wbsSheet.columns = [{ width: 18 }, { width: 42 }, { width: 22 }, { width: 10 }];

  // Sheet 2: Activities
  const actSheet = wb.addWorksheet("Activities", { views: [{ rightToLeft: true }] });
  actSheet.addRow([
    "task_code",
    "task_name",
    "target_drtn_hr_cnt",
    "wbs_id",
    "complete_pct",
    "planned_cost",
    "lead_time_days",
  ]);
  actSheet.getRow(1).font = { bold: true };
  for (const a of payload.activities) {
    actSheet.addRow([
      sanitizeExcelCell(a.activityCode),
      sanitizeExcelCell(a.name),
      a.durationDays * 8,
      sanitizeExcelCell(a.wbsCode ?? ""),
      a.progressPct ?? 0,
      Number(a.plannedCost ?? 0),
      a.leadTimeAlertDays ?? 0,
    ]);
  }
  actSheet.columns = [
    { width: 16 },
    { width: 44 },
    { width: 18 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
  ];

  // Sheet 3: Activity Relationships
  const relSheet = wb.addWorksheet("Activity Relationships", {
    views: [{ rightToLeft: true }],
  });
  relSheet.addRow(["task_id", "pred_task_id", "pred_type", "lag_hr_cnt"]);
  relSheet.getRow(1).font = { bold: true };
  for (const a of payload.activities) {
    for (const d of a.dependencies) {
      relSheet.addRow([
        sanitizeExcelCell(a.activityCode),
        sanitizeExcelCell(d.predecessorCode),
        toP6PredType(d.type),
        (d.lagDays ?? 0) * 8,
      ]);
    }
  }
  relSheet.columns = [{ width: 16 }, { width: 16 }, { width: 12 }, { width: 14 }];

  // Sheet 4: CPM Analysis
  const cpmSheet = wb.addWorksheet("CPM Analysis", { views: [{ rightToLeft: true }] });
  cpmSheet.addRow([
    "Activity ID",
    "Activity Name",
    "WBS",
    "Duration (d)",
    "ES",
    "EF",
    "LS",
    "LF",
    "Total Float",
    "Free Float",
    "Critical",
  ]);
  cpmSheet.getRow(1).font = { bold: true };
  for (const a of payload.activities) {
    const c = cpmMap.get(a.activityCode);
    cpmSheet.addRow([
      sanitizeExcelCell(a.activityCode),
      sanitizeExcelCell(a.name),
      sanitizeExcelCell(a.wbsCode ?? ""),
      a.durationDays,
      c?.es ?? 0,
      c?.ef ?? a.durationDays,
      c?.ls ?? 0,
      c?.lf ?? a.durationDays,
      c?.totalFloat ?? 0,
      c?.freeFloat ?? 0,
      c?.isCritical ? "YES" : "NO",
    ]);
  }
  cpmSheet.columns = [
    { width: 14 },
    { width: 42 },
    { width: 12 },
    { width: 12 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 8 },
    { width: 12 },
    { width: 12 },
    { width: 10 },
  ];

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

function worksheetToObjects(ws: ExcelJS.Worksheet): Array<Record<string, unknown>> {
  const headers: string[] = [];
  const rows: Array<Record<string, unknown>> = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        headers[colNumber] = String(cell.value ?? "").trim();
      });
      return;
    }
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const h = headers[colNumber];
      if (!h) return;
      const val = cell.value;
      if (val !== null && val !== undefined && String(val).trim() !== "") {
        hasValue = true;
      }
      obj[h] =
        typeof val === "object" && val !== null && "result" in val
          ? (val as { result: unknown }).result
          : val;
    });
    if (hasValue) rows.push(obj);
  });
  return rows;
}

export async function parsePrimaveraExcelBuffer(
  buffer: Buffer | Uint8Array
): Promise<{
  wbsNodes: PrimaveraWbsRow[];
  activities: PrimaveraActivityRow[];
}> {
  const wb = new ExcelJS.Workbook();
  const nodeBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  await wb.xlsx.load(nodeBuf as unknown as Parameters<typeof wb.xlsx.load>[0]);

  const wbsNodes: PrimaveraWbsRow[] = [];
  const wbsSheet = wb.getWorksheet("WBS") || wb.getWorksheet("هيكل WBS");
  if (wbsSheet) {
    for (const r of worksheetToObjects(wbsSheet)) {
      const code = String(r.wbs_short_name ?? r["WBS Code"] ?? "").trim();
      const name = String(r.wbs_name ?? r["حزمة العمل"] ?? code).trim();
      if (!code) continue;
      const parentCode =
        String(r.parent_wbs_short_name ?? r["Parent WBS"] ?? "").trim() || undefined;
      const level = Number(r.level ?? r["المستوى"] ?? (parentCode ? 2 : 1));
      wbsNodes.push({
        code,
        name,
        level: Number.isFinite(level) ? level : 1,
        parentCode,
      });
    }
  }

  const actSheet =
    wb.getWorksheet("Activities") || wb.getWorksheet("WBS Master") || wb.worksheets[0];
  if (!actSheet) {
    throw new Error("لم يتم العثور على ورقة Activities أو WBS Master في ملف Excel");
  }

  const relMap = new Map<
    string,
    Array<{ predecessorCode: string; type: DependencyType; lagDays: number }>
  >();
  const relSheet = wb.getWorksheet("Activity Relationships");
  if (relSheet) {
    for (const r of worksheetToObjects(relSheet)) {
      const succ = String(r.task_id ?? r["Successor"] ?? "").trim();
      const pred = String(r.pred_task_id ?? r["Predecessor"] ?? "").trim();
      if (!succ || !pred || succ === "Successor") continue;
      const list = relMap.get(succ) ?? [];
      const lagDays =
        r.lag_hr_cnt !== undefined && r.lag_hr_cnt !== null && String(r.lag_hr_cnt).trim() !== ""
          ? Number.isFinite(Number(r.lag_hr_cnt))
            ? Math.round(Number(r.lag_hr_cnt) / 8)
            : 0
          : Number.isFinite(Number(r["Lag"] ?? 0))
            ? Math.round(Number(r["Lag"] ?? 0))
            : 0;
      list.push({
        predecessorCode: pred,
        type: fromP6PredType(r.pred_type ?? r["Relationship Type"]),
        lagDays,
      });
      relMap.set(succ, list);
    }
  }

  const activities: PrimaveraActivityRow[] = [];
  for (const r of worksheetToObjects(actSheet)) {
    const code = String(r.task_code ?? r["Activity ID"] ?? "").trim();
    const name = String(
      r.task_name ?? r["Activity Name"] ?? r["اسم النشاط"] ?? ""
    ).trim();
    if (!code || !name || code === "Activity ID") continue;
    const wbsCode = String(r.wbs_id ?? r["WBS Code"] ?? "").trim() || undefined;
    const hasHrCol =
      r.target_drtn_hr_cnt !== undefined &&
      r.target_drtn_hr_cnt !== null &&
      String(r.target_drtn_hr_cnt).trim() !== "";
    const durationDays = hasHrCol
      ? Number.isFinite(Number(r.target_drtn_hr_cnt)) && Number(r.target_drtn_hr_cnt) > 0
        ? Math.round(Number(r.target_drtn_hr_cnt) / 8)
        : 0
      : parseDurationDays(r["Original Duration"] ?? r["المدة (أيام عمل)"] ?? 1);
    activities.push({
      activityCode: code,
      name,
      wbsCode,
      durationDays,
      plannedCost: Number(r.planned_cost ?? 0) || 0,
      leadTimeAlertDays: Number(r.lead_time_days ?? 0) || 0,
      progressPct: Math.min(
        100,
        Math.max(0, Math.round(Number(r.complete_pct ?? 0) || 0))
      ),
      dependencies: relMap.get(code) ?? [],
    });
  }

  return { wbsNodes, activities };
}
