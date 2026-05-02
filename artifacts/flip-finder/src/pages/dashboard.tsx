import { useGetPropertyStats, useGetTopDeals } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Link } from "wouter";
import { Building, TrendingUp, AlertCircle, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetPropertyStats();
  const { data: topDeals, isLoading: dealsLoading } = useGetTopDeals({ limit: 5 });

  if (statsLoading || dealsLoading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-2">Portfolio overview and top opportunities.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tracked</CardTitle>
            <Building className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.total || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">Properties in pipeline</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg. Profit Potential</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{formatCurrency(stats?.avg_profit_potential)}</div>
            <p className="text-xs text-muted-foreground mt-1">Across all tracked deals</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg. ROI</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{formatPercent(stats?.avg_roi_percent)}</div>
            <p className="text-xs text-muted-foreground mt-1">Return on investment</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg. Asking Price</CardTitle>
            <Building className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats?.avg_asking_price)}</div>
            <p className="text-xs text-muted-foreground mt-1">Current market average</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader>
            <CardTitle>Top Deals</CardTitle>
            <CardDescription>Ranked by profit potential</CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            {(!topDeals || topDeals.length === 0) ? (
              <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed rounded-lg border-border">
                <AlertCircle className="h-10 w-10 text-muted-foreground mb-4" />
                <p className="text-muted-foreground mb-4">No deals found.</p>
                <Link href="/properties/new" className="text-primary hover:underline font-medium">Add a property to track</Link>
              </div>
            ) : (
              <div className="space-y-4">
                {topDeals.map((deal) => (
                  <Link key={deal.id} href={`/properties/${deal.id}`} className="block group">
                    <div className="p-4 rounded-lg border border-border hover:border-primary/50 bg-card hover:bg-secondary transition-all flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold group-hover:text-primary transition-colors">{deal.address}</h4>
                        <div className="text-sm text-muted-foreground mt-1 flex gap-3">
                          <span>{deal.postcode}</span>
                          <span>&bull;</span>
                          <span>Ask: {formatCurrency(deal.asking_price)}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-primary font-mono">{formatCurrency(deal.profit_potential)}</div>
                        <Badge variant="outline" className="mt-1 font-mono">{formatPercent(deal.roi_percent)} ROI</Badge>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline Status</CardTitle>
            <CardDescription>Current property distribution</CardDescription>
          </CardHeader>
          <CardContent>
            {stats?.by_status && Object.keys(stats.by_status).length > 0 ? (
              <div className="space-y-4">
                {Object.entries(stats.by_status).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between">
                    <span className="capitalize">{status.replace('_', ' ')}</span>
                    <Badge variant="secondary">{count as React.ReactNode}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-8">No data available.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
