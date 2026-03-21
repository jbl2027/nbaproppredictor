import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type ResultRow = {
  id: string;
  result_date: string;
  file_path: string;
  created_at: string;
};

export function AdminResultsTab() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [results, setResults] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchResults = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("daily_results")
      .select("*")
      .order("result_date", { ascending: false })
      .limit(20);
    setResults((data as ResultRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchResults();
  }, []);

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Select an HTML file first");

    setUploading(true);
    try {
      const filePath = `${selectedDate}_${Date.now()}.html`;

      const { error: uploadError } = await supabase.storage
        .from("results")
        .upload(filePath, file, {
          contentType: "text/html",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase
        .from("daily_results")
        .insert({
          result_date: selectedDate,
          file_path: filePath,
          uploaded_by: (await supabase.auth.getUser()).data.user?.id,
        });

      if (insertError) throw insertError;

      toast.success("Results uploaded successfully!");
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
      fetchResults();
    } catch (err: any) {
      toast.error("Upload failed: " + err.message);
    }
    setUploading(false);
  };

  const handleDelete = async (row: ResultRow) => {
    try {
      await supabase.storage.from("results").remove([row.file_path]);
      await supabase.from("daily_results").delete().eq("id", row.id);
      toast.success("Deleted");
      fetchResults();
    } catch (err: any) {
      toast.error("Delete failed: " + err.message);
    }
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-5">
        Upload Daily Results
      </div>

      <p className="text-sm text-text2 mb-4">
        Upload an HTML file with the prior day's results. This will be displayed
        on the <span className="text-accent">Results</span> tab.
      </p>

      <div className="mb-4">
        <label className="block text-xs text-text3 mb-1.5 font-medium">
          Result Date
        </label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-surface2 border border-border rounded-[10px] px-3.5 py-2.5 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 text-sm"
        />
      </div>

      <div
        onClick={() => fileRef.current?.click()}
        className="border-2 border-dashed border-border2 rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
      >
        <input
          ref={fileRef}
          type="file"
          accept=".html,.htm"
          onChange={(e) => setFileName(e.target.files?.[0]?.name || "")}
          className="hidden"
        />
        {fileName ? (
          <div className="text-foreground font-medium">{fileName}</div>
        ) : (
          <div className="text-text3">
            <div className="text-2xl mb-1">📄</div>
            Click to select HTML file
          </div>
        )}
      </div>

      <button
        onClick={handleUpload}
        disabled={!fileName || uploading}
        className="w-full mt-4 py-3.5 border-none rounded-xl text-base font-semibold cursor-pointer bg-gradient-to-br from-primary to-[hsl(24,90%,42%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
      >
        {uploading ? "Uploading..." : "Upload Results"}
      </button>

      {/* Recent uploads */}
      <div className="mt-8">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3 mb-3">
          Recent Uploads
        </div>
        {loading ? (
          <div className="flex justify-center py-6">
            <div className="w-5 h-5 border-[3px] border-border border-t-primary rounded-full animate-spin" />
          </div>
        ) : results.length === 0 ? (
          <p className="text-sm text-text3 text-center py-4">
            No results uploaded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {results.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between bg-surface2 rounded-lg px-4 py-3"
              >
                <div>
                  <span className="text-sm font-medium text-foreground">
                    {fmt(r.result_date)}
                  </span>
                  <span className="text-xs text-text3 ml-3">
                    uploaded {fmt(r.created_at)}
                  </span>
                </div>
                <button
                  onClick={() => handleDelete(r)}
                  className="text-xs text-nba-red hover:underline bg-transparent border-none cursor-pointer"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
