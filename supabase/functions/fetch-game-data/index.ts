import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ESPN_SCOREBOARD =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";
const ESPN_SUMMARY =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary";
const ALL_STAR_DATE = "2026-02-15";

function fmtDate(d: Date): string {
  return d.toISOString().substring(0, 10);
}

function espnDate(d: Date): string {
  return fmtDate(d).replace(/-/g, "");
}

function parseMins(val: string): number {
  if (!val || val === "--") return 0;
  if (val.includes(":")) {
    const [m, s] = val.split(":");
    return Number(m) + Number(s) / 60;
  }
  return Number(val) || 0;
}

function parseMade(val: string): number {
  // "3-7" -> 3 (made)
  if (!val || val === "--") return 0;
  const parts = val.split("-");
  return Number(parts[0]) || 0;
}

const STAT_FIELDS = ["pts", "reb", "ast", "3pm", "pra", "pa", "pr", "ra"];
const AVG_FIELDS = [...STAT_FIELDS, "min"];
const RECENT_WINDOW_DAYS = 28;

// --- Name matching helpers (inline since we can't import from src/) ---
function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function jaroWinkler(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length;
  const len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0;
  const matchDistance = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);
  let matches = 0;
  let transpositions = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let k = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }
  const jaro = (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, Math.min(len1, len2)); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

