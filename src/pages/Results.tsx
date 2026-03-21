import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppNavigation } from "@/components/AppNavigation";
import { AccountMenu } from "@/components/AccountMenu";
import logo from "@/assets/logo.png";

export default function Results() {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resultDate, setResultDate] = useState<string | null>(null);

  useEffect(() => {
    const fetchLatestResult = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("daily_results")
        .select("*")
        .order("result_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        setHtmlContent(null);
        setLoading(false);
        return;
      }

      setResultDate(
        new Date(data.result_date).toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      );

      const { data: fileData } = supabase.storage
        .from("results")
        .getPublicUrl(data.file_path);

      try {
        const res = await fetch(fileData.publicUrl);
        if (!res.ok) throw new Error("Failed to fetch");
        const text = await res.text();
        setHtmlContent(text);
      } catch {
        setHtmlContent(null);
      }
      setLoading(false);
    };

    fetchLatestResult();
  }, []);

  return (
    <>
      <div className="noise-overlay" />
      <div className="glow-orb glow-orb-orange" />
      <div className="glow-orb glow-orb-blue" />

      <div className="min-h-screen relative z-[1] px-5 py-8">
        <div className="flex items-center justify-between max-w-5xl mx-auto mb-6">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Logo" className="w-9 h-9 rounded-lg" />
          </div>
          <AccountMenu />
        </div>

        <AppNavigation />

        <div className="max-w-5xl mx-auto">
          <h1 className="font-serif text-3xl md:text-4xl gradient-title text-center mb-2">
            Recent Results
          </h1>
          <p className="text-text3 text-sm text-center mb-8">
            Daily performance tracking of our model's picks
          </p>

          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
            </div>
          ) : htmlContent ? (
            <div className="bg-card border border-border rounded-2xl p-6 overflow-x-auto">
              {resultDate && (
                <div className="text-xs font-bold uppercase tracking-widest text-text3 mb-4">
                  Results for {resultDate}
                </div>
              )}
              <div
                className="results-html-content"
                dangerouslySetInnerHTML={{ __html: htmlContent }}
              />
            </div>
          ) : (
            <div className="bg-card border border-border rounded-2xl p-12 text-center">
              <div className="text-3xl mb-3">📊</div>
              <h2 className="font-serif text-xl mb-2 text-foreground">
                Recent results coming soon
              </h2>
              <p className="text-text3 text-sm max-w-md mx-auto">
                We're compiling today's results. Check back soon for updated
                performance data from our model's picks.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
