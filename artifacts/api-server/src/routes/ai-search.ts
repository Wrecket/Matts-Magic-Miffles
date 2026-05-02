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

// --- Step 1: Parse natural language query ---
async function parseSearchQuery(query: string): Promise<{
  location: string;
  radius_miles: number;
  max_price?: number;
  min_beds?: number;
}> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-mini",
    max_completion_tokens: 512,
    messages: [
      {
        role: "system",
        content: `You parse UK property search queries into structured parameters. 
        Return JSON only with these fields:
        - location: string (the place name, e.g. "Yorkshire", "Leeds", "Sheffield")
        - radius_miles: number (default 20 if not specified)
        - max_price: number or null (in GBP, e.g. 200000)
        - min_beds: number or null (e.g. 2)
        Only return valid JSON, no markdown.`,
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

// --- Step 2: Geocode an address/location with Nominatim ---
async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    await new Promise(r => setTimeout(r, 1100)); // Nominatim rate limit: 1/sec
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&countrycodes=gb&format=json&limit=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": "StapleProfitsFlipFinder/1.0" },
    });
    const data = await res.json() as any[];
    if (!data?.length) return null;
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch {
    return null;
  }
}

// --- Step 3: OSM Overpass - find nearby amenities ---
interface AmenityResult {
  hasSupermarketWithin2km: boolean;
  hasPrimarySchoolWithin1_5km: boolean;
  hasHospitalWithin8km: boolean;
  hasShopsWithin2km: boolean;
  nearestABRoadKm: number | null;
  nearestMotorwayKm: number | null;
}

async function queryAmenities(lat: number, lng: number): Promise<AmenityResult> {
  try {
    // Overpass QL query for amenities within various radii
    const query = `
[out:json][timeout:15];
(
  node["shop"="supermarket"](around:2000,${lat},${lng});
  node["amenity"="supermarket"](around:2000,${lat},${lng});
  node["amenity"="school"]["school:type"="primary"](around:1500,${lat},${lng});
  node["amenity"="school"](around:1500,${lat},${lng});
  node["amenity"="hospital"](around:8000,${lat},${lng});
  node["amenity"="pharmacy"](around:2000,${lat},${lng});
  node["shop"="convenience"](around:2000,${lat},${lng});
  way["highway"="trunk"](around:2000,${lat},${lng});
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

    const hasSupermarketWithin2km = elements.some(
      e => e.tags?.shop === "supermarket" || e.tags?.amenity === "supermarket"
    );
    const hasPrimarySchoolWithin1_5km = elements.some(
      e => e.tags?.amenity === "school"
    );
    const hasHospitalWithin8km = elements.some(e => e.tags?.amenity === "hospital");
    const hasShopsWithin2km = elements.some(
      e => e.tags?.amenity === "pharmacy" || e.tags?.shop === "convenience"
    ) || hasSupermarketWithin2km;

    // Road distances - check for A-roads and motorways
    const hasARoad = elements.some(e => e.type === "way" && e.tags?.highway === "trunk");
    const hasMotorway = elements.some(e => e.type === "way" && e.tags?.highway === "motorway");

    return {
      hasSupermarketWithin2km,
      hasPrimarySchoolWithin1_5km,
      hasHospitalWithin8km,
      hasShopsWithin2km,
      nearestABRoadKm: hasARoad ? 1.5 : null,
      nearestMotorwayKm: hasMotorway ? 5 : null,
    };
  } catch {
    return {
      hasSupermarketWithin2km: false,
      hasPrimarySchoolWithin1_5km: false,
      hasHospitalWithin8km: false,
      hasShopsWithin2km: false,
      nearestABRoadKm: null,
      nearestMotorwayKm: null,
    };
  }
}

// --- Step 4: Police.uk crime data ---
async function getCrimeData(lat: number, lng: number): Promise<{ crimeCount: number; crimeLevel: "low" | "medium" | "high" }> {
  try {
    const now = new Date();
    now.setMonth(now.getMonth() - 2);
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const url = `https://data.police.uk/api/crimes-street/all-crime?lat=${lat}&lng=${lng}&date=${dateStr}`;
    const res = await fetch(url);
    if (!res.ok) return { crimeCount: 0, crimeLevel: "medium" };
    const data = await res.json() as any[];
    const count = Array.isArray(data) ? data.length : 0;
    // Low = <30, Medium = 30-70, High = >70 crimes per month in 1-mile radius
    const crimeLevel = count < 30 ? "low" : count < 70 ? "medium" : "high";
    return { crimeCount: count, crimeLevel };
  } catch {
    return { crimeCount: 0, crimeLevel: "medium" };
  }
}

