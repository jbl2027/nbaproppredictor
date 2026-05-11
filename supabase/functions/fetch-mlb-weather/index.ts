import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const STADIUM_COORDS: Record<string, { lat: number; lng: number; name: string; dome: boolean }> = {
  ARI: { lat: 33.4453, lng: -112.0667, name: "Chase Field", dome: true },
  ATL: { lat: 33.8907, lng: -84.4678, name: "Truist Park", dome: false },
  BAL: { lat: 39.2838, lng: -76.6216, name: "Camden Yards", dome: false },
  BOS: { lat: 42.3467, lng: -71.0972, name: "Fenway Park", dome: false },
  CHC: { lat: 41.9484, lng: -87.6553, name: "Wrigley Field", dome: false },
  CHW: { lat: 41.8299, lng: -87.6338, name: "Guaranteed Rate Field", dome: false },
  CIN: { lat: 39.0974, lng: -84.5082, name: "Great American Ball Park", dome: false },
  CLE: { lat: 41.4962, lng: -81.6852, name: "Progressive Field", dome: false },
  COL: { lat: 39.7559, lng: -104.9942, name: "Coors Field", dome: false },
  DET: { lat: 42.3390, lng: -83.0485, name: "Comerica Park", dome: false },
  HOU: { lat: 29.7573, lng: -95.3555, name: "Minute Maid Park", dome: true },
  KCR: { lat: 39.0517, lng: -94.4803, name: "Kauffman Stadium", dome: false },
  LAA: { lat: 33.8003, lng: -117.8827, name: "Angel Stadium", dome: false },
  LAD: { lat: 34.0739, lng: -118.2400, name: "Dodger Stadium", dome: false },
  MIA: { lat: 25.7781, lng: -80.2196, name: "loanDepot Park", dome: true },
  MIL: { lat: 43.0280, lng: -87.9712, name: "American Family Field", dome: true },
  MIN: { lat: 44.9817, lng: -93.2776, name: "Target Field", dome: false },
  NYM: { lat: 40.7571, lng: -73.8458, name: "Citi Field", dome: false },
  NYY: { lat: 40.8296, lng: -73.9262, name: "Yankee Stadium", dome: false },
  OAK: { lat: 38.5816, lng: -121.5064, name: "Sutter Health Park", dome: false },
  PHI: { lat: 39.9061, lng: -75.1665, name: "Citizens Bank Park", dome: false },
  PIT: { lat: 40.4469, lng: -80.0057, name: "PNC Park", dome: false },
  SDP: { lat: 32.7076, lng: -117.1570, name: "Petco Park", dome: false },
  SFG: { lat: 37.7786, lng: -122.3893, name: "Oracle Park", dome: false },
  SEA: { lat: 47.5914, lng: -122.3325, name: "T-Mobile Park", dome: true },
  STL: { lat: 38.6226, lng: -90.1928, name: "Busch Stadium", dome: false },
  TBR: { lat: 27.7682, lng: -82.6534, name: "Tropicana Field", dome: true },
  TEX: { lat: 32.7512, lng: -97.0832, name: "Globe Life Field", dome: true },
  TOR: { lat: 43.6414, lng: -79.3894, name: "Rogers Centre", dome: true },
  WSN: { lat: 38.8730, lng: -77.0074, name: "Nationals Park", dome: false },
};

// MLB API team abbr → our internal abbr
const MLB_TEAM_MAP: Record<string, string> = {
  ARI: "ARI", ATL: "ATL", BAL: "BAL", BOS: "BOS", CHC: "CHC", CWS: "CHW", CHW: "CHW",
  CIN: "CIN", CLE: "CLE", COL: "COL", DET: "DET", HOU: "HOU", KC: "KCR", KCR: "KCR",
  LAA: "LAA", LAD: "LAD", MIA: "MIA", MIL: "MIL", MIN: "MIN", NYM: "NYM", NYY: "NYY",
  OAK: "OAK", ATH: "OAK", PHI: "PHI", PIT: "PIT", SD: "SDP", SDP: "SDP", SF: "SFG",
  SFG: "SFG", SEA: "SEA", STL: "STL", TB: "TBR", TBR: "TBR", TEX: "TEX", TOR: "TOR",
  WSH: "WSN", WSN: "WSN",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("OPENWEATHER_API_KEY");
    if (!apiKey) throw new Error("OPENWEATHER_API_KEY not set");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // ET date
    const etNow = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
    const yyyy = etNow.getFullYear();
    const mm = String(etNow.getMonth() + 1).padStart(2, "0");
    const dd = String(etNow.getDate()).padStart(2, "0");
    const gameDate = `${yyyy}-${mm}-${dd}`;

    // Fetch today's MLB schedule
    const schedRes = await fetch(`https://statsapi.mlb.com/api/v1/schedule?sportId=1&date=${gameDate}`);
    const schedJson = await schedRes.json();
    const games: any[] = schedJson?.dates?.[0]?.games || [];

    const homeTeams = new Set<string>();
    for (const g of games) {
      const abbr = g?.teams?.home?.team?.abbreviation;
      if (abbr) {
        const mapped = MLB_TEAM_MAP[abbr] || abbr;
        if (STADIUM_COORDS[mapped]) homeTeams.add(mapped);
      }
    }

    const results: any[] = [];
    let success = 0, errors = 0;

    for (const team of homeTeams) {
      const stadium = STADIUM_COORDS[team];
      try {
        let temp_f: number | null = null;
        let humidity: number | null = null;

        if (!stadium.dome) {
          const url = `https://api.openweathermap.org/data/2.5/weather?lat=${stadium.lat}&lon=${stadium.lng}&appid=${apiKey}&units=imperial`;
          const wxRes = await fetch(url);
          if (!wxRes.ok) throw new Error(`OW ${wxRes.status}`);
          const wx = await wxRes.json();
          temp_f = wx?.main?.temp ?? null;
          humidity = wx?.main?.humidity ?? null;
        }

        const { error } = await supabase
          .from("mlb_game_weather")
          .upsert({
            game_date: gameDate,
            home_team: team,
            temp_f,
            humidity,
            is_dome: stadium.dome,
            fetched_at: new Date().toISOString(),
          }, { onConflict: "game_date,home_team" });

        if (error) throw error;
        success++;
        results.push({ team, temp_f, humidity, dome: stadium.dome });
      } catch (e) {
        errors++;
        console.error(`Weather fetch failed for ${team}:`, e);
      }
    }

    return new Response(JSON.stringify({
      gameDate, gamesFound: games.length, teamsProcessed: homeTeams.size, success, errors, results,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
