import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const TEAM_ABBREV: Record<number, string> = {
  108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC",
  113: "CIN", 114: "CLE", 115: "COL", 116: "DET", 117: "HOU",
  118: "KCR", 119: "LAD", 120: "WSN", 121: "NYM", 133: "OAK",
  134: "PIT", 135: "SDP", 136: "SEA", 137: "SFG", 138: "STL",
  139: "TBR", 140: "TEX", 141: "TOR", 142: "MIN", 143: "PHI",
  144: "ATL", 145: "CHW", 146: "MIA", 147: "NYY", 158: "MIL",
};

const LEAGUE_AVG_K_RATE = 0.224;
const LEAGUE_AVG_H_RATE = 0.224;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface BatterInfo {
  name: string;
  kRate: number;
  batSide: "L" | "R" | "S";
}

interface LineupInfo {
  confirmed: boolean;
  lineupKRate: number | null;
  leftyCount: number;
  rightyCount: number;
  batters: BatterInfo[];
}

interface PitcherSplits {
  vsLeft: { kPerBF: number; hPerBF: number; bf: number };
  vsRight: { kPerBF: number; hPerBF: number; bf: number };
}

async function fetchBatterKRate(playerId: number, season: number): Promise<number> {
  try {
    const url = `https://statsapi.mlb.com/api/v1/people/${playerId}/stats?stats=season&season=${season}&group=hitting`;
    const res = await fetch(url);
    if (!res.ok) return LEAGUE_AVG_K_RATE;
    const data = await res.json();
    const stat = data?.stats?.[0]?.splits?.[0]?.stat;
    if (!stat) return LEAGUE_AVG_K_RATE;
    const so = parseInt(stat.strikeOuts || "0");
    const pa = parseInt(stat.plateAppearances || "0");
    if (pa < 30) return LEAGUE_AVG_K_RATE;
    return so / pa;
  } catch (err) {
    console.error(`Batter ${playerId} fetch failed:`, err);
    return LEAGUE_AVG_K_RATE;
  }
}

async function fetchBatSides(ids: number[]): Promise<Map<number, "L" | "R" | "S">> {
  const out = new Map<number, "L" | "R" | "S">();
  if (!ids.length) return out;
  try {
    const url = `https://statsapi.mlb.com/api/v1/people?personIds=${ids.join(",")}`;
    const res = await fetch(url);
    if (!res.ok) return out;
    const data = await res.json();
    for (const p of (data?.people || [])) {
      const code = (p?.batSide?.code || "R") as "L" | "R" | "S";
      if (p?.id) out.set(p.id, code);
    }
  } catch (err) {
    console.error("BatSide bulk fetch failed:", err);
  }
  return out;
}

async function fetchPitcherSplitsForSeason(
  pitcherId: number,
  season: number,
): Promise<PitcherSplits | null> {
  try {
    const url = `https://statsapi.mlb.com/api/v1/people/${pitcherId}/stats?stats=statSplits&season=${season}&group=pitching&sitCodes=vl,vr`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const splits = data?.stats?.[0]?.splits || [];
    let vsL = { kPerBF: 0, hPerBF: 0, bf: 0 };
    let vsR = { kPerBF: 0, hPerBF: 0, bf: 0 };
    for (const split of splits) {
      const code = split?.split?.code;
      const stat = split?.stat;
      if (!stat) continue;
      const so = parseInt(stat.strikeOuts || "0");
      const hits = parseInt(stat.hits || "0");
      const bf = parseInt(stat.battersFaced || "0");
      if (bf <= 0) continue;
      const entry = { kPerBF: so / bf, hPerBF: hits / bf, bf };
      if (code === "vl") vsL = entry;
      else if (code === "vr") vsR = entry;
    }
    return { vsLeft: vsL, vsRight: vsR };
  } catch (err) {
    console.error(`Pitcher splits ${pitcherId} season ${season} failed:`, err);
    return null;
  }
}

