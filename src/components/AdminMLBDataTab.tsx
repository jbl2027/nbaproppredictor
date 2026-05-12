import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { parsePitcherCSV, parseTeamBattingCSV, parseGameLogsCSV } from "@/lib/mlb/csvParser";
import { parseStatcastCSV, parsePitcherStatcastCSV } from "@/lib/mlb/hrSimulation";

export function AdminMLBDataTab() {
  const { user } = useAuth();
  const pitcherRef = useRef<HTMLInputElement>(null);
  const battingRef = useRef<HTMLInputElement>(null);
  const logsRef = useRef<HTMLInputElement>(null);
  const statcastRef = useRef<HTMLInputElement>(null);
  const pStatcastRef = useRef<HTMLInputElement>(null);

  const [pitcherFile, setPitcherFile] = useState("");
  const [battingFile, setBattingFile] = useState("");
  const [logsFile, setLogsFile] = useState("");
  const [statcastFile, setStatcastFile] = useState("");
  const [pStatcastFile, setPStatcastFile] = useState("");
  const [pitcherPreview, setPitcherPreview] = useState<string | null>(null);
  const [battingPreview, setBattingPreview] = useState<string | null>(null);
  const [logsPreview, setLogsPreview] = useState<string | null>(null);
  const [statcastPreview, setStatcastPreview] = useState<string | null>(null);
  const [pStatcastPreview, setPStatcastPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [autoFetching, setAutoFetching] = useState(false);
  const [fetchingBatters, setFetchingBatters] = useState(false);
  const [refreshingLineups, setRefreshingLineups] = useState(false);
  const [fetchingLogs, setFetchingLogs] = useState(false);

  const handleFetchGameLogs = async () => {
    setFetchingLogs(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-mlb-game-logs");
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Game logs synced — ${data?.pitcherLogsAdded ?? 0} pitcher / ${data?.batterLogsAdded ?? 0} batter logs added`);
    } catch (err: any) {
      toast.error("Game log fetch failed: " + err.message);
    }
    setFetchingLogs(false);
  };

  const handleFetchBatters = async () => {
    setFetchingBatters(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-mlb-batter-stats");
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Fetched ${data?.batters ?? 0} batters from MLB API`);
    } catch (err: any) {
      toast.error("Batter fetch failed: " + err.message);
    }
    setFetchingBatters(false);
  };

  const handleRefreshLineups = async () => {
    setRefreshingLineups(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-mlb-lineups");
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Lineups refreshed: ${data?.confirmedLineups ?? 0} confirmed across ${data?.games ?? 0} games`);
    } catch (err: any) {
      toast.error("Lineup refresh failed: " + err.message);
    }
    setRefreshingLineups(false);
  };

  const handleAutoFetchPitchers = async () => {
    setAutoFetching(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-mlb-pitcher-stats");
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Fetched ${data?.pitchers ?? 0} pitchers from MLB API`);
    } catch (err: any) {
      toast.error("Auto-fetch failed: " + err.message);
    }
    setAutoFetching(false);
  };

  const handleUpload = async (
    type: "pitcher" | "batting" | "logs" | "statcast" | "pstatcast",
    ref: React.RefObject<HTMLInputElement>,
    parser: (text: string) => any,
    table: string,
  ) => {
    const file = ref.current?.files?.[0];
    if (!file || !user) return toast.error("Select a file first");
    setUploading(type);
    try {
      const text = await file.text();
      const parsed = parser(text);
      const count = type === "logs" ? parsed.length : Object.keys(parsed).length;
      if (count === 0) throw new Error("No data parsed from CSV");

      if (type === "statcast") {
        // Validate at upload time so the read path can skip validation
        const players = Object.values(parsed);
        const validPlayers = players.filter((p: any) =>
          typeof p?.exitVeloAvg === "number" &&
          p.exitVeloAvg >= 80 &&
          p.exitVeloAvg <= 110 &&
          typeof p?.sweetSpotPct === "number" &&
          p.sweetSpotPct > 0 &&
          p.sweetSpotPct <= 1 &&
          typeof p?.hardHitPct === "number" &&
          p.hardHitPct > 0 &&
          p.hardHitPct <= 1 &&
          typeof p?.barrelRate === "number" &&
          p.barrelRate >= 0 &&
          p.barrelRate <= 0.35
        );
        const isValid = validPlayers.length >= Math.max(5, players.length * 0.25);
        if (!isValid) {
          throw new Error("Statcast CSV columns look shifted — EV, SwSpot%, HardHit%, and Barrel% values are out of expected ranges. Re-export from Baseball Savant.");
        }
        const { error } = await supabase.from(table as any).insert({
          data: parsed as any,
          uploaded_by: user.id,
          validated: true,
        } as any);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(table as any).insert({
          data: parsed as any,
          uploaded_by: user.id,
        } as any);
        if (error) throw error;
      }
      const noun = type === "logs" ? "game logs" : type === "pitcher" ? "pitchers" : type === "statcast" ? "Statcast players" : type === "pstatcast" ? "pitcher Statcast rows" : "teams";
      toast.success(`Uploaded ${count} ${noun}`);
    } catch (err: any) {
      toast.error("Upload failed: " + err.message);
    }
    setUploading(null);
  };

  const handleFileSelect = (
    file: File | undefined,
    parser: (text: string) => any,
    setName: (n: string) => void,
    setPreview: (p: string) => void,
    type: string,
  ) => {
    if (!file) return;
    setName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = parser(text);
        const count = type === "logs" ? parsed.length : Object.keys(parsed).length;
        const noun = type === "logs" ? "game logs" : type === "pitcher" ? "pitchers" : type === "statcast" ? "Statcast players" : type === "pstatcast" ? "pitcher Statcast rows" : "teams";
        setPreview(`${count} ${noun} found`);
      } catch {
        setPreview("Parse error");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-7 space-y-6">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
        MLB Data Uploads
      </div>

      {/* Lineups */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Today's Lineups & Platoon Splits</span>
          <span className="text-text3 text-xs ml-2">(auto-runs 11am & 5pm ET)</span>
        </p>
        <button
          onClick={handleRefreshLineups}
          disabled={refreshingLineups}
          className="w-full py-2.5 border border-primary/40 rounded-xl text-sm font-semibold cursor-pointer bg-primary/10 text-primary transition-all hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {refreshingLineups && <span className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />}
          {refreshingLineups ? "Refreshing lineups..." : "Refresh Lineups"}
        </button>
      </div>

      {/* Pitcher Stats */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Pitcher Stats</span> — pitchers_all_seasons.csv
          <span className="text-text3 text-xs ml-2">(name, season, k_pct, tbf, gs, ip, team)</span>
        </p>
        <button
          onClick={handleAutoFetchPitchers}
          disabled={autoFetching}
          className="w-full mb-3 py-2.5 border border-primary/40 rounded-xl text-sm font-semibold cursor-pointer bg-primary/10 text-primary transition-all hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {autoFetching && <span className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />}
          {autoFetching ? "Fetching from MLB API..." : "Auto-Fetch from MLB API"}
        </button>
        <div
          onClick={() => pitcherRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input ref={pitcherRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0], parsePitcherCSV, setPitcherFile, setPitcherPreview, "pitcher")} />
          {pitcherFile ? (
            <div>
              <div className="text-foreground font-medium text-sm">{pitcherFile}</div>
              {pitcherPreview && <div className="text-text3 text-xs mt-1">{pitcherPreview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select pitcher stats CSV</div>
          )}
        </div>
        <button
          onClick={() => handleUpload("pitcher", pitcherRef as any, parsePitcherCSV, "mlb_pitcher_data")}
          disabled={!pitcherFile || uploading === "pitcher"}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading === "pitcher" ? "Uploading..." : "Upload Pitcher Stats"}
        </button>
      </div>

      {/* Batter Stats */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Batter Stats</span> — auto-fetched from MLB API
          <span className="text-text3 text-xs ml-2">(season stats + platoon splits, runs daily 10:30am ET)</span>
        </p>
        <button
          onClick={handleFetchBatters}
          disabled={fetchingBatters}
          className="w-full py-2.5 border border-accent/40 rounded-xl text-sm font-semibold cursor-pointer bg-accent/10 text-accent transition-all hover:bg-accent/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {fetchingBatters && <span className="w-4 h-4 border-2 border-accent/30 border-t-accent rounded-full animate-spin" />}
          {fetchingBatters ? "Fetching batter stats from MLB API..." : "Fetch Batter Stats from MLB API"}
        </button>
        <p className="text-text3 text-xs mt-2">
          ↑ Pulls season-aggregate batter stats (used for projections, not grading).
        </p>
      </div>

      {/* Game Logs (for grading) */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Game Logs — Yesterday + Today</span>
          <span className="text-text3 text-xs ml-2">(per-game pitcher + batter results, used to grade Best Bets)</span>
        </p>
        <button
          onClick={handleFetchGameLogs}
          disabled={fetchingLogs}
          className="w-full py-2.5 border border-accent/40 rounded-xl text-sm font-semibold cursor-pointer bg-accent/10 text-accent transition-all hover:bg-accent/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {fetchingLogs && <span className="w-4 h-4 border-2 border-accent/30 border-t-accent rounded-full animate-spin" />}
          {fetchingLogs ? "Fetching game logs..." : "Fetch Game Logs (Yesterday + Today)"}
        </button>
      </div>

      {/* Team Batting */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Team Batting</span> — team_batting_all_seasons.csv
          <span className="text-text3 text-xs ml-2">(team, k_pct, season)</span>
        </p>
        <div
          onClick={() => battingRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input ref={battingRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0], parseTeamBattingCSV, setBattingFile, setBattingPreview, "batting")} />
          {battingFile ? (
            <div>
              <div className="text-foreground font-medium text-sm">{battingFile}</div>
              {battingPreview && <div className="text-text3 text-xs mt-1">{battingPreview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select team batting CSV</div>
          )}
        </div>
        <button
          onClick={() => handleUpload("batting", battingRef as any, parseTeamBattingCSV, "mlb_team_batting")}
          disabled={!battingFile || uploading === "batting"}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading === "batting" ? "Uploading..." : "Upload Team Batting"}
        </button>
      </div>

      {/* Game Logs */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Game Logs</span> — pitcher_gamelogs_all.csv
          <span className="text-text3 text-xs ml-2">(name, date, opponent, so, hits, bf, pitches, strikes, is_start...)</span>
        </p>
        <div
          onClick={() => logsRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input ref={logsRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0], parseGameLogsCSV, setLogsFile, setLogsPreview, "logs")} />
          {logsFile ? (
            <div>
              <div className="text-foreground font-medium text-sm">{logsFile}</div>
              {logsPreview && <div className="text-text3 text-xs mt-1">{logsPreview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select game logs CSV</div>
          )}
        </div>
        <button
          onClick={() => handleUpload("logs", logsRef as any, parseGameLogsCSV, "mlb_game_logs")}
          disabled={!logsFile || uploading === "logs"}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading === "logs" ? "Uploading..." : "Upload Game Logs"}
        </button>
      </div>

      {/* Statcast (Baseball Savant) */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Statcast (Baseball Savant)</span> — Expected Stats / Leaderboard CSV
          <span className="text-text3 text-xs ml-2">(barrel rate, exit velo, launch angle — powers HR model)</span>
        </p>
        <div
          onClick={() => statcastRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input ref={statcastRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0], parseStatcastCSV, setStatcastFile, setStatcastPreview, "statcast")} />
          {statcastFile ? (
            <div>
              <div className="text-foreground font-medium text-sm">{statcastFile}</div>
              {statcastPreview && <div className="text-text3 text-xs mt-1">{statcastPreview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select Baseball Savant CSV</div>
          )}
        </div>
        <button
          onClick={() => handleUpload("statcast", statcastRef as any, parseStatcastCSV, "mlb_statcast_data")}
          disabled={!statcastFile || uploading === "statcast"}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading === "statcast" ? "Uploading..." : "Upload Statcast Data"}
        </button>
      </div>

      {/* Pitcher Statcast (real FB%, HR, BF) */}
      <div>
        <p className="text-sm text-text2 mb-2">
          <span className="text-foreground font-medium">Pitcher Statcast</span> — pitcher_statcast.csv
          <span className="text-text3 text-xs ml-2">(name, fb_pct, hr, bf — HR/BF computed automatically)</span>
        </p>
        <div
          onClick={() => pStatcastRef.current?.click()}
          className="border-2 border-dashed border-border2 rounded-xl p-5 text-center cursor-pointer hover:border-primary/50 transition-colors"
        >
          <input ref={pStatcastRef} type="file" accept=".csv" className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0], parsePitcherStatcastCSV, setPStatcastFile, setPStatcastPreview, "pstatcast")} />
          {pStatcastFile ? (
            <div>
              <div className="text-foreground font-medium text-sm">{pStatcastFile}</div>
              {pStatcastPreview && <div className="text-text3 text-xs mt-1">{pStatcastPreview}</div>}
            </div>
          ) : (
            <div className="text-text3 text-sm">Click to select pitcher Statcast CSV</div>
          )}
        </div>
        <button
          onClick={() => handleUpload("pstatcast", pStatcastRef as any, parsePitcherStatcastCSV, "mlb_pitcher_statcast")}
          disabled={!pStatcastFile || uploading === "pstatcast"}
          className="w-full mt-2 py-2.5 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {uploading === "pstatcast" ? "Uploading..." : "Upload Pitcher Statcast"}
        </button>
      </div>
    </div>
  );
}
