// Parser for World Cup team strength ratings CSV.
// Columns: team, attack, defense, matches_used, in_world_cup
// Two special rows (_HOME_ADVANTAGE_, _DRAW_CORRECTION_) carry global model
// numbers in their attack column only — their other columns are ignored.

export interface WorldCupTeamRow {
  team: string;
  attack: number | null;
  defense: number | null;
  matches_used: number | null;
  in_world_cup: boolean;
}

export const HOME_ADVANTAGE_KEY = "_HOME_ADVANTAGE_";
export const DRAW_CORRECTION_KEY = "_DRAW_CORRECTION_";

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim().replace(/^"|"$/g, ""));
}

function toNum(v: string): number | null {
  if (v === undefined || v === null || v.trim() === "") return null;
  const n = parseFloat(v.replace(/,/g, ""));
  return isNaN(n) ? null : n;
}

function toBool(v: string): boolean {
  const s = (v ?? "").trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "y" || s === "t";
}

export function parseWorldCupTeamsCSV(text: string): WorldCupTeamRow[] {
  const lines = text.trim().split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return [];

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
  const idx = (name: string) => headers.indexOf(name);

  const iTeam = idx("team");
  const iAttack = idx("attack");
  const iDefense = idx("defense");
  const iMatches = idx("matches_used");
  const iInWC = idx("in_world_cup");

  if (iTeam === -1 || iAttack === -1) {
    throw new Error("CSV must include at least 'team' and 'attack' columns");
  }

  const rows: WorldCupTeamRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    const team = cols[iTeam]?.trim();
    if (!team) continue;
    rows.push({
      team,
      attack: toNum(cols[iAttack] ?? ""),
      defense: iDefense === -1 ? null : toNum(cols[iDefense] ?? ""),
      matches_used: iMatches === -1 ? null : toNum(cols[iMatches] ?? "") as number | null,
      in_world_cup: iInWC === -1 ? true : toBool(cols[iInWC] ?? ""),
    });
  }
  return rows;
}
