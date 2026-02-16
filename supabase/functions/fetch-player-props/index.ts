import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ODDS_API_BASE = "https://api.the-odds-api.com/v4/sports/basketball_nba";
const CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours

// Map Odds API market keys to our stat types
const MARKET_TO_STAT: Record<string, string> = {
  player_points: "pts",
  player_rebounds: "reb",
  player_assists: "ast",
  player_threes: "3pm",
  player_points_rebounds_assists: "pra",
  player_points_assists: "pa",
  player_points_rebounds: "pr",
  player_rebounds_assists: "ra",
};

const PLAYER_PROP_MARKETS = Object.keys(MARKET_TO_STAT).join(",");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const oddsApiKey = Deno.env.get("ODDS_API")!;

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(
      authHeader.replace("Bearer ", "")
    );
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Service role client for DB writes
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Check cache freshness
    const { data: cached } = await supabase
      .from("daily_props")
      .select("fetched_at, commence_time")
      .order("fetched_at", { ascending: false })
      .limit(1);

    const now = new Date();
    let useCache = false;

    if (cached && cached.length > 0) {
      const fetchedAt = new Date(cached[0].fetched_at);
      const age = now.getTime() - fetchedAt.getTime();

      // Check if any cached games haven't started yet
      const { data: futureGames } = await supabase
        .from("daily_props")
        .select("id")
        .gt("commence_time", now.toISOString())
        .limit(1);

      if (age < CACHE_MAX_AGE_MS && futureGames && futureGames.length > 0) {
        useCache = true;
      }
    }

    if (useCache) {
      // Return cached data
      const { data: props } = await supabase
        .from("daily_props")
        .select("*")
        .gt("commence_time", now.toISOString())
        .order("commence_time", { ascending: true });

      return new Response(JSON.stringify({ props: props || [], fromCache: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch fresh data from The Odds API

    // 1. Get upcoming events
    const eventsRes = await fetch(
      `${ODDS_API_BASE}/events?apiKey=${oddsApiKey}&dateFormat=iso`
    );
    if (!eventsRes.ok) {
      throw new Error(`Events API error: ${eventsRes.status}`);
    }
    const events = await eventsRes.json();

    // Filter to future games only
    const futureEvents = events.filter(
      (e: any) => new Date(e.commence_time) > now
    );

    if (futureEvents.length === 0) {
      return new Response(
        JSON.stringify({ props: [], fromCache: false, message: "No upcoming games" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. Get game lines (spreads + totals) for all upcoming games
    const gameOddsRes = await fetch(
      `${ODDS_API_BASE}/odds?apiKey=${oddsApiKey}&regions=us&markets=spreads,totals&oddsFormat=american&dateFormat=iso`
    );
    if (!gameOddsRes.ok) {
      throw new Error(`Game odds API error: ${gameOddsRes.status}`);
    }
    const gameOdds = await gameOddsRes.json();

    // Build game lines map: eventId -> { spread, total, home_team, away_team }
    const gameLines: Record<string, { spread: number | null; total: number | null }> = {};
    for (const game of gameOdds) {
      if (new Date(game.commence_time) <= now) continue;
      const bookmaker = game.bookmakers?.[0];
      if (!bookmaker) continue;

      let spread: number | null = null;
      let total: number | null = null;

      for (const market of bookmaker.markets) {
        if (market.key === "spreads") {
          const homeOutcome = market.outcomes.find(
            (o: any) => o.name === game.home_team
          );
          if (homeOutcome) spread = homeOutcome.point;
        }
        if (market.key === "totals") {
          const overOutcome = market.outcomes.find(
            (o: any) => o.name === "Over"
          );
          if (overOutcome) total = overOutcome.point;
        }
      }
      gameLines[game.id] = { spread, total };
    }

    // 3. Get player props
    const eventIds = futureEvents.map((e: any) => e.id);
    const allRows: any[] = [];

    // Add game line rows for each future event
    for (const event of futureEvents) {
      const lines = gameLines[event.id] || { spread: null, total: null };
      allRows.push({
        event_id: event.id,
        home_team: event.home_team,
        away_team: event.away_team,
        commence_time: event.commence_time,
        prop_type: "game_line",
        spread: lines.spread,
        total: lines.total,
        fetched_at: now.toISOString(),
      });
    }

    // Fetch player props per event (batch up to 5 events to stay within budget)
    const eventsToFetch = eventIds.slice(0, 5);
    for (const eventId of eventsToFetch) {
      try {
        const propsRes = await fetch(
          `${ODDS_API_BASE}/events/${eventId}/odds?apiKey=${oddsApiKey}&regions=us&markets=${PLAYER_PROP_MARKETS}&oddsFormat=american&dateFormat=iso`
        );
        if (!propsRes.ok) continue;
        const propsData = await propsRes.json();

        const event = futureEvents.find((e: any) => e.id === eventId);
        if (!event) continue;

        const lines = gameLines[eventId] || { spread: null, total: null };
        const bookmaker = propsData.bookmakers?.[0];
        if (!bookmaker) continue;

        for (const market of bookmaker.markets) {
          const statType = MARKET_TO_STAT[market.key];
          if (!statType) continue;

          // Group outcomes by player (over/under pairs)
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

          for (const [playerName, data] of Object.entries(playerMap)) {
            allRows.push({
              event_id: eventId,
              home_team: event.home_team,
              away_team: event.away_team,
              commence_time: event.commence_time,
              player_name: playerName,
              stat_type: statType,
              line: data.line,
              over_odds: data.over_odds,
              under_odds: data.under_odds,
              bookmaker: bookmaker.key,
              spread: lines.spread,
              total: lines.total,
              prop_type: "player_prop",
              fetched_at: now.toISOString(),
            });
          }
        }
      } catch (e) {
        console.error(`Error fetching props for event ${eventId}:`, e);
      }
    }

    // Clear old cache and insert new data
    await supabase.from("daily_props").delete().lt("fetched_at", now.toISOString());

    if (allRows.length > 0) {
      // Insert in batches of 500
      for (let i = 0; i < allRows.length; i += 500) {
        const batch = allRows.slice(i, i + 500);
        const { error: insertError } = await supabase.from("daily_props").insert(batch);
        if (insertError) {
          console.error("Insert error:", insertError);
        }
      }
    }

    // Return only player props (not game_line rows) for the frontend
    const playerProps = allRows.filter((r) => r.prop_type === "player_prop");

    return new Response(
      JSON.stringify({ props: playerProps, fromCache: false, gameCount: futureEvents.length }),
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
