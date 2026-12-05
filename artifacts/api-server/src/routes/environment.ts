import { Router, type IRouter } from "express";
import {
  GetPlotEnvironmentQueryParams,
  GetPlotEnvironmentResponse,
} from "@workspace/api-zod";
import { and, eq } from "drizzle-orm";
import { db, farmPlotsTable } from "@workspace/db";
import { getPlotEnvironment } from "../lib/environment";

const router: IRouter = Router();

router.get("/environment", async (req, res): Promise<void> => {
  const parsed = GetPlotEnvironmentQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const environment = await getPlotEnvironment(
    parsed.data.latitude,
    parsed.data.longitude,
  );
  if (environment.ndviScore !== null && environment.ndviObservedAt) {
    await db
      .update(farmPlotsTable)
      .set({
        ndviScore: environment.ndviScore,
        ndviObservedAt: new Date(environment.ndviObservedAt),
      })
      .where(
        and(
          eq(farmPlotsTable.latitude, parsed.data.latitude),
          eq(farmPlotsTable.longitude, parsed.data.longitude),
        ),
      );
  }
  res.json(GetPlotEnvironmentResponse.parse(environment));
});

export default router;
