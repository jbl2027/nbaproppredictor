import { useState, useRef } from "react";
import { parseCSV } from "@/lib/ncaab/csvParser";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function AdminNCAABDataTab() {
  const [teamResults, setTeamResults] = useState<Record<string, any>[] | null>(null);
  const [fourFactors, setFourFactors] = useState<Record<string, any>[] | null>(null);
  const [gameLogs, setGameLogs] = useState<Record<string, any>[] | null>(null);
  const [saving, setSaving] = useState(false);

  const handleUpload = (setter: (d: Record<string, any>[]) => void, label: string) => (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = parseCSV(e.target?.result as string);
        setter(data);
        toast.success(`${label}: ${data.length} rows loaded`);
      } catch (err: any) {
        toast.error(`Failed to parse ${label}: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  const saveToDatabase = async () => {
    if (!teamResults || !fourFactors || !gameLogs) {
      toast.error("Upload all 3 files first");
      return;
    }
    setSaving(true);
    try {
      // Delete old data first
      await supabase.from("ncaab_data").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      
      const { error } = await supabase.from("ncaab_data").insert({
        data: { teamResults, fourFactors, gameLogs } as any,
        uploaded_by: (await supabase.auth.getUser()).data.user?.id,
      });
      if (error) throw error;
      toast.success("NCAAB data saved! All users will now see updated data.");
    } catch (err: any) {
      toast.error("Failed to save: " + err.message);
    }
    setSaving(false);
  };

  const clearData = async () => {
    try {
      await supabase.from("ncaab_data").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      setTeamResults(null);
      setFourFactors(null);
      setGameLogs(null);
      toast.success("NCAAB data cleared");
    } catch (err: any) {
      toast.error("Failed to clear: " + err.message);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-muted-foreground mb-5">
        Upload NCAAB Data
      </div>

      <p className="text-sm text-muted-foreground mb-4">
        Upload three CSV files: <span className="text-accent">Team Results</span>, <span className="text-accent">Four Factors</span>, and <span className="text-accent">Game Logs</span>.
        This data will be available to all users on the NCAAB page.
      </p>

      <div className="grid grid-cols-3 gap-4 mb-5">
        <FileDropZone label="TEAM RESULTS" description="team_results.csv" uploaded={!!teamResults} onFile={handleUpload(setTeamResults, "Team Results")} />
        <FileDropZone label="FOUR FACTORS" description="4facs.csv" uploaded={!!fourFactors} onFile={handleUpload(setFourFactors, "Four Factors")} />
        <FileDropZone label="GAME LOGS" description="game_logs.csv" uploaded={!!gameLogs} onFile={handleUpload(setGameLogs, "Game Logs")} />
      </div>

      {teamResults && fourFactors && gameLogs && (
        <div className="bg-secondary rounded-xl p-4 mb-4 font-mono text-xs">
          <div className="grid grid-cols-3 gap-4">
            <div><span className="text-2xl font-extrabold text-accent">{teamResults.length}</span><div className="text-muted-foreground">Teams</div></div>
            <div><span className="text-2xl font-extrabold text-accent">{fourFactors.length}</span><div className="text-muted-foreground">Four Factors</div></div>
            <div><span className="text-2xl font-extrabold text-accent">{gameLogs.length}</span><div className="text-muted-foreground">Game Logs</div></div>
          </div>
        </div>
      )}

      <div className="flex gap-3">
        <button
          onClick={saveToDatabase}
          disabled={!teamResults || !fourFactors || !gameLogs || saving}
          className="flex-1 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
        >
          {saving ? "Saving..." : "Save & Publish Data"}
        </button>
        <button
          onClick={clearData}
          className="px-6 py-3.5 rounded-xl text-sm font-semibold border border-destructive text-destructive bg-transparent cursor-pointer hover:bg-destructive/10 transition-all"
        >
          Clear Data
        </button>
      </div>
    </div>
  );
}

function FileDropZone({ label, description, uploaded, onFile }: {
  label: string; description: string; uploaded: boolean; onFile: (f: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  return (
    <div
      onClick={() => ref.current?.click()}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={`border-2 border-dashed rounded-xl p-7 text-center cursor-pointer transition-all ${
        uploaded ? "border-accent bg-accent/10" : drag ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
      }`}
    >
      <input ref={ref} type="file" accept=".csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
      <div className="text-2xl mb-2">{uploaded ? "✅" : "📁"}</div>
      <div className={`font-mono text-[13px] font-bold mb-1 ${uploaded ? "text-accent" : "text-foreground"}`}>{label}</div>
      <div className="text-xs text-muted-foreground">{uploaded ? "Loaded" : description}</div>
    </div>
  );
}
