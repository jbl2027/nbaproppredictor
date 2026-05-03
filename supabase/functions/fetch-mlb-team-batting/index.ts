import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// MLB API team IDs to our abbreviations
const TEAM_ABBREV: Record<number, string> = {
  108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC",
  113: "CIN", 114: "CLE", 115: "COL", 116: "DET", 117: "HOU",
  118: "KCR", 119: "LAD", 120: "WSN", 121: "NYM", 133: "OAK",
  134: "PIT", 135: "SDP", 136: "SEA", 137: "SFG", 138: "STL",
  139: "TBR", 140: "TEX", 141: "TOR", 142: "MIN", 143: "PHI",
  144: "ATL", 145: "CHW", 146: "MIA", 147: "NYY", 158: "MIL",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const currentYear = new Date().getFullYear();

    // Fetch team batting stats from MLB Stats API
    const url = `https://statsapi.mlb.com/api/v1/teams/stats?stats=season&group=hitting&season=${currentYear}&sportId=1`;
    console.log(`Fetching team batting stats: ${url}`);

    const res = await fetch(url);
    if (!res.ok) throw new Error(`MLB API failed: ${res.status}`);
    const data = await res.json();

    const teamRates: Record<string, { kRate: number; hRate: number }> = {};
    const splits = data?.stats?.[0]?.splits || [];

    for (const split of splits) {
      const teamId = split?.team?.id;
      const abbrev = TEAM_ABBREV[teamId];
      if (!abbrev) continue;

      const stats = split?.stat;
      if (!stats) continue;

      const so = parseInt(stats.strikeOuts || "0");
      const hits = parseInt(stats.hits || "0");
      const pa = parseInt(stats.plateAppearances || "0");

      if (pa > 0) {
        teamRates[abbrev] = {
          kRate: parseFloat((so / pa).toFixed(4)),
          hRate: parseFloat((hits / pa).toFixed(4)),
        };
      }
    }

    const teamCount = Object.keys(teamRates).length;
    console.log(`Parsed K+H rates for ${teamCount} teams`);

    if (teamCount === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No team stats found (season may not have started)", teams: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Insert new row with latest data
    const { error: insertErr } = await supabase
      .from("mlb_team_batting")
      .insert({ data: teamRates });

    if (insertErr) throw insertErr;

    return new Response(
      JSON.stringify({ success: true, teams: teamCount, data: teamRates }),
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
