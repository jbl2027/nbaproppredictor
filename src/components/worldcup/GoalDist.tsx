// Total goals distribution — ported from the approved prototype, with an
// optional `height` so the expanded match view can render a larger histogram.

interface GoalDistProps {
  dist: number[];
  height?: number;
}

export function GoalDist({ dist, height = 96 }: GoalDistProps) {
  const show = dist.slice(0, 8);
  const max = Math.max(...show);
  const barMax = height - 26; // leave room for the value + index labels
  return (
    <div className="w-full">
      <div className="text-[11px] text-muted-foreground mb-2 uppercase tracking-wider">
        Total goals distribution
      </div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {show.map((p, i) => (
          <div key={i} className="flex-1 flex flex-col items-center">
            <div className="text-[10px] text-muted-foreground mb-[3px]">{(p * 100).toFixed(0)}</div>
            <div
              style={{
                width: "100%",
                height: `${(p / max) * barMax}px`,
                background: i >= 3 ? "hsl(var(--nba-green))" : "hsl(var(--border2))",
                borderRadius: "3px 3px 0 0",
              }}
            />
            <div className="text-[10px] text-muted-foreground mt-[3px]">{i}</div>
          </div>
        ))}
      </div>
      <div className="text-[10px] text-text3 mt-1">
        green = 3+ goals (Over 2.5 region)
      </div>
    </div>
  );
}
