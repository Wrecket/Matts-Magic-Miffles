import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, keywordsTable } from "@workspace/db";
import {
  CreateKeywordBody,
  UpdateKeywordParams,
  UpdateKeywordBody,
  DeleteKeywordParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function formatKeyword(row: typeof keywordsTable.$inferSelect) {
  return {
    id: row.id,
    label: row.label,
    term: row.term,
    category: row.category as "condition" | "opportunity" | "seller" | "planning" | "custom",
    enabled: row.enabled,
    created_at: row.createdAt.toISOString(),
  };
}

router.get("/keywords", async (_req, res): Promise<void> => {
  const rows = await db.select().from(keywordsTable).orderBy(keywordsTable.category, keywordsTable.label);
  res.json(rows.map(formatKeyword));
});

router.post("/keywords", async (req, res): Promise<void> => {
  const parsed = CreateKeywordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db.insert(keywordsTable).values({
    label: parsed.data.label,
    term: parsed.data.term,
    category: parsed.data.category,
    enabled: parsed.data.enabled ?? true,
  }).returning();

  res.status(201).json(formatKeyword(row));
});

router.patch("/keywords/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateKeywordParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateKeywordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const updates: Partial<typeof keywordsTable.$inferInsert> = {};
  if (data.label != null) updates.label = data.label;
  if (data.term != null) updates.term = data.term;
  if (data.category != null) updates.category = data.category;
  if (data.enabled != null) updates.enabled = data.enabled;

  const [row] = await db.update(keywordsTable)
    .set(updates)
    .where(eq(keywordsTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Keyword not found" });
    return;
  }

  res.json(formatKeyword(row));
});

router.delete("/keywords/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteKeywordParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(keywordsTable).where(eq(keywordsTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
