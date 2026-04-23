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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface SeasonStat {
  season: number;
  team: string;
  pa: number;
  ab: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  strikeOuts: number;
  walks: number;
  hbp: number;
  hPerPA: number;
  kPerPA: number;
  singlePerPA: number;
  doublePerPA: number;
  triplePerPA: number;
  hrPerPA: number;
  tbPerPA: number;
}

interface PlatoonSplit {
  pa: number;
  hPerPA: number;
  kPerPA: number;
  singlePerPA: number;
  doublePerPA: number;
  triplePerPA: number;
  hrPerPA: number;
  tbPerPA: number;
}

function rate(num: number, den: number): number {
  return den > 0 ? parseFloat((num / den).toFixed(5)) : 0;
}

function buildSeasonStat(stat: any, team: string, season: number): SeasonStat | null {
  const pa = parseInt(stat.plateAppearances || "0");
  if (pa === 0) return null;
  const ab = parseInt(stat.atBats || "0");
  const hits = parseInt(stat.hits || "0");
  const doubles = parseInt(stat.doubles || "0");
  const triples = parseInt(stat.triples || "0");
  const homeRuns = parseInt(stat.homeRuns || "0");
  const strikeOuts = parseInt(stat.strikeOuts || "0");
  const walks = parseInt(stat.baseOnBalls || "0");
  const hbp = parseInt(stat.hitByPitch || "0");
  const singles = hits - doubles - triples - homeRuns;
  const tb = singles + doubles * 2 + triples * 3 + homeRuns * 4;

  return {
    season, team, pa, ab, hits, doubles, triples, homeRuns, strikeOuts, walks, hbp,
    hPerPA: rate(hits, pa),
    kPerPA: rate(strikeOuts, pa),
    singlePerPA: rate(singles, pa),
    doublePerPA: rate(doubles, pa),
    triplePerPA: rate(triples, pa),
    hrPerPA: rate(homeRuns, pa),
    tbPerPA: rate(tb, pa),
  };
}

function buildPlatoonSplit(stat: any): PlatoonSplit | null {
  const pa = parseInt(stat.plateAppearances || "0");
  if (pa === 0) return null;
  const hits = parseInt(stat.hits || "0");
  const doubles = parseInt(stat.doubles || "0");
  const triples = parseInt(stat.triples || "0");
  const homeRuns = parseInt(stat.homeRuns || "0");
  const strikeOuts = parseInt(stat.strikeOuts || "0");
  const singles = hits - doubles - triples - homeRuns;
  const tb = singles + doubles * 2 + triples * 3 + homeRuns * 4;
  return {
    pa,
    hPerPA: rate(hits, pa),
    kPerPA: rate(strikeOuts, pa),
    singlePerPA: rate(singles, pa),
    doublePerPA: rate(doubles, pa),
    triplePerPA: rate(triples, pa),
    hrPerPA: rate(homeRuns, pa),
    tbPerPA: rate(tb, pa),
  };
}

