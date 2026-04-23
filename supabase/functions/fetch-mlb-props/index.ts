import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ODDS_API_BASE = "https://api.the-odds-api.com/v4/sports/baseball_mlb";

// Map Odds API market keys to our stat types
const MARKET_TO_STAT: Record<string, string> = {
  // Pitcher props
  pitcher_strikeouts: "pitcher_strikeouts",
  pitcher_hits_allowed: "pitcher_hits_allowed",
  // Batter props
  batter_hits: "batter_hits",
  batter_total_bases: "batter_total_bases",
  batter_strikeouts: "batter_strikeouts",
};

const ALL_PROP_MARKETS = Object.keys(MARKET_TO_STAT).join(",");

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

    // Check if this is a retry call
    let isRetry = false;
    try {
      const body = await req.json();
      isRetry = body?.source === "cron-retry";
    } catch { /* no body */ }

    // Freshness check for retries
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

    // 1. Get upcoming MLB events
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

    // 2. Get pitcher props
    const allRows: any[] = [];

    // Fetch games up to ~2 days out
    const cutoff = new Date(now);
    cutoff.setUTCDate(cutoff.getUTCDate() + 2);
    cutoff.setUTCHours(23, 59, 59, 999);

    const eventsToFetch = futureEvents.filter(
      (e: any) => new Date(e.commence_time) <= cutoff
    );

    for (const event of eventsToFetch) {
      try {
        const propsRes = await fetch(
          `${ODDS_API_BASE}/events/${event.id}/odds?apiKey=${oddsApiKey}&regions=us&markets=${ALL_PROP_MARKETS}&oddsFormat=american&dateFormat=iso`
        );
        if (!propsRes.ok) continue;
        const propsData = await propsRes.json();

        const bookmaker = propsData.bookmakers?.[0];
        if (!bookmaker) continue;

        for (const market of bookmaker.markets) {
          const statType = MARKET_TO_STAT[market.key];
          if (!statType) continue;

          const playerMap: Record<string, { line: number; over_odds: number | null; under_odds: number | null }> = {};

          for (const outcome of market.outcomes) {
            const name = outcome.description;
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
            allRows.push({
              event_id: event.id,
              home_team: event.home_team,
              away_team: event.away_team,
              commence_time: event.commence_time,
              pitcher_name: playerName, // Field reused for batter name on batter props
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
      } catch (e) {
        console.error(`Error fetching props for event ${event.id}:`, e);
      }
    }

    // Clear old data and insert new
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
      JSON.stringify({ error: error.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
