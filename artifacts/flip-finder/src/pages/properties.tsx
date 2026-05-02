import { useState } from "react";
import {
  useListProperties, useUpdateProperty, useDeleteProperty,
  getListPropertiesQueryKey, getGetPropertyStatsQueryKey, getGetTopDealsQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Link } from "wouter";
import { Plus, Search, Loader2, FilterX, ImageOff, TreePine, Heart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useQueryClient } from "@tanstack/react-query";

const STATUS_COLORS: Record<string, string> = {
  saved: "bg-muted text-muted-foreground",
  viewing: "bg-blue-500/15 text-blue-400",
  offer_made: "bg-yellow-500/15 text-yellow-400",
  under_offer: "bg-orange-500/15 text-orange-400",
  purchased: "bg-primary/20 text-primary",
  rejected: "bg-red-500/10 text-red-400",
};

export default function Properties() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const queryClient = useQueryClient();
  const updateProperty = useUpdateProperty();
  const deleteProperty = useDeleteProperty();

  const { data: properties, isLoading } = useListProperties(
    statusFilter !== "all" ? { status: statusFilter as any } : {}
  );

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getListPropertiesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetPropertyStatsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetTopDealsQueryKey() });
  };

  const handleHeartClick = (e: React.MouseEvent, property: { id: number; status: string }) => {
    e.preventDefault();
    e.stopPropagation();
    if (property.status === "saved") {
      deleteProperty.mutate({ id: property.id }, { onSuccess: invalidateAll });
    } else {
      updateProperty.mutate(
        { id: property.id, data: { status: "saved" as any } },
        { onSuccess: invalidateAll }
      );
    }
  };

  const filteredProperties = properties?.filter(p =>
    !search ||
    p.address.toLowerCase().includes(search.toLowerCase()) ||
    (p.postcode ?? "").toLowerCase().includes(search.toLowerCase()) ||
    p.location.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tight">Properties</h1>
          <p className="text-muted-foreground mt-1">Manage and evaluate your tracked deals.</p>
        </div>
        <Link href="/properties/new">
          <Button className="gap-2">
            <Plus className="w-4 h-4" />
            Add Property
          </Button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search address, postcode, location..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="saved">Saved</SelectItem>
            <SelectItem value="viewing">Viewing</SelectItem>
            <SelectItem value="offer_made">Offer Made</SelectItem>
            <SelectItem value="under_offer">Under Offer</SelectItem>
            <SelectItem value="purchased">Purchased</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        {(statusFilter !== "all" || search) && (
          <Button variant="ghost" onClick={() => { setStatusFilter("all"); setSearch(""); }} className="px-3">
            <FilterX className="h-4 w-4" />
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : !filteredProperties?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-center border border-dashed rounded-lg border-border bg-card/50">
          <Search className="h-10 w-10 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium">No properties found</h3>
          <p className="text-muted-foreground mt-2 max-w-sm mb-6">
            No properties match your current filters.
          </p>
          <Button variant="outline" onClick={() => { setStatusFilter("all"); setSearch(""); }}>
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProperties.map(property => (
            <Link key={property.id} href={`/properties/${property.id}`} className="block group">
              <Card className="h-full hover:border-primary/50 transition-all overflow-hidden flex flex-col">
                {/* Property Image */}
                <div className="relative h-44 bg-secondary overflow-hidden shrink-0">
                  {(property as any).image_url ? (
                    <img
                      src={(property as any).image_url}
                      alt={property.address}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                        (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                      }}
                    />
                  ) : null}
                  <div className={`absolute inset-0 flex flex-col items-center justify-center text-muted-foreground ${(property as any).image_url ? "hidden" : ""}`}>
                    <ImageOff className="w-8 h-8 mb-2 opacity-30" />
                    <span className="text-xs opacity-40">No image</span>
                  </div>
                  {/* Status badge over image */}
                  <div className="absolute top-2 left-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize ${STATUS_COLORS[property.status] ?? "bg-muted text-muted-foreground"}`}>
                      {property.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  {property.has_land && (
                    <div className="absolute top-2 right-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-primary/20 text-primary">
                        <TreePine className="w-3 h-3" /> Land
                      </span>
                    </div>
                  )}
                  {/* Heart / save toggle */}
                  <button
                    onClick={(e) => handleHeartClick(e, property)}
                    className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/50 backdrop-blur-sm hover:bg-black/70 transition-colors"
                    title={property.status === "saved" ? "Remove from saved" : "Save property"}
                  >
                    <Heart
                      className={`w-4 h-4 transition-colors ${
                        property.status === "saved"
                          ? "fill-primary text-primary"
                          : "fill-transparent text-white/70 hover:text-white"
                      }`}
                    />
                  </button>
                </div>

                <CardContent className="p-4 flex-1 flex flex-col">
                  <div className="mb-3">
                    <h3 className="font-bold truncate" title={property.address}>{property.address}</h3>
                    <p className="text-sm text-muted-foreground mt-0.5 truncate">{property.location}{property.postcode ? `, ${property.postcode}` : ""}</p>
                  </div>

                  <div className="space-y-1.5 text-sm flex-1">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Asking</span>
                      <span className="font-mono font-medium">{formatCurrency(property.asking_price)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Est. ARV</span>
                      <span className="font-mono font-medium">{formatCurrency(property.estimated_arv)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Est. Repair</span>
                      <span className="font-mono font-medium">{formatCurrency(property.estimated_repair_cost)}</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-border flex items-end justify-between">
                    <div>
                      <div className="text-xs text-muted-foreground mb-0.5">Profit Potential</div>
                      <div className="font-mono font-bold text-primary">{formatCurrency(property.profit_potential)}</div>
                    </div>
                    <Badge variant="outline" className="font-mono">{formatPercent(property.roi_percent)}</Badge>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
