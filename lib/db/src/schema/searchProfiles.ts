import { pgTable, text, serial, timestamp, boolean, real, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const searchProfilesTable = pgTable("search_profiles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  location: text("location"),
  minPrice: real("min_price"),
  maxPrice: real("max_price"),
  hasLand: boolean("has_land"),
  minBeds: integer("min_beds"),
  maxBeds: integer("max_beds"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSearchProfileSchema = createInsertSchema(searchProfilesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSearchProfile = z.infer<typeof insertSearchProfileSchema>;
export type SearchProfile = typeof searchProfilesTable.$inferSelect;
