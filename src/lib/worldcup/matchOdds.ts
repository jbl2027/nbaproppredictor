// Match a fixture (ratings-table names) to a cached odds row (Odds API names).
// Odds API may flip home/away on neutral venues, so we align decimals to the
// fixture's home/away orientation.
import { resolveTeamName } from "./teamMatching";
import { FIXTURES } from "./fixtures";
import type { WorldCupFixture, MatchOdds } from "./types";

export interface OddsDbRow {
  event_id: string;
  home_team: string;
  away_team: string;
  commence_time?: string | null;
  home_decimal: number | null;
  draw_decimal: number | null;
  away_decimal: number | null;
  over_decimal: number | null;
  under_decimal: number | null;
  total_point: number | null;
  btts_yes_decimal: number | null;
  btts_no_decimal: number | null;
  bookmaker: string | null;
}

// Host nations get a home-field boost when listed as the home side.
const HOST_NATIONS = new Set(["United States", "Canada", "Mexico"]);

export interface ResolvedFixture {
  fixture: WorldCupFixture;
  eventId: string | null;
  odds: MatchOdds | null;
}

function oddsFromRow(row: OddsDbRow, aligned: boolean): MatchOdds {
  return {
    bookmaker: row.bookmaker,
    home: aligned ? row.home_decimal : row.away_decimal,
    away: aligned ? row.away_decimal : row.home_decimal,
    draw: row.draw_decimal,
    over: row.over_decimal,
    under: row.under_decimal,
    totalPoint: row.total_point,
    bttsYes: row.btts_yes_decimal,
    bttsNo: row.btts_no_decimal,
  };
}

// Combine the static group-stage fixtures with any extra odds events that
// aren't part of that list (knockout rounds, etc.). Knockout games appear in
// the odds cache as soon as the bookmaker posts them, so we surface every
// resolvable event automatically instead of relying on a hardcoded schedule.
export function buildAllFixtures(
  oddsRows: OddsDbRow[],
  ratingNames: string[],
): ResolvedFixture[] {
  const used = new Set<string>();
  const resolved: ResolvedFixture[] = [];

  // 1. Static fixtures matched to their odds event.
  for (const fx of FIXTURES) {
    const { eventId, odds } = matchFixtureToOdds(fx, oddsRows, ratingNames);
    if (eventId) used.add(eventId);
    resolved.push({ fixture: fx, eventId, odds });
  }

  // 2. Dynamic fixtures from any odds event not already consumed.
  for (const row of oddsRows) {
    if (!row.event_id || used.has(row.event_id)) continue;
    const rh = resolveTeamName(row.home_team, ratingNames);
    const ra = resolveTeamName(row.away_team, ratingNames);
    if (!rh || !ra || rh === ra) continue;
    used.add(row.event_id);

    const fixture: WorldCupFixture = {
      date: (row.commence_time ?? "").slice(0, 10),
      home: rh,
      away: ra,
      venue_country: "",
      host_team: HOST_NATIONS.has(rh) ? rh : "",
    };
    resolved.push({ fixture, eventId: row.event_id, odds: oddsFromRow(row, true) });
  }

  return resolved;
}

export interface FixtureOddsMatch {
  eventId: string | null;
  odds: MatchOdds | null;
}

export function matchFixtureToOdds(
  fx: WorldCupFixture,
  oddsRows: OddsDbRow[],
  ratingNames: string[],
): FixtureOddsMatch {
  for (const row of oddsRows) {
    const rh = resolveTeamName(row.home_team, ratingNames);
    const ra = resolveTeamName(row.away_team, ratingNames);
    if (!rh || !ra) continue;
    const aligned = rh === fx.home && ra === fx.away;
    const swapped = rh === fx.away && ra === fx.home;
    if (!aligned && !swapped) continue;

    const odds: MatchOdds = {
      bookmaker: row.bookmaker,
      home: aligned ? row.home_decimal : row.away_decimal,
      away: aligned ? row.away_decimal : row.home_decimal,
      draw: row.draw_decimal,
      over: row.over_decimal,
      under: row.under_decimal,
      totalPoint: row.total_point,
      bttsYes: row.btts_yes_decimal,
      bttsNo: row.btts_no_decimal,
    };
    return { eventId: row.event_id, odds };
  }
  return { eventId: null, odds: null };
}