function resolvePlayerName(espnName: string, existingNames: string[]): string {
  const normalized = normalizeName(espnName);
  // Exact normalized match
  for (const name of existingNames) {
    if (normalizeName(name) === normalized) return name;
  }
  // Fuzzy match
  let bestScore = 0;
  let bestMatch: string | null = null;
  for (const name of existingNames) {
    const score = jaroWinkler(normalized, normalizeName(name));
    if (score > bestScore) {
      bestScore = score;
      bestMatch = name;
    }
  }
  return bestScore >= 0.85 ? bestMatch! : espnName;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let resetRecentWindow = false;
    let maxDates = 7;

    if (req.method !== "GET") {
      try {
        const body = await req.json();
        resetRecentWindow = body?.resetRecentWindow === true;
        if (resetRecentWindow) maxDates = RECENT_WINDOW_DAYS;
      } catch (_) {
        // Cron calls do not send a body; keep normal incremental behavior.
      }
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. Read existing game data
    const { data: existingRow } = await supabase
      .from("game_data")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    const playerGames: Record<string, any[]> = {};
    const playerTeamMap: Record<string, string> = {};
    const teamsSet = new Set<string>();

    // Load existing game logs from current data
    if (existingRow?.data && !resetRecentWindow) {
      const existing = existingRow.data as any;
      for (const [name, pData] of Object.entries(existing.players || {})) {
        const pd = pData as any;
        playerGames[name] = [...(pd.recent || [])];
        if (existing.player_teams?.[name]) {
          playerTeamMap[name] = existing.player_teams[name];
          teamsSet.add(existing.player_teams[name]);
        }
      }
      for (const t of existing.teams || []) teamsSet.add(t);
    }

    // Build list of existing player names for fuzzy matching
    const existingNames = Object.keys(playerGames);

    // 2. Find the most recent game date in existing data
    let lastDate = "2025-10-01";
    for (const games of Object.values(playerGames)) {
      for (const g of games as any[]) {
        if (g.d > lastDate) lastDate = g.d;
      }
    }

    // 3. Build list of dates to fetch (lastDate+1 through yesterday, max 7 days)
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);

    const startDate = resetRecentWindow ? new Date(yesterday) : new Date(lastDate);
    if (resetRecentWindow) {
      startDate.setUTCDate(startDate.getUTCDate() - (RECENT_WINDOW_DAYS - 1));
    } else {
      startDate.setUTCDate(startDate.getUTCDate() + 1);
    }

    const datesToFetch: Date[] = [];
    const cursor = new Date(startDate);
    for (let i = 0; i < maxDates && cursor <= yesterday; i++) {
      const ds = fmtDate(cursor);
      if (ds !== ALL_STAR_DATE) datesToFetch.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (datesToFetch.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: "No new dates to fetch",
          lastDate,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(
      `Fetching ${datesToFetch.length} dates: ${datesToFetch.map(fmtDate).join(", ")}`
    );

    let newGamesCount = 0;

    // 4. For each date, fetch ESPN scoreboard + box scores
    for (const date of datesToFetch) {
      const dateStr = espnDate(date);
      const gameDate = fmtDate(date);

      try {
        const scoreRes = await fetch(`${ESPN_SCOREBOARD}?dates=${dateStr}`);
        if (!scoreRes.ok) {
          console.error(`ESPN scoreboard ${dateStr}: ${scoreRes.status}`);
          continue;
        }

        const scoreData = await scoreRes.json();
        const events = scoreData.events || [];

        for (const event of events) {
          // Only completed games
          if (!event.status?.type?.completed) continue;

          try {
            const sumRes = await fetch(`${ESPN_SUMMARY}?event=${event.id}`);
            if (!sumRes.ok) continue;
            const sumData = await sumRes.json();

            const boxTeams = sumData.boxscore?.players || [];
            if (boxTeams.length !== 2) continue;

            const team0 = boxTeams[0].team?.displayName || "";
            const team1 = boxTeams[1].team?.displayName || "";
            teamsSet.add(team0);
            teamsSet.add(team1);

            // Process each team's players
            for (let ti = 0; ti < 2; ti++) {
              const teamName = ti === 0 ? team0 : team1;
              const opponent = ti === 0 ? team1 : team0;

              for (const statGroup of boxTeams[ti].statistics || []) {
                const labels: string[] = statGroup.labels || [];
                const minI = labels.indexOf("MIN");
                const ptsI = labels.indexOf("PTS");
                const rebI = labels.indexOf("REB");
                const astI = labels.indexOf("AST");
                const tpmI = labels.indexOf("3PT");

                for (const ath of statGroup.athletes || []) {
                  const espnName = ath.athlete?.displayName;
                  if (!espnName || ath.didNotPlay) continue;

                  const s = ath.stats || [];
                  if (s.length === 0) continue;

                  // Resolve ESPN name to existing dataset name
                  const name = resolvePlayerName(espnName, existingNames);
                  // If this is a new name not in existingNames, add it for future lookups
                  if (!existingNames.includes(name)) existingNames.push(name);

                  const min = minI >= 0 ? parseMins(s[minI]) : 0;
                  const pts = ptsI >= 0 ? (Number(s[ptsI]) || 0) : 0;
                  const reb = rebI >= 0 ? (Number(s[rebI]) || 0) : 0;
                  const ast = astI >= 0 ? (Number(s[astI]) || 0) : 0;
                  const tpm = tpmI >= 0 ? parseMade(s[tpmI]) : 0;

                  if (!playerGames[name]) playerGames[name] = [];

                  // Dedup check
                  const exists = playerGames[name].some(
                    (g: any) => g.d === gameDate && g.opp === opponent
                  );
                  if (exists) continue;

                  playerGames[name].push({
                    d: gameDate,
                    opp: opponent,
                    min: Math.round(min * 10) / 10,
                    pts,
                    reb,
                    ast,
                    "3pm": tpm,
                    pra: pts + reb + ast,
                    pa: pts + ast,
                    pr: pts + reb,
                    ra: reb + ast,
                  });

                  playerTeamMap[name] = teamName;
                  newGamesCount++;
                }
              }
            }
          } catch (e) {
            console.error(`Box score error event ${event.id}:`, e);
          }
        }
      } catch (e) {
        console.error(`Scoreboard error ${dateStr}:`, e);
      }
    }

    if (newGamesCount === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: "No new games found",
          datesFetched: datesToFetch.map(fmtDate),
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Found ${newGamesCount} new game logs, recalculating...`);

    // 5. Sort all games by date descending
    const cutoff = new Date(yesterday);
    cutoff.setUTCDate(cutoff.getUTCDate() - (RECENT_WINDOW_DAYS - 1));
    const cutoffStr = fmtDate(cutoff);

    for (const games of Object.values(playerGames)) {
      const recentWindowGames = games.filter((g: any) => g.d >= cutoffStr);
      games.length = 0;
      games.push(...recentWindowGames);
      games.sort(
        (a: any, b: any) =>
          new Date(b.d).getTime() - new Date(a.d).getTime()
      );
    }

    // 6. Recalculate everything from full game logs
    const players: Record<string, any> = {};
    const allPlayed: any[] = [];

    for (const [name, games] of Object.entries(playerGames)) {
      const played = games.filter((g: any) => g.min > 0);
      const n = played.length;
      if (n === 0) continue;

      allPlayed.push(...played);

      const avg: Record<string, number> = { n };
      for (const f of AVG_FIELDS) {
        avg[f] = played.reduce((s: number, g: any) => s + (g[f] || 0), 0) / n;
      }

      const variance: Record<string, number> = {};
      for (const f of STAT_FIELDS) {
        variance[f] =
          played.reduce(
            (s: number, g: any) => s + ((g[f] || 0) - avg[f]) ** 2,
            0
          ) / n;
      }

      const vsOppMap: Record<string, any[]> = {};
      for (const g of played) {
        if (!vsOppMap[g.opp]) vsOppMap[g.opp] = [];
        vsOppMap[g.opp].push(g);
      }

      const vs_opp: Record<string, any> = {};
      for (const [opp, og] of Object.entries(vsOppMap)) {
        const on = og.length;
        vs_opp[opp] = { n: on };
        for (const f of AVG_FIELDS) {
          vs_opp[opp][f] =
            og.reduce((s: number, g: any) => s + (g[f] || 0), 0) / on;
        }
      }

      // Store ALL game logs so next incremental run has full history
      players[name] = { avg, variance, recent: games, vs_opp };
    }

    // League averages
    const total = allPlayed.length;
    const league_avg: Record<string, number> = {};
    for (const f of STAT_FIELDS) {
      league_avg[f] =
        allPlayed.reduce((s: number, g: any) => s + (g[f] || 0), 0) / total;
    }

    // Opponent defense
    const oppMap: Record<string, any[]> = {};
    for (const g of allPlayed) {
      if (!oppMap[g.opp]) oppMap[g.opp] = [];
      oppMap[g.opp].push(g);
    }
    const opp_defense: Record<string, any> = {};
    for (const [team, games] of Object.entries(oppMap)) {
      const tn = games.length;
      opp_defense[team] = {};
      for (const f of STAT_FIELDS) {
        opp_defense[team][f] =
          games.reduce((s: number, g: any) => s + (g[f] || 0), 0) / tn;
      }
    }

    // Rosters
    const rosters: Record<string, string[]> = {};
    for (const [name, team] of Object.entries(playerTeamMap)) {
      if (!players[name]) continue;
      if (!rosters[team]) rosters[team] = [];
      rosters[team].push(name);
    }
    for (const t of Object.keys(rosters)) rosters[t].sort();

    const nbaData = {
      players,
      teams: Array.from(teamsSet).sort(),
      league_avg,
      opp_defense,
      rosters,
      player_teams: playerTeamMap,
      recent_window_days: RECENT_WINDOW_DAYS,
      data_start_date: cutoffStr,
      data_end_date: fmtDate(yesterday),
    };

    // 7. Save
    await supabase
      .from("game_data")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    const { error } = await supabase
      .from("game_data")
      .insert({ data: nbaData as any, uploaded_by: null });

    if (error) throw error;

    const playerCount = Object.keys(players).length;
    if (playerCount === 0 && newGamesCount > 0) {
      console.warn(
        `Skipped save: fetched ${newGamesCount} game logs, but none were inside ${cutoffStr} through ${fmtDate(yesterday)}`
      );
      return new Response(
        JSON.stringify({
          success: true,
          skippedSave: true,
          reason: "Fetched games were outside the active 4-week simulation window",
          datesFetched: datesToFetch.map(fmtDate),
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(
      `Done: ${newGamesCount} new games added, ${playerCount} total players`
    );

    return new Response(
      JSON.stringify({
        success: true,
        newGamesAdded: newGamesCount,
        totalPlayers: playerCount,
        datesFetched: datesToFetch.map(fmtDate),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
