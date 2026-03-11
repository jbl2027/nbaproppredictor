"""
Fetches today's NBA injury report using the nbainjuries package
and upserts OUT/DOUBTFUL players into the Supabase injury_reports table.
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


def fetch_injuries():
    """Fetch today's injury report via the nbainjuries package."""
    from nbainjuries import injury

    now = datetime.now()
    report = injury.get_reportdata(now)

    if report is None:
        print("No injury report available for today.")
        return []

    # get_reportdata returns (json_output, df_output) when called with defaults
    # but the API may vary — handle both cases
    if isinstance(report, tuple):
        json_data = report[0]
    else:
        json_data = report

    # json_data is a list of dicts with keys like:
    # Game, Team, Player, Status, Reason, etc.
    if isinstance(json_data, str):
        json_data = json.loads(json_data)

    players = []
    for entry in json_data:
        status_raw = (entry.get("Current Status") or entry.get("Status") or "").strip()
        if status_raw.lower() not in INCLUDED_STATUSES:
            continue

        player_name = (entry.get("Player Name") or entry.get("Player") or "").strip()
        team = (entry.get("Team") or "").strip()
        reason = (entry.get("Reason") or entry.get("Category") or "").strip()

        if not player_name or not team:
            continue

        players.append({
            "player_name": player_name,
            "team": team,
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
