import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface GameLog {
  name: string;
  date: string;
  opponent: string;
  team: string;
  ip: number;
  ipDisplay: string;
  so: number;
  hits: number;
  bb: number;
  er: number;
  hr: number;
  pitches: number;
  strikes: number;
  bf: number;
  isStart: boolean;
  season: number;
}

// Convert MLB IP display (e.g. 6.2 = 6 2/3) to numeric
function parseIP(ipStr: string | number): { numeric: number; display: string } {
  const val = typeof ipStr === "string" ? parseFloat(ipStr) : ipStr;
  const whole = Math.floor(val);
  const frac = Math.round((val - whole) * 10);
  const numeric = whole + frac / 3;
  return { numeric, display: String(val) };
}

// MLB Stats API team abbreviation map
const TEAM_ABBREV: Record<number, string> = {
  108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC",
  113: "CIN", 114: "CLE", 115: "COL", 116: "DET", 117: "HOU",
  118: "KC", 119: "LAD", 120: "WSH", 121: "NYM", 133: "OAK",
  134: "PIT", 135: "SD", 136: "SEA", 137: "SF", 138: "STL",
  139: "TB", 140: "TEX", 141: "TOR", 142: "MIN", 143: "PHI",
  144: "ATL", 145: "CWS", 146: "MIA", 147: "NYY", 158: "MIL",
};

function getTeamAbbrev(id: number): string {
  return TEAM_ABBREV[id] || String(id);
}

async function fetchYesterdayGameLogs(): Promise<GameLog[]> {
  // Get yesterday's date in ET (UTC-4 during DST, UTC-5 otherwise)
  const now = new Date();
  const etOffset = -4; // DST assumption for baseball season
  const etNow = new Date(now.getTime() + etOffset * 60 * 60 * 1000);
  const yesterday = new Date(etNow);
  yesterday.setDate(yesterday.getDate() - 1);
  const dateStr = yesterday.toISOString().slice(0, 10); // YYYY-MM-DD

  console.log(`Fetching MLB game logs for ${dateStr}`);

  // Get schedule for yesterday
  const schedUrl = `https://statsapi.mlb.com/api/v1/schedule?date=${dateStr}&sportId=1&hydrate=boxscore`;
  const schedRes = await fetch(schedUrl);
  if (!schedRes.ok) throw new Error(`Schedule fetch failed: ${schedRes.status}`);
  const schedData = await schedRes.json();

  const logs: GameLog[] = [];
  const dates = schedData.dates || [];

  for (const dateEntry of dates) {
    for (const game of dateEntry.games || []) {
      if (game.status?.statusCode !== "F") continue; // only final games

      const homeTeamId = game.teams?.home?.team?.id;
      const awayTeamId = game.teams?.away?.team?.id;
      const homeAbbrev = getTeamAbbrev(homeTeamId);
      const awayAbbrev = getTeamAbbrev(awayTeamId);

      const boxscore = game.boxscore;
      if (!boxscore) continue;

      // Process both teams' pitchers
      for (const side of ["home", "away"] as const) {
        const teamData = boxscore.teams?.[side];
        if (!teamData) continue;

        const teamId = side === "home" ? homeTeamId : awayTeamId;
        const teamAbbrev = getTeamAbbrev(teamId);
        const oppAbbrev = side === "home" ? awayAbbrev : homeAbbrev;

        const pitchers = teamData.pitchers || [];
        const playerMap = teamData.players || {};

        for (let i = 0; i < pitchers.length; i++) {
          const pitcherId = pitchers[i];
          const playerKey = `ID${pitcherId}`;
          const player = playerMap[playerKey];
          if (!player) continue;

          const stats = player.stats?.pitching;
          if (!stats) continue;

          const name = player.person?.fullName || "";
          if (!name) continue;

          const ipParsed = parseIP(stats.inningsPitched || "0");
          
          // Format date as M/D/YYYY to match existing CSV format
          const [y, m, d] = dateStr.split("-");
          const formattedDate = `${parseInt(m)}/${parseInt(d)}/${y}`;

          logs.push({
            name,
            date: formattedDate,
            opponent: oppAbbrev,
            team: teamAbbrev,
            ip: ipParsed.numeric,
            ipDisplay: ipParsed.display,
            so: parseInt(stats.strikeOuts || "0"),
            hits: parseInt(stats.hits || "0"),
            bb: parseInt(stats.baseOnBalls || "0"),
            er: parseInt(stats.earnedRuns || "0"),
            hr: parseInt(stats.homeRuns || "0"),
            pitches: parseInt(stats.numberOfPitches || stats.pitchesThrown || "0"),
            strikes: parseInt(stats.strikes || "0"),
            bf: parseInt(stats.battersFaced || "0"),
            isStart: i === 0, // first pitcher listed is the starter
            season: parseInt(y),
          });
        }
      }
    }
  }

  console.log(`Found ${logs.length} pitcher game logs for ${dateStr}`);
  return logs;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Fetch new logs from MLB API
    const newLogs = await fetchYesterdayGameLogs();

    if (newLogs.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No games found for yesterday", added: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get existing game logs
    const { data: existing, error: readErr } = await supabase
      .from("mlb_game_logs")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1);

    if (readErr) throw readErr;

    const existingLogs: GameLog[] = (existing?.[0]?.data as GameLog[]) || [];

    // De-duplicate by name + date
    const existingKeys = new Set(
      existingLogs.map((l) => `${l.name}|${l.date}|${l.team}`)
    );
    const toAdd = newLogs.filter(
      (l) => !existingKeys.has(`${l.name}|${l.date}|${l.team}`)
    );

    if (toAdd.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "All logs already exist", added: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const merged = [...existingLogs, ...toAdd];

    // Insert new row (keeps history pattern used by other tables)
    const { error: insertErr } = await supabase
      .from("mlb_game_logs")
      .insert({ data: merged });

    if (insertErr) throw insertErr;

    return new Response(
      JSON.stringify({ success: true, added: toAdd.length, total: merged.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
