import { useState } from "react";
import { useListKeywords } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, ExternalLink, SlidersHorizontal, ToggleLeft, ToggleRight, Home } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const RIGHTMOVE_LOCATION_IDS: Record<string, string> = {
  "leeds": "REGION%5E274",
  "sheffield": "REGION%5E1114",
  "bradford": "REGION%5E60",
  "harrogate": "REGION%5E226",
  "york": "REGION%5E1391",
  "wakefield": "REGION%5E1324",
  "hull": "REGION%5E250",
  "huddersfield": "REGION%5E248",
  "manchester": "REGION%5E904",
  "liverpool": "REGION%5E302",
  "birmingham": "REGION%5E45",
  "nottingham": "REGION%5E714",
  "derby": "REGION%5E121",
  "leicester": "REGION%5E288",
  "bristol": "REGION%5E64",
  "london": "REGION%5E87490",
  "newcastle": "REGION%5E668",
  "sunderland": "REGION%5E1175",
  "middlesbrough": "REGION%5E482",
  "coventry": "REGION%5E113",
};

const PRICE_OPTIONS = [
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
  { label: "£350,000", value: "350000" },
  { label: "£400,000", value: "400000" },
  { label: "£500,000", value: "500000" },
];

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

const BED_OPTIONS = [
  { label: "Any", value: "none" },
  { label: "1+", value: "1" },
  { label: "2+", value: "2" },
  { label: "3+", value: "3" },
  { label: "4+", value: "4" },
];

const PROPERTY_TYPES = [
  { label: "Any", value: "none" },
  { label: "Houses", value: "houses" },
  { label: "Flats", value: "flats" },
  { label: "Bungalows", value: "bungalows" },
];

function buildRightmoveUrl(params: {
  location: string;
  minPrice: string;
  maxPrice: string;
  minBeds: string;
  propertyType: string;
  keywords: string[];
  includeLand: boolean;
  radius: string;
}): string {
  const loc = params.location.trim().toLowerCase();
  const locationId = RIGHTMOVE_LOCATION_IDS[loc];

  if (!locationId) {
    const encoded = encodeURIComponent(params.location.trim());
    const base = `https://www.rightmove.co.uk/property-for-sale/find.html?searchType=SALE&locationIdentifier=OUTCODE%5E${encoded}`;
    return buildQueryString(base, params);
  }

  const base = `https://www.rightmove.co.uk/property-for-sale/find.html?searchType=SALE&locationIdentifier=${locationId}`;
  return buildQueryString(base, params);
}

function buildQueryString(base: string, params: {
  minPrice: string;
  maxPrice: string;
  minBeds: string;
  propertyType: string;
  keywords: string[];
  includeLand: boolean;
  radius: string;
}): string {
  let url = base;
  if (params.radius) url += `&radius=${params.radius}`;
  if (params.minPrice) url += `&minPrice=${params.minPrice}`;
  if (params.maxPrice) url += `&maxPrice=${params.maxPrice}`;
  if (params.minBeds) url += `&minBedrooms=${params.minBeds}`;
  if (params.propertyType === "houses") url += `&propertyTypes=detached%2Csemi-detached%2Cterraced%2Cbungalow`;
  if (params.propertyType === "flats") url += `&propertyTypes=flat`;
  if (params.propertyType === "bungalows") url += `&propertyTypes=bungalow`;
  if (params.keywords.length > 0) {
    url += `&keywords=${encodeURIComponent(params.keywords.join(" "))}`;
  }
  if (params.includeLand) url += `&mustHave=garden`;
  url += `&sortType=6`;
  return url;
}

function buildZooplaUrl(params: {
  location: string;
  minPrice: string;
  maxPrice: string;
  minBeds: string;
  keywords: string[];
  radius: string;
}): string {
  const loc = params.location.trim().toLowerCase().replace(/\s+/g, "-");
  let url = `https://www.zoopla.co.uk/for-sale/property/${loc}/`;
  const qp: string[] = [];
  if (params.minPrice) qp.push(`price_min=${params.minPrice}`);
  if (params.maxPrice) qp.push(`price_max=${params.maxPrice}`);
  if (params.minBeds) qp.push(`beds_min=${params.minBeds}`);
  if (params.radius) qp.push(`radius=${params.radius}`);
  if (params.keywords.length > 0) qp.push(`q=${encodeURIComponent(params.keywords.join(" "))}`);
  qp.push("results_sort=newest_listings");
  if (qp.length) url += `?${qp.join("&")}`;
  return url;
}

