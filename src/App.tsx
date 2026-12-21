import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Index from "./pages/Index";
import { GameStage, ReturnToGame } from "./games/Stage";

// Every page except the landing loads on demand, so the forest opens fast.
const CsvDashboard = lazy(() => import("./pages/CsvDashboard"));
const BudgetMaker = lazy(() => import("./pages/BudgetMaker"));
const NetWorthTracker = lazy(() => import("./pages/NetWorthTracker"));
const FireCalculator = lazy(() => import("./pages/FireCalculator"));
const LeadAutomation = lazy(() => import("./pages/LeadAutomation"));
const NotFound = lazy(() => import("./pages/NotFound"));
const OfferteGenerator = lazy(() => import("./pages/OfferteGenerator"));
const Vee = lazy(() => import("./pages/Vee"));
const Pepudo = lazy(() => import("./pages/Pepudo"));
const Pepebo = lazy(() => import("./pages/Pepebo"));
const Pepe7 = lazy(() => import("./pages/Pepe7"));
const Pepala = lazy(() => import("./pages/Pepala"));
const Pepo = lazy(() => import("./pages/Pepo"));
const PepePunch = lazy(() => import("./pages/PepePunch"));
const PepeSplash = lazy(() => import("./pages/PepeSplash"));
const PepeRoll = lazy(() => import("./pages/PepeRoll"));
const Play = lazy(() => import("./pages/Play"));
const Rally = lazy(() => import("./pages/Rally"));
const Gauntlet = lazy(() => import("./gauntlet/GauntletRoutes"));

const queryClient = new QueryClient();

/** Game pages stay mounted after you leave them, so a game keeps running when you press Back. */
const GAME_PAGES = {
  "/play": Play,
  "/pepudo": Pepudo,
  "/pepebo": Pepebo,
  "/pepe7": Pepe7,
  "/pepala": Pepala,
  "/peperoll": PepeRoll,
  "/pepo": Pepo,
  "/punch": PepePunch,
  "/splash": PepeSplash,
};

/** The game used to live at /#/gauntlet; keep old links working. */
const GauntletRedirect = () => {
  const { pathname, search } = useLocation();
  return <Navigate replace to={pathname.replace(/^\/gauntlet/, "/pepetle") + search} />;
};

const PageLoading = () => (
  <div className="flex min-h-screen items-center justify-center" style={{ background: "#061210" }} role="status">
    <span className="sr-only">Loading…</span>
    <span
      aria-hidden
      style={{
        width: 12,
        height: 12,
        borderRadius: 999,
        background: "#f5d37a",
        boxShadow: "0 0 18px 6px rgba(245, 211, 122, 0.45)",
      }}
    />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <HashRouter>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/pepetle/*" element={<Gauntlet />} />
            <Route path="/gauntlet/*" element={<GauntletRedirect />} />
            <Route path="/csv-dashboard" element={<CsvDashboard />} />
            <Route path="/budget-maker" element={<BudgetMaker />} />
            <Route path="/net-worth" element={<NetWorthTracker />} />
            <Route path="/fire-calculator" element={<FireCalculator />} />
            <Route path="/lead-automation" element={<LeadAutomation />} />
            <Route path="/offerte-generator" element={<OfferteGenerator />} />
            <Route path="/vee" element={<Vee />} />
            <Route path="/rally" element={<Rally />} />
            {Object.keys(GAME_PAGES).map((path) => (
              <Route key={path} path={path} element={null} />
            ))}
            <Route path="/games" element={<Navigate replace to="/play" />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <GameStage pages={GAME_PAGES} />
        <ReturnToGame pages={GAME_PAGES} />
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
