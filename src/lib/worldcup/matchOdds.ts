// Match a fixture (ratings-table names) to a cached odds row (Odds API names).
// Odds API may flip home/away on neutral venues, so we align decimals to the
// fixture's home/away orientation.
import { resolveTeamName } from "./teamMatching";
import type { WorldCupFixture, MatchOdds } from "./types";

export interface OddsDbRow {
  event_id: string;
  home_team: string;
  away_team: string;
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
