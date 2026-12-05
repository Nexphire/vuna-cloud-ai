import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreatePlotRecordBody,
  CreatePlotRecordParams,
  CreatePlotRecordResponse,
  ListPlotRecordsParams,
  ListPlotRecordsResponse,
} from "@workspace/api-zod";
import { db, farmPlotsTable, plotRecordsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

const recordColumns = {
  id: plotRecordsTable.id,
  plotId: plotRecordsTable.plotId,
  authorUserId: plotRecordsTable.authorUserId,
  authorName: usersTable.fullName,
  kind: plotRecordsTable.kind,
  title: plotRecordsTable.title,
  note: plotRecordsTable.note,
  imageUrl: plotRecordsTable.imageUrl,
  severity: plotRecordsTable.severity,
  metricLabel: plotRecordsTable.metricLabel,
  metricValue: plotRecordsTable.metricValue,
  metricUnit: plotRecordsTable.metricUnit,
  recordedAt: plotRecordsTable.recordedAt,
  createdAt: plotRecordsTable.createdAt,
};

type RecordRow = { recordedAt: Date; createdAt: Date; authorName: string | null };

function serializeRecord<T extends RecordRow>(row: T) {
  return { ...row, recordedAt: row.recordedAt.toISOString(), createdAt: row.createdAt.toISOString() };
}

async function plotExists(plotId: string): Promise<boolean> {
  const [plot] = await db
    .select({ id: farmPlotsTable.id })
    .from(farmPlotsTable)
    .where(eq(farmPlotsTable.id, plotId))
    .limit(1);
  return Boolean(plot);
}

router.get("/farm-plots/:plotId/records", async (req, res): Promise<void> => {
  const params = ListPlotRecordsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const rows = await db
    .select(recordColumns)
    .from(plotRecordsTable)
    .leftJoin(usersTable, eq(usersTable.id, plotRecordsTable.authorUserId))
    .where(eq(plotRecordsTable.plotId, params.data.plotId))
    .orderBy(desc(plotRecordsTable.recordedAt))
    .limit(200);

  res.json(ListPlotRecordsResponse.parse(rows.map(serializeRecord)));
});

router.post("/farm-plots/:plotId/records", async (req, res): Promise<void> => {
  const params = CreatePlotRecordParams.safeParse(req.params);
  const body = CreatePlotRecordBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: params.error?.message ?? body.error?.message });
    return;
  }
  if (!(await plotExists(params.data.plotId))) {
    res.status(404).json({ error: "Farm plot not found." });
    return;
  }
  const input = body.data;
  if (input.kind === "measurement" && (input.metricValue == null || !input.metricLabel)) {
    res.status(400).json({ error: "A measurement needs a name and a value." });
    return;
  }

  const [created] = await db
    .insert(plotRecordsTable)
    .values({
      plotId: params.data.plotId,
      authorUserId: input.authorUserId ?? null,
      kind: input.kind,
      title: input.title.trim(),
      note: input.note?.trim() || null,
      severity: input.kind === "issue" ? (input.severity ?? "low") : null,
      metricLabel: input.kind === "measurement" ? input.metricLabel : null,
      metricValue: input.kind === "measurement" ? input.metricValue : null,
      metricUnit: input.kind === "measurement" ? (input.metricUnit ?? null) : null,
      recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
    })
    .returning();

  const [row] = await db
    .select(recordColumns)
    .from(plotRecordsTable)
    .leftJoin(usersTable, eq(usersTable.id, plotRecordsTable.authorUserId))
    .where(eq(plotRecordsTable.id, created.id))
    .limit(1);

  res.status(201).json(CreatePlotRecordResponse.parse(serializeRecord(row)));
});

export default router;
