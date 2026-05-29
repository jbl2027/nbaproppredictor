import { useEffect, useMemo, useState } from "react";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import { WorldCupTab, type WorldCupRow } from "@/components/worldcup/WorldCupTab";
import { supabase } from "@/integrations/supabase/client";
import { HOME_ADVANTAGE_KEY, DRAW_CORRECTION_KEY } from "@/lib/worldcup/csvParser";
import type { TeamRating, ModelConstants } from "@/lib/worldcup/types";
import { FIXTURES } from "@/lib/worldcup/fixtures";
import { matchFixtureToOdds, type OddsDbRow } from "@/lib/worldcup/matchOdds";
import logo from "@/assets/logo.png";
import { Seo } from "@/components/Seo";
import { Instagram } from "lucide-react";


export default function WorldCup() {
  const [ratings, setRatings] = useState<Record<string, TeamRating> | null>(null);
  const [consts, setConsts] = useState<ModelConstants | null>(null);
  const [rows, setRows] = useState<WorldCupRow[]>([]);
  const [oddsConnected, setOddsConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [teamsRes, oddsRes, settingsRes] = await Promise.all([
          supabase.from("worldcup_teams").select("team, attack, defense"),
          supabase
            .from("worldcup_odds")
            .select(
              "event_id, home_team, away_team, home_decimal, draw_decimal, away_decimal, over_decimal, under_decimal, total_point, btts_yes_decimal, btts_no_decimal, bookmaker",
            ),
          supabase.from("worldcup_match_settings").select("event_id, host_advantage"),
        ]);
        if (teamsRes.error) throw teamsRes.error;

        const map: Record<string, TeamRating> = {};
        let homeAdv = 0;
        let rho = 0;
        (teamsRes.data ?? []).forEach((row) => {
          if (row.team === HOME_ADVANTAGE_KEY) {
            homeAdv = Number(row.attack) || 0;
          } else if (row.team === DRAW_CORRECTION_KEY) {
            rho = Number(row.attack) || 0;
          } else if (row.attack != null && row.defense != null) {
            map[row.team] = { attack: Number(row.attack), defense: Number(row.defense) };
          }
        });

        const oddsRows = (oddsRes.data ?? []) as OddsDbRow[];
        const ratingNames = Object.keys(map);
        const settingsMap = new Map<string, boolean>();
        (settingsRes.data ?? []).forEach((s) =>
          settingsMap.set(s.event_id, s.host_advantage),
        );

        const builtRows: WorldCupRow[] = FIXTURES.map((fx) => {
          const { eventId, odds } = matchFixtureToOdds(fx, oddsRows, ratingNames);
          const defaultHost = !!(fx.host_team && fx.host_team.trim() !== "");
          const hostOverride =
            eventId != null && settingsMap.has(eventId)
              ? settingsMap.get(eventId)!
              : defaultHost;
          return { fixture: fx, eventId, odds, hostOverride };
        });

        setRatings(map);
        setConsts({ homeAdv, rho });
        setRows(builtRows);
        setOddsConnected(oddsRows.some((r) => r.home_decimal != null));
      } catch (err) {
        console.error("Failed to load World Cup data:", err);
        setRatings({});
        setConsts({ homeAdv: 0, rho: 0 });
        setRows([]);
      }
      setLoading(false);
    }
    load();
  }, []);

  const hasData = useMemo(
    () => !!ratings && Object.keys(ratings).length > 0,
    [ratings],
  );

  return (
    <>
      <Seo
        title="World Cup 2026 Match Model — Dixon-Coles Predictions"
        description="FIFA World Cup 2026 match predictions using a Dixon-Coles Poisson model: 1X2, over/under 2.5, both teams to score, scoreline heatmaps and goal distributions."
        path="/worldcup"
      />
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="max-w-[1240px] mx-auto px-5 py-8 relative z-[1]">
        <header className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <img src={logo} alt="Prop Predictor logo" className="h-9 w-9 rounded-lg" />
            <div>
              <h1 className="font-serif text-xl gradient-title leading-tight">World Cup 2026</h1>
              <p className="text-[11px] text-muted-foreground">Match Model</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={22} />
            </a>
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <AccountMenu />
          </div>
        </header>

        <AppNavigation />

        {loading && (
          <div className="flex justify-center py-16">
            <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
          </div>
        )}

        {!loading && !hasData && (
          <div className="bg-card border border-border rounded-xl p-8 mb-6 text-center">
            <div className="text-3xl mb-3">⚽</div>
            <p className="text-sm text-muted-foreground">
              World Cup team ratings are not yet available. Upload them in the Admin tab.
            </p>
          </div>
        )}

        {!loading && hasData && ratings && consts && (
          <WorldCupTab rows={rows} ratings={ratings} consts={consts} oddsConnected={oddsConnected} />
        )}
      </div>
    </>
  );
}
