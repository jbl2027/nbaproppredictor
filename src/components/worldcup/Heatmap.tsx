// Scoreline heatmap — ported verbatim from the approved prototype.
// Rows run BOTTOM-UP: home = 0 at the bottom, home = N-1 at the top.

interface HeatmapProps {
  grid: number[][];
  home: string;
  away: string;
}

export function Heatmap({ grid, home, away }: HeatmapProps) {
  const N = 6; // show 0..5 goals; tail is negligible
  let max = 0;
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) max = Math.max(max, grid[x][y]);
  const CELL = 36, GAP = 2;
  const rowsTopDown: number[] = []; // top (home = N-1) down to bottom (home = 0)
  for (let h = N - 1; h >= 0; h--) rowsTopDown.push(h);

  return (
    <div>
      <div className="text-[11px] text-muted-foreground mb-2 uppercase tracking-wider">
        Most likely scorelines
      </div>
      <div className="flex items-start">
        {/* rotated y-axis title */}
        <div
          className="text-[10px] text-muted-foreground mr-1.5 pt-1.5 whitespace-nowrap"
          style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
        >
          {home} goals
        </div>
        {/* numeric y-axis labels, top-down so they match the flipped rows */}
        <div className="flex flex-col mr-1.5" style={{ gap: GAP }}>
          {rowsTopDown.map((h) => (
            <div
              key={h}
              className="flex items-center justify-end text-[10px] text-muted-foreground"
              style={{ height: CELL, width: 14 }}
            >
              {h}
            </div>
          ))}
        </div>
        {/* the grid + x-axis */}
        <div>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${N}, ${CELL}px)`, gap: GAP }}>
            {rowsTopDown.flatMap((h) =>
              Array.from({ length: N }, (_, a) => {
                const p = grid[h][a];
                const intensity = p / max;
                return (
                  <div
                    key={h + "-" + a}
                    title={`${h}-${a}: ${(p * 100).toFixed(1)}%`}
                    className="flex items-center justify-center text-[10px]"
                    style={{
                      height: CELL,
                      borderRadius: 3,
                      background: `rgba(74,222,128,${0.08 + intensity * 0.85})`,
                      color: intensity > 0.4 ? "#04210f" : "hsl(var(--muted-foreground))",
                      fontWeight: intensity > 0.4 ? 700 : 400,
                    }}
                  >
                    {(p * 100).toFixed(0)}
                  </div>
                );
              }),
            )}
          </div>
          <div className="grid mt-1" style={{ gridTemplateColumns: `repeat(${N}, ${CELL}px)`, gap: GAP }}>
            {Array.from({ length: N }, (_, a) => (
              <div key={a} className="text-center text-[10px] text-muted-foreground">{a}</div>
            ))}
          </div>
          <div className="text-center text-[10px] text-muted-foreground mt-0.5">{away} goals</div>
        </div>
      </div>
    </div>
  );
}
