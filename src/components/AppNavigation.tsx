import { Link, useLocation } from "react-router-dom";

const tabs = [
  { label: "MLB", path: "/" },
  { label: "NBA", path: "/nba" },
  { label: "NCAAB", path: "/ncaab" },
  { label: "World Cup", path: "/worldcup" },
  { label: "Pricing", path: "/pricing" },
  { label: "How It Works", path: "/how-it-works" },
];

export function AppNavigation() {
  const { pathname } = useLocation();

  return (
    <nav className="flex justify-center gap-1 mb-8">
      {tabs.map((tab) => {
        const active = pathname === tab.path;
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              active
                ? "bg-primary text-primary-foreground shadow-md"
                : "text-text3 hover:text-foreground hover:bg-secondary"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
