import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Auth from "./pages/Auth";
import Admin from "./pages/Admin";
import NBAPage from "./pages/NBA";
import Landing from "./pages/Landing";
import Pricing from "./pages/Pricing";
import NCAAB from "./pages/NCAAB";
import MLB from "./pages/MLB";
import WorldCup from "./pages/WorldCup";
import WorldCupPreview from "./pages/WorldCupPreview";
import HowItWorks from "./pages/HowItWorks";
import OAuthConsent from "./pages/OAuthConsent";
import NotFound from "./pages/NotFound";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicOrAuthRoute } from "./components/PublicOrAuthRoute";
import { ErrorBoundary } from "./components/ErrorBoundary";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<PublicOrAuthRoute publicElement={<Landing />} authElement={<MLB />} />} />
            <Route path="/nba" element={<ProtectedRoute><NBAPage /></ProtectedRoute>} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
            <Route path="/world-cup-2026" element={<WorldCupPreview />} />
            <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
            <Route path="/mlb" element={<ProtectedRoute><MLB /></ProtectedRoute>} />
            <Route path="/ncaab" element={<ProtectedRoute><NCAAB /></ProtectedRoute>} />
            <Route path="/worldcup" element={<ProtectedRoute><WorldCup /></ProtectedRoute>} />
            <Route path="/pricing" element={<ProtectedRoute><Pricing /></ProtectedRoute>} />
            <Route path="/how-it-works" element={<ProtectedRoute><HowItWorks /></ProtectedRoute>} />
            <Route path="/results" element={<ProtectedRoute><HowItWorks /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
