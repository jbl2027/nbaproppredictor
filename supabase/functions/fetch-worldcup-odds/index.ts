import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SPORT = "soccer_fifa_world_cup";
const BASE = `https://api.the-odds-api.com/v4/sports/${SPORT}`;
const PREFERRED_BOOKS = ["fanduel", "draftkings", "betmgm", "williamhill_us", "pinnacle"];

interface OddsRow {
  event_id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
  bookmaker: string | null;
  home_decimal: number | null;
  draw_decimal: number | null;
  away_decimal: number | null;
  over_decimal: number | null;
  under_decimal: number | null;
  total_point: number | null;
  btts_yes_decimal: number | null;
  btts_no_decimal: number | null;
  fetched_at: string;
}

// Pick the most-preferred bookmaker that carries the requested market.
function pickBook(bookmakers: any[], marketKey: string): any | null {
  if (!bookmakers || bookmakers.length === 0) return null;
  const has = (b: any) => b.markets?.some((m: any) => m.key === marketKey);
  for (const pref of PREFERRED_BOOKS) {
    const found = bookmakers.find((b: any) => b.key === pref && has(b));
    if (found) return found;
  }
  return bookmakers.find(has) ?? null;
}

function market(book: any, key: string): any | null {
  return book?.markets?.find((m: any) => m.key === key) ?? null;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await fn(items[cur]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const apiKey = Deno.env.get("ODDS_API2")!;

    // 1. Events list (does not consume quota).
    const eventsRes = await fetch(`${BASE}/events?apiKey=${apiKey}&dateFormat=iso`);
    if (!eventsRes.ok) throw new Error(`Events API error: ${eventsRes.status}`);
    const events = await eventsRes.json();
    if (!Array.isArray(events) || events.length === 0) {
      return new Response(
        JSON.stringify({ message: "No World Cup events listed yet", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const rowMap = new Map<string, OddsRow>();
    const now = new Date().toISOString();
    for (const e of events) {
      rowMap.set(e.id, {
        event_id: e.id,
        home_team: e.home_team,
        away_team: e.away_team,
        commence_time: e.commence_time,
        bookmaker: null,
        home_decimal: null, draw_decimal: null, away_decimal: null,
        over_decimal: null, under_decimal: null, total_point: null,
        btts_yes_decimal: null, btts_no_decimal: null,
        fetched_at: now,
      });
    }

    // 2. Bulk odds for h2h (1X2) + totals (cheap: one call for all events).
    const bulkRes = await fetch(
      `${BASE}/odds?apiKey=${apiKey}&regions=us,uk,eu&markets=h2h,totals&oddsFormat=decimal&dateFormat=iso`,
    );
    if (bulkRes.ok) {
      const bulk = await bulkRes.json();
      for (const event of bulk) {
        const row = rowMap.get(event.id);
        if (!row) continue;

        const h2hBook = pickBook(event.bookmakers, "h2h");
        const h2h = market(h2hBook, "h2h");
        if (h2h) {
          row.bookmaker = h2hBook.title;
          for (const o of h2h.outcomes) {
            if (o.name === event.home_team) row.home_decimal = o.price;
            else if (o.name === event.away_team) row.away_decimal = o.price;
            else if (o.name === "Draw") row.draw_decimal = o.price;
          }
        }

        // Find an Over/Under 2.5 line from ANY book that offers it. The model's
        // totals threshold is 2.5, so we ignore other lines (2.0, 2.75, ...).
        // Different books post different "main" lines, so scanning all of them
        // recovers totals for matches the single preferred book doesn't cover.
        for (const b of event.bookmakers ?? []) {
          const tot = market(b, "totals");
          if (!tot) continue;
          const over = tot.outcomes.find((o: any) => o.name === "Over" && o.point === 2.5);
          const under = tot.outcomes.find((o: any) => o.name === "Under" && o.point === 2.5);
          if (over && under) {
            row.over_decimal = over.price;
            row.under_decimal = under.price;
            row.total_point = 2.5;
            break;
          }
        }

      }
    } else {
      console.warn("Bulk odds error:", bulkRes.status, await bulkRes.text());
    }

    // 3. Per-event BTTS (not available on the bulk endpoint). us region only to limit cost.
    const ids = [...rowMap.keys()];
    await mapWithConcurrency(ids, 8, async (id) => {
      try {
        const res = await fetch(
          `${BASE}/events/${id}/odds?apiKey=${apiKey}&regions=us,uk,eu&markets=btts&oddsFormat=decimal&dateFormat=iso`,
        );
        if (!res.ok) return;
        const ev = await res.json();
        const row = rowMap.get(id);
        if (!row) return;
        const bttsBook = pickBook(ev.bookmakers, "btts");
        const btts = market(bttsBook, "btts");
        if (btts) {
          for (const o of btts.outcomes) {
            if (o.name === "Yes") row.btts_yes_decimal = o.price;
            else if (o.name === "No") row.btts_no_decimal = o.price;
          }
        }
      } catch (err) {
        console.warn("btts fetch failed for", id, String(err));
      }
    });

    const rows = [...rowMap.values()];

    // 4. Replace cache wholesale.
    await supabase.from("worldcup_odds").delete().gte("id", "00000000-0000-0000-0000-000000000000");
    if (rows.length > 0) {
      const { error: insertErr } = await supabase.from("worldcup_odds").insert(rows);
      if (insertErr) throw insertErr;
    }

    const withOdds = rows.filter((r) => r.home_decimal != null).length;
    return new Response(
      JSON.stringify({
        message: `Stored ${rows.length} World Cup matches (${withOdds} with 1X2 odds)`,
        count: rows.length,
        withOdds,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("fetch-worldcup-odds error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
