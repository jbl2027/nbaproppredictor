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

function parseIP(ipStr: string | number): { numeric: number; display: string } {
  const val = typeof ipStr === "string" ? parseFloat(ipStr) : ipStr;
  const whole = Math.floor(val);
  const frac = Math.round((val - whole) * 10);
  const numeric = whole + frac / 3;
  return { numeric, display: String(val) };
}

const TEAM_ABBREV: Record<number, string> = {
  108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC",
  113: "CIN", 114: "CLE", 115: "COL", 116: "DET", 117: "HOU",
  118: "KCR", 119: "LAD", 120: "WSN", 121: "NYM", 133: "OAK",
  134: "PIT", 135: "SDP", 136: "SEA", 137: "SFG", 138: "STL",
  139: "TBR", 140: "TEX", 141: "TOR", 142: "MIN", 143: "PHI",
  144: "ATL", 145: "CHW", 146: "MIA", 147: "NYY", 158: "MIL",
};

function getTeamAbbrev(id: number): string {
  return TEAM_ABBREV[id] || String(id);
}

async function fetchGameLogs(dateStr: string): Promise<GameLog[]> {
  console.log(`Fetching MLB game logs for ${dateStr}`);

  const schedRes = await fetch(
    `https://statsapi.mlb.com/api/v1/schedule?date=${dateStr}&sportId=1`
  );
  if (!schedRes.ok) throw new Error(`Schedule fetch failed: ${schedRes.status}`);
  const schedData = await schedRes.json();

  const logs: GameLog[] = [];
  const dates = schedData.dates || [];

  for (const dateEntry of dates) {
    for (const game of dateEntry.games || []) {
      if (game.status?.statusCode !== "F") continue;

      const homeTeamId = game.teams?.home?.team?.id;
      const awayTeamId = game.teams?.away?.team?.id;
      const homeAbbrev = getTeamAbbrev(homeTeamId);
      const awayAbbrev = getTeamAbbrev(awayTeamId);
      const gamePk = game.gamePk;

      // Fetch boxscore separately per game
      let boxscore: any;
      try {
        const bsRes = await fetch(
          `https://statsapi.mlb.com/api/v1/game/${gamePk}/boxscore`
        );
        if (!bsRes.ok) { console.error(`Boxscore fetch failed for ${gamePk}`); continue; }
        boxscore = await bsRes.json();
      } catch (e) {
        console.error(`Boxscore error for game ${gamePk}:`, e);
        continue;
      }

      for (const side of ["home", "away"] as const) {
        const teamData = boxscore.teams?.[side];
        if (!teamData) continue;

        const teamAbbrev = side === "home" ? homeAbbrev : awayAbbrev;
        const oppAbbrev = side === "home" ? awayAbbrev : homeAbbrev;

        const pitchers: number[] = teamData.pitchers || [];
        const playerMap = teamData.players || {};

        for (let i = 0; i < pitchers.length; i++) {
          const pitcherId = pitchers[i];
          const player = playerMap[`ID${pitcherId}`];
          if (!player) continue;

          const stats = player.stats?.pitching;
          if (!stats) continue;

          const name = player.person?.fullName || "";
          if (!name) continue;

          const ipParsed = parseIP(stats.inningsPitched || "0");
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
            isStart: i === 0,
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

    // Get yesterday's date in ET
    const now = new Date();
    const etOffset = -4;
    const etNow = new Date(now.getTime() + etOffset * 60 * 60 * 1000);
    const yesterday = new Date(etNow);
    yesterday.setDate(yesterday.getDate() - 1);
    const dateStr = yesterday.toISOString().slice(0, 10);

    const newLogs = await fetchGameLogs(dateStr);

    if (newLogs.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No games found for yesterday", date: dateStr, added: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: existing, error: readErr } = await supabase
      .from("mlb_game_logs")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1);

    if (readErr) throw readErr;

    const existingLogs: GameLog[] = (existing?.[0]?.data as GameLog[]) || [];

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

    const { error: insertErr } = await supabase
      .from("mlb_game_logs")
      .insert({ data: merged });

    if (insertErr) throw insertErr;

    return new Response(
      JSON.stringify({ success: true, added: toAdd.length, total: merged.length, date: dateStr }),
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
