import { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { parseWorldCupTeamsCSV, WorldCupTeamRow, HOME_ADVANTAGE_KEY, DRAW_CORRECTION_KEY } from "@/lib/worldcup/csvParser";
import { FIXTURES } from "@/lib/worldcup/fixtures";
import { matchFixtureToOdds, type OddsDbRow } from "@/lib/worldcup/matchOdds";
import type { WorldCupFixture } from "@/lib/worldcup/types";

interface HostFixtureRow {
  fixture: WorldCupFixture;
  eventId: string | null;
  host: boolean;
}

export function AdminWorldCupDataTab() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [currentCount, setCurrentCount] = useState<number | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [oddsCount, setOddsCount] = useState<number | null>(null);
  const [hostRows, setHostRows] = useState<HostFixtureRow[]>([]);

  const loadCount = useCallback(async () => {
    const { count } = await supabase
      .from("worldcup_teams")
      .select("*", { count: "exact", head: true });
    setCurrentCount(count ?? 0);
  }, []);

  const loadOddsAndHosts = useCallback(async () => {
    const [teamsRes, oddsRes, settingsRes] = await Promise.all([
      supabase.from("worldcup_teams").select("team"),
      supabase
        .from("worldcup_odds")
        .select(
          "event_id, home_team, away_team, home_decimal, draw_decimal, away_decimal, over_decimal, under_decimal, total_point, btts_yes_decimal, btts_no_decimal, bookmaker",
        ),
      supabase.from("worldcup_match_settings").select("event_id, host_advantage"),
    ]);

    const oddsRows = (oddsRes.data ?? []) as OddsDbRow[];
    setOddsCount(oddsRows.filter((r) => r.home_decimal != null).length);

    const ratingNames = (teamsRes.data ?? [])
      .map((t) => t.team)
      .filter((t) => t !== HOME_ADVANTAGE_KEY && t !== DRAW_CORRECTION_KEY);

    const settingsMap = new Map<string, boolean>();
    (settingsRes.data ?? []).forEach((s) => settingsMap.set(s.event_id, s.host_advantage));

    const rows: HostFixtureRow[] = FIXTURES.map((fx) => {
      const { eventId } = matchFixtureToOdds(fx, oddsRows, ratingNames);
      const defaultHost = !!(fx.host_team && fx.host_team.trim() !== "");
      const host =
        eventId != null && settingsMap.has(eventId) ? settingsMap.get(eventId)! : defaultHost;
      return { fixture: fx, eventId, host };
    });
    setHostRows(rows);
  }, []);

  useEffect(() => {
    loadCount();
    loadOddsAndHosts();
  }, [loadCount, loadOddsAndHosts]);

  const handleRefreshOdds = async () => {
    setRefreshing(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-worldcup-odds");
      if (error) throw error;
      toast.success(data?.message ?? "Odds refreshed");
      await loadOddsAndHosts();
    } catch (err: any) {
      toast.error("Odds refresh failed: " + err.message);
    }
    setRefreshing(false);
  };

  const toggleHost = async (row: HostFixtureRow) => {
    if (!row.eventId) {
      toast.error("No live odds matched for this match yet — refresh odds first");
      return;
    }
    const next = !row.host;
    const { error } = await supabase
      .from("worldcup_match_settings")
      .upsert({ event_id: row.eventId, host_advantage: next }, { onConflict: "event_id" });
    if (error) {
      toast.error("Failed to save: " + error.message);
      return;
    }
    setHostRows((prev) =>
      prev.map((r) => (r.eventId === row.eventId ? { ...r, host: next } : r)),
    );
  };


  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const rows = parseWorldCupTeamsCSV(text);
        setPreview(`${rows.length} rows found`);
      } catch (err: any) {
        setPreview("Parse error: " + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Select a file first");
    setUploading(true);
    try {
      const text = await file.text();
      const rows: WorldCupTeamRow[] = parseWorldCupTeamsCSV(text);
      if (rows.length === 0) throw new Error("No rows parsed from CSV");

      // Replace table contents: clear then insert
      const { error: delError } = await supabase
        .from("worldcup_teams")
        .delete()
        .not("id", "is", null);
      if (delError) throw delError;

      const { error: insError } = await supabase
        .from("worldcup_teams")
        .insert(rows as any);
      if (insError) throw insError;

      toast.success(`Uploaded ${rows.length} team rows — table replaced`);
      setFileName("");
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
      loadCount();
    } catch (err: any) {
      toast.error("Upload failed: " + err.message);
    }
    setUploading(false);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-7 space-y-6">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
        World Cup 2026 Data
      </div>

      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Team Strength Ratings</span> — team ratings CSV
          <span className="text-text3 text-xs ml-2">
            (team, attack, defense, matches_used, in_world_cup)
          </span>
        </p>
        <p className="text-text3 text-xs mb-3">
          Includes the special rows <code className="text-accent">_HOME_ADVANTAGE_</code> and{" "}
          <code className="text-accent">_DRAW_CORRECTION_</code>. Uploading replaces all existing rows.
          {currentCount !== null && (
            <span className="ml-1">Currently stored: {currentCount} rows.</span>
          )}
        </p>
        <div
          onClick={() => fileRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          {fileName ? (
            <div>
              <div className="text-foreground font-medium text-sm">{fileName}</div>
              {preview && <div className="text-text3 text-xs mt-1">{preview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select team ratings CSV</div>
          )}
        </div>
        <button
          onClick={handleUpload}
          disabled={!fileName || uploading}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading ? "Uploading..." : "Upload & Replace Team Ratings"}
        </button>
      </div>

      {/* Live odds refresh */}
      <div className="border-t border-border pt-6">
        <p className="text-sm text-text2 mb-1">
          <span className="text-foreground font-medium">Live Odds</span> — 1X2, Over/Under 2.5, BTTS
        </p>
        <p className="text-text3 text-xs mb-3">
          Refreshes automatically every day at noon ET.
          {oddsCount !== null && <span className="ml-1">Currently cached: {oddsCount} matches with odds.</span>}
        </p>
        <button
          onClick={handleRefreshOdds}
          disabled={refreshing}
          className="py-2 px-4 border border-border rounded-xl text-sm font-semibold cursor-pointer bg-secondary text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:bg-secondary/70"
        >
          {refreshing ? "Refreshing odds..." : "Refresh Odds Now"}
        </button>
      </div>

      {/* Per-match host advantage */}
      <div className="border-t border-border pt-6">
        <p className="text-sm text-text2 mb-1">
          <span className="text-foreground font-medium">Host Advantage Override</span>
        </p>
        <p className="text-text3 text-xs mb-3">
          Toggle home-field boost per match. Matches need matched live odds before overrides can be saved.
        </p>
        <div className="max-h-[360px] overflow-y-auto rounded-xl border border-border divide-y divide-border">
          {hostRows.map((row) => (
            <div
              key={`${row.fixture.date}-${row.fixture.home}-${row.fixture.away}`}
              className="flex items-center justify-between px-3 py-2 gap-3"
            >
              <div className="min-w-0">
                <div className="text-[13px] text-foreground truncate">
                  {row.fixture.home} vs {row.fixture.away}
                </div>
                <div className="text-[11px] text-text3">
                  {row.fixture.date} · {row.fixture.venue_country}
                  {!row.eventId && <span className="ml-1 text-text3">· no odds match</span>}
                </div>
              </div>
              <button
                onClick={() => toggleHost(row)}
                disabled={!row.eventId}
                className={`shrink-0 text-[11px] font-semibold px-3 py-1 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  row.host
                    ? "bg-primary/20 text-primary border border-primary/40"
                    : "bg-secondary text-text3 border border-border"
                }`}
              >
                {row.host ? "Host: ON" : "Host: OFF"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
