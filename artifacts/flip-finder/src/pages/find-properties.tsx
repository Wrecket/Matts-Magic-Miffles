import { useState, useEffect, useRef } from "react";
import { useListKeywords, useCreateProperty, getListPropertiesQueryKey, getGetPropertyStatsQueryKey, getGetTopDealsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Loader2, Search, SlidersHorizontal, Bed, Bath, MapPin,
  ExternalLink, Plus, CheckCircle2, ImageOff, ToggleLeft, ToggleRight
} from "lucide-react";
import { formatCurrency } from "@/lib/format";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const MAX_PRICE_OPTIONS = [
  { label: "No max", value: "none" },
  { label: "£75,000", value: "75000" },
  { label: "£100,000", value: "100000" },
  { label: "£125,000", value: "125000" },
  { label: "£150,000", value: "150000" },
  { label: "£175,000", value: "175000" },
  { label: "£200,000", value: "200000" },
  { label: "£250,000", value: "250000" },
  { label: "£300,000", value: "300000" },
  { label: "£350,000", value: "350000" },
  { label: "£400,000", value: "400000" },
  { label: "£500,000", value: "500000" },
  { label: "£750,000", value: "750000" },
];

const MIN_PRICE_OPTIONS = [
  { label: "No min", value: "none" },
  { label: "£50,000", value: "50000" },
  { label: "£75,000", value: "75000" },
  { label: "£100,000", value: "100000" },
  { label: "£125,000", value: "125000" },
  { label: "£150,000", value: "150000" },
  { label: "£175,000", value: "175000" },
  { label: "£200,000", value: "200000" },
  { label: "£250,000", value: "250000" },
  { label: "£300,000", value: "300000" },
];

const BED_OPTIONS = [
  { label: "Any", value: "none" },
  { label: "1+", value: "1" },
  { label: "2+", value: "2" },
  { label: "3+", value: "3" },
  { label: "4+", value: "4" },
];

const RADIUS_OPTIONS = [
  { label: "This area only", value: "0.0" },
  { label: "Within ¼ mile", value: "0.25" },
  { label: "Within ½ mile", value: "0.5" },
  { label: "Within 1 mile", value: "1.0" },
  { label: "Within 3 miles", value: "3.0" },
  { label: "Within 5 miles", value: "5.0" },
  { label: "Within 10 miles", value: "10.0" },
  { label: "Within 20 miles", value: "20.0" },
  { label: "Within 30 miles", value: "30.0" },
];

const ADDED_OPTIONS = [
  { label: "Anytime", value: "none" },
  { label: "Last 24 hours", value: "1" },
  { label: "Last 3 days", value: "3" },
  { label: "Last 7 days", value: "7" },
  { label: "Last 14 days", value: "14" },
];

const PROP_TYPE_OPTIONS = [
  { label: "Any type", value: "none" },
  { label: "Detached", value: "Detached" },
  { label: "Semi-detached", value: "SemiDetached" },
  { label: "Terraced", value: "Terraced" },
  { label: "Flat / Apartment", value: "Flat" },
  { label: "Bungalow", value: "Bungalow" },
  { label: "Land", value: "Land" },
];

type AutocompleteItem = { displayName: string; locationIdentifier: string; type: string };
type PropertyResult = {
  id: number;
  address: string;
  price: number | null;
  price_display: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  property_type: string | null;
  summary: string | null;
  image_url: string | null;
  listing_url: string | null;
  agent: string | null;
  added_or_reduced: string | null;
};

