import { useAuthContext } from "@/contexts/AuthContext";

interface Props {
  publicElement: React.ReactNode;
  authElement: React.ReactNode;
}

export function PublicOrAuthRoute({ publicElement, authElement }: Props) {
  const { user, loading } = useAuthContext();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return <>{user ? authElement : publicElement}</>;
}
