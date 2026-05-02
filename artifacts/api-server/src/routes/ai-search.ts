import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { batchProcess } from "@workspace/integrations-openai-ai-server/batch";

const router: IRouter = Router();

const RAPIDAPI_HOST = "uk-real-estate-rightmove.p.rapidapi.com";
const RAPIDAPI_BASE = `https://${RAPIDAPI_HOST}`;

function rapidHeaders() {
  const key = process.env["RAPIDAPI_KEY"];
  if (!key) throw new Error("RAPIDAPI_KEY is not set");
  return {
    "X-RapidAPI-Key": key,
    "X-RapidAPI-Host": RAPIDAPI_HOST,
    "Content-Type": "application/json",
  };
}

function sendEvent(res: any, data: object) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function extractPostcode(address: string): string | null {
  const match = address.match(/[A-Z]{1,2}[0-9][0-9A-Z]?\s?[0-9][A-Z]{2}/i);
  return match ? match[0].trim().toUpperCase() : null;
}

function extractOutcode(postcode: string): string {
  return postcode.split(" ")[0] ?? postcode.slice(0, -3).trim();
}

// ─── Step 1: Parse natural language query ──────────────────────────────────

async function parseSearchQuery(query: string): Promise<{
  location: string;
  radius_miles: number;
  max_price?: number;
  min_beds?: number;
}> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-mini",
    max_completion_tokens: 256,
    messages: [
      {
        role: "system",
        content: `Parse UK property search queries into JSON. Fields:
- location: string (place name, e.g. "Yorkshire", "Leeds")
- radius_miles: number (default 20)
- max_price: number or null (GBP)
- min_beds: number or null
Return valid JSON only, no markdown.`,
      },
      { role: "user", content: query },
    ],
  });
  const text = response.choices[0]?.message?.content ?? "{}";
  try {
    return JSON.parse(text);
  } catch {
    return { location: query, radius_miles: 20 };
  }
}

// ─── Step 2: Geocode via Nominatim ─────────────────────────────────────────

async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    await new Promise(r => setTimeout(r, 1100));
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&countrycodes=gb&format=json&limit=1`;
    const res = await fetch(url, { headers: { "User-Agent": "StapleProfitsFlipFinder/1.0" } });
    const data = await res.json() as any[];
    if (!data?.length) return null;
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch {
    return null;
  }
}

// ─── Step 3: OSM Overpass – amenities & road access ───────────────────────

interface AmenityResult {
  hasSupermarketWithin2km: boolean;
  hasPrimarySchoolWithin1_5km: boolean;
  hasHospitalWithin8km: boolean;
  hasShopsWithin2km: boolean;
  hasTownCentreWithin2km: boolean;
  nearestABRoadKm: number | null;
  nearestMotorwayKm: number | null;
}

async function queryAmenities(lat: number, lng: number): Promise<AmenityResult> {
  try {
    const query = `
