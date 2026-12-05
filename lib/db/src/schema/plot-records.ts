import { createInsertSchema } from "drizzle-zod";
import { doublePrecision, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { farmPlotsTable } from "./farm-plots";
import { usersTable } from "./users";
import { alertSeverityEnum } from "./pest-alerts";

/** Kinds of entries in a plot's field journal. */
export const plotRecordKindEnum = pgEnum("plot_record_kind", [
  "photo",
  "development",
  "issue",
  "measurement",
]);

export const plotRecordsTable = pgTable(
  "plot_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    plotId: uuid("plot_id")
      .notNull()
      .references(() => farmPlotsTable.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    kind: plotRecordKindEnum("kind").notNull(),
    title: text("title").notNull(),
    note: text("note"),
    /** Web-app relative path of a bundled sample photo; user uploads are not supported yet. */
    imageUrl: text("image_url"),
    severity: alertSeverityEnum("severity"),
    metricLabel: text("metric_label"),
    metricValue: doublePrecision("metric_value"),
    metricUnit: text("metric_unit"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("plot_records_plot_recorded_idx").on(table.plotId, table.recordedAt)],
);

export const insertPlotRecordSchema = createInsertSchema(plotRecordsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPlotRecord = z.infer<typeof insertPlotRecordSchema>;
export type PlotRecord = typeof plotRecordsTable.$inferSelect;
