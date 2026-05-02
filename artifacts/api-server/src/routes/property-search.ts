import { Router, type IRouter } from "express";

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

router.get("/property-search/autocomplete", async (req, res) => {
  const { location } = req.query as { location?: string };
  if (!location) {
    res.status(400).json({ error: "location is required" });
    return;
  }
  try {
    const url = `${RAPIDAPI_BASE}/auto-complete?location=${encodeURIComponent(location)}`;
    const upstream = await fetch(url, { headers: rapidHeaders() });
    const json = await upstream.json() as any;
    const items = (json.data ?? []) as any[];
    res.json(items.map((item: any) => ({
      displayName: item.displayName,
      locationIdentifier: item.locationIdentifier,
      type: item.type,
    })));
  } catch (err) {
    req.log.error({ err }, "autocomplete error");
    res.status(500).json({ error: "Failed to fetch autocomplete results" });
  }
});

router.get("/property-search/for-sale", async (req, res) => {
  const {
    identifier,
    min_price,
    max_price,
    min_bedroom,
    max_bedroom,
    property_type,
    keywords,
    has_garden,
    search_radius,
    added_to_site,
    page,
    sort_by,
  } = req.query as Record<string, string>;

  if (!identifier) {
    res.status(400).json({ error: "identifier is required" });
    return;
  }

  try {
    const params = new URLSearchParams({ identifier });
    if (min_price && min_price !== "none") params.set("min_price", min_price);
    if (max_price && max_price !== "none") params.set("max_price", max_price);
    if (min_bedroom && min_bedroom !== "none") params.set("min_bedroom", min_bedroom);
    if (max_bedroom && max_bedroom !== "none") params.set("max_bedroom", max_bedroom);
    if (property_type && property_type !== "none") params.set("property_type", property_type);
    if (keywords) params.set("keywords", keywords);
    if (has_garden === "true") params.set("has_garden", "true");
    if (search_radius) params.set("search_radius", search_radius);
    if (added_to_site) params.set("added_to_site", added_to_site);
    if (page) {
      const pageNum = parseInt(page, 10);
      params.set("index", String(Math.max(1, pageNum)));
    }
    if (sort_by) params.set("sort_by", sort_by);

    const url = `${RAPIDAPI_BASE}/buy/property-for-sale?${params.toString()}`;
    const upstream = await fetch(url, { headers: rapidHeaders() });
    const json = await upstream.json() as any;

    const rawProps = Array.isArray(json.data)
      ? json.data
      : Object.values(json.data ?? {});

    const properties = rawProps.map((p: any) => ({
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

    res.json({
      properties,
      total: json.totalResultCount ?? 0,
      page: json.currentPage ?? 0,
      per_page: json.resultsPerPage ?? 25,
    });
  } catch (err) {
    req.log.error({ err }, "property search error");
    res.status(500).json({ error: "Failed to fetch property listings" });
  }
});

export default router;