[out:json][timeout:20];
(
  node["shop"="supermarket"](around:2000,${lat},${lng});
  node["amenity"="supermarket"](around:2000,${lat},${lng});
  node["amenity"="school"](around:1500,${lat},${lng});
  node["amenity"="hospital"](around:8000,${lat},${lng});
  node["amenity"="pharmacy"](around:2000,${lat},${lng});
  node["shop"="convenience"](around:2000,${lat},${lng});
  node["shop"="clothes"](around:2000,${lat},${lng});
  node["shop"="department_store"](around:2000,${lat},${lng});
  node["landuse"="retail"](around:2000,${lat},${lng});
  node["place"="town_centre"](around:2000,${lat},${lng});
  node["amenity"="bank"](around:2000,${lat},${lng});
  way["highway"="trunk"](around:2000,${lat},${lng});
  way["highway"="primary"](around:2000,${lat},${lng});
  way["highway"="motorway"](around:10000,${lat},${lng});
);
out body;`;

    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    const data = await res.json() as { elements: any[] };
    const elements = data.elements ?? [];

    const hasSupermarketWithin2km = elements.some(e => e.tags?.shop === "supermarket" || e.tags?.amenity === "supermarket");
    const hasPrimarySchoolWithin1_5km = elements.some(e => e.tags?.amenity === "school");
    const hasHospitalWithin8km = elements.some(e => e.tags?.amenity === "hospital");

    // Retail/town centre signal: pharmacy + convenience + clothes/bank = busy high street
    const retailCount = elements.filter(e =>
      ["pharmacy", "bank"].includes(e.tags?.amenity ?? "") ||
      ["convenience", "clothes", "department_store"].includes(e.tags?.shop ?? "") ||
      e.tags?.landuse === "retail" || e.tags?.place === "town_centre"
    ).length;
    const hasTownCentreWithin2km = retailCount >= 3;
    const hasShopsWithin2km = hasTownCentreWithin2km || hasSupermarketWithin2km || elements.some(e => e.tags?.shop === "convenience");

    const hasARoad = elements.some(e => e.type === "way" && ["trunk", "primary"].includes(e.tags?.highway ?? ""));
    const hasMotorway = elements.some(e => e.type === "way" && e.tags?.highway === "motorway");

    return {
      hasSupermarketWithin2km,
      hasPrimarySchoolWithin1_5km,
      hasHospitalWithin8km,
      hasShopsWithin2km,
      hasTownCentreWithin2km,
      nearestABRoadKm: hasARoad ? 1.2 : null,
      nearestMotorwayKm: hasMotorway ? 5 : null,
    };
  } catch {
    return {
      hasSupermarketWithin2km: false,
      hasPrimarySchoolWithin1_5km: false,
      hasHospitalWithin8km: false,
      hasShopsWithin2km: false,
      hasTownCentreWithin2km: false,
      nearestABRoadKm: null,
      nearestMotorwayKm: null,
    };
  }
}

// ─── Step 4: Police.uk crime data ─────────────────────────────────────────

async function getCrimeData(lat: number, lng: number): Promise<{
  crimeCount: number;
  crimeLevel: "low" | "medium" | "high";
}> {
  try {
    const now = new Date();
    now.setMonth(now.getMonth() - 2);
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const res = await fetch(`https://data.police.uk/api/crimes-street/all-crime?lat=${lat}&lng=${lng}&date=${dateStr}`);
    if (!res.ok) return { crimeCount: 0, crimeLevel: "medium" };
    const data = await res.json() as any[];
    const count = Array.isArray(data) ? data.length : 0;
    const crimeLevel = count < 30 ? "low" : count < 70 ? "medium" : "high";
    return { crimeCount: count, crimeLevel };
  } catch {
    return { crimeCount: 0, crimeLevel: "medium" };
  }
}

// ─── Step 5: Postcodes.io – area quality data ─────────────────────────────

interface AreaQualityData {
  adminDistrict: string | null;
  region: string | null;
  lsoa: string | null;
  ruralUrbanCode: string | null;
  isUrban: boolean;
  postcodeValid: boolean;
}

