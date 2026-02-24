import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { TIERS, EXTRA_SIMS } from "@/lib/subscription";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SimLimitModal({ open, onOpenChange }: Props) {
  const handleCheckout = async (priceId: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return toast.error("Please log in first");

      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { priceId },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, '_blank');
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            Daily Limit Reached
          </DialogTitle>
        </DialogHeader>
        <p className="text-text2 text-sm mb-4">
          You've used all your free simulations for today.
        </p>
        <div className="space-y-2">
          <button
            onClick={() => handleCheckout(TIERS.pro.price_id)}
            className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-primary to-[hsl(200,80%,35%)] text-primary-foreground transition-all hover:-translate-y-0.5"
          >
            Upgrade to Pro — {TIERS.pro.price}/mo
          </button>
          <button
            onClick={() => handleCheckout(TIERS.premium.price_id)}
            className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-br from-accent to-[hsl(170,60%,35%)] text-accent-foreground transition-all hover:-translate-y-0.5"
          >
            Upgrade to Premium — {TIERS.premium.price}/mo
          </button>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => handleCheckout(EXTRA_SIMS[25].price_id)}
              className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-secondary text-foreground border border-border hover:bg-muted transition-colors"
            >
              25 More Sims — {EXTRA_SIMS[25].price}
            </button>
            <button
              onClick={() => handleCheckout(EXTRA_SIMS[50].price_id)}
              className="flex-1 py-2.5 rounded-xl text-xs font-medium bg-secondary text-foreground border border-border hover:bg-muted transition-colors"
            >
              50 More Sims — {EXTRA_SIMS[50].price}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
