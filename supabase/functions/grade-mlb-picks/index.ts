import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const today = new Date().toISOString().slice(0, 10);

    const { data: ungradedPicks, error: pickErr } = await supabase
      .from("mlb_pick_log")
      .select("*")
      .is("graded_at", null)
      .lt("pick_date", today);

    if (pickErr) throw pickErr;
    if (!ungradedPicks || ungradedPicks.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No ungraded picks", graded: 0, matched: 0, ungraded: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: pitcherLogRows } = await supabase
      .from("mlb_game_logs")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1);
    const pitcherLogs = (pitcherLogRows?.[0]?.data || []) as any[];

    const { data: batterLogRows } = await supabase
      .from("mlb_batter_game_logs")
      .select("data")
      .order("created_at", { ascending: false })
      .limit(1);
    const batterLogs = (batterLogRows?.[0]?.data || []) as any[];

    // Build candidate date strings for fuzzy matching ("M/D/YYYY", "YYYY-MM-DD", etc.)
    const buildDateCandidates = (isoDate: string): Set<string> => {
      const d = new Date(isoDate + "T12:00:00Z");
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      return new Set([
        isoDate,
        `${m}/${day}/${y}`,
        `${m}/${day}/${String(y).slice(2)}`,
        `${String(m).padStart(2, "0")}/${String(day).padStart(2, "0")}/${y}`,
        `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      ]);
    };

    const matchLog = (logs: any[], name: string, dateCandidates: Set<string>) => {
      const lower = name.toLowerCase();
      return logs.find((l: any) => {
        if (!l?.name || l.name.toLowerCase() !== lower) return false;
        const ld = String(l.date || "").trim();
        return dateCandidates.has(ld);
      });
    };

    let gradedCount = 0;
    let matchedCount = 0;

    for (const pick of ungradedPicks) {
      const dateCandidates = buildDateCandidates(pick.pick_date);
      let actual: number | null = null;

      if (pick.prop_category === "pitcher") {
        const log = matchLog(pitcherLogs, pick.player_name, dateCandidates);
        if (log) {
          if (pick.stat_type === "strikeouts") actual = log.strikeouts ?? log.so ?? null;
          else if (pick.stat_type === "hits_allowed") actual = log.hits ?? null;
        }
      } else {
        const log = matchLog(batterLogs, pick.player_name, dateCandidates);
        if (log) {
          if (pick.stat_type === "batter_hits") actual = log.hits ?? null;
          else if (pick.stat_type === "batter_total_bases") actual = log.tb ?? null;
          else if (pick.stat_type === "batter_strikeouts") actual = log.so ?? null;
        }
      }

      if (actual === null) continue;

      matchedCount++;
      let pickWon: boolean | null = null;
      if (actual > pick.line) pickWon = pick.direction === "OVER";
      else if (actual < pick.line) pickWon = pick.direction === "UNDER";
      else pickWon = null;

      await supabase
        .from("mlb_pick_log")
        .update({
          actual_result: actual,
          pick_won: pickWon,
          graded_at: new Date().toISOString(),
        })
        .eq("id", pick.id);

      gradedCount++;
    }

    // Cleanup: drop picks older than 30 days
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    await supabase
      .from("mlb_pick_log")
      .delete()
      .lt("pick_date", cutoff.toISOString().slice(0, 10));

    return new Response(
      JSON.stringify({
        success: true,
        ungraded: ungradedPicks.length,
        matched: matchedCount,
        graded: gradedCount,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
