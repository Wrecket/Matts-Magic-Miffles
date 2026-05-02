import {
  useGetProperty, useUpdateProperty, useCreateProperty, useDeleteProperty,
  getGetPropertyQueryKey, getListPropertiesQueryKey, getGetPropertyStatsQueryKey,
  getGetTopDealsQueryKey
} from "@workspace/api-client-react";
import { useParams, Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatPercent } from "@/lib/format";
import {
  Loader2, ArrowLeft, ExternalLink, MapPin, Bed, Bath,
  Maximize, TrendingUp, Tag, Building, Save, TreePine, ImageOff,
  Calculator, BarChart3, BookOpen, Image, Trash2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useState, useEffect } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

/** UK SDLT for additional residential properties (3% investor surcharge) */
function calculateStampDuty(price: number): number {
  let remaining = price;
  let duty = 0;
  if (remaining > 1_500_000) {
    duty += (remaining - 1_500_000) * 0.15;
    remaining = 1_500_000;
  }
  if (remaining > 925_000) {
    duty += (remaining - 925_000) * 0.13;
    remaining = 925_000;
  }
  if (remaining > 250_000) {
    duty += (remaining - 250_000) * 0.08;
    remaining = 250_000;
  }
  duty += remaining * 0.03;
  return Math.round(duty);
}

const ESTIMATED_LEGAL_FEES = 2000;
const AGENT_FEE_RATE = 0.015; // 1.5% of ARV on sale

const propertySchema = z.object({
  address: z.string().min(1, "Address is required"),
  postcode: z.string().optional(),
  location: z.string().min(1, "Location is required"),
  asking_price: z.coerce.number().min(0),
  estimated_arv: z.coerce.number().min(0).optional(),
  estimated_repair_cost: z.coerce.number().min(0).optional(),
  beds: z.coerce.number().min(0).optional(),
  baths: z.coerce.number().min(0).optional(),
  sqm: z.coerce.number().min(0).optional(),
  has_land: z.boolean().optional(),
  land_sqm: z.coerce.number().min(0).optional(),
  listing_url: z.string().optional().or(z.literal("")),
  image_url: z.string().optional().or(z.literal("")),
  area_avg_price: z.coerce.number().min(0).optional(),
  area_notes: z.string().optional(),
  description: z.string().optional(),
});

type PropertyFormValues = z.infer<typeof propertySchema>;

