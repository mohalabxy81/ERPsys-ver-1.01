import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Safely deletes all projects and project-scoped records for the specified tenant
 * (default: "mimar-default") inside a strict RLS transaction.
 * Preserves Tenant, Roles, Permissions, Users, OrganizationUnits, and Master Catalog.
 */
async function main() {
  const slug = process.env.TENANT_SLUG || "mimar-default";
  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) {
    console.log(`Tenant "${slug}" not found — nothing to clean.`);
    return;
  }

  const summary = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenant.id}, true)`;

    // Delete in strict FK child -> parent order
    const scheduleActivities = await tx.scheduleActivity.deleteMany({ where: { tenantId: tenant.id } });
    const estimates = await tx.quantityEstimateLine.deleteMany({ where: { tenantId: tenant.id } });
    const openings = await tx.spaceOpening.deleteMany({ where: { tenantId: tenant.id } });
    const spaces = await tx.projectSpace.deleteMany({ where: { tenantId: tenant.id } });

    const measurementSheets = await tx.measurementSheet.deleteMany({ where: { tenantId: tenant.id } });
    const ipcLines = await tx.ipcLine.deleteMany({ where: { tenantId: tenant.id } });
    const ipcs = await tx.ipc.deleteMany({ where: { tenantId: tenant.id } });
    const vos = await tx.variationOrder.deleteMany({ where: { tenantId: tenant.id } });
    const contracts = await tx.contract.deleteMany({ where: { tenantId: tenant.id } });

    const apInvoiceLines = await tx.apInvoiceLine.deleteMany({ where: { tenantId: tenant.id } });
    const apInvoices = await tx.apInvoice.deleteMany({ where: { tenantId: tenant.id } });
    const stockMoves = await tx.stockMove.deleteMany({ where: { tenantId: tenant.id } });
    const grns = await tx.goodsReceipt.deleteMany({ where: { tenantId: tenant.id } });
    const poLines = await tx.poLine.deleteMany({ where: { tenantId: tenant.id } });
    const pos = await tx.purchaseOrder.deleteMany({ where: { tenantId: tenant.id } });

    const rateAnalysis = await tx.rateAnalysis.deleteMany({ where: { tenantId: tenant.id } });
    const boqRevLines = await tx.boqRevisionLine.deleteMany({ where: { tenantId: tenant.id } });
    const boqRevs = await tx.boqRevision.deleteMany({ where: { tenantId: tenant.id } });
    const boqItems = await tx.boqItem.deleteMany({ where: { tenantId: tenant.id } });
    const wbsNodes = await tx.wbsNode.deleteMany({ where: { tenantId: tenant.id } });

    const costLedger = await tx.costLedger.deleteMany({ where: { tenantId: tenant.id } });
    const cashflows = await tx.cashflow.deleteMany({ where: { tenantId: tenant.id } });
    const dailyReports = await tx.dailyReport.deleteMany({ where: { tenantId: tenant.id } });
    const rfis = await tx.rfi.deleteMany({ where: { tenantId: tenant.id } });
    const ncrs = await tx.ncr.deleteMany({ where: { tenantId: tenant.id } });
    const hse = await tx.hseIncident.deleteMany({ where: { tenantId: tenant.id } });
    const documents = await tx.document.deleteMany({ where: { tenantId: tenant.id } });

    const projects = await tx.project.deleteMany({ where: { tenantId: tenant.id } });

    return {
      tenant: slug,
      projects: projects.count,
      wbsNodes: wbsNodes.count,
      scheduleActivities: scheduleActivities.count,
      boqItems: boqItems.count,
      boqRevs: boqRevs.count,
      boqRevLines: boqRevLines.count,
      rateAnalysis: rateAnalysis.count,
      measurementSheets: measurementSheets.count,
      spaces: spaces.count,
      openings: openings.count,
      estimates: estimates.count,
      contracts: contracts.count,
      vos: vos.count,
      ipcs: ipcs.count,
      ipcLines: ipcLines.count,
      pos: pos.count,
      poLines: poLines.count,
      grns: grns.count,
      stockMoves: stockMoves.count,
      apInvoices: apInvoices.count,
      apInvoiceLines: apInvoiceLines.count,
      costLedger: costLedger.count,
      cashflows: cashflows.count,
      dailyReports: dailyReports.count,
      rfis: rfis.count,
      ncrs: ncrs.count,
      hse: hse.count,
      documents: documents.count,
    };
  });

  console.log("Cleaned project data cleanly:");
  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((e) => {
    console.error("Failed to clean projects:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
