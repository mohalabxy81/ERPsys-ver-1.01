import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import {
  ROLE_PERMISSIONS_MAP,
  SYSTEM_PERMISSIONS,
  SYSTEM_ROLES,
} from "../src/lib/auth/rbac";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding ERPsys core tenant, roles, permissions & admin account (no demo projects)...");

  // 1. Default Tenant (clean workspace — zero demo projects)
  const tenant = await prisma.tenant.upsert({
    where: { slug: "mimar-default" },
    update: {},
    create: {
      slug: "mimar-default",
      name: "شركة معمار للمقاولات والإنشاءات",
      countryCode: "SA",
      currency: "SAR",
      vatRate: 0.15,
      planTier: "ENTERPRISE",
    },
  });

  // 2. Global Permissions
  const permissionRecords: Record<string, string> = {};
  for (const code of SYSTEM_PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    permissionRecords[code] = perm.id;
  }

  // 3. Tenant-scoped core IAM data inside RLS transaction
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenant.id}, true)`;

    // Roles
    const roleIds: Record<string, string> = {};
    for (const roleName of SYSTEM_ROLES) {
      const role = await tx.role.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: roleName } },
        update: {},
        create: { tenantId: tenant.id, name: roleName },
      });
      roleIds[roleName] = role.id;
    }

    // Grant role permissions for all system roles
    for (const roleName of SYSTEM_ROLES) {
      const perms = ROLE_PERMISSIONS_MAP[roleName] ?? [];
      for (const permCode of perms) {
        const permId = permissionRecords[permCode];
        if (!permId) continue;
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: roleIds[roleName],
              permissionId: permId,
            },
          },
          update: {},
          create: { roleId: roleIds[roleName], permissionId: permId },
        });
      }
    }

    // Default Admin User (password read from env, falling back only in non-production)
    const existingAdmin = await tx.user.findUnique({
      where: { tenantId_email: { tenantId: tenant.id, email: "admin@erpsys.local" } },
    });

    const seedPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!existingAdmin) {
      if (!seedPassword && process.env.NODE_ENV === "production") {
        throw new Error(
          "FATAL: SEED_ADMIN_PASSWORD must be set before seeding in production."
        );
      }
      const passwordToUse = seedPassword || "Admin@1234";
      if (!seedPassword) {
        console.warn(
          "[WARN] SEED_ADMIN_PASSWORD is not set; using local dev bootstrap password. Change it immediately after login."
        );
      }
      await tx.user.create({
        data: {
          tenantId: tenant.id,
          roleId: roleIds.SystemAdmin,
          email: "admin@erpsys.local",
          username: "admin",
          fullName: "مدير النظام التنفيذي",
          passwordHash: hashPassword(passwordToUse),
        },
      });
    }

    // Org Unit
    await tx.organizationUnit.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: "HQ-RYD" } },
      update: {},
      create: {
        tenantId: tenant.id,
        code: "HQ-RYD",
        name: "المقر الرئيسي",
      },
    });
  });

  console.log("Core seed completed cleanly (0 default projects created).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
