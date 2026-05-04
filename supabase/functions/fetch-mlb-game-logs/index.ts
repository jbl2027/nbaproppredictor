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

interface BatterGameLog {
  name: string;
  date: string;
  opponent: string;
  team: string;
  pa: number;
  ab: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  tb: number;
  so: number;
  bb: number;
  rbi: number;
  runs: number;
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

async function fetchGameLogs(dateStr: string): Promise<{ pitcherLogs: GameLog[]; batterLogs: BatterGameLog[] }> {
  console.log(`Fetching MLB game logs for ${dateStr}`);

  const schedRes = await fetch(
    `https://statsapi.mlb.com/api/v1/schedule?date=${dateStr}&sportId=1`
  );
  if (!schedRes.ok) throw new Error(`Schedule fetch failed: ${schedRes.status}`);
  const schedData = await schedRes.json();

  const pitcherLogs: GameLog[] = [];
  const batterLogs: BatterGameLog[] = [];
  const dates = schedData.dates || [];

  for (const dateEntry of dates) {
    for (const game of dateEntry.games || []) {
      if (game.status?.statusCode !== "F") continue;

      const homeTeamId = game.teams?.home?.team?.id;
      const awayTeamId = game.teams?.away?.team?.id;
      const homeAbbrev = getTeamAbbrev(homeTeamId);
      const awayAbbrev = getTeamAbbrev(awayTeamId);
      const gamePk = game.gamePk;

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

        // Pitcher logs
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

          pitcherLogs.push({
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

        // Batter logs
        const batters: number[] = teamData.batters || [];
        for (const batterId of batters) {
          const player = playerMap[`ID${batterId}`];
          if (!player) continue;

          const battingStats = player.stats?.batting;
          if (!battingStats) continue;

          const name = player.person?.fullName || "";
          if (!name) continue;

          const ab = parseInt(battingStats.atBats || "0");
          const pa = parseInt(battingStats.plateAppearances || String(ab) || "0");
          if (pa === 0) continue;

          const hits = parseInt(battingStats.hits || "0");
          const doubles = parseInt(battingStats.doubles || "0");
          const triples = parseInt(battingStats.triples || "0");
          const homeRuns = parseInt(battingStats.homeRuns || "0");
          const singles = hits - doubles - triples - homeRuns;
          const tb = singles + doubles * 2 + triples * 3 + homeRuns * 4;
          const so = parseInt(battingStats.strikeOuts || "0");
          const bb = parseInt(battingStats.baseOnBalls || "0");
          const rbi = parseInt(battingStats.rbi || "0");
          const runs = parseInt(battingStats.runs || "0");

          const [y, m, d] = dateStr.split("-");
          const formattedDate = `${parseInt(m)}/${parseInt(d)}/${y}`;

          batterLogs.push({
            name,
            date: formattedDate,
            opponent: oppAbbrev,
            team: teamAbbrev,
            pa,
            ab,
            hits,
            doubles,
            triples,
            homeRuns,
            tb,
            so,
            bb,
            rbi,
            runs,
            season: parseInt(y),
          });
        }
      }
    }
  }

  console.log(`Found ${pitcherLogs.length} pitcher logs, ${batterLogs.length} batter logs for ${dateStr}`);
  return { pitcherLogs, batterLogs };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const now = new Date();
    const etOffset = -4;
    const etNow = new Date(now.getTime() + etOffset * 60 * 60 * 1000);
    const today = new Date(etNow);
    const yesterday = new Date(etNow);
    yesterday.setDate(yesterday.getDate() - 1);
    const todayStr = today.toISOString().slice(0, 10);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);

    const newLogs: GameLog[] = [];
    const batterLogs: BatterGameLog[] = [];
    for (const dateStr of [yesterdayStr, todayStr]) {
      try {
        const { pitcherLogs: pl, batterLogs: bl } = await fetchGameLogs(dateStr);
        newLogs.push(...pl);
        batterLogs.push(...bl);
      } catch (e) {
        console.error(`Error fetching ${dateStr}:`, e);
      }
    }
    const dateStr = `${yesterdayStr} + ${todayStr}`;

    let pitcherAdded = 0;
    let batterAdded = 0;

    // Pitcher logs
    if (newLogs.length > 0) {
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

      if (toAdd.length > 0) {
        const merged = [...existingLogs, ...toAdd];
        const { error: insertErr } = await supabase
          .from("mlb_game_logs")
          .insert({ data: merged });
        if (insertErr) throw insertErr;
        pitcherAdded = toAdd.length;
      }
    }

    // Batter logs
    if (batterLogs.length > 0) {
      const { data: existingBatter } = await supabase
        .from("mlb_batter_game_logs")
        .select("data")
        .order("created_at", { ascending: false })
        .limit(1);

      const existingBatterLogs: BatterGameLog[] = (existingBatter?.[0]?.data as BatterGameLog[]) || [];
      const key = (l: BatterGameLog) => `${l.name}|${l.date}|${l.opponent}`;
      const seen = new Set(existingBatterLogs.map(key));
      const merged = [...existingBatterLogs];
      for (const log of batterLogs) {
        if (!seen.has(key(log))) {
          merged.push(log);
          seen.add(key(log));
        }
      }

      // Keep most recent 5000 to prevent table bloat (~30 days)
      merged.sort((a, b) => {
        const parse = (d: string) => {
          const [m, day, y] = d.split("/").map(Number);
          return new Date(y, m - 1, day).getTime();
        };
        return parse(b.date) - parse(a.date);
      });
      const capped = merged.slice(0, 5000);

      const { error: batterInsertErr } = await supabase
        .from("mlb_batter_game_logs")
        .insert({ data: capped });
      if (batterInsertErr) throw batterInsertErr;
      batterAdded = batterLogs.length;
    }

    return new Response(
      JSON.stringify({
        success: true,
        date: dateStr,
        pitcherLogsAdded: pitcherAdded,
        batterLogsAdded: batterAdded,
      }),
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
