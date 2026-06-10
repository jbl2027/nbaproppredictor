import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ODDS_API_BASE = "https://api.the-odds-api.com/v4/sports/baseball_mlb";

// Alternate batter hits market exposes Over 0.5 / 1.5 / 2.5 ... lines.
// We want the "1+ hit" line (Over 0.5).
const ALT_MARKET = "batter_hits_alternate";

const PREFERRED_BOOKMAKERS = [
  "fanduel", "draftkings", "betmgm", "caesars", "betrivers",
  "pointsbetus", "williamhill_us", "wynnbet", "bovada", "betonlineag",
];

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

    const url = new URL(req.url);
    const debug = url.searchParams.get("debug") === "1";

    const eventsRes = await fetch(
      `${ODDS_API_BASE}/events?apiKey=${oddsApiKey}&dateFormat=iso`,
    );
    if (!eventsRes.ok) {
      throw new Error(`Events API error: ${eventsRes.status}`);
    }
    const events = await eventsRes.json();

    const cutoff = new Date(now);
    cutoff.setUTCDate(cutoff.getUTCDate() + 2);
    cutoff.setUTCHours(23, 59, 59, 999);

    const eventsToFetch = events.filter(
      (e: any) => new Date(e.commence_time) > now && new Date(e.commence_time) <= cutoff,
    );

    if (eventsToFetch.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No upcoming MLB games", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const allRows: any[] = [];
    const debugInfo: any[] = [];

    for (const event of eventsToFetch) {
      try {
        const propsRes = await fetch(
          `${ODDS_API_BASE}/events/${event.id}/odds?apiKey=${oddsApiKey}&regions=us&markets=${ALT_MARKET}&oddsFormat=american&dateFormat=iso`,
        );
        if (!propsRes.ok) {
          if (debug) debugInfo.push({ event: `${event.away_team}@${event.home_team}`, error: `HTTP ${propsRes.status}` });
          continue;
        }
        const propsData = await propsRes.json();
        const bookmakers = propsData.bookmakers || [];

        const sortedBooks = [...bookmakers].sort((a: any, b: any) => {
          const ai = PREFERRED_BOOKMAKERS.indexOf(a.key);
          const bi = PREFERRED_BOOKMAKERS.indexOf(b.key);
          return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        });

        // Take the Over 0.5 price from the most-preferred book that offers it
        const seen = new Set<string>();
        for (const bookmaker of sortedBooks) {
          for (const market of bookmaker.markets || []) {
            if (market.key !== ALT_MARKET) continue;
            for (const outcome of market.outcomes || []) {
              if (outcome.name !== "Over") continue;
              if (Number(outcome.point) !== 0.5) continue;
              const name = outcome.description;
              if (!name || seen.has(name)) continue;
              seen.add(name);
              allRows.push({
                event_id: event.id,
                home_team: event.home_team,
                away_team: event.away_team,
                commence_time: event.commence_time,
                player_name: name,
                line: 0.5,
                over_odds: outcome.price,
                bookmaker: bookmaker.key,
                fetched_at: now.toISOString(),
              });
            }
          }
        }
      } catch (e) {
        console.error(`Error fetching alt hit odds for event ${event.id}:`, e);
      }
    }

    if (debug) {
      return new Response(
        JSON.stringify({ debug: true, eventsToFetch: eventsToFetch.length, sampleRows: allRows.slice(0, 10), debugInfo }, null, 2),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    await supabase.from("mlb_alt_hit_odds").delete().neq("id", "00000000-0000-0000-0000-000000000000");

    if (allRows.length > 0) {
      for (let i = 0; i < allRows.length; i += 500) {
        const batch = allRows.slice(i, i + 500);
        const { error: insertError } = await supabase.from("mlb_alt_hit_odds").insert(batch);
        if (insertError) console.error("Insert error:", insertError);
      }
    }

    return new Response(
      JSON.stringify({ success: true, count: allRows.length, gamesCount: eventsToFetch.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
