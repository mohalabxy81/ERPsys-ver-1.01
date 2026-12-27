export type DependencyType = "FS" | "SS" | "FF" | "SF";

export interface CpmDependency {
  predecessorId: string;
  type?: DependencyType;
  lagDays?: number;
}

export interface CpmActivityInput {
  id: string;
  name: string;
  durationDays: number; // 0 is allowed for milestones
  dependencies?: CpmDependency[];
}

export interface CpmActivityResult {
  id: string;
  name: string;
  durationDays: number;
  isMilestone: boolean;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  totalFloat: number;
  freeFloat: number;
  isCritical: boolean;
}

export interface CpmScheduleResult {
  projectDuration: number;
  criticalPath: string[];
  activities: CpmActivityResult[];
}

/**
 * Critical Path Method (CPM) Engine.
 * - Preserves 0-day milestones (never coerces 0 to 1).
 * - Supports FS, SS, FF, SF relationships with lagDays.
 * - Detects circular dependencies explicitly.
 */
export function calculateCpmSchedule(
  inputs: CpmActivityInput[]
): CpmScheduleResult {
  if (inputs.length === 0) {
    return { projectDuration: 0, criticalPath: [], activities: [] };
  }

  const map = new Map<string, CpmActivityInput>();
  for (const act of inputs) {
    if (act.durationDays < 0 || !Number.isFinite(act.durationDays)) {
      throw new Error(`Invalid durationDays for activity ${act.id}`);
    }
    if (map.has(act.id)) {
      throw new Error(`Duplicate activity id: ${act.id}`);
    }
    map.set(act.id, act);
  }

  // Build adjacency & in-degree for topological sort (Kahn's algorithm)
  const successors = new Map<string, { id: string; type: DependencyType; lag: number }[]>();
  const inDegree = new Map<string, number>();

  for (const act of inputs) {
    successors.set(act.id, []);
    inDegree.set(act.id, 0);
  }

  for (const act of inputs) {
    for (const dep of act.dependencies ?? []) {
      if (!map.has(dep.predecessorId)) {
        throw new Error(
          `Missing predecessor ${dep.predecessorId} for activity ${act.id}`
        );
      }
      if (dep.predecessorId === act.id) {
        throw new Error(`Self-dependency detected on activity ${act.id}`);
      }
      successors.get(dep.predecessorId)!.push({
        id: act.id,
        type: dep.type ?? "FS",
        lag: dep.lagDays ?? 0,
      });
      inDegree.set(act.id, (inDegree.get(act.id) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topoOrder.push(curr);
    for (const succ of successors.get(curr) ?? []) {
      const nextDeg = (inDegree.get(succ.id) ?? 0) - 1;
      inDegree.set(succ.id, nextDeg);
      if (nextDeg === 0) queue.push(succ.id);
    }
  }

  if (topoOrder.length !== inputs.length) {
    throw new Error("Circular dependency (cycle) detected in CPM schedule");
  }

  // Forward pass
  const es = new Map<string, number>();
  const ef = new Map<string, number>();

  for (const id of topoOrder) {
    const act = map.get(id)!;
    const dur = act.durationDays;
    let earliestStart = 0;

    for (const dep of act.dependencies ?? []) {
      const pEs = es.get(dep.predecessorId) ?? 0;
      const pEf = ef.get(dep.predecessorId) ?? 0;
      const lag = dep.lagDays ?? 0;
      const type = dep.type ?? "FS";

      let candidateEs = 0;
      if (type === "FS") candidateEs = pEf + lag;
      else if (type === "SS") candidateEs = pEs + lag;
      else if (type === "FF") candidateEs = pEf + lag - dur;
      else if (type === "SF") candidateEs = pEs + lag - dur;

      if (candidateEs > earliestStart) {
        earliestStart = candidateEs;
      }
    }

    es.set(id, earliestStart);
    ef.set(id, earliestStart + dur);
  }

  let projectDuration = 0;
  for (const val of ef.values()) {
    if (val > projectDuration) projectDuration = val;
  }

  // Backward pass
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();

  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const act = map.get(id)!;
    const dur = act.durationDays;
    const succs = successors.get(id) ?? [];

    let latestFinish = projectDuration;
    if (succs.length > 0) {
      latestFinish = Infinity;
      for (const succ of succs) {
        const sLs = ls.get(succ.id)!;
        const sLf = lf.get(succ.id)!;
        const lag = succ.lag;

        let candidateLf = projectDuration;
        if (succ.type === "FS") candidateLf = sLs - lag;
        else if (succ.type === "SS") candidateLf = sLs - lag + dur;
        else if (succ.type === "FF") candidateLf = sLf - lag;
        else if (succ.type === "SF") candidateLf = sLf - lag + dur;

        if (candidateLf < latestFinish) {
          latestFinish = candidateLf;
        }
      }
    }

    lf.set(id, latestFinish);
    ls.set(id, latestFinish - dur);
  }

  const activities: CpmActivityResult[] = inputs.map((act) => {
    const actEs = es.get(act.id)!;
    const actEf = ef.get(act.id)!;
    const actLs = ls.get(act.id)!;
    const actLf = lf.get(act.id)!;
    const totalFloat = actLs - actEs;

    const succs = successors.get(act.id) ?? [];
    let freeFloat = projectDuration - actEf;
    if (succs.length > 0) {
      freeFloat = Math.min(
        ...succs.map((s) => {
          const sEs = es.get(s.id)!;
          const sEf = ef.get(s.id)!;
          if (s.type === "FS") return sEs - actEf - s.lag;
          if (s.type === "SS") return sEs - actEs - s.lag;
          if (s.type === "FF") return sEf - actEf - s.lag;
          return sEf - actEs - s.lag;
        })
      );
    }

    return {
      id: act.id,
      name: act.name,
      durationDays: act.durationDays,
      isMilestone: act.durationDays === 0,
      es: actEs,
      ef: actEf,
      ls: actLs,
      lf: actLf,
      totalFloat,
      freeFloat: Math.max(0, freeFloat),
      isCritical: totalFloat === 0,
    };
  });

  const criticalPath = activities
    .filter((a) => a.isCritical)
    .sort((a, b) => a.es - b.es || a.ef - b.ef)
    .map((a) => a.id);

  return {
    projectDuration,
    criticalPath,
    activities,
  };
}

export interface ScheduleIntegrityReport {
  totalActivities: number;
  milestonesCount: number;
  criticalCount: number;
  dependencyCounts: Record<DependencyType, number>;
  totalDependencies: number;
  startNodes: string[];
  finishNodes: string[];
  openStartWarnings: string[];
  openEndWarnings: string[];
  parallelPairsCount: number;
}

/**
 * Analyzes logical network integrity (predecessors, successors, FS/SS/FF/SF counts,
 * open ends, and concurrent/parallel activities overlapping in early dates).
 */
export function analyzeScheduleIntegrity(
  inputs: CpmActivityInput[],
  cpm: CpmScheduleResult
): ScheduleIntegrityReport {
  const dependencyCounts: Record<DependencyType, number> = { FS: 0, SS: 0, FF: 0, SF: 0 };
  const hasPred = new Set<string>();
  const hasSucc = new Set<string>();
  let totalDependencies = 0;

  for (const act of inputs) {
    for (const dep of act.dependencies ?? []) {
      const t: DependencyType =
        dep.type === "SS" || dep.type === "FF" || dep.type === "SF" ? dep.type : "FS";
      dependencyCounts[t] += 1;
      totalDependencies += 1;
      hasPred.add(act.id);
      hasSucc.add(dep.predecessorId);
    }
  }

  const startNodes = inputs.filter((a) => !hasPred.has(a.id)).map((a) => a.id);
  const finishNodes = inputs.filter((a) => !hasSucc.has(a.id)).map((a) => a.id);

  const openStartWarnings = startNodes.length > 1 ? startNodes : [];
  const openEndWarnings = finishNodes.length > 1 ? finishNodes : [];

  let parallelPairsCount = 0;
  for (let i = 0; i < cpm.activities.length; i++) {
    const a = cpm.activities[i];
    if (a.durationDays === 0) continue;
    for (let j = i + 1; j < cpm.activities.length; j++) {
      const b = cpm.activities[j];
      if (b.durationDays === 0) continue;
      if (a.es < b.ef && b.es < a.ef) {
        parallelPairsCount += 1;
      }
    }
  }

  return {
    totalActivities: cpm.activities.length,
    milestonesCount: cpm.activities.filter((a) => a.isMilestone).length,
    criticalCount: cpm.criticalPath.length,
    dependencyCounts,
    totalDependencies,
    startNodes,
    finishNodes,
    openStartWarnings,
    openEndWarnings,
    parallelPairsCount,
  };
}
