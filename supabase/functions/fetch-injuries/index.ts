import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Constructs NBA injury report PDF URLs for the current date.
 * Format: https://ak-static.cms.nba.com/referee/injury/Injury-Report_YYYY-MM-DD_HH_MMPM.pdf
 */
function buildPdfUrls(): string[] {
  const now = new Date();
  // Convert to ET (UTC-5 or UTC-4 during DST)
  const etOffset = isDST(now) ? -4 : -5;
  const etTime = new Date(now.getTime() + etOffset * 60 * 60 * 1000);

  const dateStr = etTime.toISOString().slice(0, 10); // YYYY-MM-DD
  const urls: string[] = [];

  // Try current hour and previous hours, at :00, :15, :30, :45
  let hour = etTime.getUTCHours();
  const minute = etTime.getUTCMinutes();

  for (let h = hour; h >= Math.max(hour - 4, 0); h--) {
    const minuteSteps = h === hour
      ? [0, 15, 30, 45].filter(m => m <= minute).reverse()
      : [45, 30, 15, 0];

    for (const m of minuteSteps) {
      const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
      const ampm = h >= 12 ? "PM" : "AM";
      const hStr = h12.toString().padStart(2, "0");
      const mStr = m.toString().padStart(2, "0");
      urls.push(
        `https://ak-static.cms.nba.com/referee/injury/Injury-Report_${dateStr}_${hStr}_${mStr}${ampm}.pdf`
      );
    }
  }

  return urls;
}

function isDST(date: Date): boolean {
  const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
  return Math.max(jan, jul) !== date.getTimezoneOffset();
}

/**
 * Normalize player name to "First Last" format.
 * Handles "Last, First" from PDFs, strips diacritics, trims suffixes.
 */
function normalizePlayerName(name: string): string {
  // Fix "Last, First" → "First Last"
  if (name.includes(",")) {
    const parts = name.split(",").map((s) => s.trim());
    if (parts.length === 2) {
      name = `${parts[1]} ${parts[0]}`;
    }
  }

  // Strip diacritics (e.g. Jokić → Jokic)
  name = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // Remove periods (e.g. "P.J." → "PJ")
  name = name.replace(/\./g, "");

  // Collapse multiple spaces
  name = name.replace(/\s+/g, " ").trim();

  return name;
}

/**
 * Try fetching the NBA injury PDF. Returns raw text or null.
 */
async function fetchNbaPdf(): Promise<ArrayBuffer | null> {
  const urls = buildPdfUrls();

  for (const url of urls) {
    try {
      console.log(`Trying: ${url}`);
      const resp = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/pdf,*/*",
          Referer: "https://official.nba.com/",
        },
      });

      if (resp.ok) {
        console.log(`✓ Found PDF: ${url}`);
        return await resp.arrayBuffer();
      }
      console.log(`✗ ${resp.status} for ${url}`);
    } catch (e) {
      console.log(`✗ Error: ${e}`);
    }
  }

  return null;
}

/**
 * Use AI to extract injury data from PDF text content.
 * Since we can't parse PDFs natively in Deno easily,
 * we send the raw bytes as base64 to the AI model for extraction.
 */
async function extractInjuriesWithAI(
  pdfBuffer: ArrayBuffer
): Promise<Array<{ player_name: string; team: string; status: string; notes: string | null }>> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

  // Convert PDF to base64 for the vision-capable model
  const base64 = btoa(
    String.fromCharCode(...new Uint8Array(pdfBuffer))
  );

  const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Extract all players with status "Out" or "Doubtful" from this NBA injury report PDF. 

CRITICAL: The PDF is organized by GAME MATCHUP (e.g. "Denver Nuggets vs Memphis Grizzlies"). Each matchup section lists players from BOTH teams. You MUST assign each player to their ACTUAL team, not just the first team in the matchup heading. The team name appears next to or above each player's entry in the report — pay close attention to which team column or section each player falls under.

For example, if the matchup is "Denver Nuggets vs Memphis Grizzlies":
- Ja Morant belongs to "Memphis Grizzlies", NOT "Denver Nuggets"
- Nikola Jokic belongs to "Denver Nuggets", NOT "Memphis Grizzlies"

Return ONLY a JSON array. Each object must have:
- player_name: full player name in "First Last" format (e.g. "Joel Embiid", not "Embiid, Joel")
- team: the player's ACTUAL NBA team (e.g. "Memphis Grizzlies" for Ja Morant, not the opposing team)
- status: "OUT" or "DOUBTFUL"
- notes: the injury reason/description

Skip players with status "Questionable", "Probable", "Available", "GTD", or "Day-To-Day".
Return ONLY the raw JSON array, no markdown or explanation.`,
            },
            {
              type: "image_url",
              image_url: {
                url: `data:application/pdf;base64,${base64}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!aiResponse.ok) {
    const errText = await aiResponse.text();
    console.error("AI error:", aiResponse.status, errText);
    throw new Error(`AI gateway error: ${aiResponse.status}`);
  }

  const aiData = await aiResponse.json();
  const content = aiData.choices?.[0]?.message?.content || "";

  // Parse JSON from response (may be wrapped in code fences)
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error("Could not parse AI response:", content);
    return [];
  }

  const players = JSON.parse(jsonMatch[0]);
  return players.map((p: any) => ({
    player_name: normalizePlayerName(p.player_name || ""),
    team: p.team,
    status: (p.status || "OUT").toUpperCase(),
    notes: p.notes || null,
  }));
}

