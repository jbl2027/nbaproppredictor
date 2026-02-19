import * as XLSX from "xlsx";
import { format } from "date-fns";
import type { NBAData, PlayerData, GameLog, PlayerAvg, PlayerVariance, LeagueAvg } from "./types";

// Map from actual Excel column names to internal names
const COLUMN_MAP: Record<string, string> = {
  "Name": "Player",
  "gameDateTimeEst": "Date",
  "opponentteamName": "Opponent",
  "Sum of numMinutes": "Minutes",
  "Sum of points": "Points",
  "Sum of reboundsTotal": "Rebounds",
  "Sum of assists": "Assists",
  "Sum of threePointersMade": "3PM",
};

function normalizeHeaders(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    const mapped = COLUMN_MAP[key] || key;
    result[mapped] = value;
  }
  return result;
}

function parseExcelDate(value: unknown): string {
  if (value == null) return "";
  // Excel serial number
  if (typeof value === "number") {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    return format(date, "M/d/yyyy");
  }
  const str = String(value).trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return format(d, "M/d/yyyy");
  }
  return str;
}

export function parseExcelToNBAData(file: ArrayBuffer): NBAData {
  const wb = XLSX.read(file, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  if (rawRows.length === 0) throw new Error("Excel file is empty");

  // Normalize column names
  const rows = rawRows.map(normalizeHeaders);

  // Collect ALL keys across all rows (some rows may omit keys for empty cells)
  const allKeysSet = new Set<string>();
  const allOriginalKeysSet = new Set<string>();
  for (const row of rawRows) {
    for (const key of Object.keys(row)) {
      allOriginalKeysSet.add(key);
      allKeysSet.add(COLUMN_MAP[key] || key);
    }
  }

  // Validate that we can find the required columns
  const required = ["Player", "Date", "Opponent", "Minutes", "Points", "Rebounds", "Assists", "3PM"];
  const missing = required.filter(r => !allKeysSet.has(r));
  if (missing.length > 0) {
    throw new Error(`Missing columns: ${missing.join(", ")}. Found: ${Array.from(allOriginalKeysSet).join(", ")}`);
  }

  const teamsSet = new Set<string>();
  const playerGames: Record<string, GameLog[]> = {};

  // Forward-fill the Player name (grouped rows leave it blank after first)
  let currentPlayer = "";

  for (const row of rows) {
    const playerVal = row.Player != null && String(row.Player).trim() !== "" 
      ? String(row.Player).trim() 
      : "";
    
    if (playerVal) {
      currentPlayer = playerVal;
    }

    if (!currentPlayer) continue;

    const opp = String(row.Opponent ?? "").trim();
    if (!opp) continue;

    teamsSet.add(opp);

    if (!playerGames[currentPlayer]) playerGames[currentPlayer] = [];
    const pts = Number(row.Points) || 0;
    const reb = Number(row.Rebounds) || 0;
    const ast = Number(row.Assists) || 0;
    const tpm = Number(row["3PM"]) || 0;
    playerGames[currentPlayer].push({
      d: parseExcelDate(row.Date),
      opp,
      min: Number(row.Minutes) || 0,
      pts, reb, ast, "3pm": tpm,
      pra: pts + reb + ast,
      pa: pts + ast,
      pr: pts + reb,
      ra: reb + ast,
    });
  }

  // Sort games by date descending (parse dates for correct ordering)
  for (const name of Object.keys(playerGames)) {
    playerGames[name].sort((a, b) => {
      const da = new Date(a.d).getTime();
      const db = new Date(b.d).getTime();
      return db - da;
    });
  }

  const players: Record<string, PlayerData> = {};
  const allGames: GameLog[] = [];

  for (const [name, games] of Object.entries(playerGames)) {
    // Filter out 0-minute (DNP) games for calculations, keep them for display
    const playedGames = games.filter(g => g.min > 0);
    const n = playedGames.length;
    if (n === 0) continue; // skip players with only DNPs

    allGames.push(...playedGames);

    const avg: PlayerAvg = {
      pts: playedGames.reduce((s, g) => s + g.pts, 0) / n,
      reb: playedGames.reduce((s, g) => s + g.reb, 0) / n,
      ast: playedGames.reduce((s, g) => s + g.ast, 0) / n,
      "3pm": playedGames.reduce((s, g) => s + g["3pm"], 0) / n,
      pra: playedGames.reduce((s, g) => s + g.pra, 0) / n,
      pa: playedGames.reduce((s, g) => s + g.pa, 0) / n,
      pr: playedGames.reduce((s, g) => s + g.pr, 0) / n,
      ra: playedGames.reduce((s, g) => s + g.ra, 0) / n,
      min: playedGames.reduce((s, g) => s + g.min, 0) / n,
      n,
    };

    const variance: PlayerVariance = {
      pts: playedGames.reduce((s, g) => s + Math.pow(g.pts - avg.pts, 2), 0) / n,
      reb: playedGames.reduce((s, g) => s + Math.pow(g.reb - avg.reb, 2), 0) / n,
      ast: playedGames.reduce((s, g) => s + Math.pow(g.ast - avg.ast, 2), 0) / n,
      "3pm": playedGames.reduce((s, g) => s + Math.pow(g["3pm"] - avg["3pm"], 2), 0) / n,
      pra: playedGames.reduce((s, g) => s + Math.pow(g.pra - avg.pra, 2), 0) / n,
      pa: playedGames.reduce((s, g) => s + Math.pow(g.pa - avg.pa, 2), 0) / n,
      pr: playedGames.reduce((s, g) => s + Math.pow(g.pr - avg.pr, 2), 0) / n,
      ra: playedGames.reduce((s, g) => s + Math.pow(g.ra - avg.ra, 2), 0) / n,
    };

    // Group by opponent
    const vsOpp: Record<string, GameLog[]> = {};
    for (const g of playedGames) {
      if (!vsOpp[g.opp]) vsOpp[g.opp] = [];
      vsOpp[g.opp].push(g);
    }

    const vs_opp: Record<string, PlayerAvg> = {};
    for (const [opp, oppGames] of Object.entries(vsOpp)) {
      const on = oppGames.length;
      vs_opp[opp] = {
        pts: oppGames.reduce((s, g) => s + g.pts, 0) / on,
        reb: oppGames.reduce((s, g) => s + g.reb, 0) / on,
        ast: oppGames.reduce((s, g) => s + g.ast, 0) / on,
        "3pm": oppGames.reduce((s, g) => s + g["3pm"], 0) / on,
        pra: oppGames.reduce((s, g) => s + g.pra, 0) / on,
        pa: oppGames.reduce((s, g) => s + g.pa, 0) / on,
        pr: oppGames.reduce((s, g) => s + g.pr, 0) / on,
        ra: oppGames.reduce((s, g) => s + g.ra, 0) / on,
        min: oppGames.reduce((s, g) => s + g.min, 0) / on,
        n: on,
      };
    }

    players[name] = { avg, variance, recent: games.slice(0, 20), vs_opp };
  }

  // League averages
  const totalGames = allGames.length;
  const league_avg: LeagueAvg = {
    pts: allGames.reduce((s, g) => s + g.pts, 0) / totalGames,
    reb: allGames.reduce((s, g) => s + g.reb, 0) / totalGames,
    ast: allGames.reduce((s, g) => s + g.ast, 0) / totalGames,
    "3pm": allGames.reduce((s, g) => s + g["3pm"], 0) / totalGames,
    pra: allGames.reduce((s, g) => s + g.pra, 0) / totalGames,
    pa: allGames.reduce((s, g) => s + g.pa, 0) / totalGames,
    pr: allGames.reduce((s, g) => s + g.pr, 0) / totalGames,
    ra: allGames.reduce((s, g) => s + g.ra, 0) / totalGames,
  };

  // Opponent defense (avg stats allowed per team)
  const oppGames: Record<string, GameLog[]> = {};
  for (const g of allGames) {
    if (!oppGames[g.opp]) oppGames[g.opp] = [];
    oppGames[g.opp].push(g);
  }

  const opp_defense: Record<string, LeagueAvg> = {};
  for (const [team, games] of Object.entries(oppGames)) {
    const tn = games.length;
    opp_defense[team] = {
      pts: games.reduce((s, g) => s + g.pts, 0) / tn,
      reb: games.reduce((s, g) => s + g.reb, 0) / tn,
      ast: games.reduce((s, g) => s + g.ast, 0) / tn,
      "3pm": games.reduce((s, g) => s + g["3pm"], 0) / tn,
      pra: games.reduce((s, g) => s + g.pra, 0) / tn,
      pa: games.reduce((s, g) => s + g.pa, 0) / tn,
      pr: games.reduce((s, g) => s + g.pr, 0) / tn,
      ra: games.reduce((s, g) => s + g.ra, 0) / tn,
    };
  }

  // Derive rosters: group players who share the same (date, opponent) — they're teammates
  const dateOppGroups: Record<string, Set<string>> = {};
  for (const [name, games] of Object.entries(playerGames)) {
    for (const g of games) {
      const key = `${g.d}|${g.opp}`;
      if (!dateOppGroups[key]) dateOppGroups[key] = new Set();
      dateOppGroups[key].add(name);
    }
  }

  // Count co-occurrences to find teammates
  const coCount: Record<string, Record<string, number>> = {};
  for (const group of Object.values(dateOppGroups)) {
    const members = Array.from(group);
    for (const p of members) {
      if (!coCount[p]) coCount[p] = {};
      for (const q of members) {
        if (p !== q) coCount[p][q] = (coCount[p][q] || 0) + 1;
      }
    }
  }

  // Build clusters via BFS, then assign teams using constraint propagation
  const clusters: Set<string>[] = [];
  const visited = new Set<string>();

  for (const name of Object.keys(players)) {
    if (visited.has(name)) continue;
    const cluster = new Set<string>([name]);
    const queue = [name];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      const peers = coCount[cur] || {};
      for (const [peer, count] of Object.entries(peers)) {
        if (!cluster.has(peer) && count >= 3 && players[peer]) {
          cluster.add(peer);
          queue.push(peer);
        }
      }
    }
    for (const p of cluster) visited.add(p);
    clusters.push(cluster);
  }

  // For each cluster, compute candidate teams (teams the cluster never faced)
  const clusterCandidates: Map<number, Set<string>> = new Map();
  for (let i = 0; i < clusters.length; i++) {
    const clusterOpps = new Set<string>();
    for (const p of clusters[i]) {
      for (const g of (playerGames[p] || [])) {
        clusterOpps.add(g.opp);
      }
    }
    const candidates = new Set(Array.from(teamsSet).filter(t => !clusterOpps.has(t)));
    clusterCandidates.set(i, candidates);
  }

  // Constraint propagation: assign clusters with exactly 1 candidate, then eliminate
  const clusterTeam: Map<number, string> = new Map();
  const assignedTeams = new Set<string>();

  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < clusters.length; i++) {
      if (clusterTeam.has(i)) continue;
      const candidates = clusterCandidates.get(i)!;
      // Remove already-assigned teams
      for (const t of assignedTeams) candidates.delete(t);
      if (candidates.size === 1) {
        const team = Array.from(candidates)[0];
        clusterTeam.set(i, team);
        assignedTeams.add(team);
        progress = true;
      }
    }
  }

  // Fallback for any remaining unassigned clusters
  for (let i = 0; i < clusters.length; i++) {
    if (clusterTeam.has(i)) continue;
    const candidates = clusterCandidates.get(i)!;
    for (const t of assignedTeams) candidates.delete(t);
    if (candidates.size > 0) {
      const team = Array.from(candidates)[0];
      clusterTeam.set(i, team);
      assignedTeams.add(team);
    } else {
      clusterTeam.set(i, `Team_${i + 1}`);
    }
  }

  // Build maps
  const playerTeamMap: Record<string, string> = {};
  const teamPlayersMap: Record<string, Set<string>> = {};
  for (let i = 0; i < clusters.length; i++) {
    const team = clusterTeam.get(i)!;
    if (!teamPlayersMap[team]) teamPlayersMap[team] = new Set();
    for (const p of clusters[i]) {
      playerTeamMap[p] = team;
      teamPlayersMap[team].add(p);
    }
  }

  const rosters: Record<string, string[]> = {};
  for (const [team, members] of Object.entries(teamPlayersMap)) {
    rosters[team] = Array.from(members).sort();
  }

  return {
    players,
    teams: Array.from(teamsSet).sort(),
    league_avg,
    opp_defense,
    rosters,
    player_teams: playerTeamMap,
  };
}