async function runBatterStatsFetch() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);
  try {

    const currentYear = new Date().getFullYear();
    const targetSeasons = [currentYear, currentYear - 1];

    // 1. Fetch all teams
    const teamsRes = await fetch(
      `https://statsapi.mlb.com/api/v1/teams?sportId=1&season=${currentYear}`,
    );
    if (!teamsRes.ok) throw new Error(`Teams fetch failed: ${teamsRes.status}`);
    const teamsData = await teamsRes.json();
    const teams = (teamsData.teams || []).filter((t: any) => TEAM_ABBREV[t.id]);

    console.log(`Fetching batter rosters for ${teams.length} teams`);

    const batterIds = new Map<number, string>(); // playerId -> currentTeamAbbr

    // 2. Fetch active rosters - only POSITION players (skip pitchers)
    for (const team of teams) {
      try {
        const rosterRes = await fetch(
          `https://statsapi.mlb.com/api/v1/teams/${team.id}/roster?rosterType=active`,
        );
        if (!rosterRes.ok) continue;
        const rosterData = await rosterRes.json();
        const roster = rosterData.roster || [];
        for (const r of roster) {
          // Skip pitchers (position code "1" / "P")
          const posCode = r.position?.code;
          const posAbbr = r.position?.abbreviation;
          if (posCode === "1" || posAbbr === "P" || posAbbr === "TWP") continue;
          batterIds.set(r.person.id, TEAM_ABBREV[team.id]);
        }
      } catch (e) {
        console.error(`Roster error for team ${team.id}:`, e);
      }
      await sleep(100);
    }

    console.log(`Found ${batterIds.size} batters`);

    const batterData: Record<string, any> = {};
    let processed = 0;

    // 3. Fetch year-by-year + platoon splits per batter
    for (const [playerId, currentTeam] of batterIds.entries()) {
      try {
        // Person info (name, batSide)
        const personRes = await fetch(
          `https://statsapi.mlb.com/api/v1/people/${playerId}`,
        );
        if (!personRes.ok) { await sleep(150); continue; }
        const personData = await personRes.json();
        const person = personData.people?.[0];
        if (!person?.fullName) { await sleep(150); continue; }
        const name: string = person.fullName;
        const batSideRaw: string = person.batSide?.code || "R";
        const batSide: "L" | "R" | "S" =
          batSideRaw === "L" ? "L" : batSideRaw === "S" ? "S" : "R";

        // Year-by-year hitting
        const ybyRes = await fetch(
          `https://statsapi.mlb.com/api/v1/people/${playerId}/stats?stats=yearByYear&group=hitting`,
        );
        if (!ybyRes.ok) { await sleep(150); continue; }
        const ybyData = await ybyRes.json();
        const splits = ybyData?.stats?.[0]?.splits || [];
        const seasonsArr: SeasonStat[] = [];
        for (const split of splits) {
          const seasonYear = parseInt(split.season || "0");
          if (!targetSeasons.includes(seasonYear)) continue;
          const teamId = split.team?.id;
          const teamAbbr = TEAM_ABBREV[teamId] || currentTeam;
          const built = buildSeasonStat(split.stat || {}, teamAbbr, seasonYear);
          if (built) seasonsArr.push(built);
        }
        // Sort most recent first
        seasonsArr.sort((a, b) => b.season - a.season);

        if (seasonsArr.length === 0) { await sleep(150); continue; }

        // Platoon splits (current year)
        let platoonSplits: any = null;
        try {
          const splitRes = await fetch(
            `https://statsapi.mlb.com/api/v1/people/${playerId}/stats?stats=statSplits&season=${currentYear}&group=hitting&sitCodes=vl,vr`,
          );
          if (splitRes.ok) {
            const splitData = await splitRes.json();
            const splitArr = splitData?.stats?.[0]?.splits || [];
            let vsLeft: PlatoonSplit | null = null;
            let vsRight: PlatoonSplit | null = null;
            for (const sp of splitArr) {
              const code = sp.split?.code;
              const built = buildPlatoonSplit(sp.stat || {});
              if (code === "vl") vsLeft = built;
              else if (code === "vr") vsRight = built;
            }
            if (vsLeft || vsRight) platoonSplits = { vsLeft, vsRight };
          }
        } catch { /* skip platoon */ }

        batterData[name] = {
          name,
          team: currentTeam,
          batSide,
          seasons: seasonsArr,
          platoonSplits,
        };

        processed++;
        if (processed % 50 === 0) console.log(`Processed ${processed}/${batterIds.size}`);
      } catch (e) {
        console.error(`Stats error for player ${playerId}:`, e);
      }
      await sleep(150);
    }

    const count = Object.keys(batterData).length;
    console.log(`Built data for ${count} batters`);

    if (count === 0) {
      console.log("No batter stats found");
      return;
    }

    const { error: insertErr } = await supabase
      .from("mlb_batter_data")
      .insert({ data: batterData });

    if (insertErr) {
      console.error("Insert error:", insertErr);
      throw insertErr;
    }
    console.log(`Successfully inserted ${count} batters`);
  } catch (err) {
    console.error("Error:", err);
  }
}

Deno.serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Run in background so client can disconnect immediately
  // @ts-ignore - EdgeRuntime is available in Supabase Edge Functions
  EdgeRuntime.waitUntil(runBatterStatsFetch());

  return new Response(
    JSON.stringify({ success: true, message: "Batter stats fetch started in background" }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
