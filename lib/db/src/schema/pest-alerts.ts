import { createInsertSchema } from "drizzle-zod";
import {
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";
import { farmPlotsTable } from "./farm-plots";
import { usersTable } from "./users";

export const alertSeverityEnum = pgEnum("pest_alert_severity", [
  "low",
  "moderate",
  "high",
  "critical",
]);

export const pestAlertsTable = pgTable(
  "pest_disease_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    plotId: uuid("plot_id").references(() => farmPlotsTable.id, { onDelete: "set null" }),
    reporterUserId: uuid("reporter_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    province: text("province").notNull(),
    cropType: text("crop_type").notNull(),
    severity: alertSeverityEnum("severity").notNull(),
    imageUrl: text("image_url"),
    diagnosis: text("diagnosis"),
    confidence: doublePrecision("confidence"),
    guidance: text("guidance"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("pest_alerts_confidence_valid", sql`${table.confidence} IS NULL OR ${table.confidence} BETWEEN 0 AND 1`),
    index("pest_alerts_province_crop_created_idx").on(
      table.province,
      table.cropType,
      table.createdAt,
    ),
    index("pest_alerts_severity_idx").on(table.severity),
  ],
);

export const insertPestAlertSchema = createInsertSchema(pestAlertsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertPestAlert = z.infer<typeof insertPestAlertSchema>;
export type PestAlert = typeof pestAlertsTable.$inferSelect;
