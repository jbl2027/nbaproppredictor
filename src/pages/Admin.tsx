import { useState, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { parseExcelToNBAData } from "@/lib/excelParser";
import { toast } from "sonner";

export default function Admin() {
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<{ players: number; teams: number } | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    navigate("/auth");
    return null;
  }

  if (!isAdmin) {
    return (
      <>
        <div className="noise-overlay" />
        <div className="min-h-screen flex items-center justify-center px-5 relative z-[1]">
          <div className="bg-card border border-border rounded-2xl p-10 text-center max-w-md">
            <h2 className="font-serif text-2xl mb-3">Access Denied</h2>
            <p className="text-text2 text-sm mb-4">
              Your account doesn't have admin privileges. Contact the administrator to get access.
            </p>
            <Link to="/" className="text-primary hover:underline text-sm">
              ← Back to Predictor
            </Link>
          </div>
        </div>
      </>
    );
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const data = parseExcelToNBAData(buffer);
      setPreview({ players: Object.keys(data.players).length, teams: data.teams.length });
      toast.success(`Parsed: ${Object.keys(data.players).length} players, ${data.teams.length} teams`);
    } catch (err: any) {
      toast.error("Parse error: " + err.message);
      setPreview(null);
    }
  };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Select a file first");

    setUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const data = parseExcelToNBAData(buffer);

      const { error } = await supabase.from("game_data").insert({
        data: data as any,
        uploaded_by: user.id,
      });

      if (error) throw error;
      toast.success("Data uploaded! Users will now see the updated data.");
      setFileName("");
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err: any) {
      toast.error("Upload failed: " + err.message);
    }
    setUploading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="max-w-[600px] mx-auto px-5 py-8 relative z-[1]">
        <div className="flex items-center justify-between mb-8">
          <h1 className="font-serif text-3xl gradient-title">Admin Panel</h1>
          <div className="flex gap-3">
            <Link to="/" className="text-sm text-text3 hover:text-foreground transition-colors">
              ← Predictor
            </Link>
            <button onClick={handleLogout} className="text-sm text-nba-red hover:underline bg-transparent border-none cursor-pointer">
              Logout
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-7">
          <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
            Upload Game Data
          </div>

          <p className="text-sm text-text2 mb-4">
            Upload an Excel file (.xlsx) with columns: <span className="text-accent">Player, Date, Opponent, Minutes, Points, Rebounds, Assists, 3PM</span>
          </p>

          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-border2 rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
          >
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFile}
              className="hidden"
            />
            {fileName ? (
              <div>
                <div className="text-foreground font-medium">{fileName}</div>
                {preview && (
                  <div className="text-sm text-text3 mt-1">
                    {preview.players} players · {preview.teams} teams
                  </div>
                )}
              </div>
            ) : (
              <div className="text-text3">
                <div className="text-2xl mb-1">📊</div>
                Click to select Excel file
              </div>
            )}
          </div>

          <button
            onClick={handleUpload}
            disabled={!fileName || uploading}
            className="w-full mt-4 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
          >
            {uploading ? "Uploading..." : "Upload & Publish Data"}
          </button>
        </div>
      </div>
    </>
  );
}
