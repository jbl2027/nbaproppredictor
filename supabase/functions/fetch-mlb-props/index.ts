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

// Alternate batter hits exposes the 1+ hit price (Over 0.5) for players whose
// main posted hits line is 1.5. Used ONLY to build the 1+ Hit cheatsheet's
// consensus/best-price pool for ALT players; never mixed with the 1.5 main line.
const ALT_HIT_MARKET = "batter_hits_alternate";
const TARGET_HIT_POINT = 0.5;
const ALL_PROP_MARKETS = [...Object.keys(MARKET_TO_STAT), ALT_HIT_MARKET].join(",");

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
// decimal payout multiplier → American odds
function decimalToAmerican(dec: number): number {
  if (dec <= 1) return 0;
  return dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
}

function lineKey(line: number): string {
  return Number(line).toFixed(1);
}

function isSameLine(line: number, target: number): boolean {
  return Math.abs(Number(line) - target) < 0.01;
}

type BookLine = { book: string; line: number; over: number | null; under: number | null };

function summarizeSameLinePool(books: BookLine[], allowOneSidedConsensus = false) {
  const overBooks = books.filter((b) => b.over != null && b.over !== 0);
  let devigSum = 0;
  let twoSidedCount = 0;

  for (const b of books) {
    if (b.over != null && b.under != null && b.over !== 0 && b.under !== 0) {
      const rawOver = americanToImpliedProb(b.over);
      const rawUnder = americanToImpliedProb(b.under);
      const denom = rawOver + rawUnder;
      if (denom > 0) {
        devigSum += rawOver / denom;
        twoSidedCount++;
      }
    }
  }

  let marketConsensusProb: number | null = twoSidedCount > 0 ? devigSum / twoSidedCount : null;
  let bookCount = twoSidedCount;

  // Alternate 1+ hit markets may be over-only. When no matching under exists,
  // use only same-line over prices rather than falling back to the 1.5 market.
  if (marketConsensusProb == null && allowOneSidedConsensus && overBooks.length > 0) {
    marketConsensusProb = overBooks.reduce((sum, b) => sum + americanToImpliedProb(b.over!), 0) / overBooks.length;
    bookCount = overBooks.length;
  }

  // Per-book over price breakdown for the SAME line, deduped per book (keep best
  // price per book), sorted best → worst so the UI can show a comparison list.
  const bestByBook = new Map<string, number>();
  for (const b of overBooks) {
    const prev = bestByBook.get(b.book);
    if (prev == null || americanToDecimal(b.over!) > americanToDecimal(prev)) {
      bestByBook.set(b.book, b.over!);
    }
  }
  const bookOdds = [...bestByBook.entries()]
    .map(([book, odds]) => ({ book, odds }))
    .sort((a, c) => americanToDecimal(c.odds) - americanToDecimal(a.odds));

  if (marketConsensusProb == null || bookCount === 0) {
    return { marketConsensusProb: null, bestOverOdds: null, bestOverBook: null, bookCount: 0, avgOverOdds: null, bookOdds: [] };
  }

  let bestOverOdds: number | null = null;
  let bestOverBook: string | null = null;
  let bestDec = -Infinity;
  for (const b of overBooks) {
    const dec = americanToDecimal(b.over!);
    if (dec > bestDec) {
      bestDec = dec;
      bestOverOdds = b.over;
      bestOverBook = b.book;
    }
  }

  // Consensus (average) price: mean decimal across all books offering an over, → American.
  let avgOverOdds: number | null = null;
  if (bookOdds.length > 0) {
    const avgDec = bookOdds.reduce((sum, b) => sum + americanToDecimal(b.odds), 0) / bookOdds.length;
    avgOverOdds = decimalToAmerican(avgDec);
  }

  return { marketConsensusProb, bestOverOdds, bestOverBook, bookCount, avgOverOdds, bookOdds };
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

        // Aggregate across ALL US books per (statType, player). Main market points
        // stay separated so 1.5 lines cannot leak into a 0.5 pool. Alternate 1+ hit
        // (Over 0.5) prices are pooled separately for ALT players.
        const agg: Record<string, Record<string, { books: BookLine[]; propType: string }>> = {};
        const altHitAgg: Record<string, BookLine[]> = {};

        // Priority lookup for selecting the PRIMARY book (backward compatibility)
        const bookPriority = (key: string) => {
          const i = PREFERRED_BOOKMAKERS.indexOf(key);
          return i === -1 ? 999 : i;
        };

        for (const bookmaker of bookmakers) {
          for (const market of bookmaker.markets || []) {
            if (market.key === ALT_HIT_MARKET) {
              // Only the 0.5 (1+ hit) outcome — strictly grouped by point.
              const playerMap: Record<string, { line: number; over: number | null; under: number | null }> = {};
              for (const outcome of market.outcomes || []) {
                const name = outcome.description;
                const point = Number(outcome.point);
                if (!name || !isSameLine(point, TARGET_HIT_POINT)) continue;
                if (!playerMap[name]) {
                  playerMap[name] = { line: TARGET_HIT_POINT, over: null, under: null };
                }
                if (outcome.name === "Over") {
                  playerMap[name].over = outcome.price;
                } else if (outcome.name === "Under") {
                  playerMap[name].under = outcome.price;
                }
              }
              for (const [playerName, data] of Object.entries(playerMap)) {
                if (!altHitAgg[playerName]) altHitAgg[playerName] = [];
                altHitAgg[playerName].push({
                  book: bookmaker.key,
                  line: data.line,
                  over: data.over,
                  under: data.under,
                });
              }
              continue;
            }

            const statType = MARKET_TO_STAT[market.key];
            if (!statType) continue;


            const propType = statType.startsWith("pitcher_") ? "pitcher_prop" : "batter_prop";

            // Build this book's per-player, per-point line for this market.
            // Never merge outcomes from different points for the same player.
            const playerMap: Record<string, Record<string, { line: number; over: number | null; under: number | null }>> = {};
            for (const outcome of market.outcomes) {
              const name = outcome.description;
              const point = Number(outcome.point);
              if (!name) continue;
              const key = lineKey(point);
              if (!playerMap[name]) playerMap[name] = {};
              if (!playerMap[name][key]) {
                playerMap[name][key] = { line: point, over: null, under: null };
              }
              if (outcome.name === "Over") {
                playerMap[name][key].over = outcome.price;
              } else if (outcome.name === "Under") {
                playerMap[name][key].under = outcome.price;
              }
            }

            if (!agg[statType]) agg[statType] = {};
            for (const [playerName, lines] of Object.entries(playerMap)) {
              if (!agg[statType][playerName]) {
                agg[statType][playerName] = { books: [], propType };
              }
              for (const data of Object.values(lines)) {
                agg[statType][playerName].books.push({
                  book: bookmaker.key,
                  line: data.line,
                  over: data.over,
                  under: data.under,
                });
              }
            }
          }
        }

        // Emit ONE row per (statType, player) with consensus + primary book fields
        const eventDebug: any[] = [];
        for (const [statType, players] of Object.entries(agg)) {
          for (const [playerName, info] of Object.entries(players)) {
            const { books, propType } = info;

            // Primary book (backward compatibility) via PREFERRED_BOOKMAKERS priority
            const primary = [...books].sort((a, b) => bookPriority(a.book) - bookPriority(b.book))[0];
            const isAltHitRow = statType === "batter_hits" && !isSameLine(primary.line, TARGET_HIT_POINT);
            const consensusPool = isAltHitRow
              ? (altHitAgg[playerName] || []).filter((b) => isSameLine(b.line, TARGET_HIT_POINT))
              : books.filter((b) => isSameLine(b.line, primary.line));
            const consensus = summarizeSameLinePool(consensusPool, isAltHitRow);

            allRows.push({
              event_id: event.id,
              home_team: event.home_team,
              away_team: event.away_team,
              commence_time: event.commence_time,
              pitcher_name: playerName,
              stat_type: statType,
              line: primary.line,
              over_odds: primary.over,
              under_odds: primary.under,
              bookmaker: primary.book,
              prop_type: propType,
              market_consensus_prob: consensus.marketConsensusProb,
              best_over_odds: consensus.bestOverOdds,
              best_over_book: consensus.bestOverBook,
              book_count: consensus.bookCount,
              avg_over_odds: consensus.avgOverOdds,
              book_odds: consensus.bookOdds,
              fetched_at: now.toISOString(),
            });

            if (debug && eventDebug.length < 5) {
              eventDebug.push({
                player: playerName,
                stat_type: statType,
                consensus_pool: consensusPool.map((b) => ({ book: b.book, line: b.line, over: b.over, under: b.under })),
                market_consensus_prob: consensus.marketConsensusProb,
                book_count: consensus.bookCount,
                best_over_odds: consensus.bestOverOdds,
                best_over_book: consensus.bestOverBook,
                primary_book: primary.book,
                primary_line: primary.line,
                used_alt_1_plus_pool: isAltHitRow,
              });
            }
          }
        }

        if (debug && eventDebug.length) {
          debugInfo.push({ event: `${event.away_team}@${event.home_team}`, consensusSample: eventDebug });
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
