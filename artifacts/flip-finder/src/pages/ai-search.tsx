import { useState, useRef, useCallback } from "react";
import { useCreateProperty, getListPropertiesQueryKey, getGetPropertyStatsQueryKey, getGetTopDealsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Sparkles, Search, Loader2, ExternalLink, Plus, CheckCircle2,
  ImageOff, ShieldCheck, ShieldAlert, ShieldX, MapPin,
  ShoppingCart, School, Hospital, Car, AlertTriangle, TrendingDown,
  Star, ChevronDown, ChevronUp, Zap
} from "lucide-react";
import { formatCurrency } from "@/lib/format";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type AmenityResult = {
  hasSupermarketWithin2km: boolean;
  hasPrimarySchoolWithin1_5km: boolean;
  hasHospitalWithin8km: boolean;
  hasShopsWithin2km: boolean;
  nearestABRoadKm: number | null;
  nearestMotorwayKm: number | null;
};

type CrimeResult = {
  crimeCount: number;
  crimeLevel: "low" | "medium" | "high";
};

type AiAnalysis = {
  aiScore: number;
  dealSignals: string[];
  redFlags: string[];
  summary: string;
};

type ScoredProperty = {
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
  coords: { lat: number; lng: number } | null;
  amenities: AmenityResult;
  crime: CrimeResult;
  aiAnalysis: AiAnalysis;
  score: number;
  scoreBreakdown: Record<string, number>;
  grade: string;
};

type ProgressEvent = {
  type: "progress";
  step: string;
  message: string;
  parsed?: { location: string; radius_miles: number; max_price?: number; min_beds?: number };
};

type DoneEvent = {
  type: "done";
  total: number;
  topScore?: number;
  message: string;
};

type ErrorEvent = {
  type: "error";
  message: string;
};

type SearchEvent = ProgressEvent | DoneEvent | ErrorEvent | { type: "property"; data: ScoredProperty };

const GRADE_COLORS: Record<string, string> = {
  A: "bg-emerald-500 text-white",
  B: "bg-green-400 text-white",
  C: "bg-yellow-400 text-black",
  D: "bg-orange-500 text-white",
  F: "bg-red-600 text-white",
};

const GRADE_LABELS: Record<string, string> = {
  A: "Excellent",
  B: "Good",
  C: "Fair",
  D: "Weak",
  F: "Poor",
};

function ScoreBadge({ score, grade }: { score: number; grade: string }) {
  return (
    <div className="flex flex-col items-center">
      <div className={`w-12 h-12 rounded-full flex items-center justify-center font-mono font-bold text-lg ${GRADE_COLORS[grade] ?? "bg-muted"}`}>
        {grade}
      </div>
      <span className="text-xs text-muted-foreground mt-0.5">{score}/100</span>
    </div>
  );
}

function CrimeBadge({ level }: { level: "low" | "medium" | "high" }) {
  if (level === "low") return <span className="flex items-center gap-1 text-xs text-emerald-400"><ShieldCheck className="w-3 h-3" /> Low crime</span>;
  if (level === "medium") return <span className="flex items-center gap-1 text-xs text-yellow-400"><ShieldAlert className="w-3 h-3" /> Avg crime</span>;
  return <span className="flex items-center gap-1 text-xs text-red-400"><ShieldX className="w-3 h-3" /> High crime</span>;
}

