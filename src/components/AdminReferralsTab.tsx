import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

interface ReferralRow {
  source: string;
  count: number;
}

export function AdminReferralsTab() {
  const [data, setData] = useState<ReferralRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: rows, error } = await supabase
        .from("referral_sources" as any)
        .select("source") as any;
      if (error) throw error;

      const counts: Record<string, number> = {};
      for (const r of rows || []) {
        counts[r.source] = (counts[r.source] || 0) + 1;
      }

      const sorted = Object.entries(counts)
        .map(([source, count]) => ({ source, count: count as number }))
        .sort((a, b) => b.count - a.count);

      setData(sorted);
      setTotal((rows || []).length);
    } catch (e) {
      console.error("Failed to load referral data", e);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="bg-card border border-border rounded-2xl p-7">
      <div className="flex items-center justify-between mb-5">
        <div className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text3">
          Referral Sources
        </div>
        <div className="flex items-center gap-3">
          {total > 0 && (
            <span className="text-xs bg-primary/15 text-primary rounded-full px-2.5 py-0.5 font-semibold">
              {total} responses
            </span>
          )}
          <button
            onClick={fetchData}
            className="text-xs text-text3 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="w-6 h-6 border-[3px] border-border border-t-primary rounded-full animate-spin" />
        </div>
      ) : data.length === 0 ? (
        <p className="text-sm text-text3 text-center py-8">No responses yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((row) => {
            const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
            return (
              <div key={row.source}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-foreground font-medium">{row.source}</span>
                  <span className="text-text3">{row.count} ({pct}%)</span>
                </div>
                <div className="h-2 bg-surface2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary to-accent rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