export default function FindProperties() {
  const { data: keywords, isLoading } = useListKeywords();

  const [location, setLocation] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("250000");
  const [minBeds, setMinBeds] = useState("2");
  const [propertyType, setPropertyType] = useState("");
  const [radius, setRadius] = useState("1");
  const [includeLand, setIncludeLand] = useState(false);
  const [activeKeywords, setActiveKeywords] = useState<Set<number>>(new Set());

  const enabledKeywords = keywords?.filter(k => k.enabled) ?? [];
  const selectedTerms = enabledKeywords
    .filter(k => activeKeywords.has(k.id))
    .map(k => k.term);

  const toggleKeyword = (id: number) => {
    setActiveKeywords(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setActiveKeywords(new Set(enabledKeywords.map(k => k.id)));
  const clearAll = () => setActiveKeywords(new Set());

  const searchParams = { location, minPrice, maxPrice, minBeds, propertyType, keywords: selectedTerms, includeLand, radius };
  const rmUrl = location ? buildRightmoveUrl(searchParams) : null;
  const zpUrl = location ? buildZooplaUrl({ location, minPrice, maxPrice, minBeds, keywords: selectedTerms, radius }) : null;

  const categories = ["condition", "opportunity", "seller", "planning", "custom"];
  const groupedKeywords = categories.reduce((acc, cat) => {
    acc[cat] = enabledKeywords.filter(k => k.category === cat);
    return acc;
  }, {} as Record<string, typeof enabledKeywords>);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight">Find Properties</h1>
        <p className="text-muted-foreground mt-1">
          Build a targeted search on Rightmove or Zoopla using your saved keywords and filters.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT — Filters */}
        <div className="lg:col-span-1 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                Search Filters
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Location <span className="text-destructive">*</span></Label>
                <Input
                  placeholder="e.g. Leeds, Sheffield, York..."
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">City, town, or postcode</p>
              </div>

              <div className="space-y-1.5">
                <Label>Radius (miles)</Label>
                <Select value={radius} onValueChange={setRadius}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["0.25","0.5","1","3","5","10","15","20","30","40"].map(r => (
                      <SelectItem key={r} value={r}>{r} mile{r !== "1" ? "s" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Min Price</Label>
                  <Select value={minPrice} onValueChange={setMinPrice}>
                    <SelectTrigger><SelectValue placeholder="No min" /></SelectTrigger>
                    <SelectContent>
                      {PRICE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Max Price</Label>
                  <Select value={maxPrice} onValueChange={setMaxPrice}>
                    <SelectTrigger><SelectValue placeholder="No max" /></SelectTrigger>
                    <SelectContent>
                      {MAX_PRICE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Min Beds</Label>
                  <Select value={minBeds} onValueChange={setMinBeds}>
                    <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                    <SelectContent>
                      {BED_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select value={propertyType} onValueChange={setPropertyType}>
                    <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                    <SelectContent>
                      {PROPERTY_TYPES.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div
                className="flex items-center justify-between p-3 rounded-md bg-secondary/50 border border-transparent hover:border-border cursor-pointer transition-colors"
                onClick={() => setIncludeLand(v => !v)}
              >
                <div>
                  <p className="text-sm font-medium">Include land / garden</p>
                  <p className="text-xs text-muted-foreground">Filters for properties with outdoor space</p>
                </div>
                {includeLand
                  ? <ToggleRight className="w-6 h-6 text-primary shrink-0" />
                  : <ToggleLeft className="w-6 h-6 text-muted-foreground shrink-0" />}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT — Keywords + Results */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Keywords to Search</CardTitle>
                  <CardDescription className="mt-1">
                    Pick the terms to pass into Rightmove/Zoopla's keyword search.
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={selectAll} className="text-xs h-7">All</Button>
                  <Button variant="ghost" size="sm" onClick={clearAll} className="text-xs h-7">None</Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                </div>
              ) : enabledKeywords.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No enabled keywords. Go to Keywords to enable some.
                </p>
              ) : (
                <div className="space-y-4">
                  {categories.map(cat => {
                    const kws = groupedKeywords[cat];
                    if (!kws.length) return null;
                    return (
                      <div key={cat}>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 capitalize">{cat}</p>
                        <div className="flex flex-wrap gap-2">
                          {kws.map(k => {
                            const active = activeKeywords.has(k.id);
                            return (
                              <button
                                key={k.id}
                                onClick={() => toggleKeyword(k.id)}
                                className={`px-3 py-1 rounded-full text-sm font-medium border transition-all ${
                                  active
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-secondary text-muted-foreground border-border hover:border-primary/50 hover:text-foreground"
                                }`}
                              >
                                {k.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Search summary + buttons */}
          <Card className={`transition-all ${location ? "border-primary/30 bg-primary/5" : ""}`}>
            <CardContent className="pt-5 pb-5">
              {!location ? (
                <div className="flex flex-col items-center justify-center py-4 text-center gap-2">
                  <Home className="w-8 h-8 text-muted-foreground/40" />
                  <p className="text-muted-foreground text-sm">Enter a location above to build your search links.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Your search</p>
                    <div className="flex flex-wrap gap-2 text-sm">
                      <Badge variant="secondary">{location}</Badge>
                      {radius && <Badge variant="secondary">Within {radius} mile{radius !== "1" ? "s" : ""}</Badge>}
                      {minPrice && <Badge variant="secondary">From £{Number(minPrice).toLocaleString()}</Badge>}
                      {maxPrice && <Badge variant="secondary">Up to £{Number(maxPrice).toLocaleString()}</Badge>}
                      {minBeds && <Badge variant="secondary">{minBeds}+ beds</Badge>}
                      {propertyType && <Badge variant="secondary" className="capitalize">{propertyType}</Badge>}
                      {includeLand && <Badge variant="secondary">With land/garden</Badge>}
                      {selectedTerms.length > 0 && selectedTerms.map(t => (
                        <Badge key={t} className="bg-primary/20 text-primary border-primary/30">{t}</Badge>
                      ))}
                    </div>
                  </div>

                  {selectedTerms.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Tip: select keywords above to narrow results to motivated sellers, renovation opportunities etc.
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <a href={rmUrl!} target="_blank" rel="noopener noreferrer" className="flex-1">
                      <Button className="w-full gap-2" size="lg">
                        <Search className="w-4 h-4" />
                        Open on Rightmove
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </Button>
                    </a>
                    <a href={zpUrl!} target="_blank" rel="noopener noreferrer" className="flex-1">
                      <Button variant="outline" className="w-full gap-2" size="lg">
                        <Search className="w-4 h-4" />
                        Open on Zoopla
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </Button>
                    </a>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Results open in a new tab. When you spot a deal, copy the listing URL and add it to your tracker using <strong>+ Add Property</strong>.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