/**
 * Fallback: try ESPN API for injuries
 */
async function fetchFromEspn(): Promise<
  Array<{ player_name: string; team: string; status: string; notes: string | null }>
> {
  console.log("Trying ESPN fallback...");
  const teamsResp = await fetch(
    "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams",
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    }
  );

  if (!teamsResp.ok) {
    console.error("ESPN teams failed:", teamsResp.status);
    return [];
  }

  const teamsData = await teamsResp.json();
  const teams =
    teamsData?.sports?.[0]?.leagues?.[0]?.teams?.map((t: any) => ({
      id: t.team?.id,
      name: t.team?.displayName || "",
    })) || [];

  const players: Array<{ player_name: string; team: string; status: string; notes: string | null }> = [];

  for (const team of teams) {
    try {
      const resp = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${team.id}/injuries`,
        {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          },
        }
      );

      if (!resp.ok) continue;

      const data = await resp.json();
      const injuries = data?.injuries || [];

      for (const category of injuries) {
        const items = category?.injuries || [];
        for (const item of items) {
          const status = (item?.status || "").toLowerCase();
          if (status !== "out" && status !== "doubtful") continue;

          const athlete = item?.athlete || {};
          const playerName = athlete?.displayName || "";
          if (!playerName) continue;

          players.push({
            player_name: normalizePlayerName(playerName),
            team: team.name,
            status: status.toUpperCase(),
            notes: item?.details?.detail || item?.shortComment || null,
          });
        }
      }
    } catch {
      continue;
    }
  }

  return players;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Allow triggering via cron (no auth) or manual with service role key
    const authHeader = req.headers.get("Authorization");
    const isServiceRole = authHeader?.includes(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "___");

    const body = await req.clone().json().catch(() => ({}));
    
    // If called via HTTP (not cron), require service role key or _cron flag
    if (req.method === "POST" && !isServiceRole && !body?._cron) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    
    const refresh = body?.refresh === true;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get today's date in ET
    const now = new Date();
    const etOffset = isDST(now) ? -4 : -5;
    const etTime = new Date(now.getTime() + etOffset * 60 * 60 * 1000);
    const gameDate = etTime.toISOString().slice(0, 10);

    console.log(`Fetching NBA injuries for ${gameDate}...`);

    // Load roster data to correct team assignments
    const { data: gameDataRows } = await supabase
      .from("game_data")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1);
    
    const rosterMap = new Map<string, string>(); // normalized player name -> team
    if (gameDataRows && gameDataRows.length > 0) {
      const gd = gameDataRows[0].data as any;
      const rosters = gd?.rosters || {};
      for (const [team, playerList] of Object.entries(rosters)) {
        for (const name of (playerList as string[])) {
          rosterMap.set(name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").replace(/\s+/g, " ").trim(), team);
        }
      }
      // Also check players map for team info
      const players2 = gd?.players || {};
      for (const [name, pdata] of Object.entries(players2)) {
        const norm = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").replace(/\s+/g, " ").trim();
        if (!rosterMap.has(norm) && (pdata as any)?.team) {
          rosterMap.set(norm, (pdata as any).team);
        }
      }
      console.log(`Loaded ${rosterMap.size} players from roster data for team correction`);
    }

    function correctTeam(playerName: string, aiTeam: string): string {
      const norm = playerName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").replace(/\s+/g, " ").trim();
      const rosterTeam = rosterMap.get(norm);
      if (rosterTeam) {
        if (rosterTeam.toLowerCase() !== aiTeam.toLowerCase()) {
          console.log(`Team corrected: ${playerName}: "${aiTeam}" → "${rosterTeam}"`);
        }
        return rosterTeam;
      }
      return aiTeam; // fallback to AI-provided team if not in roster
    }

    let players: Array<{ player_name: string; team: string; status: string; notes: string | null }> = [];

    // Strategy 1: Try NBA PDF
    const pdfBuffer = await fetchNbaPdf();
    if (pdfBuffer) {
      console.log("PDF fetched, extracting with AI...");
      players = await extractInjuriesWithAI(pdfBuffer);
      console.log(`Extracted ${players.length} OUT/DOUBTFUL from PDF`);
    }

    // Strategy 2: Fallback to ESPN
    if (players.length === 0) {
      console.log("NBA PDF unavailable or empty, trying ESPN...");
      players = await fetchFromEspn();
      console.log(`ESPN returned ${players.length} OUT/DOUBTFUL players`);
    }

    // Correct team assignments using roster data
    players = players.map(p => ({
      ...p,
      team: correctTeam(p.player_name, p.team),
    }));

    if (players.length === 0) {
      console.log("No injuries found from any source.");
      return new Response(
        JSON.stringify({ success: true, message: "No injuries found", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // If refresh mode, clear all existing entries for today first
    if (refresh) {
      console.log("Refresh mode: clearing existing entries for", gameDate);
      await supabase.from("injury_reports").delete().eq("game_date", gameDate);
    }

    // Fetch existing entries for today to avoid duplicates
    const { data: existing } = await supabase
      .from("injury_reports")
      .select("player_name, status")
      .eq("game_date", gameDate);

    const existingMap = new Map(
      (existing || []).map((e: any) => [e.player_name.toLowerCase(), e.status])
    );

    // Only insert players that are new or have a changed status
    const newPlayers = players.filter((p) => {
      const existingStatus = existingMap.get(p.player_name.toLowerCase());
      return existingStatus === undefined || existingStatus !== p.status;
    });

    if (newPlayers.length === 0) {
      console.log("No new or changed injuries to add.");
      return new Response(
        JSON.stringify({ success: true, message: "No new injuries", count: 0, existing: existing?.length || 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Remove entries that have changed status, then insert updated ones
    const changedNames = newPlayers
      .filter((p) => existingMap.has(p.player_name.toLowerCase()))
      .map((p) => p.player_name);

    if (changedNames.length > 0) {
      for (const name of changedNames) {
        await supabase
          .from("injury_reports")
          .delete()
          .eq("game_date", gameDate)
          .ilike("player_name", name);
      }
      console.log(`Updated status for ${changedNames.length} players`);
    }

    const rows = newPlayers.map((p) => ({
      ...p,
      game_date: gameDate,
    }));

    const { error: insertError } = await supabase
      .from("injury_reports")
      .insert(rows);

    if (insertError) {
      console.error("Insert error:", insertError);
      throw new Error(`Failed to insert injuries: ${insertError.message}`);
    }

    console.log(`✓ Added ${rows.length} new/updated injury records for ${gameDate} (${existing?.length || 0} already existed)`);
    return new Response(
      JSON.stringify({ success: true, count: rows.length, date: gameDate }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("fetch-injuries error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
