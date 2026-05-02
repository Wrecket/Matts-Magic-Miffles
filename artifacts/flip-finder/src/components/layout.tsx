import { Link, useLocation } from "wouter";
import { LayoutDashboard, Home, Tags, Search, TrendingUp, Compass, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/ai-search", label: "Matt's Magic Miffles", icon: Sparkles, highlight: true },
    { href: "/find", label: "Find Properties", icon: Compass },
    { href: "/properties", label: "My Properties", icon: Home },
    { href: "/keywords", label: "Keywords", icon: Tags },
    { href: "/search-profiles", label: "Search Profiles", icon: Search },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row dark">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-r border-border bg-card flex flex-col shrink-0">
        <div className="h-20 flex items-center px-6 border-b border-border gap-3">
          <TrendingUp className="w-6 h-6 text-primary shrink-0" />
          <div className="leading-tight">
            <div className="font-mono font-bold text-sm tracking-widest uppercase text-primary">Stable Profits</div>
            <div className="font-mono font-bold text-xs tracking-widest uppercase text-foreground/70">Flip Finder</div>
          </div>
        </div>
        <nav className="flex-1 px-4 py-6 space-y-2">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            const isHighlight = (item as any).highlight;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : isHighlight
                    ? "text-primary border border-primary/30 bg-primary/5 hover:bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
                {isHighlight && !isActive && (
                  <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">AI</span>
                )}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <div className="flex-1 overflow-auto p-6 md:p-8">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
