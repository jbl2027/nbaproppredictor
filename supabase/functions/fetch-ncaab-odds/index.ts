import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ODDS_API_BASE = "https://api.the-odds-api.com/v4/sports/basketball_ncaab";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const oddsApiKey = Deno.env.get("ODDS_API2")!;

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Fetch upcoming events
    const eventsRes = await fetch(
      `${ODDS_API_BASE}/events?apiKey=${oddsApiKey}&dateFormat=iso`
    );
    if (!eventsRes.ok) {
      throw new Error(`Events API error: ${eventsRes.status}`);
    }
    const events = await eventsRes.json();

    // Filter to games starting within the next 24 hours
    const now = new Date();
    const cutoff = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const todayEvents = events.filter((e: any) => {
      const start = new Date(e.commence_time);
      return start >= now && start <= cutoff;
    });

    if (todayEvents.length === 0) {
      return new Response(
        JSON.stringify({ message: "No NCAAB games in the next 48 hours", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const eventIds = todayEvents.map((e: any) => e.id);

    // 2. Fetch odds for spreads, totals, and moneyline
    const oddsRes = await fetch(
      `${ODDS_API_BASE}/odds?apiKey=${oddsApiKey}&regions=us&markets=spreads,totals,h2h&oddsFormat=american&dateFormat=iso&eventIds=${eventIds.join(",")}`
    );
    if (!oddsRes.ok) {
      throw new Error(`Odds API error: ${oddsRes.status}`);
    }
    const oddsData = await oddsRes.json();

    // 3. Parse odds into rows - pick first available bookmaker per event
    const allRows: any[] = [];

    for (const event of oddsData) {
      if (!event.bookmakers || event.bookmakers.length === 0) continue;

      // Prefer FanDuel, then DraftKings, then first available
      const preferred = ["fanduel", "draftkings"];
      let book = event.bookmakers[0];
      for (const pref of preferred) {
        const found = event.bookmakers.find((b: any) => b.key === pref);
        if (found) { book = found; break; }
      }

      let spreadHome: number | null = null;
      let spreadAway: number | null = null;
      let total: number | null = null;
      let homeMl: number | null = null;
      let awayMl: number | null = null;

      for (const market of book.markets) {
        if (market.key === "spreads") {
          for (const outcome of market.outcomes) {
            if (outcome.name === event.home_team) spreadHome = outcome.point;
            if (outcome.name === event.away_team) spreadAway = outcome.point;
          }
        }
        if (market.key === "totals") {
          const overOutcome = market.outcomes.find((o: any) => o.name === "Over");
          if (overOutcome) total = overOutcome.point;
        }
        if (market.key === "h2h") {
          for (const outcome of market.outcomes) {
            if (outcome.name === event.home_team) homeMl = Math.round(outcome.price);
            if (outcome.name === event.away_team) awayMl = Math.round(outcome.price);
          }
        }
      }

      allRows.push({
        event_id: event.id,
        home_team: event.home_team,
        away_team: event.away_team,
        commence_time: event.commence_time,
        spread_home: spreadHome,
        spread_away: spreadAway,
        total,
        home_ml: homeMl,
        away_ml: awayMl,
        bookmaker: book.title,
        fetched_at: new Date().toISOString(),
      });
    }

    // 4. Filter out speculative/futures lines: if a team appears in multiple
    // events, keep only the earliest game (the confirmed one).
    const teamFirstEvent = new Map<string, string>();
    const sortedRows = [...allRows].sort((a, b) =>
      new Date(a.commence_time).getTime() - new Date(b.commence_time).getTime()
    );

    for (const row of sortedRows) {
      if (!teamFirstEvent.has(row.home_team)) teamFirstEvent.set(row.home_team, row.event_id);
      if (!teamFirstEvent.has(row.away_team)) teamFirstEvent.set(row.away_team, row.event_id);
    }

    const rows = sortedRows.filter(row =>
      teamFirstEvent.get(row.home_team) === row.event_id &&
      teamFirstEvent.get(row.away_team) === row.event_id
    );

    // 4. Clear old odds and insert fresh
    await supabase.from("ncaab_daily_odds").delete().lt("commence_time", now.toISOString());
    // Also clear today's stale data for re-fetch
    if (rows.length > 0) {
      const eventIdsToDelete = rows.map(r => r.event_id);
      await supabase.from("ncaab_daily_odds").delete().in("event_id", eventIdsToDelete);
    }

    if (rows.length > 0) {
      const { error: insertErr } = await supabase.from("ncaab_daily_odds").insert(rows);
      if (insertErr) throw insertErr;
    }

    return new Response(
      JSON.stringify({ message: `Fetched odds for ${rows.length} NCAAB games`, count: rows.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("fetch-ncaab-odds error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