async function fetchPitcherSplits(
  pitcherId: number,
  currentYear: number,
): Promise<PitcherSplits | null> {
  const current = await fetchPitcherSplitsForSeason(pitcherId, currentYear);
  if (!current) return null;

  const needsLBlend = current.vsLeft.bf < 50;
  const needsRBlend = current.vsRight.bf < 50;

  if (!needsLBlend && !needsRBlend) return current;

  const prior = await fetchPitcherSplitsForSeason(pitcherId, currentYear - 1);
  if (!prior) return current;

  const blend = (
    cur: { kPerBF: number; hPerBF: number; bf: number },
    pri: { kPerBF: number; hPerBF: number; bf: number },
  ) => {
    if (cur.bf >= 50 || pri.bf <= 0) return cur;
    return {
      kPerBF: cur.kPerBF * 0.6 + pri.kPerBF * 0.4,
      hPerBF: cur.hPerBF * 0.6 + pri.hPerBF * 0.4,
      bf: cur.bf + pri.bf,
    };
  };

  return {
    vsLeft: blend(current.vsLeft, prior.vsLeft),
    vsRight: blend(current.vsRight, prior.vsRight),
  };
}

function buildLineupInfo(
  players: any[],
  pitcherThrows: "L" | "R" | null,
  batterKRates: Map<number, number>,
  batSides: Map<number, "L" | "R" | "S">,
): LineupInfo {
  const batters: BatterInfo[] = [];
  let leftyCount = 0;
  let rightyCount = 0;
  let kRateSum = 0;
  let kRateCount = 0;

  for (const p of players) {
    const playerId = p?.id || p?.person?.id;
    const name = p?.fullName || p?.person?.fullName || "Unknown";
    const inPayload = (p?.batSide?.code || p?.person?.batSide?.code) as "L" | "R" | "S" | undefined;
    const batSideRaw = (inPayload || batSides.get(playerId) || "R") as "L" | "R" | "S";
    const kRate = batterKRates.get(playerId) ?? LEAGUE_AVG_K_RATE;

    // Effective handedness for switch hitters depends on pitcher throwing hand
    let effective: "L" | "R" = batSideRaw === "S"
      ? (pitcherThrows === "R" ? "L" : "R")
      : (batSideRaw === "L" ? "L" : "R");
    if (effective === "L") leftyCount++; else rightyCount++;

    batters.push({ name, kRate, batSide: batSideRaw });
    kRateSum += kRate;
    kRateCount++;
  }

  return {
    confirmed: batters.length > 0,
    lineupKRate: kRateCount > 0 ? kRateSum / kRateCount : null,
    leftyCount,
    rightyCount,
    batters,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const today = new Date().toISOString().slice(0, 10);
    const currentYear = new Date().getFullYear();

    const scheduleUrl = `https://statsapi.mlb.com/api/v1/schedule?date=${today}&sportId=1&hydrate=probablePitcher,lineups`;
    console.log(`Fetching schedule: ${scheduleUrl}`);

    const schedRes = await fetch(scheduleUrl);
    if (!schedRes.ok) throw new Error(`Schedule fetch failed: ${schedRes.status}`);
    const schedData = await schedRes.json();
    const games = schedData?.dates?.[0]?.games || [];
    console.log(`Found ${games.length} games today`);

    const output: Record<string, any> = {};
    let confirmedCount = 0;

    for (const game of games) {
      const gamePk = String(game?.gamePk);
      const homeTeamId = game?.teams?.home?.team?.id;
      const awayTeamId = game?.teams?.away?.team?.id;
      const homeTeam = TEAM_ABBREV[homeTeamId] || "";
      const awayTeam = TEAM_ABBREV[awayTeamId] || "";
      if (!homeTeam || !awayTeam) continue;

      const homePitcher = game?.teams?.home?.probablePitcher;
      const awayPitcher = game?.teams?.away?.probablePitcher;
      const homePitcherId = homePitcher?.id;
      const awayPitcherId = awayPitcher?.id;
      const homePitcherThrows = (homePitcher?.pitchHand?.code || null) as "L" | "R" | null;
      const awayPitcherThrows = (awayPitcher?.pitchHand?.code || null) as "L" | "R" | null;

      // Lineup arrays
      const homePlayers = game?.lineups?.homePlayers || [];
      const awayPlayers = game?.lineups?.awayPlayers || [];

      // Pre-fetch K rates for all batters in this game
      const allBatterIds = new Set<number>();
      for (const p of [...homePlayers, ...awayPlayers]) {
        const id = p?.id || p?.person?.id;
        if (id) allBatterIds.add(id);
      }
      const batterKRates = new Map<number, number>();
      for (const id of allBatterIds) {
        const r = await fetchBatterKRate(id, currentYear);
        batterKRates.set(id, r);
        await sleep(100);
      }

      // Bulk fetch handedness for every batter so platoon counts aren't all righty
      const batSides = await fetchBatSides([...allBatterIds]);

      const homeLineup = homePlayers.length > 0
        ? buildLineupInfo(homePlayers, awayPitcherThrows, batterKRates, batSides)
        : null;
      const awayLineup = awayPlayers.length > 0
        ? buildLineupInfo(awayPlayers, homePitcherThrows, batterKRates, batSides)
        : null;
      if (homeLineup?.confirmed) confirmedCount++;
      if (awayLineup?.confirmed) confirmedCount++;

      // Pitcher splits
      let homePitcherSplits: PitcherSplits | null = null;
      let awayPitcherSplits: PitcherSplits | null = null;
      if (homePitcherId) {
        homePitcherSplits = await fetchPitcherSplits(homePitcherId, currentYear);
        await sleep(100);
      }
      if (awayPitcherId) {
        awayPitcherSplits = await fetchPitcherSplits(awayPitcherId, currentYear);
        await sleep(100);
      }

      output[gamePk] = {
        gameDate: game?.gameDate || today,
        homeTeam,
        awayTeam,
        homePitcher: homePitcher?.fullName || null,
        awayPitcher: awayPitcher?.fullName || null,
        homePitcherHand: homePitcherThrows,
        awayPitcherHand: awayPitcherThrows,
        homeLineup,
        awayLineup,
        homePitcherSplits,
        awayPitcherSplits,
        fetchedAt: new Date().toISOString(),
      };
    }

    // Upsert today's data: delete existing rows for today and insert fresh
    const { data: existing } = await supabase
      .from("mlb_lineup_data")
      .select("id, created_at, data")
      .gte("created_at", today + "T00:00:00.000Z")
      .order("created_at", { ascending: false });

    if (existing && existing.length > 0) {
      // Merge: never overwrite a previously-confirmed lineup / pitcher with null.
      // This protects against re-fetches that run before lineups are posted.
      const prev = (existing[0].data as Record<string, any>) || {};
      const merged: Record<string, any> = { ...output };
      for (const [gamePk, prevGame] of Object.entries(prev)) {
        const newGame = merged[gamePk];
        if (!newGame) {
          // Keep prior game if MLB API dropped it (rare)
          merged[gamePk] = prevGame;
          continue;
        }
        const pg: any = prevGame;
        // Preserve confirmed lineups
        if (pg.homeLineup?.confirmed && !newGame.homeLineup?.confirmed) {
          newGame.homeLineup = pg.homeLineup;
        }
        if (pg.awayLineup?.confirmed && !newGame.awayLineup?.confirmed) {
          newGame.awayLineup = pg.awayLineup;
        }
        // Preserve probable pitchers if newly null
        if (pg.homePitcher && !newGame.homePitcher) {
          newGame.homePitcher = pg.homePitcher;
          newGame.homePitcherHand = pg.homePitcherHand ?? newGame.homePitcherHand;
          newGame.homePitcherSplits = pg.homePitcherSplits ?? newGame.homePitcherSplits;
        }
        if (pg.awayPitcher && !newGame.awayPitcher) {
          newGame.awayPitcher = pg.awayPitcher;
          newGame.awayPitcherHand = pg.awayPitcherHand ?? newGame.awayPitcherHand;
          newGame.awayPitcherSplits = pg.awayPitcherSplits ?? newGame.awayPitcherSplits;
        }
      }
      const { error: upErr } = await supabase
        .from("mlb_lineup_data")
        .update({ data: merged, fetched_at: new Date().toISOString() })
        .eq("id", existing[0].id);
      if (upErr) throw upErr;
    } else {
      const { error: insErr } = await supabase
        .from("mlb_lineup_data")
        .insert({ data: output });
      if (insErr) throw insErr;
    }

    return new Response(
      JSON.stringify({
        success: true,
        games: Object.keys(output).length,
        confirmedLineups: confirmedCount,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