async function getAreaQuality(postcode: string | null): Promise<AreaQualityData> {
  const empty: AreaQualityData = {
    adminDistrict: null, region: null, lsoa: null,
    ruralUrbanCode: null, isUrban: false, postcodeValid: false,
  };
  if (!postcode) return empty;
  try {
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(postcode)}`);
    if (!res.ok) return empty;
    const data = await res.json() as any;
    const result = data.result;
    if (!result) return empty;
    const ruralUrban = result.codes?.rural_urban as string | null;
    // Rural-urban codes starting with U = urban, C = city, T = town, etc.
    const isUrban = ruralUrban ? ["C1","C2","D1","D2","E1","E2","F1","F2"].includes(ruralUrban) || ruralUrban.startsWith("U") || ruralUrban.startsWith("C") : true;
    return {
      adminDistrict: result.admin_district ?? null,
      region: result.region ?? null,
      lsoa: result.lsoa ?? null,
      ruralUrbanCode: ruralUrban,
      isUrban,
      postcodeValid: true,
    };
  } catch {
    return empty;
  }
}

// ─── Step 6: Land Registry comparable sold prices ──────────────────────────

interface ComparableSalesData {
  comparableCount: number;
  medianSoldPrice: number | null;
  avgSoldPrice: number | null;
  minSoldPrice: number | null;
  maxSoldPrice: number | null;
  percentBelowMedian: number | null;
  priceReduced: boolean;
  hasEnoughComparables: boolean;
  recentTransactions: Array<{ date: string; price: number; type: string }>;
  priceTrend: "rising" | "stable" | "declining" | "unknown";
}

function parseLandRegistryCsv(text: string): Array<{ date: string; price: number; type: string }> {
  return text
    .trim()
    .split("\n")
    .filter(line => line.trim().length > 0)
    .map(line => {
      // Each field is quoted and comma-separated: "id","price","date","postcode","type",...
      const fields = line.split('","').map(f => f.replace(/^"|"$/g, "").trim());
      const price = parseInt(fields[1] ?? "0", 10);
      const date = fields[2] ?? "";
      const rawType = (fields[4] ?? "").toUpperCase();
      const typeMap: Record<string, string> = { D: "Detached", S: "Semi-detached", T: "Terraced", F: "Flat", O: "Other" };
      const type = typeMap[rawType] ?? "Other";
      return { date, price, type };
    })
    .filter(t => t.price > 0 && t.date.length > 0);
}

async function getComparableSales(
  postcode: string | null,
  listingPrice: number | null
): Promise<ComparableSalesData> {
  const empty: ComparableSalesData = {
    comparableCount: 0, medianSoldPrice: null, avgSoldPrice: null,
    minSoldPrice: null, maxSoldPrice: null, percentBelowMedian: null,
    priceReduced: false, hasEnoughComparables: false, recentTransactions: [],
    priceTrend: "unknown",
  };
  if (!postcode) return empty;

  try {
    const clean = postcode.trim().toUpperCase();
    const outcode = extractOutcode(clean);
    // Sector = outcode + first digit of incode, e.g. "LS11 3EW" → "LS11 3"
    const sector = clean.replace(/\s+/, " ").split(" ").length === 2
      ? `${outcode} ${clean.split(" ")[1]?.charAt(0) ?? ""}`.trim()
      : outcode;
    // Land Registry CSV API uses + for space in postcode
    const encoded = clean.replace(/\s+/g, "+");
    const encodedSector = sector.replace(/\s+/g, "+");

    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
    const sd1 = twoYearsAgo.toISOString().split("T")[0];

    const fetchCsv = async (pc: string) => {
      const url = `https://landregistry.data.gov.uk/app/ppd/ppd_data.csv?postcode=${pc}&sd1=${sd1}&limit=50`;
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      return r.ok ? parseLandRegistryCsv(await r.text()) : [];
    };

    // Tier 1: exact postcode (street-level)
    let transactions = await fetchCsv(encoded);

    // Tier 2: sector (e.g. LS11 3) — same neighbourhood
    if (transactions.length < 5) {
      transactions = await fetchCsv(encodedSector);
    }

    // Tier 3: outcode (e.g. LS11) — wider district, last resort
    if (transactions.length < 5) {
      transactions = await fetchCsv(outcode);
    }

    if (!transactions.length) return empty;

    const prices = transactions.map(t => t.price).sort((a, b) => a - b);
    const mid = Math.floor(prices.length / 2);
    const medianSoldPrice = prices.length % 2 === 0
      ? ((prices[mid - 1]! + prices[mid]!) / 2)
      : prices[mid]!;
    const avgSoldPrice = prices.reduce((a, b) => a + b, 0) / prices.length;

    // Price trend: compare older half vs newer half chronologically
    let priceTrend: "rising" | "stable" | "declining" | "unknown" = "unknown";
    if (transactions.length >= 4) {
      const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const half = Math.floor(sorted.length / 2);
      const olderAvg = sorted.slice(0, half).reduce((s, t) => s + t.price, 0) / half;
      const newerAvg = sorted.slice(half).reduce((s, t) => s + t.price, 0) / (sorted.length - half);
      const changePct = ((newerAvg - olderAvg) / olderAvg) * 100;
      priceTrend = changePct > 3 ? "rising" : changePct < -3 ? "declining" : "stable";
    }

    const percentBelowMedian = listingPrice && medianSoldPrice
      ? ((medianSoldPrice - listingPrice) / medianSoldPrice) * 100
      : null;

    return {
      comparableCount: transactions.length,
      medianSoldPrice: Math.round(medianSoldPrice),
      avgSoldPrice: Math.round(avgSoldPrice),
      minSoldPrice: prices[0] ?? null,
      maxSoldPrice: prices[prices.length - 1] ?? null,
      percentBelowMedian: percentBelowMedian !== null ? Math.round(percentBelowMedian * 10) / 10 : null,
      priceReduced: false,
      hasEnoughComparables: transactions.length >= 3,
      recentTransactions: transactions.slice(0, 5),
      priceTrend,
    };
  } catch {
    return empty;
  }
}