function AmenityDots({ amenities }: { amenities: AmenityResult }) {
  const items = [
    { label: "Supermarket <2km", ok: amenities.hasSupermarketWithin2km, icon: ShoppingCart },
    { label: "School <1.5km", ok: amenities.hasPrimarySchoolWithin1_5km, icon: School },
    { label: "Hospital <8km", ok: amenities.hasHospitalWithin8km, icon: Hospital },
    { label: "Shops <2km", ok: amenities.hasShopsWithin2km, icon: MapPin },
    { label: "A-road nearby", ok: amenities.nearestABRoadKm !== null, icon: Car },
    { label: "Motorway nearby", ok: amenities.nearestMotorwayKm !== null, icon: Car },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(item => (
        <span
          key={item.label}
          className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${item.ok ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10" : "border-border text-muted-foreground/50 bg-secondary/30"}`}
        >
          <item.icon className="w-3 h-3" />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.round((value / max) * 100);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold">{value}/{max}</span>
      </div>
      <Progress value={pct} className="h-1.5" />
    </div>
  );
}

function PropertyCard({ prop, onSave, isSaved, isSaving }: {
  prop: ScoredProperty;
  onSave: () => void;
  isSaved: boolean;
  isSaving: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const scoreBreakdownMax: Record<string, number> = {
    "Location & Amenities": 30,
    "Crime & Safety": 20,
    "Market Signals": 10,
    "Listing Analysis": 40,
  };

  return (
    <Card className={`overflow-hidden flex flex-col transition-all hover:border-primary/30 ${prop.grade === "A" ? "border-emerald-500/40" : prop.grade === "B" ? "border-green-400/30" : ""}`}>
      {/* Image + score badge */}
      <div className="relative h-44 bg-secondary shrink-0">
        {prop.image_url ? (
          <img src={prop.image_url} alt={prop.address} className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
            <ImageOff className="w-8 h-8 mb-2 opacity-30" />
          </div>
        )}
        {/* Score badge overlay */}
        <div className="absolute top-2 left-2 bg-background/90 backdrop-blur-sm rounded-xl p-1.5 shadow-lg">
          <ScoreBadge score={prop.score} grade={prop.grade} />
        </div>
        {prop.added_or_reduced && (
          <div className="absolute bottom-2 left-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-black/70 text-white backdrop-blur-sm">
              {prop.added_or_reduced}
            </span>
          </div>
        )}
        {prop.property_type && (
          <div className="absolute top-2 right-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-black/70 text-white backdrop-blur-sm">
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

        <div className="flex items-center justify-between">
          <div className="text-xl font-mono font-bold text-primary">
            {prop.price_display ?? (prop.price ? formatCurrency(prop.price) : "POA")}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {prop.bedrooms != null && <span>{prop.bedrooms} bed</span>}
            {prop.bathrooms != null && <span>{prop.bathrooms} bath</span>}
          </div>
        </div>

        {/* Crime & amenity summary */}
        <div className="flex items-center gap-3">
          <CrimeBadge level={prop.crime.crimeLevel} />
          <span className="text-xs text-muted-foreground">·</span>
          <span className="text-xs text-muted-foreground">
            {Object.values(prop.amenities).filter(v => v === true).length}/4 amenities
          </span>
        </div>

        {/* AI deal signals */}
        {(prop.aiAnalysis.dealSignals.length > 0 || prop.aiAnalysis.redFlags.length > 0) && (
          <div className="space-y-1.5">
            {prop.aiAnalysis.dealSignals.slice(0, 2).map((s, i) => (
              <div key={i} className="flex items-start gap-1.5 text-xs text-emerald-400">
                <Star className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{s}</span>
              </div>
            ))}
            {prop.aiAnalysis.redFlags.slice(0, 1).map((f, i) => (
              <div key={i} className="flex items-start gap-1.5 text-xs text-red-400">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{f}</span>
              </div>
            ))}
          </div>
        )}

        {prop.aiAnalysis.summary && (
          <p className="text-xs text-muted-foreground italic leading-relaxed border-l-2 border-primary/30 pl-2">
            {prop.aiAnalysis.summary}
          </p>
        )}

        {/* Expand/collapse details */}
        <button
          onClick={() => setExpanded(v => !v)}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {expanded ? "Hide" : "Show"} score breakdown
        </button>

        {expanded && (
          <div className="space-y-2 border-t border-border pt-3">
            {Object.entries(prop.scoreBreakdown).map(([label, value]) => (
              <ScoreBar key={label} label={label} value={value} max={scoreBreakdownMax[label] ?? 10} />
            ))}
            <div className="mt-2">
              <p className="text-xs text-muted-foreground font-semibold mb-1">Amenities</p>
              <AmenityDots amenities={prop.amenities} />
            </div>
            {prop.aiAnalysis.redFlags.length > 1 && (
              <div className="mt-2 space-y-1">
                <p className="text-xs text-muted-foreground font-semibold">All red flags</p>
                {prop.aiAnalysis.redFlags.map((f, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-xs text-red-400">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />{f}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2 mt-auto pt-1">
          <Button
            size="sm"
            className="flex-1 gap-1.5 text-xs h-8"
            onClick={onSave}
            disabled={isSaved || isSaving}
            variant={isSaved ? "secondary" : "default"}
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : isSaved ? <><CheckCircle2 className="w-3 h-3" /> Saved</> : <><Plus className="w-3 h-3" /> Save to Tracker</>}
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
}

export default function AiSearch() {
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [progressMessages, setProgressMessages] = useState<string[]>([]);
  const [results, setResults] = useState<ScoredProperty[]>([]);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"score" | "price">("score");
  const abortRef = useRef<AbortController | null>(null);

  const createProperty = useCreateProperty();
  const queryClient = useQueryClient();

  const startSearch = useCallback(async () => {
    if (!query.trim()) return;
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    setIsSearching(true);
    setResults([]);
    setProgressMessages([]);
    setDoneMessage(null);
    setError(null);

    try {
      const body: any = { query: query.trim() };
      if (maxPrice) body.max_price = parseInt(maxPrice);

      const res = await fetch(`${BASE}/api/ai-search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error("Search failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6)) as SearchEvent;
            if (event.type === "progress") {
              setProgressMessages(prev => [...prev, event.message]);
            } else if (event.type === "property") {
              setResults(prev => [...prev, event.data]);
            } else if (event.type === "done") {
              setDoneMessage(event.message);
            } else if (event.type === "error") {
              setError(event.message);
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        setError(e?.message ?? "Search failed");
      }
    } finally {
      setIsSearching(false);
    }
  }, [query, maxPrice]);

  const handleSave = (prop: ScoredProperty) => {
    setSavingId(prop.id);
    createProperty.mutate(
      {
        data: {
          address: prop.address,
          location: prop.address,
          asking_price: prop.price ?? 0,
          listing_url: prop.listing_url ?? undefined,
          bedrooms: prop.bedrooms ?? undefined,
          bathrooms: prop.bathrooms ?? undefined,
          status: "saved",
          notes: prop.aiAnalysis.summary ?? prop.summary ?? undefined,
          image_url: prop.image_url,
        } as any,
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

  const sortedResults = [...results].sort((a, b) =>
    sortBy === "score" ? b.score - a.score : (a.price ?? 0) - (b.price ?? 0)
  );

  const gradeCount = results.reduce((acc, p) => {
    acc[p.grade] = (acc[p.grade] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-mono font-bold tracking-tight">AI Deal Finder</h1>
        </div>
        <p className="text-muted-foreground mt-1">
          Describe what you're looking for in plain English. The AI searches Rightmove, then scores every property against 30+ investment criteria using live crime data, amenity distances, and listing analysis.
        </p>
      </div>

      {/* Search bar */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Search query</label>
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
                <Input
                  className="pl-9 font-medium"
                  placeholder="e.g. Yorkshire within 20 miles, or Leeds 2 bed under £150k"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !isSearching && startSearch()}
                  disabled={isSearching}
                />
              </div>
              <Button
                onClick={startSearch}
                disabled={isSearching || !query.trim()}
                className="gap-2 min-w-[140px]"
              >
                {isSearching ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Searching...</>
                ) : (
                  <><Zap className="w-4 h-4" /> AI Search</>
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Try: "West Yorkshire within 15 miles", "Sheffield 2 bed under £150k", "Leeds city centre 20 miles"
            </p>
          </div>

          <div className="space-y-1.5 max-w-xs">
            <label className="text-xs text-muted-foreground">Max price override (optional)</label>
            <Input
              type="number"
              placeholder="e.g. 175000"
              value={maxPrice}
              onChange={e => setMaxPrice(e.target.value)}
              disabled={isSearching}
              className="h-9 text-sm"
            />
          </div>

          {/* What it checks */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
            {[
              { icon: ShieldCheck, label: "Crime data", sub: "Police.uk API" },
              { icon: MapPin, label: "Amenity distances", sub: "OpenStreetMap" },
              { icon: TrendingDown, label: "Deal signals", sub: "Price reductions, days on market" },
              { icon: Star, label: "AI listing analysis", sub: "Keywords & red flags" },
            ].map(item => (
              <div key={item.label} className="flex items-start gap-2 p-2 rounded-lg bg-secondary/50 border border-border/50">
                <item.icon className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-medium">{item.label}</p>
                  <p className="text-[10px] text-muted-foreground">{item.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Progress feed */}
      {isSearching && progressMessages.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span className="text-sm text-muted-foreground">Processing...</span>
            {results.length > 0 && (
              <Badge variant="secondary" className="ml-auto">{results.length} scored so far</Badge>
            )}
          </div>
          <div className="space-y-1">
            {progressMessages.map((msg, i) => (
              <p key={i} className={`text-xs ${i === progressMessages.length - 1 ? "text-foreground" : "text-muted-foreground"}`}>
                {i === progressMessages.length - 1 ? "▶ " : "✓ "}{msg}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Results header */}
      {results.length > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground font-semibold">{results.length}</span> properties scored
            </p>
            {Object.entries(gradeCount)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([grade, count]) => (
                <span
                  key={grade}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${GRADE_COLORS[grade] ?? "bg-muted"}`}
                >
                  {grade}: {count}
                </span>
              ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Sort by:</span>
            <button
              onClick={() => setSortBy("score")}
              className={`text-xs px-2.5 py-1 rounded ${sortBy === "score" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
            >
              Score
            </button>
            <button
              onClick={() => setSortBy("price")}
              className={`text-xs px-2.5 py-1 rounded ${sortBy === "price" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
            >
              Price
            </button>
          </div>
        </div>
      )}

      {/* Done message */}
      {doneMessage && !isSearching && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-primary flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {doneMessage}
        </div>
      )}

      {/* Property cards */}
      {sortedResults.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedResults.map(prop => (
            <PropertyCard
              key={prop.id}
              prop={prop}
              onSave={() => handleSave(prop)}
              isSaved={savedIds.has(prop.id)}
              isSaving={savingId === prop.id}
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isSearching && !error && results.length === 0 && !doneMessage && (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border rounded-lg">
          <Sparkles className="w-12 h-12 text-primary/30 mb-4" />
          <h3 className="text-lg font-semibold mb-2">Start your AI-powered property search</h3>
          <p className="text-muted-foreground text-sm max-w-md">
            Type a natural language query above. The AI will find properties, then automatically score them on crime rates, 
            amenity distances, deal signals, and listing quality — so you only see the best opportunities.
          </p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-lg">
            {[
              { grade: "A", desc: "80–100: Excellent investment opportunity" },
              { grade: "B", desc: "65–79: Good deal worth investigating" },
              { grade: "C", desc: "50–64: Average — needs more digging" },
              { grade: "D/F", desc: "Under 50: Weak signals or red flags" },
            ].map(item => (
              <div key={item.grade} className="flex items-start gap-2 text-xs">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${GRADE_COLORS[item.grade.split("/")[0]] ?? "bg-muted"}`}>
                  {item.grade}
                </span>
                <span className="text-muted-foreground">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
