import * as XLSX from "xlsx";
import type { NBAData, PlayerData, GameLog, PlayerAvg, PlayerVariance, LeagueAvg } from "./types";

interface RawRow {
  Player: string;
  Date: string;
  Opponent: string;
  Minutes: number;
  Points: number;
  Rebounds: number;
  Assists: number;
  "3PM": number;
}

export function parseExcelToNBAData(file: ArrayBuffer): NBAData {
  const wb = XLSX.read(file, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<RawRow>(sheet);

  if (rows.length === 0) throw new Error("Excel file is empty");

  // Validate columns
  const required = ["Player", "Date", "Opponent", "Minutes", "Points", "Rebounds", "Assists", "3PM"];
  const headers = Object.keys(rows[0]);
  const missing = required.filter(r => !headers.includes(r));
  if (missing.length > 0) {
    throw new Error(`Missing columns: ${missing.join(", ")}. Required: ${required.join(", ")}`);
  }

  const teamsSet = new Set<string>();
  const playerGames: Record<string, GameLog[]> = {};

  for (const row of rows) {
    const name = String(row.Player).trim();
    const opp = String(row.Opponent).trim();
    teamsSet.add(opp);

    if (!playerGames[name]) playerGames[name] = [];
    playerGames[name].push({
      d: String(row.Date),
      opp,
      min: Number(row.Minutes) || 0,
      pts: Number(row.Points) || 0,
      reb: Number(row.Rebounds) || 0,
      ast: Number(row.Assists) || 0,
      "3pm": Number(row["3PM"]) || 0,
    });
  }

  // Sort games by date descending
  for (const name of Object.keys(playerGames)) {
    playerGames[name].sort((a, b) => b.d.localeCompare(a.d));
  }

  const players: Record<string, PlayerData> = {};
  const allGames: GameLog[] = [];

  for (const [name, games] of Object.entries(playerGames)) {
    allGames.push(...games);
    const n = games.length;

    const avg: PlayerAvg = {
      pts: games.reduce((s, g) => s + g.pts, 0) / n,
      reb: games.reduce((s, g) => s + g.reb, 0) / n,
      ast: games.reduce((s, g) => s + g.ast, 0) / n,
      "3pm": games.reduce((s, g) => s + g["3pm"], 0) / n,
      min: games.reduce((s, g) => s + g.min, 0) / n,
      n,
    };

    const variance: PlayerVariance = {
      pts: games.reduce((s, g) => s + Math.pow(g.pts - avg.pts, 2), 0) / n,
      reb: games.reduce((s, g) => s + Math.pow(g.reb - avg.reb, 2), 0) / n,
      ast: games.reduce((s, g) => s + Math.pow(g.ast - avg.ast, 2), 0) / n,
      "3pm": games.reduce((s, g) => s + Math.pow(g["3pm"] - avg["3pm"], 2), 0) / n,
    };

    // Group by opponent
    const vsOpp: Record<string, GameLog[]> = {};
    for (const g of games) {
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
    };
  }

  return {
    players,
    teams: Array.from(teamsSet).sort(),
    league_avg,
    opp_defense,
  };
}