// ─── Step 7: AI listing analysis – full property condition scoring ──────────

interface AIAnalysis {
  aiScore: number;
  dealSignals: string[];
  redFlags: string[];
  structuralRisks: string[];
  ftbAppeal: string[];
  conditionNotes: string[];
  summary: string;
}

async function analyseListingWithAI(property: any): Promise<AIAnalysis> {
  const description = property.summary ?? "";
  const price = property.price ?? 0;
  const addedOrReduced = property.added_or_reduced ?? "";
  const beds = property.bedrooms ?? 0;
  const propType = property.property_type ?? "";

  const prompt = `You are a UK property flip investor analyst. Score this listing on investment potential (0–20 points).

Property data:
- Address: ${property.address}
- Type: ${propType}
- Price: £${price.toLocaleString()}
- Beds: ${beds}
- Listed/Reduced: ${addedOrReduced}
- Description: "${description}"

SCORING (total 0–20 pts):

A) Deal signals (+2 each, max 8pts):
Look for: "modernisation", "modernization", "chain free", "no onward chain", "vacant possession", "vacant", "probate", "investment opportunity", "needs updating", "cosmetic work", "requires updating", "tenanted", "as seen", "development potential".

B) Property size & layout (0–4pts):
- Mentions sqm/sq ft/floor area around 60–90sqm = 4pts
- 2–3 beds AND words like "through lounge", "open plan", "well presented", "good-sized" = 3pts  
- 2–3 beds with OK description = 2pts
- Other = 1pt

C) Structural & condition assessment (0–4pts, can go negative):
DEDUCT ALL 4pts if ANY of: "structural", "subsidence", "underpinning", "damp", "damp course required", "rewire", "roof replacement", "cash buyers only", "cash only", "major works"
ADD 4pts if: clean description with no red flags AND no mentions of major works

D) Natural light & presentation (0–2pts):
+1pt if "south facing", "bright", "light-filled", "large windows", "double glazed throughout"
+1pt if "well presented", "good condition", "move in condition", "recently renovated", "updated kitchen/bathroom"

E) First-time buyer appeal (0–2pts):
+1pt if property type is Terraced or Semi-detached AND 2 beds (ideal FTB)  
+1pt if mentions "popular", "sought after", "convenient", "commuter", "close to amenities", "good transport"

Return ONLY this JSON (no markdown):
{
  "aiScore": number (0-20),
  "dealSignals": string[] (exact signals found from section A),
  "redFlags": string[] (structural/condition concerns, be specific),
  "structuralRisks": string[] (specific structural concerns from description),
  "ftbAppeal": string[] (FTB-positive factors found),
  "conditionNotes": string[] (layout/light/presentation notes),
  "summary": string (2 sentences max: key opportunity + key risk for a flip investor)
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 600,
      messages: [
        { role: "system", content: "You are a UK property investment analyst. Return only valid JSON." },
        { role: "user", content: prompt },
      ],
    });
    const text = response.choices[0]?.message?.content ?? "{}";
    const cleaned = text.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return {
      aiScore: Math.min(20, Math.max(0, parsed.aiScore ?? 0)),
      dealSignals: Array.isArray(parsed.dealSignals) ? parsed.dealSignals : [],
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
      structuralRisks: Array.isArray(parsed.structuralRisks) ? parsed.structuralRisks : [],
      ftbAppeal: Array.isArray(parsed.ftbAppeal) ? parsed.ftbAppeal : [],
      conditionNotes: Array.isArray(parsed.conditionNotes) ? parsed.conditionNotes : [],
      summary: parsed.summary ?? "",
    };
  } catch {
    return { aiScore: 5, dealSignals: [], redFlags: [], structuralRisks: [], ftbAppeal: [], conditionNotes: [], summary: "" };
  }
}

// ─── Step 8: Parse market staleness from Rightmove added_or_reduced ────────

function parseMarketSignals(addedOrReduced: string | null, price: number | null): {
  daysOnMarket: number | null;
  priceReduced: boolean;
  reductionPercent: number | null;
  isStale: boolean;
} {
  const text = (addedOrReduced ?? "").toLowerCase();
  let daysOnMarket: number | null = null;
  let priceReduced = false;
  let reductionPercent: number | null = null;

  // "Reduced on 03/01/2025" — parse date
  const reducedDateMatch = text.match(/reduced\s+on\s+(\d{2})\/(\d{2})\/(\d{4})/);
  if (reducedDateMatch) {
    priceReduced = true;
    const [, day, month, year] = reducedDateMatch;
    const reducedDate = new Date(`${year}-${month}-${day}`);
    daysOnMarket = Math.floor((Date.now() - reducedDate.getTime()) / 86400000);
  }

  // "Added on 15/03/2025"
  const addedDateMatch = text.match(/added\s+on\s+(\d{2})\/(\d{2})\/(\d{4})/);
  if (addedDateMatch && !daysOnMarket) {
    const [, day, month, year] = addedDateMatch;
    const addedDate = new Date(`${year}-${month}-${day}`);
    daysOnMarket = Math.floor((Date.now() - addedDate.getTime()) / 86400000);
  }

  // "Reduced 14%" or "reduced by 10%"
  const pctMatch = text.match(/reduced\s+(?:by\s+)?(\d+)%/);
  if (pctMatch) {
    priceReduced = true;
    reductionPercent = parseInt(pctMatch[1]!, 10);
  }

  // Just "Reduced" keyword
  if (text.includes("reduc")) priceReduced = true;

  const isStale = (daysOnMarket !== null && daysOnMarket >= 30) || priceReduced;

  return { daysOnMarket, priceReduced, reductionPercent, isStale };
}

// ─── Step 9: Composite scoring ─────────────────────────────────────────────

function computeScore(
  property: any,
  amenities: AmenityResult,
  crime: { crimeCount: number; crimeLevel: "low" | "medium" | "high" },
  soldData: ComparableSalesData,
  areaQuality: AreaQualityData,
  aiAnalysis: AIAnalysis,
  marketSignals: ReturnType<typeof parseMarketSignals>
): { total: number; breakdown: Record<string, number>; grade: string; maxBreakdown: Record<string, number> } {
  const breakdown: Record<string, number> = {};
  const maxBreakdown: Record<string, number> = {
    "Location & Amenities": 20,
    "Crime & Safety": 15,
    "Comparable Sales": 25,
    "Area Quality": 10,
    "Market Signals": 10,
    "Listing Analysis": 20,
  };

  // 1. Location & Amenities (0–20)
  let loc = 0;
  if (amenities.hasSupermarketWithin2km) loc += 5;
  if (amenities.hasPrimarySchoolWithin1_5km) loc += 5;
  if (amenities.hasHospitalWithin8km) loc += 4;
  if (amenities.hasTownCentreWithin2km) loc += 3;
  else if (amenities.hasShopsWithin2km) loc += 2;
  if (amenities.nearestABRoadKm !== null) loc += 2;
  if (amenities.nearestMotorwayKm !== null) loc += 1;
  breakdown["Location & Amenities"] = Math.min(20, loc);

  // 2. Crime & Safety (0–15)
  breakdown["Crime & Safety"] = crime.crimeLevel === "low" ? 15 : crime.crimeLevel === "medium" ? 9 : 3;

  // 3. Comparable Sales (0–25) — most profit-predictive
  let salesScore = 0;
  if (soldData.hasEnoughComparables) {
    salesScore += 10; // 3+ comparables = exit market is liquid
  } else if (soldData.comparableCount >= 1) {
    salesScore += 4;
  }
  if (soldData.priceTrend === "rising") salesScore += 5;
  else if (soldData.priceTrend === "stable") salesScore += 3;
  else if (soldData.priceTrend === "declining") salesScore -= 3;

  if (soldData.percentBelowMedian !== null) {
    if (soldData.percentBelowMedian >= 20) salesScore += 10;      // 20%+ below = excellent deal
    else if (soldData.percentBelowMedian >= 10) salesScore += 6;  // 10-20% below = good
    else if (soldData.percentBelowMedian >= 5) salesScore += 3;   // 5-10% below = OK
    else if (soldData.percentBelowMedian < 0) salesScore -= 2;    // Above market = bad
  }
  breakdown["Comparable Sales"] = Math.max(0, Math.min(25, salesScore));

  // 4. Area Quality (0–10)
  let areaScore = 0;
  if (areaQuality.postcodeValid) areaScore += 3;
  if (areaQuality.isUrban) areaScore += 3;                        // Urban = better FTB market
  if (areaQuality.region) {
    // Yorkshire, North West, Midlands etc. — strong FTB markets
    const goodRegions = ["yorkshire", "west midlands", "east midlands", "north west", "east of england", "south east", "south west"];
    if (goodRegions.some(r => (areaQuality.region ?? "").toLowerCase().includes(r))) areaScore += 2;
  }
  if (crime.crimeLevel !== "high") areaScore += 2;               // Low crime = owner-occupier proxy
  breakdown["Area Quality"] = Math.min(10, areaScore);

  // 5. Market Signals (0–10)
  let market = 0;
  if (marketSignals.priceReduced) market += 5;
  if (marketSignals.isStale) market += 3;
  if (marketSignals.reductionPercent && marketSignals.reductionPercent >= 5) market += 2;
  if (marketSignals.daysOnMarket !== null && marketSignals.daysOnMarket >= 60) market += 2;
  breakdown["Market Signals"] = Math.min(10, market);

  // 6. Listing Analysis / AI (0–20)
  breakdown["Listing Analysis"] = Math.min(20, aiAnalysis.aiScore);

  const total = Math.min(100, Object.values(breakdown).reduce((a, b) => a + b, 0));

  const grade = total >= 80 ? "A" : total >= 65 ? "B" : total >= 50 ? "C" : total >= 35 ? "D" : "F";

  return { total, breakdown, grade, maxBreakdown };
}

// ─── Main SSE route ────────────────────────────────────────────────────────

router.post("/ai-search", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const { query, max_price, min_beds } = req.body as {
    query?: string;
    max_price?: number;
    min_beds?: number;
  };

  if (!query) {
    sendEvent(res, { type: "error", message: "query is required" });
    res.end();
    return;
  }

  try {
    // 1. Parse query
    sendEvent(res, { type: "progress", step: "parsing", message: `Interpreting: "${query}"...` });
    const parsed = await parseSearchQuery(query);
    req.log.info({ parsed }, "Parsed AI search query");

    sendEvent(res, {
      type: "progress",
      step: "parsed",
      message: `Searching ${parsed.location} within ${parsed.radius_miles} miles...`,
      parsed,
    });

    // 2. Autocomplete location
    let identifier: string | null = null;
    try {
      const acRes = await fetch(`${RAPIDAPI_BASE}/auto-complete?location=${encodeURIComponent(parsed.location)}`, { headers: rapidHeaders() });
      const acData = await acRes.json() as any;
      const items = (acData.data ?? []) as any[];
      if (items.length > 0) identifier = items[0].locationIdentifier;
    } catch (err) {
      req.log.warn({ err }, "Autocomplete failed");
    }

    if (!identifier) {
      sendEvent(res, { type: "error", message: `Could not find location: ${parsed.location}` });
      res.end();
      return;
    }

    // 3. Fetch listings from Rightmove
    sendEvent(res, { type: "progress", step: "fetching", message: "Fetching live listings from Rightmove..." });

    const params = new URLSearchParams({ identifier, search_radius: String(parsed.radius_miles ?? 20) });
    const maxPrice = max_price ?? parsed.max_price;
    const minBeds = min_beds ?? parsed.min_beds ?? 2;
    if (maxPrice) params.set("max_price", String(maxPrice));
    if (minBeds) params.set("min_bedroom", String(minBeds));
    params.set("max_bedroom", "3");
    params.set("sort_by", "1");

    const searchRes = await fetch(`${RAPIDAPI_BASE}/buy/property-for-sale?${params}`, { headers: rapidHeaders() });
    const searchData = await searchRes.json() as any;

    const rawProps = Array.isArray(searchData.data) ? searchData.data : Object.values(searchData.data ?? {});

    if (!rawProps.length) {
      sendEvent(res, { type: "done", total: 0, message: "No properties found for these criteria." });
      res.end();
      return;
    }

    const properties = rawProps.slice(0, 15).map((p: any) => ({
      id: p.id,
      address: p.displayAddress,
      price: p.price?.amount ?? null,
      price_display: p.price?.displayPrices?.[0]?.displayPrice ?? null,
      bedrooms: p.bedrooms ?? null,
      bathrooms: p.bathrooms ?? null,
      property_type: p.propertySubType ?? p.propertyTypeFullDescription ?? null,
      summary: p.summary ?? null,
      image_url: p.images?.[0]?.srcUrl ?? null,
      listing_url: p.propertyUrl ? `https://www.rightmove.co.uk${p.propertyUrl}` : null,
      agent: p.customer?.branchDisplayName ?? null,
      added_or_reduced: p.addedOrReduced ?? null,
      location: p.location ?? null,
    }));

    // Hard disqualifiers — auto-exclude
    const EXCLUDE_KEYWORDS = ["subsidence", "structural issues", "cash buyers only", "cash only buyers", "underpinning", "section 20"];
    const filteredProps = properties.filter(p => {
      const text = (p.summary ?? "").toLowerCase();
      return !EXCLUDE_KEYWORDS.some(kw => text.includes(kw));
    });

    sendEvent(res, {
      type: "progress",
      step: "enriching",
      message: `${filteredProps.length} listings passed hard filters. Running full scoring (crime, OSM, Land Registry, AI)...`,
    });

    const results: any[] = [];

    await batchProcess(
      filteredProps,
      async (property) => {
        const postcode = extractPostcode(property.address);
        const marketSignals = parseMarketSignals(property.added_or_reduced, property.price);

        // Parallel: geocode + postcode info + sold prices
        const [coords, areaQuality, soldData] = await Promise.all([
          geocode(property.address),
          getAreaQuality(postcode),
          getComparableSales(postcode, property.price),
        ]);

        let amenities: AmenityResult = {
          hasSupermarketWithin2km: false, hasPrimarySchoolWithin1_5km: false,
          hasHospitalWithin8km: false, hasShopsWithin2km: false,
          hasTownCentreWithin2km: false, nearestABRoadKm: null, nearestMotorwayKm: null,
        };
        let crime = { crimeCount: 0, crimeLevel: "medium" as const };

        if (coords) {
          const [amenitiesResult, crimeResult] = await Promise.all([
            queryAmenities(coords.lat, coords.lng),
            getCrimeData(coords.lat, coords.lng),
          ]);
          amenities = amenitiesResult;
          crime = crimeResult;
        }

        const aiAnalysis = await analyseListingWithAI(property);
        const { total, breakdown, grade, maxBreakdown } = computeScore(
          property, amenities, crime, soldData, areaQuality, aiAnalysis, marketSignals
        );

        const enriched = {
          ...property,
          postcode,
          coords,
          amenities,
          crime,
          soldData,
          areaQuality,
          aiAnalysis,
          marketSignals,
          score: total,
          scoreBreakdown: breakdown,
          maxBreakdown,
          grade,
        };

        results.push(enriched);
        sendEvent(res, { type: "property", data: enriched });
        return enriched;
      },
      { concurrency: 2, retries: 2 }
    );

    results.sort((a, b) => b.score - a.score);

    sendEvent(res, {
      type: "done",
      total: results.length,
      topScore: results[0]?.score ?? 0,
      message: `Scored ${results.length} properties. Best: ${results[0]?.address ?? "N/A"} (${results[0]?.score ?? 0}/100)`,
    });

    res.end();
  } catch (err: any) {
    req.log.error({ err }, "AI search error");
    sendEvent(res, { type: "error", message: err?.message ?? "AI search failed" });
    res.end();
  }
});

export default router;
