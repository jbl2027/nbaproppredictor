"""
Fetches today's NBA injury report using the nbainjuries package
and inserts OUT/DOUBTFUL players into the Supabase injury_reports table.
Uses custom headers to avoid 403 blocks from NBA.com on cloud servers.
"""

import os
import json
import requests
from datetime import datetime

# ---------- config ----------
SUPABASE_URL = os.environ["SUPABASE_URL"]
SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
SB_HEADERS = {
    "apikey": SERVICE_ROLE_KEY,
    "Authorization": f"Bearer {SERVICE_ROLE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=minimal",
}
TABLE_URL = f"{SUPABASE_URL}/rest/v1/injury_reports"

INCLUDED_STATUSES = {"out", "doubtful"}

# Browser-like headers to pass to nbainjuries to avoid 403
BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Referer": "https://official.nba.com/",
}


def fetch_injuries():
    """Fetch today's injury report via the nbainjuries package with custom headers."""
    from nbainjuries import injury

    now = datetime.now()

    # Try multiple timestamps — reports are at :00 and :30 of each hour
    # Work backwards from current time to find the latest available report
    attempts = []
    hour = now.hour
    minute = 30 if now.minute >= 30 else 0

    for _ in range(6):  # Try last 3 hours of reports
        attempts.append(datetime(now.year, now.month, now.day, hour, minute))
        if minute == 0:
            minute = 30
            hour -= 1
        else:
            minute = 0
        if hour < 0:
            break

    report = None
    for ts in attempts:
        try:
            print(f"  Trying report at {ts.strftime('%Y-%m-%d %I:%M %p')} ET...")
            result = injury.get_reportdata(ts, **BROWSER_HEADERS)
            if result is not None:
                report = result
                print(f"  ✓ Found report at {ts.strftime('%I:%M %p')} ET")
                break
        except Exception as e:
            print(f"  ✗ {ts.strftime('%I:%M %p')}: {e}")
            continue

    if report is None:
        print("No injury report available.")
        return []

    # get_reportdata returns (json_output, df_output) when return_df is default
    if isinstance(report, tuple):
        json_data = report[0]
    else:
        json_data = report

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
        headers=SB_HEADERS,
    )
    if resp.status_code not in (200, 204):
        print(f"Warning: delete returned {resp.status_code}: {resp.text}")
    else:
        print(f"Cleared existing injuries for {game_date}")


def insert_injuries(players: list, game_date: str):
    """Insert injury records into Supabase."""
    rows = [{**p, "game_date": game_date} for p in players]
    resp = requests.post(TABLE_URL, headers=SB_HEADERS, data=json.dumps(rows))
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
