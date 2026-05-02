import { useState } from "react";
import { useListProperties } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Link } from "wouter";
import { Plus, Search, Loader2, FilterX } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function Properties() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const { data: properties, isLoading } = useListProperties(
    statusFilter !== "all" ? { status: statusFilter as any } : {}
  );

  const filteredProperties = properties?.filter(p => 
    !search || 
    p.address.toLowerCase().includes(search.toLowerCase()) ||
    p.postcode.toLowerCase().includes(search.toLowerCase()) ||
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
            We couldn't find any properties matching your current filters.
          </p>
          <Button variant="outline" onClick={() => { setStatusFilter("all"); setSearch(""); }}>
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProperties.map(property => (
            <Link key={property.id} href={`/properties/${property.id}`} className="block group">
              <Card className="h-full hover:border-primary/50 transition-colors overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border bg-secondary/30 flex justify-between items-start">
                  <div>
                    <Badge variant={property.status === 'purchased' ? 'default' : 'secondary'} className="mb-2 capitalize">
                      {property.status.replace('_', ' ')}
                    </Badge>
                    <h3 className="font-bold truncate" title={property.address}>{property.address}</h3>
                    <p className="text-sm text-muted-foreground mt-1 truncate">{property.location}, {property.postcode}</p>
                  </div>
                </div>
                <CardContent className="p-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Asking</span>
                      <span className="font-mono font-medium">{formatCurrency(property.asking_price)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Est. ARV</span>
                      <span className="font-mono font-medium">{formatCurrency(property.estimated_arv)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Est. Repair</span>
                      <span className="font-mono font-medium">{formatCurrency(property.estimated_repair_cost)}</span>
                    </div>
                  </div>
                  
                  <div className="mt-4 pt-4 border-t border-border flex items-end justify-between">
                    <div>
                      <div className="text-xs text-muted-foreground mb-1">Profit Potential</div>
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
