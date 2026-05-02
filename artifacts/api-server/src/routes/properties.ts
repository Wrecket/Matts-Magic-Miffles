import { Router, type IRouter } from "express";
import { eq, desc, sql } from "drizzle-orm";
import { db, propertiesTable } from "@workspace/db";
import {
  ListPropertiesQueryParams,
  CreatePropertyBody,
  GetPropertyParams,
  UpdatePropertyParams,
  UpdatePropertyBody,
  DeletePropertyParams,
  GetTopDealsQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function computeProfit(row: typeof propertiesTable.$inferSelect) {
  if (row.estimatedArv != null && row.askingPrice != null) {
    const repairCost = row.estimatedRepairCost ?? 0;
    return row.estimatedArv - row.askingPrice - repairCost;
  }
  return null;
}

function computeRoi(row: typeof propertiesTable.$inferSelect) {
  const profit = computeProfit(row);
  if (profit != null && row.askingPrice > 0) {
    return (profit / row.askingPrice) * 100;
  }
  return null;
}

function formatProperty(row: typeof propertiesTable.$inferSelect) {
  return {
    id: row.id,
    address: row.address,
    postcode: row.postcode ?? null,
    location: row.location,
    asking_price: row.askingPrice,
    estimated_arv: row.estimatedArv ?? null,
    estimated_repair_cost: row.estimatedRepairCost ?? null,
    beds: row.beds ?? null,
    baths: row.baths ?? null,
    sqm: row.sqm ?? null,
    has_land: row.hasLand,
    land_sqm: row.landSqm ?? null,
    listing_url: row.listingUrl ?? null,
    image_url: row.imageUrl ?? null,
    area_avg_price: row.areaAvgPrice ?? null,
    area_notes: row.areaNotes ?? null,
    description: row.description ?? null,
    status: row.status,
    notes: row.notes ?? null,
    source: row.source ?? null,
    matched_keywords: Array.isArray(row.matchedKeywords) ? row.matchedKeywords : [],
    profit_potential: computeProfit(row),
    roi_percent: computeRoi(row),
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

router.get("/properties", async (req, res): Promise<void> => {
  const parsed = ListPropertiesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { status, has_land, min_price, max_price, location } = parsed.data;

  let query = db.select().from(propertiesTable).$dynamic();

  const conditions = [];
  if (status) conditions.push(eq(propertiesTable.status, status));
  if (has_land != null) conditions.push(eq(propertiesTable.hasLand, has_land));
  if (min_price != null) conditions.push(sql`${propertiesTable.askingPrice} >= ${min_price}`);
  if (max_price != null) conditions.push(sql`${propertiesTable.askingPrice} <= ${max_price}`);
  if (location) conditions.push(sql`lower(${propertiesTable.location}) like ${'%' + location.toLowerCase() + '%'}`);

  if (conditions.length > 0) {
    const { and } = await import("drizzle-orm");
    query = query.where(and(...conditions));
  }

  const rows = await query.orderBy(desc(propertiesTable.createdAt));
  res.json(rows.map(formatProperty));
});

router.post("/properties", async (req, res): Promise<void> => {
  const parsed = CreatePropertyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const [row] = await db.insert(propertiesTable).values({
    address: data.address,
    postcode: data.postcode ?? null,
    location: data.location,
    askingPrice: data.asking_price,
    estimatedArv: data.estimated_arv ?? null,
    estimatedRepairCost: data.estimated_repair_cost ?? null,
    beds: data.beds ?? null,
    baths: data.baths ?? null,
    sqm: data.sqm ?? null,
    hasLand: data.has_land ?? false,
    landSqm: data.land_sqm ?? null,
    listingUrl: data.listing_url ?? null,
    imageUrl: (data as any).image_url ?? null,
    areaAvgPrice: (data as any).area_avg_price ?? null,
    areaNotes: (data as any).area_notes ?? null,
    description: data.description ?? null,
    status: data.status ?? "saved",
    notes: data.notes ?? null,
    source: data.source ?? null,
    matchedKeywords: data.matched_keywords ?? [],
  }).returning();

  res.status(201).json(formatProperty(row));
});

router.get("/properties/stats", async (_req, res): Promise<void> => {
  const rows = await db.select().from(propertiesTable);

  const byStatus: Record<string, number> = {};
  let totalWithLand = 0;
  const keywordCounts: Record<string, number> = {};
  let totalProfit = 0;
  let profitCount = 0;
  let totalRoi = 0;
  let roiCount = 0;
  let totalAskingPrice = 0;

  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    if (row.hasLand) totalWithLand++;

    const keywords = Array.isArray(row.matchedKeywords) ? row.matchedKeywords : [];
    for (const kw of keywords) {
      keywordCounts[kw] = (keywordCounts[kw] ?? 0) + 1;
    }

    totalAskingPrice += row.askingPrice;

    const profit = computeProfit(row);
    if (profit != null) {
      totalProfit += profit;
      profitCount++;
    }
    const roi = computeRoi(row);
    if (roi != null) {
      totalRoi += roi;
      roiCount++;
    }
  }

  const topKeywords = Object.entries(keywordCounts)
    .map(([keyword, count]) => ({ keyword, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  res.json({
    total: rows.length,
    by_status: byStatus,
    avg_asking_price: rows.length > 0 ? totalAskingPrice / rows.length : null,
    avg_profit_potential: profitCount > 0 ? totalProfit / profitCount : null,
    avg_roi_percent: roiCount > 0 ? totalRoi / roiCount : null,
    total_with_land: totalWithLand,
    top_matched_keywords: topKeywords,
  });
});

router.get("/properties/top-deals", async (req, res): Promise<void> => {
  const parsed = GetTopDealsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const limit = parsed.data.limit ?? 10;
  const rows = await db.select().from(propertiesTable);

  const withScores = rows
    .map((row) => {
      const profit = computeProfit(row);
      const roi = computeRoi(row);
      const matchCount = Array.isArray(row.matchedKeywords) ? row.matchedKeywords.length : 0;
      const flipScore = roi != null ? roi + matchCount * 2 : matchCount * 2;
      return { ...formatProperty(row), flip_score: flipScore };
    })
    .sort((a, b) => (b.flip_score ?? 0) - (a.flip_score ?? 0))
    .slice(0, limit);

  res.json(withScores);
});

router.get("/properties/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetPropertyParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db.select().from(propertiesTable).where(eq(propertiesTable.id, params.data.id));
  if (!row) {
    res.status(404).json({ error: "Property not found" });
    return;
  }

  res.json(formatProperty(row));
});

router.patch("/properties/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdatePropertyParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdatePropertyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const data = parsed.data;
  const updates: Partial<typeof propertiesTable.$inferInsert> = {};
  if (data.address != null) updates.address = data.address;
  if (data.postcode !== undefined) updates.postcode = data.postcode;
  if (data.location != null) updates.location = data.location;
  if (data.asking_price != null) updates.askingPrice = data.asking_price;
  if (data.estimated_arv !== undefined) updates.estimatedArv = data.estimated_arv;
  if (data.estimated_repair_cost !== undefined) updates.estimatedRepairCost = data.estimated_repair_cost;
  if (data.beds !== undefined) updates.beds = data.beds;
  if (data.baths !== undefined) updates.baths = data.baths;
  if (data.sqm !== undefined) updates.sqm = data.sqm;
  if (data.has_land != null) updates.hasLand = data.has_land;
  if (data.land_sqm !== undefined) updates.landSqm = data.land_sqm;
  if (data.listing_url !== undefined) updates.listingUrl = data.listing_url;
  if ((data as any).image_url !== undefined) updates.imageUrl = (data as any).image_url;
  if ((data as any).area_avg_price !== undefined) updates.areaAvgPrice = (data as any).area_avg_price;
  if ((data as any).area_notes !== undefined) updates.areaNotes = (data as any).area_notes;
  if (data.description !== undefined) updates.description = data.description;
  if (data.status != null) updates.status = data.status;
  if (data.notes !== undefined) updates.notes = data.notes;
  if (data.source !== undefined) updates.source = data.source;
  if (data.matched_keywords !== undefined) updates.matchedKeywords = data.matched_keywords;

  const [row] = await db.update(propertiesTable)
    .set(updates)
    .where(eq(propertiesTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Property not found" });
    return;
  }

  res.json(formatProperty(row));
});

router.delete("/properties/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeletePropertyParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(propertiesTable).where(eq(propertiesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
