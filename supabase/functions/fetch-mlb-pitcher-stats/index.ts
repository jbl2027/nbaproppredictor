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

interface PitcherSeason {
  season: number;
  kPerBF: number;
  hPerBF: number;
  tbPerBF: number;
  tbf: number;
  gs: number;
  ip: number;
  team: string;
}

function parseIP(ipStr: string | number): number {
  const val = typeof ipStr === "string" ? parseFloat(ipStr) : ipStr;
  if (isNaN(val)) return 0;
  const whole = Math.floor(val);
  const frac = Math.round((val - whole) * 10);
  return whole + frac / 3;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const currentYear = new Date().getFullYear();
    const seasons = [currentYear, currentYear - 1, currentYear - 2];

    // 1. Fetch all teams
    const teamsRes = await fetch(
      `https://statsapi.mlb.com/api/v1/teams?sportId=1&season=${currentYear}`
    );
    if (!teamsRes.ok) throw new Error(`Teams fetch failed: ${teamsRes.status}`);
    const teamsData = await teamsRes.json();
    const teams = (teamsData.teams || []).filter((t: any) => TEAM_ABBREV[t.id]);

    console.log(`Fetching rosters for ${teams.length} teams`);

    const pitcherIds = new Map<number, string>(); // playerId -> currentTeamAbbrev

    // 2. Fetch rosters
    for (const team of teams) {
      try {
        const rosterRes = await fetch(
          `https://statsapi.mlb.com/api/v1/teams/${team.id}/roster?rosterType=fullSeason&season=${currentYear}`
        );
        if (!rosterRes.ok) continue;
        const rosterData = await rosterRes.json();
        const roster = rosterData.roster || [];
        for (const r of roster) {
          if (r.position?.code === "1" || r.position?.abbreviation === "P") {
            pitcherIds.set(r.person.id, TEAM_ABBREV[team.id]);
          }
        }
      } catch (e) {
        console.error(`Roster error for team ${team.id}:`, e);
      }
      await sleep(100);
    }

    console.log(`Found ${pitcherIds.size} pitchers`);

    const pitcherData: Record<string, PitcherSeason[]> = {};
    let processed = 0;

    // 3. Fetch year-by-year stats per pitcher
    for (const [playerId, currentTeam] of pitcherIds.entries()) {
      try {
        const statsRes = await fetch(
          `https://statsapi.mlb.com/api/v1/people/${playerId}/stats?stats=yearByYear&group=pitching`
        );
        if (!statsRes.ok) continue;
        const statsData = await statsRes.json();

        const personRes = await fetch(
          `https://statsapi.mlb.com/api/v1/people/${playerId}`
        );
        if (!personRes.ok) continue;
        const personData = await personRes.json();
        const name: string = personData.people?.[0]?.fullName;
        if (!name) continue;

        const splits = statsData?.stats?.[0]?.splits || [];
        const pitcherSeasons: PitcherSeason[] = [];

        for (const split of splits) {
          const seasonYear = parseInt(split.season || "0");
          if (!seasons.includes(seasonYear)) continue;
          const stat = split.stat || {};
          const tbf = parseInt(stat.battersFaced || "0");
          const so = parseInt(stat.strikeOuts || "0");
          const hitsAllowed = parseInt(stat.hits || "0");
          const doublesAllowed = parseInt(stat.doubles || "0");
          const triplesAllowed = parseInt(stat.triples || "0");
          const hrAllowed = parseInt(stat.homeRuns || "0");
          const singlesAllowed = Math.max(0, hitsAllowed - doublesAllowed - triplesAllowed - hrAllowed);
          const totalBasesAllowed = singlesAllowed + 2 * doublesAllowed + 3 * triplesAllowed + 4 * hrAllowed;
          const gs = parseInt(stat.gamesStarted || "0");
          const ip = parseIP(stat.inningsPitched || "0");
          if (tbf === 0) continue;
          const teamId = split.team?.id;
          const teamAbbrev = TEAM_ABBREV[teamId] || currentTeam;
          pitcherSeasons.push({
            season: seasonYear,
            kPerBF: parseFloat((so / tbf).toFixed(4)),
            hPerBF: parseFloat((hitsAllowed / tbf).toFixed(4)),
            tbPerBF: parseFloat((totalBasesAllowed / tbf).toFixed(4)),
            tbf,
            gs,
            ip: parseFloat(ip.toFixed(2)),
            team: teamAbbrev,
          });
        }

        if (pitcherSeasons.length > 0) {
          pitcherData[name] = pitcherSeasons;
        }

        processed++;
        if (processed % 50 === 0) console.log(`Processed ${processed}/${pitcherIds.size}`);
      } catch (e) {
        console.error(`Stats error for player ${playerId}:`, e);
      }
      await sleep(100);
    }

    const count = Object.keys(pitcherData).length;
    console.log(`Built data for ${count} pitchers`);

    if (count === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No pitcher stats found", pitchers: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { error: insertErr } = await supabase
      .from("mlb_pitcher_data")
      .insert({ data: pitcherData });

    if (insertErr) throw insertErr;

    return new Response(
      JSON.stringify({ success: true, pitchers: count }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
