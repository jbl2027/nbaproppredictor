import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ODDS_API_BASE = "https://api.the-odds-api.com/v4/sports/baseball_mlb";

// Map Odds API market keys to our stat types
const MARKET_TO_STAT: Record<string, string> = {
  pitcher_strikeouts: "pitcher_strikeouts",
  pitcher_hits_allowed: "pitcher_hits_allowed",
  batter_hits: "batter_hits",
  batter_total_bases: "batter_total_bases",
  batter_strikeouts: "batter_strikeouts",
};

const ALL_PROP_MARKETS = Object.keys(MARKET_TO_STAT).join(",");

// Preferred bookmakers in priority order — used only to pick the PRIMARY book for
// backward compatibility. Consensus aggregates across ALL US books in the response.
const PREFERRED_BOOKMAKERS = [
  "fanduel", "draftkings", "betmgm", "caesars", "betrivers",
  "pointsbetus", "williamhill_us", "wynnbet", "bovada", "betonlineag",
];

// American odds → implied probability
function americanToImpliedProb(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? Math.abs(odds) / (Math.abs(odds) + 100) : 100 / (odds + 100);
}
// American odds → decimal payout multiplier
function americanToDecimal(odds: number): number {
  if (odds === 0) return 0;
  return odds < 0 ? 1 + 100 / Math.abs(odds) : 1 + odds / 100;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const oddsApiKey = Deno.env.get("ODDS_API2")!;

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const now = new Date();

    // Optional debug mode: ?debug=1 returns raw bookmaker/market structure for first event
    const url = new URL(req.url);
    const debug = url.searchParams.get("debug") === "1";

    let isRetry = false;
    try {
      const body = await req.json();
      isRetry = body?.source === "cron-retry";
    } catch { /* no body */ }

    if (isRetry) {
      const { data: latest } = await supabase
        .from("mlb_daily_props")
        .select("fetched_at")
        .order("fetched_at", { ascending: false })
        .limit(1);

      if (latest?.[0]?.fetched_at) {
        const lastFetched = new Date(latest[0].fetched_at);
        const minutesAgo = (now.getTime() - lastFetched.getTime()) / 60000;
        if (minutesAgo < 10) {
          return new Response(
            JSON.stringify({ success: true, message: "Data already fresh, skipping retry", lastFetched: latest[0].fetched_at }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    }

    const eventsRes = await fetch(
      `${ODDS_API_BASE}/events?apiKey=${oddsApiKey}&dateFormat=iso`
    );
    if (!eventsRes.ok) {
      throw new Error(`Events API error: ${eventsRes.status}`);
    }
    const events = await eventsRes.json();

    const futureEvents = events.filter(
      (e: any) => new Date(e.commence_time) > now
    );

    if (futureEvents.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No upcoming MLB games", propsCount: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const allRows: any[] = [];

    const cutoff = new Date(now);
    cutoff.setUTCDate(cutoff.getUTCDate() + 2);
    cutoff.setUTCHours(23, 59, 59, 999);

    const eventsToFetch = futureEvents.filter(
      (e: any) => new Date(e.commence_time) <= cutoff
    );

    const debugInfo: any[] = [];

    for (const event of eventsToFetch) {
      try {
        const propsRes = await fetch(
          `${ODDS_API_BASE}/events/${event.id}/odds?apiKey=${oddsApiKey}&regions=us&markets=${ALL_PROP_MARKETS}&oddsFormat=american&dateFormat=iso`
        );
        if (!propsRes.ok) {
          if (debug) debugInfo.push({ event: `${event.away_team}@${event.home_team}`, error: `HTTP ${propsRes.status}` });
          continue;
        }
        const propsData = await propsRes.json();

        const bookmakers = propsData.bookmakers || [];
        if (bookmakers.length === 0) {
          if (debug) debugInfo.push({ event: `${event.away_team}@${event.home_team}`, bookmakers: [] });
          continue;
        }

        if (debug) {
          debugInfo.push({
            event: `${event.away_team}@${event.home_team}`,
            commence_time: event.commence_time,
            bookmakers: bookmakers.map((b: any) => ({
              key: b.key,
              markets: b.markets.map((m: any) => ({ key: m.key, outcomes: m.outcomes.length })),
            })),
          });
        }

        // For each market type, find the best bookmaker that offers it
        // Track which (market, player) pairs we've already added to avoid duplicates
        const seen = new Set<string>();

        // Sort bookmakers by preference
        const sortedBooks = [...bookmakers].sort((a: any, b: any) => {
          const ai = PREFERRED_BOOKMAKERS.indexOf(a.key);
          const bi = PREFERRED_BOOKMAKERS.indexOf(b.key);
          return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        });

        for (const bookmaker of sortedBooks) {
          for (const market of bookmaker.markets || []) {
            const statType = MARKET_TO_STAT[market.key];
            if (!statType) continue;

            const playerMap: Record<string, { line: number; over_odds: number | null; under_odds: number | null }> = {};

            for (const outcome of market.outcomes) {
              const name = outcome.description;
              if (!name) continue;
              if (!playerMap[name]) {
                playerMap[name] = { line: outcome.point, over_odds: null, under_odds: null };
              }
              if (outcome.name === "Over") {
                playerMap[name].over_odds = outcome.price;
                playerMap[name].line = outcome.point;
              } else if (outcome.name === "Under") {
                playerMap[name].under_odds = outcome.price;
              }
            }

            const propType = statType.startsWith("pitcher_") ? "pitcher_prop" : "batter_prop";

            for (const [playerName, data] of Object.entries(playerMap)) {
              const dedupeKey = `${statType}|${playerName}`;
              if (seen.has(dedupeKey)) continue;
              seen.add(dedupeKey);

              allRows.push({
                event_id: event.id,
                home_team: event.home_team,
                away_team: event.away_team,
                commence_time: event.commence_time,
                pitcher_name: playerName,
                stat_type: statType,
                line: data.line,
                over_odds: data.over_odds,
                under_odds: data.under_odds,
                bookmaker: bookmaker.key,
                prop_type: propType,
                fetched_at: now.toISOString(),
              });
            }
          }
        }
      } catch (e) {
        console.error(`Error fetching props for event ${event.id}:`, e);
      }
    }

    if (debug) {
      return new Response(
        JSON.stringify({ debug: true, eventsToFetch: eventsToFetch.length, debugInfo, sampleRows: allRows.slice(0, 5) }, null, 2),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    await supabase.from("mlb_daily_props").delete().neq("id", "00000000-0000-0000-0000-000000000000");

    if (allRows.length > 0) {
      for (let i = 0; i < allRows.length; i += 500) {
        const batch = allRows.slice(i, i + 500);
        const { error: insertError } = await supabase.from("mlb_daily_props").insert(batch);
        if (insertError) {
          console.error("Insert error:", insertError);
        }
      }
    }

    const pitcherPropsCount = allRows.filter(r => r.prop_type === "pitcher_prop").length;
    const batterPropsCount = allRows.filter(r => r.prop_type === "batter_prop").length;

    return new Response(
      JSON.stringify({ success: true, propsCount: pitcherPropsCount, batterPropsCount, gamesCount: eventsToFetch.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
