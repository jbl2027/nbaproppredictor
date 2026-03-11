import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const NBA_STATS_URL = "https://stats.nba.com/stats/leaguegamelog";
const SEASON = "2025-26";
const ALL_STAR_DATE = "2026-02-15";

// Map NBA abbreviations to full names (matching Odds API format)
const TEAM_FULL_NAMES: Record<string, string> = {
  ATL: "Atlanta Hawks",
  BOS: "Boston Celtics",
  BKN: "Brooklyn Nets",
  CHA: "Charlotte Hornets",
  CHI: "Chicago Bulls",
  CLE: "Cleveland Cavaliers",
  DAL: "Dallas Mavericks",
  DEN: "Denver Nuggets",
  DET: "Detroit Pistons",
  GSW: "Golden State Warriors",
  HOU: "Houston Rockets",
  IND: "Indiana Pacers",
  LAC: "Los Angeles Clippers",
  LAL: "Los Angeles Lakers",
  MEM: "Memphis Grizzlies",
  MIA: "Miami Heat",
  MIL: "Milwaukee Bucks",
  MIN: "Minnesota Timberwolves",
  NOP: "New Orleans Pelicans",
  NYK: "New York Knicks",
  OKC: "Oklahoma City Thunder",
  ORL: "Orlando Magic",
  PHI: "Philadelphia 76ers",
  PHX: "Phoenix Suns",
  POR: "Portland Trail Blazers",
  SAC: "Sacramento Kings",
  SAS: "San Antonio Spurs",
  TOR: "Toronto Raptors",
  UTA: "Utah Jazz",
  WAS: "Washington Wizards",
};

function getFullTeamName(abbrev: string): string {
  return TEAM_FULL_NAMES[abbrev] || abbrev;
}

function parseMinutes(minStr: unknown): number {
  if (minStr == null) return 0;
  if (typeof minStr === "number") return minStr;
  const s = String(minStr);
  if (s.includes(":")) {
    const [m, sec] = s.split(":");
    return Number(m) + Number(sec) / 60;
  }
  return Number(s) || 0;
}

function extractOpponentAbbrev(matchup: string): string {
  // "LAL vs. GSW" or "LAL @ GSW"
  const parts = matchup.split(/\s+(?:vs\.|@)\s+/);
  return parts.length > 1 ? parts[1].trim() : "";
}

function computeAvg(games: any[], fields: string[]) {
  const n = games.length;
  const result: Record<string, number> = { n };
  for (const f of fields) {
    result[f] = games.reduce((s: number, g: any) => s + (g[f] || 0), 0) / n;
  }
  return result;
}

