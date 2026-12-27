import type {
  DeploymentType,
  ErpFeatureCode,
  LicenseType,
  MigrationDirection,
  RecoveryScenario,
} from "../../shared-contracts/src/index.ts";
import { ERP_FEATURES } from "../../shared-contracts/src/index.ts";

const VALID_LICENSE_TYPES = new Set<LicenseType>(["MONTHLY", "ANNUAL", "PERPETUAL"]);
const VALID_DEPLOYMENTS = new Set<DeploymentType>(["CLOUD", "SELF_HOSTED"]);
const VALID_RECOVERY = new Set<RecoveryScenario>([
  "SERVER_LOSS",
  "HARDWARE_FAILURE",
  "HOSTING_EXPIRED",
  "SERVER_REPLACEMENT",
  "OS_FAILURE",
  "DISASTER_RECOVERY",
]);
const VALID_MIGRATION = new Set<MigrationDirection>([
  "CLOUD_TO_SELF_HOSTED",
  "SELF_HOSTED_TO_CLOUD",
  "SELF_HOSTED_TO_SELF_HOSTED",
  "CLOUD_TO_CLOUD",
]);
const VALID_FEATURES = new Set<string>(ERP_FEATURES);

export function requireString(value: unknown, field: string, min = 1, max = 250): string {
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  const clean = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (clean.length < min || clean.length > max) {
    throw new Error(`${field} length must be between ${min} and ${max}`);
  }
  return clean;
}

export function requirePositiveInt(value: unknown, field: string, max = 100_000): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0 || num > max) {
    throw new Error(`${field} must be an integer between 1 and ${max}`);
  }
  return num;
}

export function requireNonNegativeInt(value: unknown, field: string, max = 10_000_000): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > max) {
    throw new Error(`${field} must be an integer between 0 and ${max}`);
  }
  return num;
}

export function requireEmail(value: unknown, field = "email"): string {
  const s = requireString(value, field, 5, 180).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
    throw new Error(`Invalid ${field} format`);
  }
  return s;
}

export function requireLicenseType(value: unknown): LicenseType {
  const s = String(value ?? "").toUpperCase() as LicenseType;
  if (!VALID_LICENSE_TYPES.has(s)) throw new Error("Invalid licenseType");
  return s;
}

export function requireDeploymentType(value: unknown): DeploymentType {
  const s = String(value ?? "").toUpperCase() as DeploymentType;
  if (!VALID_DEPLOYMENTS.has(s)) throw new Error("Invalid deploymentType");
  return s;
}

export function requireRecoveryScenario(value: unknown): RecoveryScenario {
  const s = String(value ?? "").toUpperCase() as RecoveryScenario;
  if (!VALID_RECOVERY.has(s)) throw new Error("Invalid recovery scenario");
  return s;
}

export function requireMigrationDirection(value: unknown): MigrationDirection {
  const s = String(value ?? "").toUpperCase() as MigrationDirection;
  if (!VALID_MIGRATION.has(s)) throw new Error("Invalid migration direction");
  return s;
}

export function requireFeatures(value: unknown): ErpFeatureCode[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("At least one ERP feature must be licensed");
  }
  const unique = new Set<ErpFeatureCode>();
  for (const item of value) {
    const code = String(item);
    if (!VALID_FEATURES.has(code)) {
      throw new Error(`Unknown feature code: ${code}`);
    }
    unique.add(code as ErpFeatureCode);
  }
  return Array.from(unique);
}

export function requireIsoDate(value: unknown, field: string): string {
  const s = requireString(value, field, 8, 40);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid ISO date for ${field}`);
  }
  return d.toISOString();
}
