import { and, asc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateFarmPlotBody,
  CreateFarmPlotResponse,
  ListFarmPlotsQueryParams,
  ListFarmPlotsResponse,
  UpdateFarmPlotBody,
  UpdateFarmPlotParams,
  UpdateFarmPlotResponse,
} from "@workspace/api-zod";
import { db, farmPlotsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

/** Zod coerces `format: date` fields to Date; the column stores YYYY-MM-DD text. */
function toDateColumn<T extends { plantedOn?: Date | null }>(data: T) {
  const { plantedOn, ...rest } = data;
  if (plantedOn === undefined) return rest;
  return { ...rest, plantedOn: plantedOn ? plantedOn.toISOString().slice(0, 10) : null };
}

function serializePlot(plot: typeof farmPlotsTable.$inferSelect) {
  return {
    ...plot,
    createdAt: plot.createdAt.toISOString(),
    ndviObservedAt: plot.ndviObservedAt?.toISOString() ?? null,
  };
}

router.get("/farm-plots", async (req, res): Promise<void> => {
  const parsed = ListFarmPlotsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const filters = [];
  if (parsed.data.province) filters.push(eq(farmPlotsTable.province, parsed.data.province));
  if (parsed.data.cropType) filters.push(eq(farmPlotsTable.cropType, parsed.data.cropType));
  if (parsed.data.farmerId) filters.push(eq(farmPlotsTable.farmerId, parsed.data.farmerId));

  const plots = await db
    .select()
    .from(farmPlotsTable)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(farmPlotsTable.province), asc(farmPlotsTable.name));

  res.json(ListFarmPlotsResponse.parse(plots.map(serializePlot)));
});

router.post("/farm-plots", async (req, res): Promise<void> => {
  const parsed = CreateFarmPlotBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [farmer] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(and(eq(usersTable.id, parsed.data.farmerId), eq(usersTable.role, "farmer")))
    .limit(1);
  if (!farmer) {
    res.status(400).json({ error: "Choose a valid farmer profile." });
    return;
  }

  const [plot] = await db.insert(farmPlotsTable).values(toDateColumn(parsed.data)).returning();
  res.status(201).json(CreateFarmPlotResponse.parse(serializePlot(plot)));
});

router.patch("/farm-plots/:plotId", async (req, res): Promise<void> => {
  const params = UpdateFarmPlotParams.safeParse(req.params);
  const body = UpdateFarmPlotBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.error?.message ?? body.error?.message });
    return;
  }
  if (Object.keys(body.data).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
    return;
  }

  const [plot] = await db
    .update(farmPlotsTable)
    .set(toDateColumn(body.data))
    .where(eq(farmPlotsTable.id, params.data.plotId))
    .returning();
  if (!plot) {
    res.status(404).json({ error: "Farm plot not found." });
    return;
  }

  res.json(UpdateFarmPlotResponse.parse(serializePlot(plot)));
});

export default router;
