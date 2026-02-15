import { useState, useRef, useEffect } from "react";

interface PlayerSearchProps {
  players: string[];
  value: string;
  onChange: (name: string) => void;
}

export function PlayerSearch({ players, value, onChange }: PlayerSearchProps) {
  const [query, setQuery] = useState(value);
  const [showList, setShowList] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);

  const filtered = query
    ? players.filter((p) => p.toLowerCase().includes(query.toLowerCase())).slice(0, 20)
    : [];

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setShowList(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIdx >= 0 && filtered[activeIdx]) {
      select(filtered[activeIdx]);
    } else if (e.key === "Escape") {
      setShowList(false);
    }
  };

  const select = (name: string) => {
    setQuery(name);
    onChange(name);
    setShowList(false);
    setActiveIdx(-1);
  };

  return (
    <div ref={wrapRef} className="relative">
      <input
        type="text"
        value={query}
        placeholder="Search player..."
        className="w-full bg-surface2 border border-border rounded-[10px] px-3.5 py-3 text-foreground outline-none transition-all focus:border-primary focus:ring-[3px] focus:ring-primary/10"
        onChange={(e) => {
          setQuery(e.target.value);
          setShowList(true);
          setActiveIdx(-1);
          if (!e.target.value) onChange("");
        }}
        onFocus={() => query && setShowList(true)}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {showList && filtered.length > 0 && (
        <div className="absolute top-full left-0 right-0 max-h-[220px] overflow-y-auto bg-surface2 border border-border2 rounded-[10px] mt-1 z-50">
          {filtered.map((name, i) => (
            <div
              key={name}
              className={`px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                i === activeIdx
                  ? "bg-surface3 text-accent"
                  : "text-foreground hover:bg-surface3 hover:text-accent"
              }`}
              onClick={() => select(name)}
              onMouseEnter={() => setActiveIdx(i)}
            >
              {name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
