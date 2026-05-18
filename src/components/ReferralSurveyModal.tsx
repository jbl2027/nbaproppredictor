import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";

const OPTIONS = [
  "Reddit",
  "X",
  "Instagram",
  "Google",
  "Facebook",
  "Friends/Family",
  "AI (ChatGPT, Claude, etc.)",
  "Other",
];

interface Props {
  open: boolean;
  onComplete: () => void;
}

export function ReferralSurveyModal({ open, onComplete }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [otherText, setOtherText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const source = selected === "Other" ? (otherText.trim() || "Other") : selected;
    if (!source) return;

    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase.from("referral_sources" as any).insert({
        user_id: user.id,
        source,
      } as any);
      if (error) throw error;
      onComplete();
    } catch (e: any) {
      toast.error("Could not save response");
      console.error(e);
    }
    setSubmitting(false);
  };

  const handleSkip = () => {
    onComplete();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="bg-card border-border sm:max-w-md [&>button]:hidden" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl gradient-title">Welcome! 👋</DialogTitle>
          <DialogDescription className="text-text2">
            How did you hear about us?
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 mt-2">
          {OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => setSelected(opt)}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                selected === opt
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-surface2 text-text2 hover:border-primary/40"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        {selected === "Other" && (
          <input
            type="text"
            placeholder="Please specify..."
            value={otherText}
            onChange={(e) => setOtherText(e.target.value)}
            maxLength={100}
            className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground text-sm outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10 mt-1"
          />
        )}

        <div className="flex gap-3 mt-3">
          <button
            onClick={handleSkip}
            className="flex-1 py-3 rounded-xl text-sm font-medium text-text3 hover:text-foreground bg-transparent border border-border cursor-pointer transition-all"
          >
            Skip
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selected || submitting}
            className="flex-1 py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground border-none cursor-pointer transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
          >
            {submitting ? "..." : "Submit"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
