import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useGameData } from "@/hooks/useGameData";
import { parseExcelToNBAData } from "@/lib/excelParser";
import { toast } from "sonner";
import { AdminInjuriesTab } from "@/components/AdminInjuriesTab";
import { AdminExclusionsTab } from "@/components/AdminExclusionsTab";
import { AdminReferralsTab } from "@/components/AdminReferralsTab";
import { AdminNCAABDataTab } from "@/components/AdminNCAABDataTab";
import { AdminResultsTab } from "@/components/AdminResultsTab";
import { AdminMLBDataTab } from "@/components/AdminMLBDataTab";
import { AdminMLBPerformanceTab } from "@/components/AdminMLBPerformanceTab";
import { AdminWorldCupDataTab } from "@/components/AdminWorldCupDataTab";
import { Instagram } from "lucide-react";


type AppUser = { id: string; email?: string; created_at: string; last_sign_in_at?: string };

const ADMIN_PASSWORD = "Coolguy11";

export default function Admin() {
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<{ players: number; teams: number } | null>(null);
  const [activeTab, setActiveTab] = useState<"upload" | "users" | "injuries" | "exclusions" | "referrals" | "ncaab" | "results" | "mlb" | "mlb-perf" | "worldcup">("upload");
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [passwordUnlocked, setPasswordUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const { data: gameData } = useGameData();

  const fetchUsers = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoadingUsers(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/list-users`,
        { headers: { Authorization: `Bearer ${session?.access_token}` } }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fetch users");
      setUsers(json.users || []);
    } catch (err: any) {
      toast.error("Could not load users: " + err.message);
    }
    setLoadingUsers(false);
  }, [user, isAdmin]);

  useEffect(() => {
    if (activeTab === "users" && isAdmin) fetchUsers();
  }, [activeTab, isAdmin, fetchUsers]);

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

  if (!passwordUnlocked) {
    const handlePasswordSubmit = () => {
      if (passwordInput === ADMIN_PASSWORD) {
        setPasswordUnlocked(true);
        setPasswordError(false);
      } else {
        setPasswordError(true);
      }
    };

    return (
      <>
        <div className="noise-overlay" />
        <div className="min-h-screen flex items-center justify-center px-5 relative z-[1]">
          <div className="bg-card border border-border rounded-2xl p-10 text-center max-w-sm w-full">
            <h2 className="font-serif text-2xl mb-2">Admin Access</h2>
            <p className="text-text2 text-sm mb-6">Enter the admin password to continue.</p>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => { setPasswordInput(e.target.value); setPasswordError(false); }}
              onKeyDown={(e) => e.key === "Enter" && handlePasswordSubmit()}
              placeholder="Password"
              className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm mb-3"
            />
            {passwordError && <p className="text-nba-red text-xs mb-3">Incorrect password.</p>}
            <button
              onClick={handlePasswordSubmit}
              className="w-full py-3 border-none rounded-xl text-sm font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5"
            >
              Unlock
            </button>
            <Link to="/" className="text-primary hover:underline text-xs mt-4 inline-block">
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

  const fmt = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />

      <div className="max-w-[680px] mx-auto px-5 py-8 relative z-[1]">
        <div className="flex items-center justify-between mb-8">
          <h1 className="font-serif text-3xl gradient-title">Admin Panel</h1>
          <div className="flex items-center gap-3">
            <a href="https://www.instagram.com/prop.predictor/" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="Instagram">
              <Instagram size={20} />
            </a>
            <a href="https://x.com/PropPredictorAI" target="_blank" rel="noopener noreferrer" className="text-text3 hover:text-foreground transition-colors" aria-label="X">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            </a>
            <Link to="/" className="text-sm text-text3 hover:text-foreground transition-colors">
              ← Predictor
            </Link>
            <button onClick={handleLogout} className="text-sm text-nba-red hover:underline bg-transparent border-none cursor-pointer">
              Logout
            </button>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 bg-card border border-border rounded-xl p-1 mb-6 w-fit flex-wrap">
          {(["upload", "injuries", "exclusions", "users", "referrals", "ncaab", "mlb", "mlb-perf", "worldcup", "results"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all border-none cursor-pointer ${
                activeTab === tab
                  ? "bg-primary text-primary-foreground"
                  : "text-text2 hover:text-foreground bg-transparent"
              }`}
            >
              {tab === "upload" ? "Upload Data" : tab === "injuries" ? "Injuries" : tab === "exclusions" ? "Exclusions" : tab === "referrals" ? "Referrals" : tab === "ncaab" ? "NCAAB Data" : tab === "mlb" ? "MLB Data" : tab === "mlb-perf" ? "MLB Performance" : tab === "worldcup" ? "World Cup" : tab === "results" ? "Results" : "Users"}
            </button>
          ))}
        </div>

        {/* Upload tab */}
        {activeTab === "upload" && (
          <div className="bg-card border border-border rounded-2xl p-7">
            <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
              Upload Game Data
            </div>

            <p className="text-sm text-text2 mb-4">
              Upload an Excel file (.xlsx) with columns:{" "}
              <span className="text-accent">Player, Date, Opponent, Minutes, Points, Rebounds, Assists, 3PM</span>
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
        )}

        {/* Injuries tab */}
        {activeTab === "injuries" && (
          <AdminInjuriesTab teams={gameData?.teams ?? []} />
        )}

        {/* Exclusions tab */}
        {activeTab === "exclusions" && (
          <AdminExclusionsTab />
        )}

        {/* Users tab */}
        {activeTab === "users" && (
          <div className="bg-card border border-border rounded-2xl p-7">
            <div className="flex items-center justify-between mb-5">
              <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
                Signed Up Users
              </div>
              <div className="flex items-center gap-3">
                {users.length > 0 && (
                  <span className="text-xs bg-primary/15 text-primary rounded-full px-2.5 py-0.5 font-semibold">
                    {users.length} total
                  </span>
                )}
                <button
                  onClick={() => {
                    const header = "Email,Date Signed Up\n";
                    const rows = users.map(u => `"${u.email || ""}","${u.created_at ? new Date(u.created_at).toLocaleDateString("en-US") : ""}"`).join("\n");
                    const blob = new Blob([header + rows], { type: "text/csv" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `users_${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="text-xs text-primary hover:text-primary/80 transition-colors bg-transparent border-none cursor-pointer font-medium"
                >
                  ↓ Download CSV
                </button>
                <button
                  onClick={fetchUsers}
                  className="text-xs text-text3 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
                >
                  ↻ Refresh
                </button>
              </div>
            </div>

            {loadingUsers ? (
              <div className="flex justify-center py-10">
                <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin" />
              </div>
            ) : users.length === 0 ? (
              <p className="text-sm text-text3 text-center py-8">No users found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left text-text3 font-medium pb-3 pr-4">Email</th>
                      <th className="text-left text-text3 font-medium pb-3 pr-4">Joined</th>
                      <th className="text-left text-text3 font-medium pb-3">Last Sign In</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-border/40 last:border-0">
                        <td className="py-3 pr-4 text-foreground font-medium">{u.email || "—"}</td>
                        <td className="py-3 pr-4 text-text2">{fmt(u.created_at)}</td>
                        <td className="py-3 text-text2">{fmt(u.last_sign_in_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Referrals tab */}
        {activeTab === "referrals" && <AdminReferralsTab />}

        {/* NCAAB Data tab */}
        {activeTab === "ncaab" && <AdminNCAABDataTab />}

        {/* MLB Data tab */}
        {activeTab === "mlb" && <AdminMLBDataTab />}

        {/* MLB Performance tab */}
        {activeTab === "mlb-perf" && <AdminMLBPerformanceTab />}

        {/* World Cup Data tab */}
        {activeTab === "worldcup" && <AdminWorldCupDataTab />}

        {/* Results tab */}
        {activeTab === "results" && <AdminResultsTab />}
      </div>
    </>
  );
}
