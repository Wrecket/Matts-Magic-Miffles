import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, searchProfilesTable } from "@workspace/db";
import {
  CreateSearchProfileBody,
  UpdateSearchProfileParams,
  UpdateSearchProfileBody,
  DeleteSearchProfileParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function formatProfile(row: typeof searchProfilesTable.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    location: row.location ?? null,
    min_price: row.minPrice ?? null,
    max_price: row.maxPrice ?? null,
    has_land: row.hasLand ?? null,
    min_beds: row.minBeds ?? null,
    max_beds: row.maxBeds ?? null,
    notes: row.notes ?? null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

const router2: IRouter = Router();

router2.get("/search-profiles", async (_req, res): Promise<void> => {
  const rows = await db.select().from(searchProfilesTable).orderBy(searchProfilesTable.name);
  res.json(rows.map(formatProfile));
});

router2.post("/search-profiles", async (req, res): Promise<void> => {
  const parsed = CreateSearchProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const [row] = await db.insert(searchProfilesTable).values({
    name: data.name,
    location: data.location ?? null,
    minPrice: data.min_price ?? null,
    maxPrice: data.max_price ?? null,
    hasLand: data.has_land ?? null,
    minBeds: data.min_beds ?? null,
    maxBeds: data.max_beds ?? null,
    notes: data.notes ?? null,
  }).returning();

  res.status(201).json(formatProfile(row));
});

router2.patch("/search-profiles/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateSearchProfileParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateSearchProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const updates: Partial<typeof searchProfilesTable.$inferInsert> = {};
  if (data.name != null) updates.name = data.name;
  if (data.location !== undefined) updates.location = data.location;
  if (data.min_price !== undefined) updates.minPrice = data.min_price;
  if (data.max_price !== undefined) updates.maxPrice = data.max_price;
  if (data.has_land !== undefined) updates.hasLand = data.has_land;
  if (data.min_beds !== undefined) updates.minBeds = data.min_beds;
  if (data.max_beds !== undefined) updates.maxBeds = data.max_beds;
  if (data.notes !== undefined) updates.notes = data.notes;

  const [row] = await db.update(searchProfilesTable)
    .set(updates)
    .where(eq(searchProfilesTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Search profile not found" });
    return;
  }

  res.json(formatProfile(row));
});

router2.delete("/search-profiles/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteSearchProfileParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(searchProfilesTable).where(eq(searchProfilesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router2;
