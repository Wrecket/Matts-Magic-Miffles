import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import Properties from "@/pages/properties";
import PropertyDetail from "@/pages/property-detail";
import Keywords from "@/pages/keywords";
import SearchProfiles from "@/pages/search-profiles";
import FindProperties from "@/pages/find-properties";
import AiSearch from "@/pages/ai-search";

const queryClient = new QueryClient();

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/properties" component={Properties} />
        <Route path="/properties/new" component={PropertyDetail} />
        <Route path="/properties/:id" component={PropertyDetail} />
        <Route path="/keywords" component={Keywords} />
        <Route path="/find" component={FindProperties} />
        <Route path="/ai-search" component={AiSearch} />
        <Route path="/search-profiles" component={SearchProfiles} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
