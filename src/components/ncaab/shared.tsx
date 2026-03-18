import React, { useState } from "react";

export function NCAABCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-card border border-border rounded-2xl p-5 shadow-lg ${className}`}>
      {children}
    </div>
  );
}

export function StatBar({ label, val1, val2, higherIsBetter = true, format = "num" }: {
  label: string; val1: number; val2: number; higherIsBetter?: boolean; format?: "num" | "pct";
}) {
  const b1 = higherIsBetter ? val1 > val2 : val1 < val2;
  const b2 = !b1 && val1 !== val2;
  const fmt = (v: number) => format === "pct" ? v.toFixed(1) + "%" : v.toFixed(1);

  return (
    <div className="mb-3.5">
      <div className="flex justify-between mb-1.5 text-[11px] font-mono">
        <span className={b1 ? "text-accent font-bold" : "text-foreground"}>{fmt(val1)}</span>
        <span className="text-muted-foreground">{label}</span>
        <span className={b2 ? "text-primary font-bold" : "text-foreground"}>{fmt(val2)}</span>
      </div>
      <div className="flex gap-1 h-[5px] rounded">
        <div className="flex-1 bg-muted rounded overflow-hidden flex justify-end">
          <div
            className={`rounded transition-all duration-500 ${b1 ? "bg-accent" : "bg-muted-foreground/30"}`}
            style={{ width: `${(val1 / (val1 + val2)) * 100}%` }}
          />
        </div>
        <div className="flex-1 bg-muted rounded overflow-hidden">
          <div
            className={`rounded transition-all duration-500 ${b2 ? "bg-primary" : "bg-muted-foreground/30"}`}
            style={{ width: `${(val2 / (val1 + val2)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function BigNumber({ label, value, sub, className = "" }: {
  label: string; value: string; sub?: string; className?: string;
}) {
  return (
    <div className={`text-center py-3 px-2 ${className}`}>
      <div className="text-[10px] text-muted-foreground font-mono mb-1.5 uppercase tracking-widest">{label}</div>
      <div className="text-[30px] font-extrabold font-mono leading-none">{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground mt-1.5">{sub}</div>}
    </div>
  );
}

export function MarginChart({ buckets, team1, team2 }: {
  buckets: Record<number, number>; team1: string; team2: string;
}) {
  if (!buckets || !Object.keys(buckets).length) return null;
  const entries = Object.entries(buckets).map(([k, v]) => [parseInt(k), v as number] as const).sort((a, b) => a[0] - b[0]);
  const minM = entries[0][0], maxM = entries[entries.length - 1][0];
  const maxC = Math.max(...entries.map(([, v]) => v));
  const range: { m: number; c: number }[] = [];
  for (let i = Math.max(minM, -40); i <= Math.min(maxM, 40); i++) range.push({ m: i, c: buckets[i] || 0 });
  const W = 500, H = 120;
  const bw = Math.max(1, W / range.length - 0.5);

  return (
    <div>
      <div className="text-[11px] text-muted-foreground mb-2.5 font-mono text-center tracking-widest">MARGIN DISTRIBUTION</div>
      <svg width="100%" viewBox={`0 0 ${W} ${H + 24}`}>
        <defs>
          <linearGradient id="tG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity="0.9" />
            <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id="bG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.9" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        {range.map((d, i) => (
          <rect
            key={d.m}
            x={(i / range.length) * W}
            y={H - (d.c / maxC) * H}
            width={bw}
            height={(d.c / maxC) * H}
            fill={d.m > 0 ? "url(#tG)" : d.m < 0 ? "url(#bG)" : "hsl(var(--muted-foreground))"}
            rx={0.5}
          />
        ))}
        <text x={10} y={H + 16} fill="hsl(var(--primary))" fontSize={9} fontFamily="monospace">← {team2}</text>
        <text x={W - 10} y={H + 16} fill="hsl(var(--accent))" fontSize={9} fontFamily="monospace" textAnchor="end">{team1} →</text>
      </svg>
    </div>
  );
}

export function ProbBar({ pct, color = "bg-accent" }: { pct: number; color?: string }) {
  return (
    <div className="w-full h-1 bg-muted rounded overflow-hidden">
      <div className={`h-full rounded transition-all duration-300 ${color}`} style={{ width: `${pct * 100}%` }} />
    </div>
  );
}

export function BracketSlot({ name, seed, isWinner, champPct, compact }: {
  name?: string; seed?: number; isWinner?: boolean; champPct?: number; compact?: boolean;
}) {
  return (
    <div className={`flex items-center gap-0.5 rounded mb-px transition-all border ${
      isWinner ? "bg-accent/10 border-accent" : "bg-muted/30 border-border/40"
    } ${compact ? "py-0.5 px-1 min-w-[70px]" : "py-0.5 px-1.5 min-w-[90px]"}`}>
      {seed != null && <span className="text-[7px] text-muted-foreground w-3 text-right shrink-0">{seed}</span>}
      <span className={`overflow-hidden text-ellipsis whitespace-nowrap flex-1 ${
        compact ? "text-[7px]" : "text-[8px]"
      } ${isWinner ? "font-bold text-accent" : name ? "text-foreground" : "text-muted-foreground"}`}>
        {name || "—"}
      </span>
      {champPct != null && champPct > 0.005 && (
        <span className="text-[6px] text-yellow-400 font-bold shrink-0">{(champPct * 100).toFixed(1)}%</span>
      )}
    </div>
  );
}

export function ProgressBar({ progress, colorClass = "bg-accent" }: { progress: number; colorClass?: string }) {
  return (
    <div className="mb-6">
      <div className="h-1.5 bg-muted rounded overflow-hidden">
        <div className={`h-full rounded transition-all duration-300 ${colorClass}`} style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="font-mono text-[11px] text-muted-foreground text-center mt-1.5">
        {(progress * 100).toFixed(0)}%
      </div>
    </div>
  );
}

export function TeamSelect({ value, onChange, teams, placeholder = "Search team..." }: {
  value: string; onChange: (v: string) => void; teams: string[]; placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = query
    ? teams.filter(t => t.toLowerCase().includes(query.toLowerCase()))
    : teams;

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : value || ""}
        onChange={e => {
          setQuery(e.target.value);
          if (!open) setOpen(true);
        }}
        onFocus={() => {
          setOpen(true);
          setQuery(value || "");
        }}
        onBlur={() => {
          // Delay to allow click on option
          setTimeout(() => setOpen(false), 150);
        }}
        placeholder={placeholder}
        className="w-full bg-card border border-border rounded-xl px-4 py-3.5 text-foreground font-mono text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto bg-card border border-border rounded-xl shadow-lg">
          {filtered.map(t => (
            <button
              key={t}
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                onChange(t);
                setQuery("");
                setOpen(false);
              }}
              className={`w-full text-left px-4 py-2.5 text-sm font-mono transition-colors hover:bg-muted ${t === value ? 'text-primary font-semibold' : 'text-foreground'}`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SimCountPicker({ value, onChange, counts = [5000, 10000, 25000, 50000], colorClass = "border-accent bg-accent/10 text-accent" }: {
  value: number; onChange: (n: number) => void; counts?: number[]; colorClass?: string;
}) {
  return (
    <div className="flex gap-2.5 justify-center mb-5">
      {counts.map(n => (
        <button
          key={n}
          onClick={() => onChange(n)}
          className={`px-4 py-2 rounded-lg font-mono text-[11px] font-semibold border transition-all ${
            value === n ? colorClass : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          {(n / 1000)}K
        </button>
      ))}
    </div>
  );
}
