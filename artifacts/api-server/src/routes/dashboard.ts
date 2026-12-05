import { Router, type IRouter } from "express";
import { and, avg, count, eq, inArray, sum } from "drizzle-orm";
import { GetDashboardQueryParams, GetDashboardResponse } from "@workspace/api-zod";
import { db, farmPlotsTable, harvestListingsTable, pestAlertsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/dashboard", async (req, res): Promise<void> => {
  const parsed = GetDashboardQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { role, userId } = parsed.data;
  const plotScope =
    role === "farmer" && userId ? eq(farmPlotsTable.farmerId, userId) : undefined;
  const listingScope =
    role === "farmer" && userId ? eq(harvestListingsTable.farmerId, userId) : undefined;

  const [
    [farmerCount],
    [buyerCount],
    [plotCount],
    [listingCount],
    [tonnage],
    [averageNdvi],
    [highSeverityCount],
  ] = await Promise.all([
    db.select({ value: count() }).from(usersTable).where(eq(usersTable.role, "farmer")),
    db.select({ value: count() }).from(usersTable).where(eq(usersTable.role, "buyer")),
    db.select({ value: count() }).from(farmPlotsTable).where(plotScope),
    db
      .select({ value: count() })
      .from(harvestListingsTable)
      .where(and(eq(harvestListingsTable.status, "open"), listingScope)),
    db
      .select({ value: sum(harvestListingsTable.estimatedTonnage) })
      .from(harvestListingsTable)
      .where(and(eq(harvestListingsTable.status, "open"), listingScope)),
    db.select({ value: avg(farmPlotsTable.ndviScore) }).from(farmPlotsTable).where(plotScope),
    db
      .select({ value: count() })
      .from(pestAlertsTable)
      .where(inArray(pestAlertsTable.severity, ["high", "critical"])),
  ]);

  res.json(
    GetDashboardResponse.parse({
      farmerCount: farmerCount.value,
      buyerCount: buyerCount.value,
      plotCount: plotCount.value,
      openListingCount: listingCount.value,
      openTonnage: Number(tonnage.value ?? 0),
      highSeverityAlertCount: highSeverityCount.value,
      averageNdvi:
        averageNdvi.value == null ? null : Number(Number(averageNdvi.value).toFixed(2)),
    }),
  );
});

export default router;
