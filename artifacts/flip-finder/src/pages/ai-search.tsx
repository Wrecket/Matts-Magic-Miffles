import { useState, useRef, useCallback } from "react";
import { useCreateProperty, getListPropertiesQueryKey, getGetPropertyStatsQueryKey, getGetTopDealsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Sparkles, Search, Loader2, ExternalLink, Plus, CheckCircle2,
  ImageOff, ShieldCheck, ShieldAlert, ShieldX, MapPin,
  ShoppingCart, School, Hospital, Car, AlertTriangle, TrendingDown,
  TrendingUp, Minus, Star, ChevronDown, ChevronUp, Zap, Home,
  BarChart2, Users, Building2, Info
} from "lucide-react";
import { formatCurrency } from "@/lib/format";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type AmenityResult = {
  hasSupermarketWithin2km: boolean;
  hasPrimarySchoolWithin1_5km: boolean;
  hasHospitalWithin8km: boolean;
  hasShopsWithin2km: boolean;
  hasTownCentreWithin2km: boolean;
  nearestABRoadKm: number | null;
  nearestMotorwayKm: number | null;
};

type CrimeResult = { crimeCount: number; crimeLevel: "low" | "medium" | "high" };

type SoldData = {
  comparableCount: number;
  medianSoldPrice: number | null;
  avgSoldPrice: number | null;
  percentBelowMedian: number | null;
  hasEnoughComparables: boolean;
  priceTrend: "rising" | "stable" | "declining" | "unknown";
  recentTransactions: Array<{ date: string; price: number; type: string }>;
};

type AreaQuality = {
  adminDistrict: string | null;
  region: string | null;
  isUrban: boolean;
  postcodeValid: boolean;
};

type MarketSignals = {
  daysOnMarket: number | null;
  priceReduced: boolean;
  reductionPercent: number | null;
  isStale: boolean;
};

type AIAnalysis = {
  aiScore: number;
  dealSignals: string[];
  redFlags: string[];
  structuralRisks: string[];
  ftbAppeal: string[];
  conditionNotes: string[];
  summary: string;
};

type ScoredProperty = {
  id: number;
  address: string;
  postcode: string | null;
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
  soldData: SoldData;
  areaQuality: AreaQuality;
  aiAnalysis: AIAnalysis;
  marketSignals: MarketSignals;
  score: number;
  scoreBreakdown: Record<string, number>;
  maxBreakdown: Record<string, number>;
  grade: string;
};

type SearchEvent =
  | { type: "progress"; step: string; message: string; parsed?: object }
  | { type: "done"; total: number; topScore?: number; message: string }
  | { type: "error"; message: string }
  | { type: "property"; data: ScoredProperty };

const GRADE_COLORS: Record<string, string> = {
  A: "bg-emerald-500 text-white",
  B: "bg-green-400 text-white",
  C: "bg-yellow-400 text-black",
  D: "bg-orange-500 text-white",
  F: "bg-red-600 text-white",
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
  if (level === "low") return <span className="flex items-center gap-1 text-xs text-emerald-400"><ShieldCheck className="w-3 h-3" />Low crime</span>;
  if (level === "medium") return <span className="flex items-center gap-1 text-xs text-yellow-400"><ShieldAlert className="w-3 h-3" />Avg crime</span>;
  return <span className="flex items-center gap-1 text-xs text-red-400"><ShieldX className="w-3 h-3" />High crime</span>;
}

function TrendBadge({ trend }: { trend: SoldData["priceTrend"] }) {
  if (trend === "rising") return <span className="flex items-center gap-1 text-xs text-emerald-400"><TrendingUp className="w-3 h-3" />Rising prices</span>;
  if (trend === "declining") return <span className="flex items-center gap-1 text-xs text-red-400"><TrendingDown className="w-3 h-3" />Declining prices</span>;
  if (trend === "stable") return <span className="flex items-center gap-1 text-xs text-yellow-400"><Minus className="w-3 h-3" />Stable prices</span>;
  return null;
}

function BelowMarketBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  if (pct >= 20) return <span className="flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full"><Star className="w-3 h-3" />{pct.toFixed(1)}% below market</span>;
  if (pct >= 10) return <span className="flex items-center gap-1 text-xs text-green-400">{pct.toFixed(1)}% below market</span>;
  if (pct >= 0) return <span className="flex items-center gap-1 text-xs text-muted-foreground">{pct.toFixed(1)}% below market</span>;
  return <span className="flex items-center gap-1 text-xs text-red-400">{Math.abs(pct).toFixed(1)}% above market</span>;
}

function AmenityRow({ label, ok, icon: Icon }: { label: string; ok: boolean; icon: any }) {
  return (
    <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${ok ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10" : "border-border text-muted-foreground/40 bg-secondary/20 line-through"}`}>
      <Icon className="w-3 h-3 shrink-0" />{label}
    </span>
  );
}

function ScoreBar({ label, value, max, accent }: { label: string; value: number; max: number; accent?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const color = pct >= 70 ? "bg-emerald-500" : pct >= 40 ? "bg-yellow-400" : "bg-red-500";
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold">{value}/{max}</span>
      </div>
      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
        <div className={`h-full rounded-full transition-all ${accent ?? color}`} style={{ width: `${pct}%` }} />
      </div>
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
  const { soldData, aiAnalysis, amenities, crime, areaQuality, marketSignals } = prop;

  return (
    <Card className={`overflow-hidden flex flex-col transition-all hover:border-primary/30 ${prop.grade === "A" ? "border-emerald-500/40 shadow-emerald-900/20 shadow-lg" : prop.grade === "B" ? "border-green-400/30" : ""}`}>
      {/* Image */}
      <div className="relative h-44 bg-secondary shrink-0">
        {prop.image_url ? (
          <img src={prop.image_url} alt={prop.address} className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <ImageOff className="w-8 h-8 opacity-30" />
          </div>
        )}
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
        {/* Address & agent */}
        <div>
          <p className="font-bold text-sm leading-snug">{prop.address}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {prop.agent && <p className="text-xs text-muted-foreground">{prop.agent}</p>}
            {prop.postcode && <p className="text-xs text-muted-foreground font-mono">{prop.postcode}</p>}
          </div>
        </div>

        {/* Price row */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="text-xl font-mono font-bold text-primary">
            {prop.price_display ?? (prop.price ? formatCurrency(prop.price) : "POA")}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {prop.bedrooms != null && <span>{prop.bedrooms} bed</span>}
            {prop.bathrooms != null && <span>{prop.bathrooms} bath</span>}
          </div>
        </div>

        {/* Key signals row */}
        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
          <CrimeBadge level={crime.crimeLevel} />
          {soldData.medianSoldPrice && (
            <BelowMarketBadge pct={soldData.percentBelowMedian} />
          )}
          <TrendBadge trend={soldData.priceTrend} />
        </div>

        {/* Comparable sales summary */}
        {soldData.comparableCount > 0 ? (
          <div className="rounded-md bg-secondary/60 border border-border/60 p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <BarChart2 className="w-3 h-3" /> Land Registry ({soldData.comparableCount} sold nearby)
            </div>
            {soldData.medianSoldPrice && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Median sold price</span>
                <span className="font-mono font-semibold">{formatCurrency(soldData.medianSoldPrice)}</span>
              </div>
            )}
            {soldData.percentBelowMedian !== null && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Listing vs. market</span>
                <span className={`font-mono font-semibold ${soldData.percentBelowMedian >= 20 ? "text-emerald-400" : soldData.percentBelowMedian >= 10 ? "text-green-400" : soldData.percentBelowMedian < 0 ? "text-red-400" : "text-muted-foreground"}`}>
                  {soldData.percentBelowMedian >= 0 ? `${soldData.percentBelowMedian.toFixed(1)}% below` : `${Math.abs(soldData.percentBelowMedian).toFixed(1)}% above`}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-md bg-secondary/40 border border-border/40 p-2 text-xs text-muted-foreground flex items-center gap-1.5">
            <Info className="w-3 h-3 shrink-0" /> No Land Registry data found for this postcode
          </div>
        )}

        {/* Market staleness */}
        {(marketSignals.priceReduced || marketSignals.daysOnMarket) && (
          <div className="flex flex-wrap gap-2">
            {marketSignals.priceReduced && (
              <Badge variant="secondary" className="text-xs text-emerald-400 border-emerald-500/30 gap-1">
                <TrendingDown className="w-3 h-3" />
                Price reduced{marketSignals.reductionPercent ? ` ${marketSignals.reductionPercent}%` : ""}
              </Badge>
            )}
            {marketSignals.daysOnMarket !== null && marketSignals.daysOnMarket >= 30 && (
              <Badge variant="secondary" className="text-xs text-yellow-400 border-yellow-500/30">
                {marketSignals.daysOnMarket}+ days on market
              </Badge>
            )}
          </div>
        )}

        {/* AI deal signals */}
        {aiAnalysis.dealSignals.length > 0 && (
          <div className="space-y-1">
            {aiAnalysis.dealSignals.slice(0, 3).map((s, i) => (
              <div key={i} className="flex items-start gap-1.5 text-xs text-emerald-400">
                <Star className="w-3 h-3 shrink-0 mt-0.5" />{s}
              </div>
            ))}
          </div>
        )}

        {/* FTB appeal */}
        {aiAnalysis.ftbAppeal.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {aiAnalysis.ftbAppeal.slice(0, 2).map((f, i) => (
              <span key={i} className="text-[11px] px-2 py-0.5 rounded-full border border-blue-500/30 text-blue-400 bg-blue-500/5 flex items-center gap-1">
                <Users className="w-2.5 h-2.5" />{f}
              </span>
            ))}
          </div>
        )}

        {/* Red flags */}
        {aiAnalysis.redFlags.length > 0 && (
          <div className="space-y-1">
            {aiAnalysis.redFlags.slice(0, 2).map((f, i) => (
              <div key={i} className="flex items-start gap-1.5 text-xs text-red-400">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />{f}
              </div>
            ))}
          </div>
        )}

        {/* Structural risks — prominent warning */}
        {aiAnalysis.structuralRisks.length > 0 && (
          <div className="rounded-md border border-red-500/30 bg-red-500/5 p-2 space-y-1">
            <p className="text-xs font-semibold text-red-400 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Structural concerns
            </p>
            {aiAnalysis.structuralRisks.map((r, i) => (
              <p key={i} className="text-xs text-red-400/80">• {r}</p>
            ))}
          </div>
        )}

        {/* AI summary */}
        {aiAnalysis.summary && (
          <p className="text-xs text-muted-foreground italic leading-relaxed border-l-2 border-primary/30 pl-2">
            {aiAnalysis.summary}
          </p>
        )}

        {/* Expand/collapse */}
        <button
          onClick={() => setExpanded(v => !v)}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mt-1"
        >
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {expanded ? "Hide" : "Show"} full score breakdown
        </button>

        {expanded && (
          <div className="space-y-3 border-t border-border pt-3">
            {/* Score bars */}
            <div className="space-y-2">
              {Object.entries(prop.scoreBreakdown).map(([label, value]) => (
                <ScoreBar key={label} label={label} value={value} max={prop.maxBreakdown[label] ?? 10} />
              ))}
            </div>

            {/* Amenities */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">Amenities</p>
              <div className="flex flex-wrap gap-1.5">
                <AmenityRow label="Supermarket <2km" ok={amenities.hasSupermarketWithin2km} icon={ShoppingCart} />
                <AmenityRow label="School <1.5km" ok={amenities.hasPrimarySchoolWithin1_5km} icon={School} />
                <AmenityRow label="Hospital <8km" ok={amenities.hasHospitalWithin8km} icon={Hospital} />
                <AmenityRow label="Town centre <2km" ok={amenities.hasTownCentreWithin2km} icon={Building2} />
                <AmenityRow label="Shops <2km" ok={amenities.hasShopsWithin2km} icon={MapPin} />
                <AmenityRow label="A-road nearby" ok={amenities.nearestABRoadKm !== null} icon={Car} />
                <AmenityRow label="Motorway nearby" ok={amenities.nearestMotorwayKm !== null} icon={Car} />
              </div>
            </div>

            {/* Area quality */}
            {areaQuality.postcodeValid && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Area</p>
                <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  {areaQuality.adminDistrict && <span className="flex items-center gap-1"><Home className="w-3 h-3" />{areaQuality.adminDistrict}</span>}
                  {areaQuality.region && <span>{areaQuality.region}</span>}
                  <span className={areaQuality.isUrban ? "text-emerald-400" : "text-yellow-400"}>
                    {areaQuality.isUrban ? "Urban" : "Rural/Suburban"}
                  </span>
                </div>
              </div>
            )}

            {/* Condition notes */}
            {aiAnalysis.conditionNotes.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Property condition</p>
                {aiAnalysis.conditionNotes.map((n, i) => (
                  <p key={i} className="text-xs text-muted-foreground">• {n}</p>
                ))}
              </div>
            )}

            {/* FTB appeal */}
            {aiAnalysis.ftbAppeal.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">FTB exit appeal</p>
                {aiAnalysis.ftbAppeal.map((f, i) => (
                  <p key={i} className="text-xs text-blue-400">• {f}</p>
                ))}
              </div>
            )}

            {/* Sold comparables */}
            {soldData.recentTransactions.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Recent sold (Land Registry)</p>
                {soldData.recentTransactions.map((t, i) => (
                  <div key={i} className="flex justify-between text-xs text-muted-foreground">
                    <span>{new Date(t.date).toLocaleDateString("en-GB", { month: "short", year: "numeric" })} · {t.type}</span>
                    <span className="font-mono">{formatCurrency(t.price)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* All red flags */}
            {aiAnalysis.redFlags.length > 2 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-red-400">All red flags</p>
                {aiAnalysis.redFlags.map((f, i) => (
                  <p key={i} className="text-xs text-red-400/80">• {f}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 mt-auto pt-1">
          <Button
            size="sm"
            className="flex-1 gap-1.5 text-xs h-8"
            onClick={onSave}
            disabled={isSaved || isSaving}
            variant={isSaved ? "secondary" : "default"}
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : isSaved ? <><CheckCircle2 className="w-3 h-3" />Saved</> : <><Plus className="w-3 h-3" />Save to Tracker</>}
          </Button>
          {prop.listing_url && (
            <a href={prop.listing_url} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="outline" className="h-8 px-2.5"><ExternalLink className="w-3.5 h-3.5" /></Button>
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
  const [showParrot, setShowParrot] = useState(false);
  const [progressMessages, setProgressMessages] = useState<string[]>([]);
  const [results, setResults] = useState<ScoredProperty[]>([]);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"score" | "price" | "below_market">("score");
  const abortRef = useRef<AbortController | null>(null);

  const createProperty = useCreateProperty();
  const queryClient = useQueryClient();

  const startSearch = useCallback(async () => {
    if (!query.trim()) return;
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    setShowParrot(true);
    setTimeout(() => setShowParrot(false), 2800);
    setIsSearching(true);
    setResults([]);
    setProgressMessages([]);
    setDoneMessage(null);
    setError(null);

    try {
      const body: Record<string, unknown> = { query: query.trim() };
      if (maxPrice) body.max_price = parseInt(maxPrice);

      const res = await fetch(`${BASE}/api/ai-search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) throw new Error("Search failed");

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
          } catch { /* ignore parse errors */ }
        }
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(e?.message ?? "Search failed");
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
          area_avg_price: prop.soldData.medianSoldPrice ?? undefined,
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

  const sortedResults = [...results].sort((a, b) => {
    if (sortBy === "price") return (a.price ?? 0) - (b.price ?? 0);
    if (sortBy === "below_market") {
      const aPct = a.soldData.percentBelowMedian ?? -999;
      const bPct = b.soldData.percentBelowMedian ?? -999;
      return bPct - aPct;
    }
    return b.score - a.score;
  });

  const gradeCount = results.reduce((acc, p) => { acc[p.grade] = (acc[p.grade] ?? 0) + 1; return acc; }, {} as Record<string, number>);
  const dealsWithData = results.filter(r => (r.soldData?.percentBelowMedian ?? null) !== null && (r.soldData?.percentBelowMedian ?? 0) >= 20).length;

  return (
    <>
    {showParrot && (
      <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
        <style>{`
          @keyframes parrot-in {
            0%   { transform: scale(0) rotate(-20deg); opacity: 0; }
            60%  { transform: scale(1.15) rotate(6deg); opacity: 1; }
            80%  { transform: scale(0.95) rotate(-3deg); }
            100% { transform: scale(1) rotate(0deg); opacity: 1; }
          }
          @keyframes parrot-flap {
            0%, 100% { transform: scaleX(1); }
            50%       { transform: scaleX(-1); }
          }
          @keyframes bubble-in {
            0%   { transform: translateY(10px) scale(0.8); opacity: 0; }
            100% { transform: translateY(0) scale(1); opacity: 1; }
          }
          .parrot-wrap { animation: parrot-in 0.4s cubic-bezier(0.34,1.56,0.64,1) forwards; }
          .parrot-emoji { display: inline-block; animation: parrot-flap 0.35s steps(1) infinite; font-size: 96px; image-rendering: pixelated; filter: contrast(1.1) saturate(1.4); }
          .speech-bubble { animation: bubble-in 0.35s 0.25s cubic-bezier(0.34,1.56,0.64,1) both; }
        `}</style>
        <div className="parrot-wrap flex flex-col items-center gap-3">
          <div className="speech-bubble bg-white text-black font-mono font-black text-xl px-5 py-3 rounded-xl border-4 border-black shadow-2xl relative" style={{ letterSpacing: '-0.02em' }}>
            {[
              "Wait right there you wanker",
              "Chanel's a shitbird",
              "Ryan sits down to pee",
              "Amy is holding me hostage in my own house, send help",
              "Matt is your King",
            ][Math.floor(Math.random() * 5)]}
            <div style={{ position: 'absolute', bottom: -18, left: '50%', transform: 'translateX(-50%)', width: 0, height: 0, borderLeft: '12px solid transparent', borderRight: '12px solid transparent', borderTop: '18px solid black' }} />
            <div style={{ position: 'absolute', bottom: -13, left: '50%', transform: 'translateX(-50%)', width: 0, height: 0, borderLeft: '10px solid transparent', borderRight: '10px solid transparent', borderTop: '15px solid white' }} />
          </div>
          <span className="parrot-emoji">🦜</span>
        </div>
      </div>
    )}
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-mono font-bold tracking-tight">Matt's Magic Miffles</h1>
        </div>
        <p className="text-muted-foreground mt-1">
          Describe what you're looking for in plain English. The AI searches Rightmove then scores each property against 30+ investment criteria — including live Land Registry prices, crime data, and amenity distances.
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
              <Button onClick={startSearch} disabled={isSearching || !query.trim()} className="gap-2 min-w-[180px]">
                {isSearching ? <><Loader2 className="w-4 h-4 animate-spin" />Searching...</> : <><Zap className="w-4 h-4" />Miffle my shit</>}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Try: "West Yorkshire within 15 miles", "Sheffield 2 bed under £150k", "Leeds city centre"</p>
          </div>

          <div className="flex gap-3 flex-wrap">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Max price override</label>
              <Input type="number" placeholder="e.g. 175000" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} disabled={isSearching} className="h-9 text-sm w-40" />
            </div>
          </div>

          {/* What's checked */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[
              { icon: ShieldCheck, label: "Crime rate", sub: "Police.uk live data" },
              { icon: MapPin, label: "Amenity distances", sub: "OpenStreetMap" },
              { icon: BarChart2, label: "Sold comparables", sub: "Land Registry" },
              { icon: Star, label: "AI listing analysis", sub: "Deal signals & red flags" },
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

      {/* Progress */}
      {isSearching && progressMessages.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span className="text-sm text-muted-foreground">Analysing properties...</span>
            {results.length > 0 && <Badge variant="secondary" className="ml-auto">{results.length} scored</Badge>}
          </div>
          <div className="space-y-0.5">
            {progressMessages.map((msg, i) => (
              <p key={i} className={`text-xs ${i === progressMessages.length - 1 ? "text-foreground" : "text-muted-foreground"}`}>
                {i === progressMessages.length - 1 ? "▶ " : "✓ "}{msg}
              </p>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      {/* Stats & sort bar */}
      {results.length > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground font-semibold">{results.length}</span> scored
            </p>
            {dealsWithData > 0 && (
              <span className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full font-semibold">
                {dealsWithData} at 20%+ below market
              </span>
            )}
            {Object.entries(gradeCount).sort(([a], [b]) => a.localeCompare(b)).map(([grade, count]) => (
              <span key={grade} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${GRADE_COLORS[grade] ?? "bg-muted"}`}>
                {grade}: {count}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Sort:</span>
            {(["score", "price", "below_market"] as const).map(s => (
              <button key={s} onClick={() => setSortBy(s)}
                className={`text-xs px-2.5 py-1 rounded transition-colors ${sortBy === s ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
                {s === "score" ? "Score" : s === "price" ? "Price" : "% Below market"}
              </button>
            ))}
          </div>
        </div>
      )}

      {doneMessage && !isSearching && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-primary flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />{doneMessage}
        </div>
      )}

      {/* Results grid */}
      {sortedResults.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedResults.map(prop => (
            <PropertyCard key={prop.id} prop={prop} onSave={() => handleSave(prop)} isSaved={savedIds.has(prop.id)} isSaving={savingId === prop.id} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isSearching && !error && results.length === 0 && !doneMessage && (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border rounded-lg">
          <Sparkles className="w-12 h-12 text-primary/30 mb-4" />
          <h3 className="text-lg font-semibold mb-2">Start your AI-powered property search</h3>
          <p className="text-muted-foreground text-sm max-w-md mb-6">
            Type a natural language query above. The AI will find properties, then score them across 6 categories using live public data.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left max-w-lg w-full">
            {[
              { cat: "Location & Amenities", pts: "20pts", desc: "Supermarket, school, hospital, town centre, road access" },
              { cat: "Crime & Safety", pts: "15pts", desc: "Police.uk live crime rate for that exact location" },
              { cat: "Comparable Sales", pts: "25pts", desc: "Land Registry: % below market, 3+ comparables, price trend" },
              { cat: "Area Quality", pts: "10pts", desc: "Urban/rural classification, region, FTB demand proxy" },
              { cat: "Market Signals", pts: "10pts", desc: "Price reductions, days on market, stale listings" },
              { cat: "Listing Analysis", pts: "20pts", desc: "AI: deal signals, structural risks, layout, FTB appeal" },
            ].map(item => (
              <div key={item.cat} className="flex items-start gap-2 p-2.5 rounded-lg bg-secondary/40 border border-border/40 text-xs">
                <span className="font-mono font-bold text-primary shrink-0">{item.pts}</span>
                <div>
                  <p className="font-semibold text-foreground">{item.cat}</p>
                  <p className="text-muted-foreground">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
    </>
  );
}
