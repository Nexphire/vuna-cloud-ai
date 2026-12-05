import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import {
  check,
  date,
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const farmPlotsTable = pgTable(
  "farm_plots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    farmerId: uuid("farmer_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    province: text("province").notNull(),
    district: text("district").notNull(),
    cropType: text("crop_type").notNull(),
    acreage: doublePrecision("acreage").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    ndviScore: doublePrecision("ndvi_score"),
    ndviObservedAt: timestamp("ndvi_observed_at", { withTimezone: true }),
    plantedOn: date("planted_on", { mode: "string" }),
    growthStage: text("growth_stage"),
    expectedYieldTonnes: doublePrecision("expected_yield_tonnes"),
    soilType: text("soil_type"),
    irrigation: text("irrigation"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("farm_plots_acreage_positive", sql`${table.acreage} > 0`),
    check("farm_plots_latitude_valid", sql`${table.latitude} BETWEEN -90 AND 90`),
    check("farm_plots_longitude_valid", sql`${table.longitude} BETWEEN -180 AND 180`),
    check("farm_plots_ndvi_valid", sql`${table.ndviScore} IS NULL OR ${table.ndviScore} BETWEEN 0 AND 1`),
    uniqueIndex("farm_plots_farmer_name_idx").on(table.farmerId, table.name),
    index("farm_plots_province_crop_idx").on(table.province, table.cropType),
    index("farm_plots_farmer_idx").on(table.farmerId),
  ],
);

export const farmPlotsRelations = relations(farmPlotsTable, ({ one }) => ({
  farmer: one(usersTable, {
    fields: [farmPlotsTable.farmerId],
    references: [usersTable.id],
  }),
}));

export const insertFarmPlotSchema = createInsertSchema(farmPlotsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertFarmPlot = z.infer<typeof insertFarmPlotSchema>;
export type FarmPlot = typeof farmPlotsTable.$inferSelect;
