import { useGetProperty, useUpdateProperty, useCreateProperty, getGetPropertyQueryKey, getListPropertiesQueryKey, getGetPropertyStatsQueryKey } from "@workspace/api-client-react";
import { useParams, Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Loader2, ArrowLeft, ExternalLink, Edit3, MapPin, Bed, Bath, Maximize, TrendingUp, Tag, Building, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const propertySchema = z.object({
  address: z.string().min(1, "Address is required"),
  postcode: z.string().min(1, "Postcode is required"),
  location: z.string().min(1, "Location is required"),
  asking_price: z.coerce.number().min(0).optional(),
  estimated_arv: z.coerce.number().min(0).optional(),
  estimated_repair_cost: z.coerce.number().min(0).optional(),
  beds: z.coerce.number().min(0).optional(),
  baths: z.coerce.number().min(0).optional(),
  sqm: z.coerce.number().min(0).optional(),
  listing_url: z.string().url().optional().or(z.literal('')),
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
  const queryClient = useQueryClient();

  const [notes, setNotes] = useState("");
  
  const form = useForm<PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    defaultValues: {
      address: "",
      postcode: "",
      location: "",
      asking_price: undefined,
      estimated_arv: undefined,
      estimated_repair_cost: undefined,
      beds: undefined,
      baths: undefined,
      sqm: undefined,
      listing_url: "",
      description: "",
    }
  });

  useEffect(() => {
    if (property?.notes) {
      setNotes(property.notes);
    }
  }, [property?.notes]);

  const onSubmit = (data: PropertyFormValues) => {
    createProperty.mutate(
      { data: { ...data, status: "saved", source: "manual" } },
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
          <div className="flex-1">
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
                    <FormItem className="col-span-full md:col-span-2">
                      <FormLabel>Address</FormLabel>
                      <FormControl><Input placeholder="123 Example Street" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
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

                <Separator />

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

                <FormField control={form.control} name="listing_url" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Listing URL</FormLabel>
                    <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description / Notes</FormLabel>
                    <FormControl><Textarea placeholder="Any early notes or agent description..." className="resize-none" {...field} /></FormControl>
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

  const handleStatusChange = (newStatus: string) => {
    updateProperty.mutate(
      { id: propertyId, data: { status: newStatus as any } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) });
        }
      }
    );
  };

  const handleNotesSave = () => {
    updateProperty.mutate(
      { id: propertyId, data: { notes } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetPropertyQueryKey(propertyId) });
        }
      }
    );
  };

  return (
    <div className="space-y-6 pb-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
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
            {property.location}, {property.postcode}
          </div>
        </div>
        {property.listing_url && (
          <Button variant="outline" size="sm" asChild>
            <a href={property.listing_url} target="_blank" rel="noopener noreferrer">
              View Listing <ExternalLink className="w-3 h-3 ml-2" />
            </a>
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between p-4 bg-card border border-border rounded-lg">
        <div className="flex items-center gap-4">
          <Select value={property.status} onValueChange={handleStatusChange}>
            <SelectTrigger className="w-[180px] bg-background">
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
          <Badge variant={property.status === 'purchased' ? 'default' : 'secondary'} className="capitalize">
            {property.status.replace('_', ' ')}
          </Badge>
        </div>
        <div className="flex gap-4 text-sm font-medium">
          <div className="flex items-center gap-1.5"><Bed className="w-4 h-4 text-muted-foreground"/> {property.beds || '-'} Beds</div>
          <div className="flex items-center gap-1.5"><Bath className="w-4 h-4 text-muted-foreground"/> {property.baths || '-'} Baths</div>
          <div className="flex items-center gap-1.5"><Maximize className="w-4 h-4 text-muted-foreground"/> {property.sqm || '-'} sqm</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-primary" />
                ROI Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-lg bg-secondary/20 mb-6">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Asking Price</div>
                  <div className="font-mono font-medium">{formatCurrency(property.asking_price)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Est. Repair Cost</div>
                  <div className="font-mono font-medium">{formatCurrency(property.estimated_repair_cost)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Est. ARV</div>
                  <div className="font-mono font-medium">{formatCurrency(property.estimated_arv)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Total Investment</div>
                  <div className="font-mono font-medium">
                    {formatCurrency((property.asking_price || 0) + (property.estimated_repair_cost || 0))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between p-6 rounded-lg border-2 border-primary/20 bg-primary/5">
                <div>
                  <div className="text-sm font-medium text-muted-foreground mb-1">Estimated Profit</div>
                  <div className="text-3xl font-mono font-bold text-primary">{formatCurrency(property.profit_potential)}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium text-muted-foreground mb-1">ROI</div>
                  <div className="text-3xl font-mono font-bold">{formatPercent(property.roi_percent)}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Building className="w-5 h-5 text-primary" />
                Description
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                {property.description || "No description provided."}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Tag className="w-5 h-5 text-primary" />
                Matched Keywords
              </CardTitle>
            </CardHeader>
            <CardContent>
              {property.matched_keywords && property.matched_keywords.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {property.matched_keywords.map((kw, i) => (
                    <Badge key={i} variant="secondary">{kw}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No keywords matched.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-primary" />
                Analyst Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea 
                placeholder="Add your due diligence notes here..." 
                className="min-h-[150px] resize-none font-mono text-sm"
                value={notes}
                onChange={e => setNotes(e.target.value)}
              />
              <Button 
                onClick={handleNotesSave} 
                disabled={notes === (property.notes || "") || updateProperty.isPending}
                className="w-full"
              >
                {updateProperty.isPending ? "Saving..." : "Save Notes"}
              </Button>
            </CardContent>
          </Card>
          
          <div className="text-xs text-muted-foreground text-center">
            Added on {new Date(property.created_at).toLocaleDateString()}
          </div>
        </div>
      </div>
    </div>
  );
}
