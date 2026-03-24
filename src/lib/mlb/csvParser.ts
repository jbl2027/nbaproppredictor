import type { PitcherSeason, GameLog } from "./types";

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/["%]/g, ""));
  return lines.slice(1).map(line => {
    const vals = line.split(",").map(v => v.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = vals[i] || ""; });
    return obj;
  }).filter(r => r[headers[0]]);
}

export function parsePitcherCSV(text: string): Record<string, PitcherSeason[]> {
  const rows = parseCSV(text);
  const byName: Record<string, PitcherSeason[]> = {};
  rows.forEach(r => {
    const name = r.name;
    if (!name) return;
    if (!byName[name]) byName[name] = [];
    const kPct = parseFloat(r.k_pct || r.k_per_bf || "0");
    byName[name].push({
      season: parseInt(r.season), kPerBF: kPct > 1 ? kPct / 100 : kPct,
      tbf: parseInt(r.tbf || "0"), gs: parseInt(r.gs || "0"),
      ip: parseFloat(r.ip || "0"), team: r.team || "",
    });
  });
  return byName;
}

export function parseTeamBattingCSV(text: string): Record<string, number> {
  const rows = parseCSV(text);
  const latest: Record<string, { kPct: number; season: number }> = {};
  rows.forEach(r => {
    const team = r.team;
    if (!team) return;
    let kPct = parseFloat(r.k_pct || "0");
    if (kPct > 1) kPct /= 100;
    const season = parseInt(r.season || "0");
    if (!latest[team] || season > latest[team].season) latest[team] = { kPct, season };
  });
  const result: Record<string, number> = {};
  Object.entries(latest).forEach(([t, v]) => { result[t] = v.kPct; });
  return result;
}

export function parseGameLogsCSV(text: string): GameLog[] {
  const rows = parseCSV(text);
  return rows.map(r => ({
    name: r.name || "", date: r.date || "", opponent: r.opponent || "",
    team: r.team || "", ip: parseFloat(r.ip || "0"), ipDisplay: r.ip_display || r.ip || "",
    so: parseInt(r.so || "0"), hits: parseInt(r.hits || "0"), bb: parseInt(r.bb || "0"),
    er: parseInt(r.er || "0"), hr: parseInt(r.hr || "0"), pitches: parseInt(r.pitches || "0"),
    strikes: parseInt(r.strikes || "0"), bf: parseInt(r.bf || "0"),
    isStart: String(r.is_start).toLowerCase() === "true" || r.is_start === "1",
    season: parseInt(r.season || "0"),
  }));
}
