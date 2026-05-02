import { pgTable, text, serial, timestamp, boolean, real, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const propertiesTable = pgTable("properties", {
  id: serial("id").primaryKey(),
  address: text("address").notNull(),
  postcode: text("postcode"),
  location: text("location").notNull(),
  askingPrice: real("asking_price").notNull(),
  estimatedArv: real("estimated_arv"),
  estimatedRepairCost: real("estimated_repair_cost"),
  beds: integer("beds"),
  baths: integer("baths"),
  sqm: real("sqm"),
  hasLand: boolean("has_land").notNull().default(false),
  landSqm: real("land_sqm"),
  listingUrl: text("listing_url"),
  imageUrl: text("image_url"),
  areaAvgPrice: real("area_avg_price"),
  areaNotes: text("area_notes"),
  description: text("description"),
  status: text("status").notNull().default("saved"),
  notes: text("notes"),
  source: text("source"),
  matchedKeywords: jsonb("matched_keywords").notNull().default([]).$type<string[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertPropertySchema = createInsertSchema(propertiesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertProperty = z.infer<typeof insertPropertySchema>;
export type Property = typeof propertiesTable.$inferSelect;
