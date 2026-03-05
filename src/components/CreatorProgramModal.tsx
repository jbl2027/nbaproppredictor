import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Gift, Check } from "lucide-react";

interface CreatorProgramModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreatorProgramModal({ open, onOpenChange }: CreatorProgramModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal gradient-title flex items-center gap-2">
            <Gift size={24} /> Earn Free Premium With Our Affiliate Program
          </DialogTitle>
        </DialogHeader>
        <div className="text-sm text-text2 leading-relaxed space-y-4">
          <p>
            Prop Predictor is looking for sports & sports betting creators to partner with.
          </p>
          <p>
            If you run a sports, sports betting, or sports analytics page, you can earn{" "}
            <span className="text-foreground font-medium">free Premium access</span> to this software + commissions by promoting Prop Predictor to your audience.
          </p>

          <div>
            <h3 className="text-foreground font-semibold text-sm mb-2">Affiliates receive:</h3>
            <ul className="space-y-1.5">
              {[
                "Free Premium subscription",
                "A personal discount code to share with followers (with commissions)",
                "Access to a powerful model for your content",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={14} className="text-primary mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-foreground font-semibold text-sm mb-2">Basic Requirements</h3>
            <ul className="space-y-1.5">
              {[
                "Minimum 5,000 followers on X, Instagram, TikTok, or YouTube",
                "Must post sports betting or sports analytics content",
                "No spam or misleading gambling claims",
                "Must actively promote Prop Predictor",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={14} className="text-primary mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href="mailto:jake@theproppredictor.com?subject=Affiliate Program Application"
            className="block w-full mt-2 py-3.5 rounded-xl text-base font-semibold text-center bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground tracking-wide transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_hsl(var(--primary)/0.3)] active:translate-y-0"
          >
            Apply for Affiliate Program
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