const STAT_FIELDS = ["pts", "reb", "ast", "3pm", "pra", "pa", "pr", "ra"];
const AVG_FIELDS = [...STAT_FIELDS, "min"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Fetch all player game logs for the season
    const params = new URLSearchParams({
      Counter: "0",
      DateFrom: "",
      DateTo: "",
      Direction: "ASC",
      LeagueID: "00",
      PlayerOrTeam: "P",
      Season: SEASON,
      SeasonType: "Regular Season",
      Sorter: "DATE",
    });

    console.log("Fetching NBA game logs for season", SEASON);

    const response = await fetch(`${NBA_STATS_URL}?${params}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Referer: "https://www.nba.com/",
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        Origin: "https://www.nba.com",
        "x-nba-stats-origin": "stats",
        "x-nba-stats-token": "true",
      },
    });

    if (!response.ok) {
      throw new Error(
        `NBA API error: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();
    const resultSet = data.resultSets?.[0];
    if (!resultSet) throw new Error("No result set returned from NBA API");

    const headers = resultSet.headers as string[];
    const rows = resultSet.rowSet as any[][];

    console.log(`Received ${rows.length} game log rows`);

    // Build column index map
    const col: Record<string, number> = {};
    headers.forEach((h, i) => (col[h] = i));

    const requiredCols = [
      "PLAYER_NAME",
      "TEAM_ABBREVIATION",
      "GAME_DATE",
      "MIN",
      "PTS",
      "REB",
      "AST",
      "FG3M",
      "MATCHUP",
    ];
    for (const c of requiredCols) {
      if (col[c] === undefined)
        throw new Error(`Missing column from NBA API: ${c}`);
    }

    // Process rows
    const playerGames: Record<string, any[]> = {};
    const playerTeamMap: Record<string, string> = {};
    const teamsSet = new Set<string>();
    let skippedAllStar = 0;

    for (const row of rows) {
      const gameDate = String(row[col["GAME_DATE"]]).substring(0, 10); // "2025-10-22"

      // Skip All-Star game
      if (gameDate === ALL_STAR_DATE) {
        skippedAllStar++;
        continue;
      }

      const playerName = row[col["PLAYER_NAME"]];
      const teamAbbrev = row[col["TEAM_ABBREVIATION"]];
      const matchup = String(row[col["MATCHUP"]]);
      const minutes = parseMinutes(row[col["MIN"]]);
      const pts = Number(row[col["PTS"]]) || 0;
      const reb = Number(row[col["REB"]]) || 0;
      const ast = Number(row[col["AST"]]) || 0;
      const fg3m = Number(row[col["FG3M"]]) || 0;

      const teamName = getFullTeamName(teamAbbrev);
      const oppAbbrev = extractOpponentAbbrev(matchup);
      const oppName = getFullTeamName(oppAbbrev);

      teamsSet.add(teamName);
      if (oppName) teamsSet.add(oppName);

      if (!playerTeamMap[playerName]) {
        playerTeamMap[playerName] = teamName;
      }

      if (!playerGames[playerName]) playerGames[playerName] = [];

      playerGames[playerName].push({
        d: gameDate,
        opp: oppName,
        min: Math.round(minutes * 10) / 10,
        pts,
        reb,
        ast,
        "3pm": fg3m,
        pra: pts + reb + ast,
        pa: pts + ast,
        pr: pts + reb,
        ra: reb + ast,
      });
    }

    // Sort games by date descending
    for (const games of Object.values(playerGames)) {
      games.sort(
        (a: any, b: any) =>
          new Date(b.d).getTime() - new Date(a.d).getTime()
      );
    }

    // Build NBAData
    const players: Record<string, any> = {};
    const allPlayedGames: any[] = [];

    for (const [name, games] of Object.entries(playerGames)) {
      const playedGames = games.filter((g: any) => g.min > 0);
      const n = playedGames.length;
      if (n === 0) continue;

      allPlayedGames.push(...playedGames);

      const avg = computeAvg(playedGames, AVG_FIELDS);

      const variance: Record<string, number> = {};
      for (const f of STAT_FIELDS) {
        variance[f] =
          playedGames.reduce(
            (s: number, g: any) => s + (g[f] - avg[f]) ** 2,
            0
          ) / n;
      }

      // Group by opponent
      const vsOppGames: Record<string, any[]> = {};
      for (const g of playedGames) {
        if (!vsOppGames[g.opp]) vsOppGames[g.opp] = [];
        vsOppGames[g.opp].push(g);
      }

      const vs_opp: Record<string, any> = {};
      for (const [opp, oppGames] of Object.entries(vsOppGames)) {
        vs_opp[opp] = computeAvg(oppGames, AVG_FIELDS);
      }

      players[name] = { avg, variance, recent: games.slice(0, 20), vs_opp };
    }

    // League averages
    const league_avg = computeAvg(allPlayedGames, STAT_FIELDS);
    delete league_avg.n;

    // Opponent defense (avg stats allowed per team)
    const oppDefGames: Record<string, any[]> = {};
    for (const g of allPlayedGames) {
      if (!oppDefGames[g.opp]) oppDefGames[g.opp] = [];
      oppDefGames[g.opp].push(g);
    }

    const opp_defense: Record<string, any> = {};
    for (const [team, games] of Object.entries(oppDefGames)) {
      opp_defense[team] = computeAvg(games, STAT_FIELDS);
      delete opp_defense[team].n;
    }

    // Build rosters
    const rosters: Record<string, string[]> = {};
    for (const [name, team] of Object.entries(playerTeamMap)) {
      if (!players[name]) continue;
      if (!rosters[team]) rosters[team] = [];
      rosters[team].push(name);
    }
    for (const team of Object.keys(rosters)) {
      rosters[team].sort();
    }

    const nbaData = {
      players,
      teams: Array.from(teamsSet).sort(),
      league_avg,
      opp_defense,
      rosters,
      player_teams: playerTeamMap,
    };

    // Save to game_data table
    await supabase
      .from("game_data")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");

    const { error } = await supabase.from("game_data").insert({
      data: nbaData as any,
      uploaded_by: null,
    });

    if (error) throw error;

    const playerCount = Object.keys(players).length;
    const teamCount = Object.keys(rosters).length;
    console.log(
      `Success: ${playerCount} players, ${teamCount} teams, ${allPlayedGames.length} game logs, ${skippedAllStar} All-Star skipped`
    );

    return new Response(
      JSON.stringify({
        success: true,
        playerCount,
        teamCount,
        totalGameLogs: allPlayedGames.length,
        skippedAllStar,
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