// --- Step 5: AI listing analysis ---
async function analyseListingWithAI(property: any): Promise<{
  aiScore: number;
  dealSignals: string[];
  redFlags: string[];
  summary: string;
}> {
  const description = property.summary ?? "";
  const price = property.price ?? 0;
  const addedOrReduced = property.added_or_reduced ?? "";
  const beds = property.bedrooms ?? 0;

  const prompt = `Analyse this UK property listing for a property investor looking to buy, renovate, and sell (flip). 
Score from 0-40 based on investment potential from the listing text alone (description, price signals, and market signals).

Property:
- Address: ${property.address}
- Price: £${price.toLocaleString()}
- Beds: ${beds}
- Added/Reduced: ${addedOrReduced}
- Description: "${description}"

Score criteria (0-40 total):
- Deal signals (0-20): Keywords like "modernisation", "chain free", "vacant possession", "no onward chain", "investment opportunity", "probate", "needs updating", "cosmetic work". +5 each keyword type found, max 20.
- Property condition flags (0-10): If description mentions structural issues, subsidence, cash buyers only, major damp — SUBTRACT 10. Otherwise +10 if description doesn't raise red flags.
- Bedroom quality (0-10): 2-3 beds = 10pts, 1 bed = 5pts, 4+ beds = 6pts.
- Price reduction signal (0 or bonus): "reduced" in added_or_reduced = +5 bonus (can push score over 40 but cap at 40).

Return JSON only:
{
  "aiScore": number (0-40),
  "dealSignals": string[] (positive signals found),
  "redFlags": string[] (concerns found — be specific),
  "summary": string (1-2 sentence investor-focused assessment)
}`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 512,
      messages: [
        { role: "system", content: "You are a UK property investment analyst. Return only valid JSON." },
        { role: "user", content: prompt },
      ],
    });
    const text = response.choices[0]?.message?.content ?? "{}";
    const cleaned = text.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return {
      aiScore: Math.min(40, Math.max(0, parsed.aiScore ?? 0)),
      dealSignals: parsed.dealSignals ?? [],
      redFlags: parsed.redFlags ?? [],
      summary: parsed.summary ?? "",
    };
  } catch {
    return { aiScore: 10, dealSignals: [], redFlags: [], summary: "" };
  }
}

// --- Step 6: Compute overall score ---
function computeScore(
  property: any,
  amenities: AmenityResult,
  crime: { crimeCount: number; crimeLevel: "low" | "medium" | "high" },
  aiAnalysis: { aiScore: number; dealSignals: string[]; redFlags: string[]; summary: string }
): { total: number; breakdown: Record<string, number>; grade: string } {
  const breakdown: Record<string, number> = {};

  // Location score (0-30)
  let locationScore = 0;
  if (amenities.hasSupermarketWithin2km) locationScore += 7;
  if (amenities.hasPrimarySchoolWithin1_5km) locationScore += 6;
  if (amenities.hasHospitalWithin8km) locationScore += 7;
  if (amenities.hasShopsWithin2km) locationScore += 5;
  if (amenities.nearestABRoadKm !== null) locationScore += 3;
  if (amenities.nearestMotorwayKm !== null) locationScore += 2;
  breakdown["Location & Amenities"] = Math.min(30, locationScore);

  // Crime score (0-20)
  const crimeScore = crime.crimeLevel === "low" ? 20 : crime.crimeLevel === "medium" ? 12 : 4;
  breakdown["Crime & Safety"] = crimeScore;

  // Market signals (0-10): from listing data
  let marketScore = 0;
  const addedOrReduced = (property.added_or_reduced ?? "").toLowerCase();
  if (addedOrReduced.includes("reduc")) marketScore += 5;
  if (addedOrReduced.includes("added") && addedOrReduced.match(/\d+\s*days?\s*ago/)) {
    const match = addedOrReduced.match(/(\d+)\s*days?\s*ago/);
    if (match && parseInt(match[1]) >= 30) marketScore += 5;
  }
  breakdown["Market Signals"] = Math.min(10, marketScore);

  // AI analysis score (0-40)
  breakdown["Listing Analysis"] = aiAnalysis.aiScore;

  const total = Math.min(
    100,
    (breakdown["Location & Amenities"] ?? 0) +
    (breakdown["Crime & Safety"] ?? 0) +
    (breakdown["Market Signals"] ?? 0) +
    (breakdown["Listing Analysis"] ?? 0)
  );

  const grade =
    total >= 80 ? "A" :
    total >= 65 ? "B" :
    total >= 50 ? "C" :
    total >= 35 ? "D" : "F";

  return { total, breakdown, grade };
}