export default function FindProperties() {
  const { data: keywords } = useListKeywords();
  const createProperty = useCreateProperty();
  const queryClient = useQueryClient();

  const [locationInput, setLocationInput] = useState("");
  const [selectedLocation, setSelectedLocation] = useState<AutocompleteItem | null>(null);
  const [autocompleteResults, setAutocompleteResults] = useState<AutocompleteItem[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [autocompleteLoading, setAutocompleteLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [minPrice, setMinPrice] = useState("none");
  const [maxPrice, setMaxPrice] = useState("250000");
  const [minBeds, setMinBeds] = useState("2");
  const [radius, setRadius] = useState("1.0");
  const [propType, setPropType] = useState("none");
  const [addedToSite, setAddedToSite] = useState("none");
  const [hasGarden, setHasGarden] = useState(false);
  const [activeKeywords, setActiveKeywords] = useState<Set<number>>(new Set());

  const [results, setResults] = useState<PropertyResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [savingId, setSavingId] = useState<number | null>(null);

  const enabledKeywords = keywords?.filter(k => k.enabled) ?? [];
  const selectedTerms = enabledKeywords.filter(k => activeKeywords.has(k.id)).map(k => k.term);

  const categories = ["condition", "opportunity", "seller", "planning", "custom"];
  const groupedKeywords = categories.reduce((acc, cat) => {
    acc[cat] = enabledKeywords.filter(k => k.category === cat);
    return acc;
  }, {} as Record<string, typeof enabledKeywords>);

  useEffect(() => {
    if (!locationInput || locationInput.length < 2) {
      setAutocompleteResults([]);
      setShowDropdown(false);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setAutocompleteLoading(true);
      try {
        const res = await fetch(`${BASE}/api/property-search/autocomplete?location=${encodeURIComponent(locationInput)}`);
        const data = await res.json();
        setAutocompleteResults(data);
        setShowDropdown(true);
      } catch {
        // ignore
      } finally {
        setAutocompleteLoading(false);
      }
    }, 350);
  }, [locationInput]);

  const doSearch = async (pageNum = 0) => {
    if (!selectedLocation) return;
    setSearching(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        identifier: selectedLocation.locationIdentifier,
        search_radius: radius,
        page: pageNum.toString(),
      });
      if (minPrice !== "none") params.set("min_price", minPrice);
      if (maxPrice !== "none") params.set("max_price", maxPrice);
      if (minBeds !== "none") params.set("min_bedroom", minBeds);
      if (propType !== "none") params.set("property_type", propType);
      if (addedToSite !== "none") params.set("added_to_site", addedToSite);
      if (hasGarden) params.set("has_garden", "true");
      if (selectedTerms.length > 0) params.set("keywords", selectedTerms.join(","));

      const res = await fetch(`${BASE}/api/property-search/for-sale?${params}`);
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setResults(pageNum === 1 ? data.properties : (prev: PropertyResult[]) => [...prev, ...data.properties]);
      setTotal(data.total);
      setPage(pageNum);
      setSearched(true);
    } catch (e: any) {
      setError(e.message ?? "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const handleSaveToTracker = (prop: PropertyResult) => {
    setSavingId(prop.id);
    createProperty.mutate(
      {
        data: {
          address: prop.address,
          location: prop.address,
          asking_price: prop.price ?? undefined,
          listing_url: prop.listing_url ?? undefined,
          bedrooms: prop.bedrooms ?? undefined,
          bathrooms: prop.bathrooms ?? undefined,
          status: "saved",
          notes: prop.summary ?? undefined,
          image_url: prop.image_url,
        } as any
      },
      {
        onSuccess: () => {
          setSavedIds(prev => new Set(prev).add(prop.id));
          queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetPropertyStatsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetTopDealsQueryKey() });
        },
        onSettled: () => setSavingId(null),
      }
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight">Find Properties</h1>
        <p className="text-muted-foreground mt-1">Live Rightmove listings, filtered by your criteria. Save deals straight to your tracker.</p>
      </div>

      {/* Filter panel */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <SlidersHorizontal className="w-4 h-4 text-primary" />
            Search Criteria
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Location autocomplete */}
          <div className="space-y-1.5 relative">
            <Label>Location <span className="text-destructive">*</span></Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Type a city, town, or postcode..."
                value={locationInput}
                onChange={e => {
                  setLocationInput(e.target.value);
                  setSelectedLocation(null);
                }}
                onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
              />
              {autocompleteLoading && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </div>
            {showDropdown && autocompleteResults.length > 0 && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-card border border-border rounded-md shadow-lg overflow-hidden">
                {autocompleteResults.slice(0, 8).map((item, i) => (
                  <button
                    key={i}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-secondary transition-colors border-b border-border/50 last:border-0"
                    onMouseDown={() => {
                      setSelectedLocation(item);
                      setLocationInput(item.displayName);
                      setShowDropdown(false);
                    }}
                  >
                    <span className="font-medium">{item.displayName}</span>
                    <span className="text-xs text-muted-foreground ml-2">{item.type}</span>
                  </button>
                ))}
              </div>
            )}
            {selectedLocation && (
              <p className="text-xs text-primary flex items-center gap-1 mt-1">
                <MapPin className="w-3 h-3" /> {selectedLocation.displayName} selected
              </p>
            )}
          </div>

          {/* Filter row */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Min Price</Label>
              <Select value={minPrice} onValueChange={setMinPrice}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{MIN_PRICE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Max Price</Label>
              <Select value={maxPrice} onValueChange={setMaxPrice}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{MAX_PRICE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Min Beds</Label>
              <Select value={minBeds} onValueChange={setMinBeds}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{BED_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Radius</Label>
              <Select value={radius} onValueChange={setRadius}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{RADIUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Property Type</Label>
              <Select value={propType} onValueChange={setPropType}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{PROP_TYPE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Added</Label>
              <Select value={addedToSite} onValueChange={setAddedToSite}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{ADDED_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          {/* Keywords + Garden toggle */}
          <div className="space-y-3">
            {enabledKeywords.length > 0 && (
              <div>
                <Label className="text-xs mb-2 block">Keywords <span className="text-muted-foreground font-normal">(click to include in search)</span></Label>
                <div className="space-y-2">
                  {categories.map(cat => {
                    const kws = groupedKeywords[cat];
                    if (!kws.length) return null;
                    return (
                      <div key={cat} className="flex flex-wrap gap-2 items-center">
                        <span className="text-xs text-muted-foreground capitalize w-16 shrink-0">{cat}</span>
                        {kws.map(k => {
                          const active = activeKeywords.has(k.id);
                          return (
                            <button
                              key={k.id}
                              onClick={() => setActiveKeywords(prev => { const n = new Set(prev); active ? n.delete(k.id) : n.add(k.id); return n; })}
                              className={`px-2.5 py-0.5 rounded-full text-xs font-medium border transition-all ${active ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-muted-foreground border-border hover:border-primary/50"}`}
                            >
                              {k.label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <button
                onClick={() => setHasGarden(v => !v)}
                className="flex items-center gap-2 text-sm"
              >
                {hasGarden ? <ToggleRight className="w-5 h-5 text-primary" /> : <ToggleLeft className="w-5 h-5 text-muted-foreground" />}
                <span className={hasGarden ? "text-primary font-medium" : "text-muted-foreground"}>Has garden / outdoor space</span>
              </button>

              <Button
                onClick={() => { setResults([]); doSearch(1); }}
                disabled={!selectedLocation || searching}
                size="sm"
                className="gap-2"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Search Rightmove
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      {searched && !searching && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            <span className="text-foreground font-semibold">{total.toLocaleString()}</span> properties found
            {selectedTerms.length > 0 && <span className="ml-2">matching: <span className="text-primary">{selectedTerms.join(", ")}</span></span>}
          </p>
        </div>
      )}

      {searching && results.length === 0 && (
        <div className="flex justify-center py-16">
          <div className="text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
            <p className="text-sm text-muted-foreground">Searching Rightmove...</p>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {results.map(prop => {
            const saved = savedIds.has(prop.id);
            const saving = savingId === prop.id;
            return (
              <Card key={prop.id} className="overflow-hidden flex flex-col hover:border-primary/40 transition-all">
                {/* Image */}
                <div className="relative h-44 bg-secondary shrink-0">
                  {prop.image_url ? (
                    <img src={prop.image_url} alt={prop.address} className="w-full h-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                      <ImageOff className="w-8 h-8 mb-2 opacity-30" />
                      <span className="text-xs opacity-40">No image</span>
                    </div>
                  )}
                  {prop.added_or_reduced && (
                    <div className="absolute top-2 left-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-black/60 text-white backdrop-blur-sm">
                        {prop.added_or_reduced}
                      </span>
                    </div>
                  )}
                  {prop.property_type && (
                    <div className="absolute top-2 right-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-black/60 text-white backdrop-blur-sm">
                        {prop.property_type}
                      </span>
                    </div>
                  )}
                </div>

                <CardContent className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <p className="font-bold text-sm leading-snug">{prop.address}</p>
                    {prop.agent && <p className="text-xs text-muted-foreground mt-0.5">{prop.agent}</p>}
                  </div>

                  <div className="text-xl font-mono font-bold text-primary">
                    {prop.price_display ?? (prop.price ? formatCurrency(prop.price) : "POA")}
                  </div>

                  <div className="flex gap-3 text-sm text-muted-foreground">
                    {prop.bedrooms != null && (
                      <span className="flex items-center gap-1"><Bed className="w-3.5 h-3.5" />{prop.bedrooms}</span>
                    )}
                    {prop.bathrooms != null && (
                      <span className="flex items-center gap-1"><Bath className="w-3.5 h-3.5" />{prop.bathrooms}</span>
                    )}
                  </div>

                  {prop.summary && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{prop.summary}</p>
                  )}

                  <div className="flex gap-2 mt-auto pt-1">
                    <Button
                      size="sm"
                      className="flex-1 gap-1.5 text-xs h-8"
                      onClick={() => handleSaveToTracker(prop)}
                      disabled={saved || saving}
                      variant={saved ? "secondary" : "default"}
                    >
                      {saving ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : saved ? (
                        <><CheckCircle2 className="w-3 h-3" /> Saved</>
                      ) : (
                        <><Plus className="w-3 h-3" /> Save to Tracker</>
                      )}
                    </Button>
                    {prop.listing_url && (
                      <a href={prop.listing_url} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline" className="h-8 px-2.5">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Button>
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {searched && results.length > 0 && results.length < total && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            onClick={() => doSearch(page + 1)}

            disabled={searching}
            className="gap-2"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Load more ({(total - results.length).toLocaleString()} remaining)
          </Button>
        </div>
      )}

      {searched && !searching && results.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed border-border rounded-lg">
          <Search className="w-10 h-10 text-muted-foreground/30 mb-3" />
          <p className="text-muted-foreground">No properties found for these criteria.</p>
          <p className="text-xs text-muted-foreground mt-1">Try widening the radius, adjusting the price range, or removing keyword filters.</p>
        </div>
      )}
    </div>
  );
}