export default function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const isNew = !id || id === "new";
  const propertyId = isNew ? 0 : parseInt(id);

  const { data: property, isLoading } = useGetProperty(propertyId, {
    query: { enabled: !isNew, queryKey: getGetPropertyQueryKey(propertyId) }
  });

  const updateProperty = useUpdateProperty();
  const createProperty = useCreateProperty();
  const deleteProperty = useDeleteProperty();
  const queryClient = useQueryClient();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notes, setNotes] = useState("");
  const [areaNotesEdit, setAreaNotesEdit] = useState("");
  const [imageUrlEdit, setImageUrlEdit] = useState("");
  const [areaAvgPriceEdit, setAreaAvgPriceEdit] = useState("");

  const form = useForm<PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    defaultValues: {
      address: "", postcode: "", location: "",
      asking_price: 0, estimated_arv: undefined,
      estimated_repair_cost: undefined, beds: undefined, baths: undefined,
      sqm: undefined, has_land: false, land_sqm: undefined,
      listing_url: "", image_url: "", area_avg_price: undefined,
      area_notes: "", description: "",
    }
  });

  useEffect(() => {
    if (property) {
      setNotes(property.notes ?? "");
      setAreaNotesEdit((property as any).area_notes ?? "");
      setImageUrlEdit((property as any).image_url ?? "");
      setAreaAvgPriceEdit((property as any).area_avg_price != null ? String((property as any).area_avg_price) : "");
    }
  }, [property]);

  const onSubmit = (data: PropertyFormValues) => {
    createProperty.mutate(
      { data: { ...data, status: "saved", source: "manual" } as any },
      {
        onSuccess: (newProp) => {
          queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetPropertyStatsQueryKey() });
          setLocation(`/properties/${newProp.id}`);
        }
      }
    );
  };

  if (isNew) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex items-center gap-4">
          <Link href="/properties">
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Add New Property</h1>
            <p className="text-muted-foreground text-sm mt-1">Enter property details manually.</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Property Details</CardTitle>
            <CardDescription>Fill in as much information as you have available.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="address" render={({ field }) => (
                    <FormItem className="col-span-full">
                      <FormLabel>Address</FormLabel>
                      <FormControl><Input placeholder="123 Example Street" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location / City</FormLabel>
                      <FormControl><Input placeholder="Manchester" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="postcode" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Postcode</FormLabel>
                      <FormControl><Input placeholder="M1 1AA" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <Separator />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField control={form.control} name="asking_price" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Asking Price (£)</FormLabel>
                      <FormControl><Input type="number" placeholder="150000" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="estimated_repair_cost" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Est. Repair Cost (£)</FormLabel>
                      <FormControl><Input type="number" placeholder="25000" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="estimated_arv" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Est. ARV (£)</FormLabel>
                      <FormControl><Input type="number" placeholder="220000" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField control={form.control} name="beds" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Beds</FormLabel>
                      <FormControl><Input type="number" placeholder="3" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="baths" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Baths</FormLabel>
                      <FormControl><Input type="number" placeholder="1" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="sqm" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Internal Sqm</FormLabel>
                      <FormControl><Input type="number" placeholder="85" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <Separator />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="listing_url" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Listing URL</FormLabel>
                      <FormControl><Input placeholder="https://rightmove.co.uk/..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="image_url" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Property Image URL</FormLabel>
                      <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <Separator />

                <div className="space-y-4">
                  <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Area Intelligence</div>
                  <FormField control={form.control} name="area_avg_price" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Area Avg. Property Price (£)</FormLabel>
                      <FormControl><Input type="number" placeholder="185000" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="area_notes" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Area Research Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Recent sold prices nearby, area growth trends, regeneration plans, school ratings, transport links..."
                          className="resize-none min-h-[100px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Listing Description / Initial Notes</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Agent description or early notes..." className="resize-none" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <div className="flex justify-end">
                  <Button type="submit" disabled={createProperty.isPending} className="w-full sm:w-auto">
                    {createProperty.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Save Property
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !property) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const askingPrice = property.asking_price ?? 0;
  const repairCost = property.estimated_repair_cost ?? 0;
  const arv = property.estimated_arv;
  const stampDuty = calculateStampDuty(askingPrice);
  const agentFees = arv ? Math.round(arv * AGENT_FEE_RATE) : null;
  const totalAcquisitionCost = askingPrice + repairCost + stampDuty + ESTIMATED_LEGAL_FEES;
  const totalCostIncAgentFees = agentFees ? totalAcquisitionCost + agentFees : null;
  const netProfit = arv && totalCostIncAgentFees ? arv - totalCostIncAgentFees : null;
  const netRoi = netProfit != null ? (netProfit / totalAcquisitionCost) * 100 : null;

  const areaAvgPrice: number | null = (property as any).area_avg_price ?? null;
  const imageUrl: string | null = (property as any).image_url ?? null;
  const areaNotes: string | null = (property as any).area_notes ?? null;

  const priceVsAreaAvg = areaAvgPrice && askingPrice
    ? ((askingPrice - areaAvgPrice) / areaAvgPrice) * 100
    : null;

  const handleStatusChange = (newStatus: string) => {
    updateProperty.mutate(
      { id: propertyId, data: { status: newStatus as any } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) }) }
    );
  };

  const handleNotesSave = () => {
    updateProperty.mutate(
      { id: propertyId, data: { notes } as any },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) }) }
    );
  };

  const handleDelete = () => {
    deleteProperty.mutate(
      { id: propertyId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetPropertyStatsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetTopDealsQueryKey() });
          setLocation("/properties");
        }
      }
    );
  };

  const handleAreaSave = () => {
    updateProperty.mutate(
      {
        id: propertyId,
        data: {
          area_notes: areaNotesEdit || null,
          area_avg_price: areaAvgPriceEdit ? parseFloat(areaAvgPriceEdit) : null,
          image_url: imageUrlEdit || null,
        } as any
      },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) }) }
    );
  };

  return (
    <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/properties">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{property.address}</h1>
          <div className="flex items-center gap-2 text-muted-foreground text-sm mt-1">
            <MapPin className="w-3 h-3" />
            {property.location}{property.postcode ? `, ${property.postcode}` : ""}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {property.listing_url && (
            <Button variant="outline" size="sm" asChild>
              <a href={property.listing_url} target="_blank" rel="noopener noreferrer">
                View Listing <ExternalLink className="w-3 h-3 ml-2" />
              </a>
            </Button>
          )}
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Remove this property?</span>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={deleteProperty.isPending}
              >
                {deleteProperty.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              onClick={() => setConfirmDelete(true)}
              title="Remove property"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Property Image Hero */}
      {imageUrl ? (
        <div className="w-full h-64 rounded-lg overflow-hidden bg-secondary relative">
          <img
            src={imageUrl}
            alt={property.address}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-4 left-4 flex gap-2">
            {property.has_land && (
              <Badge className="bg-primary/90 text-primary-foreground gap-1">
                <TreePine className="w-3 h-3" /> Includes Land
              </Badge>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full h-40 rounded-lg bg-secondary flex flex-col items-center justify-center text-muted-foreground border border-dashed border-border">
          <ImageOff className="w-8 h-8 mb-2 opacity-30" />
          <p className="text-xs opacity-50">No property image — add one in the area panel below</p>
        </div>
      )}

      {/* Status bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between p-4 bg-card border border-border rounded-lg">
        <div className="flex items-center gap-3">
          <Select value={property.status} onValueChange={handleStatusChange}>
            <SelectTrigger className="w-[170px] bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="saved">Saved</SelectItem>
              <SelectItem value="viewing">Viewing</SelectItem>
              <SelectItem value="offer_made">Offer Made</SelectItem>
              <SelectItem value="under_offer">Under Offer</SelectItem>
              <SelectItem value="purchased">Purchased</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
          {property.has_land && (
            <Badge className="gap-1 bg-primary/10 text-primary border-primary/20">
              <TreePine className="w-3 h-3" /> Land
            </Badge>
          )}
        </div>
        <div className="flex gap-4 text-sm font-medium">
          <div className="flex items-center gap-1.5"><Bed className="w-4 h-4 text-muted-foreground" /> {property.beds ?? "—"} Beds</div>
          <div className="flex items-center gap-1.5"><Bath className="w-4 h-4 text-muted-foreground" /> {property.baths ?? "—"} Baths</div>
          <div className="flex items-center gap-1.5"><Maximize className="w-4 h-4 text-muted-foreground" /> {property.sqm ?? "—"} sqm</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: ROI + Description */}
        <div className="lg:col-span-2 space-y-6">

          {/* ROI Breakdown */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-primary" />
                ROI Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-lg bg-secondary/40">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Asking Price</div>
                  <div className="font-mono font-semibold">{formatCurrency(askingPrice)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Est. Repair</div>
                  <div className="font-mono font-semibold">{formatCurrency(repairCost || null)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Est. ARV</div>
                  <div className="font-mono font-semibold">{formatCurrency(arv)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Gross Profit</div>
                  <div className={`font-mono font-semibold ${(property.profit_potential ?? 0) > 0 ? "text-primary" : "text-destructive"}`}>
                    {formatCurrency(property.profit_potential)}
                  </div>
                </div>
              </div>

              {/* Gross profit banner */}
              <div className="flex items-center justify-between p-5 rounded-lg border-2 border-primary/20 bg-primary/5">
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wide">Gross Profit Potential</div>
                  <div className="text-3xl font-mono font-bold text-primary">{formatCurrency(property.profit_potential)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wide">Gross ROI</div>
                  <div className="text-3xl font-mono font-bold">{formatPercent(property.roi_percent)}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Full Cost Calculator */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <Calculator className="w-5 h-5 text-primary" />
                Full Acquisition Cost Calculator
              </CardTitle>
              <CardDescription>All-in cost including UK stamp duty, legal, and agent fees</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">Purchase Price</span>
                  <span className="font-mono">{formatCurrency(askingPrice)}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">Est. Renovation</span>
                  <span className="font-mono">{formatCurrency(repairCost || null)}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <div>
                    <span className="text-muted-foreground">Stamp Duty (SDLT)</span>
                    <span className="ml-2 text-xs text-muted-foreground/60">additional property rate</span>
                  </div>
                  <span className="font-mono">{formatCurrency(stampDuty)}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border">
                  <span className="text-muted-foreground">Legal / Conveyancing (est.)</span>
                  <span className="font-mono">{formatCurrency(ESTIMATED_LEGAL_FEES)}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-border font-semibold">
                  <span>Total In</span>
                  <span className="font-mono">{formatCurrency(totalAcquisitionCost)}</span>
                </div>
                {agentFees != null && (
                  <div className="flex justify-between items-center py-2 border-b border-border">
                    <span className="text-muted-foreground">Agent Fees on Sale (1.5% ARV)</span>
                    <span className="font-mono">{formatCurrency(agentFees)}</span>
                  </div>
                )}
                {netProfit != null && (
                  <>
                    <div className="flex justify-between items-center py-2 border-b border-border">
                      <span className="text-muted-foreground">ARV (projected sale)</span>
                      <span className="font-mono">{formatCurrency(arv)}</span>
                    </div>
                    <div className="flex items-center justify-between p-4 mt-2 rounded-lg border border-primary/30 bg-primary/5">
                      <div>
                        <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Net Profit</div>
                        <div className={`text-2xl font-mono font-bold ${netProfit > 0 ? "text-primary" : "text-destructive"}`}>
                          {formatCurrency(netProfit)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Net ROI</div>
                        <div className={`text-2xl font-mono font-bold ${(netRoi ?? 0) > 0 ? "text-primary" : "text-destructive"}`}>
                          {netRoi != null ? `${netRoi.toFixed(1)}%` : "—"}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Description */}
          {property.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Building className="w-5 h-5 text-primary" />
                  Listing Description
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                  {property.description}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Sidebar panels */}
        <div className="space-y-6">

          {/* Keyword Matches */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Tag className="w-4 h-4 text-primary" />
                Matched Keywords
              </CardTitle>
            </CardHeader>
            <CardContent>
              {property.matched_keywords?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {property.matched_keywords.map((kw, i) => (
                    <Badge key={i} variant="secondary" className="text-xs">{kw}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No keywords matched.</p>
              )}
            </CardContent>
          </Card>

          {/* Area Intelligence */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                Area Intelligence
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Area avg price vs asking */}
              {areaAvgPrice != null && (
                <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Area Avg. Price</span>
                    <span className="font-mono font-medium">{formatCurrency(areaAvgPrice)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Asking Price</span>
                    <span className="font-mono font-medium">{formatCurrency(askingPrice)}</span>
                  </div>
                  {priceVsAreaAvg != null && (
                    <div className="flex justify-between text-sm pt-1 border-t border-border">
                      <span className="text-muted-foreground">vs. Area Avg.</span>
                      <span className={`font-mono font-bold ${priceVsAreaAvg < 0 ? "text-primary" : "text-destructive"}`}>
                        {priceVsAreaAvg < 0 ? "" : "+"}{priceVsAreaAvg.toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>
              )}

              {areaNotes && (
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Research Notes</div>
                  <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">{areaNotes}</p>
                </div>
              )}

              <Separator />

              {/* Edit area fields */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Area Avg. Price (£)
                  </label>
                  <Input
                    type="number"
                    placeholder="185000"
                    value={areaAvgPriceEdit}
                    onChange={e => setAreaAvgPriceEdit(e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 block">
                    Area Research Notes
                  </label>
                  <Textarea
                    placeholder="Recent sold prices nearby, regeneration plans, school ratings, transport, comparable sales, local planning activity..."
                    className="min-h-[120px] resize-none text-sm font-mono"
                    value={areaNotesEdit}
                    onChange={e => setAreaNotesEdit(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 flex items-center gap-1.5">
                    <Image className="w-3 h-3" /> Property Image URL
                  </label>
                  <Input
                    type="url"
                    placeholder="https://..."
                    value={imageUrlEdit}
                    onChange={e => setImageUrlEdit(e.target.value)}
                    className="text-sm"
                  />
                </div>
                <Button
                  onClick={handleAreaSave}
                  disabled={updateProperty.isPending}
                  variant="outline"
                  className="w-full"
                >
                  {updateProperty.isPending ? "Saving..." : "Save Area Data"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Analyst Notes */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-primary" />
                Analyst Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                placeholder="Due diligence notes, viewing feedback, negotiation strategy, offer reasoning, risk factors..."
                className="min-h-[140px] resize-none font-mono text-sm"
                value={notes}
                onChange={e => setNotes(e.target.value)}
              />
              <Button
                onClick={handleNotesSave}
                disabled={notes === (property.notes ?? "") || updateProperty.isPending}
                className="w-full"
              >
                {updateProperty.isPending ? "Saving..." : "Save Notes"}
              </Button>
            </CardContent>
          </Card>

          <div className="text-xs text-muted-foreground text-center">
            Added {new Date(property.created_at).toLocaleDateString("en-GB")}
            {property.source ? ` · ${property.source}` : ""}
          </div>
        </div>
      </div>
    </div>
  );
}