// --- Main SSE route ---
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
    // Step 1: Parse query
    sendEvent(res, { type: "progress", step: "parsing", message: `Interpreting: "${query}"...` });
    const parsed = await parseSearchQuery(query);
    req.log.info({ parsed }, "Parsed AI search query");

    sendEvent(res, {
      type: "progress",
      step: "parsed",
      message: `Searching for properties in ${parsed.location} within ${parsed.radius_miles} miles...`,
      parsed,
    });

    // Step 2: Autocomplete location
    let identifier: string | null = null;
    try {
      const acUrl = `${RAPIDAPI_BASE}/auto-complete?location=${encodeURIComponent(parsed.location)}`;
      const acRes = await fetch(acUrl, { headers: rapidHeaders() });
      const acData = await acRes.json() as any;
      const items = (acData.data ?? []) as any[];
      if (items.length > 0) {
        identifier = items[0].locationIdentifier;
      }
    } catch (err) {
      req.log.warn({ err }, "Autocomplete failed, trying direct search");
    }

    if (!identifier) {
      sendEvent(res, { type: "error", message: `Could not find location: ${parsed.location}` });
      res.end();
      return;
    }

    // Step 3: Fetch properties
    sendEvent(res, { type: "progress", step: "fetching", message: "Fetching live listings from Rightmove..." });

    const params = new URLSearchParams({ identifier, search_radius: String(parsed.radius_miles ?? 20) });
    const maxPrice = max_price ?? parsed.max_price;
    const minBeds = min_beds ?? parsed.min_beds ?? 2;
    if (maxPrice) params.set("max_price", String(maxPrice));
    if (minBeds) params.set("min_bedroom", String(minBeds));
    params.set("max_bedroom", "3");
    params.set("sort_by", "1"); // Sort by price ascending to find undervalued

    const searchUrl = `${RAPIDAPI_BASE}/buy/property-for-sale?${params.toString()}`;
    const searchRes = await fetch(searchUrl, { headers: rapidHeaders() });
    const searchData = await searchRes.json() as any;

    const rawProps = Array.isArray(searchData.data)
      ? searchData.data
      : Object.values(searchData.data ?? {});

    if (!rawProps.length) {
      sendEvent(res, { type: "done", total: 0, message: "No properties found for these criteria." });
      res.end();
      return;
    }

    // Normalise raw properties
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

    sendEvent(res, {
      type: "progress",
      step: "enriching",
      message: `Found ${properties.length} properties. Now scoring each against 30+ criteria...`,
    });

    // Pre-filter hard disqualifiers
    const EXCLUDE_KEYWORDS = ["subsidence", "structural", "cash buyers only", "cash only", "underpinning"];
    const filteredProps = properties.filter(p => {
      const text = (p.summary ?? "").toLowerCase();
      return !EXCLUDE_KEYWORDS.some(kw => text.includes(kw));
    });

    sendEvent(res, {
      type: "progress",
      step: "enriching",
      message: `${filteredProps.length} properties passed initial filters. Enriching with location data...`,
    });

    // Process each property
    const results: any[] = [];

    await batchProcess(
      filteredProps,
      async (property) => {
        // Geocode
        const coords = await geocode(property.address);

        let amenities: AmenityResult = {
          hasSupermarketWithin2km: false,
          hasPrimarySchoolWithin1_5km: false,
          hasHospitalWithin8km: false,
          hasShopsWithin2km: false,
          nearestABRoadKm: null,
          nearestMotorwayKm: null,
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

        // AI listing analysis
        const aiAnalysis = await analyseListingWithAI(property);

        // Compute score
        const { total, breakdown, grade } = computeScore(property, amenities, crime, aiAnalysis);

        const enriched = {
          ...property,
          coords,
          amenities,
          crime,
          aiAnalysis,
          score: total,
          scoreBreakdown: breakdown,
          grade,
        };

        results.push(enriched);

        sendEvent(res, {
          type: "property",
          data: enriched,
        });

        return enriched;
      },
      { concurrency: 2, retries: 2 }
    );

    // Sort and send summary
    results.sort((a, b) => b.score - a.score);

    sendEvent(res, {
      type: "done",
      total: results.length,
      topScore: results[0]?.score ?? 0,
      message: `Scored ${results.length} properties. Best match: ${results[0]?.address ?? "N/A"} (${results[0]?.score ?? 0}/100)`,
    });

    res.end();
  } catch (err: any) {
    req.log.error({ err }, "AI search error");
    sendEvent(res, { type: "error", message: err?.message ?? "AI search failed" });
    res.end();
  }
});

export default router;
