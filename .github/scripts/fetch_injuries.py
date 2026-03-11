"""
Fetches today's NBA injury report from ESPN's public API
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

# ESPN NBA teams endpoint (includes injury data per team)
ESPN_NBA_TEAMS_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams"


def fetch_injuries():
    """Fetch injury data from ESPN's public API by iterating NBA teams."""
    # First get all team IDs
    resp = requests.get(ESPN_NBA_TEAMS_URL, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    }, timeout=30)

    if resp.status_code != 200:
        print(f"Failed to fetch ESPN teams: {resp.status_code}")
        return []

    teams_data = resp.json()
    teams = []
    for team in teams_data.get("sports", [{}])[0].get("leagues", [{}])[0].get("teams", []):
        t = team.get("team", {})
        teams.append({
            "id": t.get("id"),
            "name": t.get("displayName", ""),
            "abbreviation": t.get("abbreviation", ""),
        })

    print(f"Found {len(teams)} NBA teams")

    players = []
    for team in teams:
        team_id = team["id"]
        # ESPN injuries endpoint per team
        url = f"https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/{team_id}/injuries"
        try:
            resp = requests.get(url, headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            }, timeout=15)

            if resp.status_code != 200:
                print(f"  Skipping {team['abbreviation']}: HTTP {resp.status_code}")
                continue

            data = resp.json()
            team_injuries = data.get("injuries", [])

            # ESPN may nest injuries under categories
            for category in team_injuries:
                items = category.get("injuries", []) if isinstance(category, dict) else []
                if isinstance(category, dict) and "athlete" in category:
                    # Single injury format
                    items = [category]

                for item in items:
                    athlete = item.get("athlete", {})
                    player_name = athlete.get("displayName", "").strip()
                    status_raw = (item.get("status") or "").strip()

                    # ESPN uses "Out", "Doubtful", "Day-To-Day", "Questionable"
                    if status_raw.lower() not in INCLUDED_STATUSES:
                        continue

                    # Get injury details
                    details = item.get("details", {})
                    reason = (
                        details.get("detail", "")
                        or details.get("type", "")
                        or item.get("shortComment", "")
                    ).strip()

                    if not player_name:
                        continue

                    players.append({
                        "player_name": player_name,
                        "team": team["name"],
                        "status": status_raw.upper(),
                        "notes": reason if reason else None,
                    })

            team_count = sum(1 for i in players if i["team"] == team["name"])
            if team_count > 0:
                print(f"  {team['abbreviation']}: {team_count} OUT/DOUBTFUL")

        except Exception as e:
            print(f"  Error fetching {team['abbreviation']}: {e}")
            continue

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
    print(f"\nTotal: {len(players)} OUT/DOUBTFUL players")

    if not players:
        print("No injuries to insert. Done.")
        return

    clear_today(game_date)
    insert_injuries(players, game_date)
    print("Done!")


if __name__ == "__main__":
    main()
