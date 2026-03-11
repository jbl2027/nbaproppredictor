"""
Fetches today's NBA injury report from the official NBA API
and inserts OUT/DOUBTFUL players into the Supabase injury_reports table.
"""

import os
import json
import requests
from datetime import datetime

# ---------- config ----------
SUPABASE_URL = os.environ["SUPABASE_URL"]
SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
HEADERS = {
    "apikey": SERVICE_ROLE_KEY,
    "Authorization": f"Bearer {SERVICE_ROLE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=minimal",
}
TABLE_URL = f"{SUPABASE_URL}/rest/v1/injury_reports"

# Statuses we care about
INCLUDED_STATUSES = {"out", "doubtful"}

# NBA official injury report JSON endpoint
NBA_INJURY_URL = "https://cdn.nba.com/static/json/liveData/injuries/injuries_all.json"


def fetch_injuries():
    """Fetch injury report from the official NBA CDN API."""
    resp = requests.get(NBA_INJURY_URL, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json",
        "Referer": "https://www.nba.com/",
        "Origin": "https://www.nba.com",
    }, timeout=30)

    if resp.status_code != 200:
        print(f"Failed to fetch NBA injuries: {resp.status_code}")
        print(resp.text[:500])
        return []

    data = resp.json()

    # The JSON structure has: { "league": { "standard": [ { "teamName": ..., "players": [...] } ] } }
    # Or newer format: { "leagueInjuries": [ { "team": ..., "players": [...] } ] }
    players = []

    # Try newer format first
    league_injuries = data.get("leagueInjuries") or []
    if not league_injuries:
        # Try older format
        league = data.get("league", {})
        league_injuries = league.get("standard", [])

    for team_entry in league_injuries:
        team_name = (
            team_entry.get("teamName")
            or team_entry.get("team", "")
        )

        team_players = team_entry.get("players", [])
        for p in team_players:
            # Handle different field naming conventions
            first = p.get("firstName", "")
            last = p.get("lastName", "")
            player_name = f"{first} {last}".strip()

            if not player_name:
                player_name = p.get("name", "").strip()

            status_raw = (
                p.get("injuryStatus")
                or p.get("gameStatus")
                or p.get("status")
                or ""
            ).strip()

            if status_raw.lower() not in INCLUDED_STATUSES:
                continue

            reason = (
                p.get("comment")
                or p.get("reason")
                or p.get("description")
                or ""
            ).strip()

            if not player_name:
                continue

            players.append({
                "player_name": player_name,
                "team": team_name,
                "status": status_raw.upper(),
                "notes": reason if reason else None,
            })

    return players


def clear_today(game_date: str):
    """Delete all injury reports for today so we start fresh."""
    resp = requests.delete(
        f"{TABLE_URL}?game_date=eq.{game_date}",
        headers=HEADERS,
    )
    if resp.status_code not in (200, 204):
        print(f"Warning: delete returned {resp.status_code}: {resp.text}")
    else:
        print(f"Cleared existing injuries for {game_date}")


def insert_injuries(players: list, game_date: str):
    """Insert injury records into Supabase."""
    rows = [{**p, "game_date": game_date} for p in players]
    resp = requests.post(TABLE_URL, headers=HEADERS, data=json.dumps(rows))
    if resp.status_code not in (200, 201):
        print(f"Error inserting injuries: {resp.status_code} {resp.text}")
        raise SystemExit(1)
    print(f"Inserted {len(rows)} injury records for {game_date}")


def main():
    game_date = datetime.now().strftime("%Y-%m-%d")
    print(f"Fetching NBA injuries for {game_date}...")

    players = fetch_injuries()
    print(f"Found {len(players)} OUT/DOUBTFUL players")

    if not players:
        print("No injuries to insert. Done.")
        return

    clear_today(game_date)
    insert_injuries(players, game_date)
    print("Done!")


if __name__ == "__main__":
    main()
