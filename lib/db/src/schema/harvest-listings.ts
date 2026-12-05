import { createInsertSchema } from "drizzle-zod";
import {
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { z } from "zod/v4";
import { farmPlotsTable } from "./farm-plots";
import { usersTable } from "./users";

export const listingStatusEnum = pgEnum("harvest_listing_status", [
  "open",
  "reserved",
  "closed",
]);

export const harvestListingsTable = pgTable(
  "harvest_listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    farmerId: uuid("farmer_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    plotId: uuid("plot_id").references(() => farmPlotsTable.id, { onDelete: "set null" }),
    cropType: text("crop_type").notNull(),
    estimatedTonnage: numeric("estimated_tonnage", { precision: 12, scale: 2, mode: "number" }).notNull(),
    harvestDate: date("harvest_date", { mode: "string" }).notNull(),
    askingPricePerTonne: numeric("asking_price_per_tonne", {
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).notNull(),
    status: listingStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("harvest_listings_tonnage_positive", sql`${table.estimatedTonnage} > 0`),
    check("harvest_listings_price_nonnegative", sql`${table.askingPricePerTonne} >= 0`),
    index("harvest_listings_status_crop_date_idx").on(
      table.status,
      table.cropType,
      table.harvestDate,
    ),
    index("harvest_listings_farmer_idx").on(table.farmerId),
    index("harvest_listings_plot_idx").on(table.plotId),
  ],
);

export const insertHarvestListingSchema = createInsertSchema(harvestListingsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertHarvestListing = z.infer<typeof insertHarvestListingSchema>;
export type HarvestListing = typeof harvestListingsTable.$inferSelect;
