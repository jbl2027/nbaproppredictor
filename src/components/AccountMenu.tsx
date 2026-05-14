import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User, CreditCard, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu() {
  const navigate = useNavigate();
  

  const handlePortal = () => {
    window.open("https://billing.stripe.com/p/login/aFabJ3gxybOr3v74BQ4ow00", "_blank");
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label="Open account menu" className="w-9 h-9 rounded-full bg-secondary border border-border flex items-center justify-center text-text3 hover:text-foreground hover:border-border2 transition-all">
          <User size={16} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={handlePortal}>
          <CreditCard className="mr-2 h-4 w-4" />
          Manage Billing
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" />
          Log Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
