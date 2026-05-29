// World Cup team-name matching between The Odds API names and our ratings table.
// Explicit aliases first, then Jaro-Winkler fuzzy fallback.

const ALIASES: Record<string, string> = {
  "usa": "United States",
  "united states of america": "United States",
  "bosnia herzegovina": "Bosnia and Herzegovina",
  "bosnia and herzegovina": "Bosnia and Herzegovina",
  "korea republic": "South Korea",
  "republic of korea": "South Korea",
  "ivory coast": "Ivory Coast",
  "cote divoire": "Ivory Coast",
  "turkiye": "Turkey",
  "czechia": "Czech Republic",
};

function normalize(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents (Curaçao -> curacao)
    .replace(/&/g, " and ")
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function jaroWinkler(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length, len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0;
  const matchDistance = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);
  let matches = 0, transpositions = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true; s2Matches[j] = true; matches++; break;
    }
  }
  if (matches === 0) return 0;
  let k = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }
  const jaro = (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, Math.min(len1, len2)); i++) {
    if (s1[i] === s2[i]) prefix++; else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Resolve an external (Odds API) team name to a name in our ratings set.
 * Returns null when no confident match is found.
 */
export function resolveTeamName(external: string, ratingNames: string[]): string | null {
  const norm = normalize(external);

  // Exact normalized match.
  for (const r of ratingNames) {
    if (normalize(r) === norm) return r;
  }

  // Alias map.
  const alias = ALIASES[norm];
  if (alias) {
    const exact = ratingNames.find((r) => normalize(r) === normalize(alias));
    if (exact) return exact;
  }

  // Fuzzy fallback.
  let best: string | null = null;
  let bestScore = 0;
  for (const r of ratingNames) {
    const score = jaroWinkler(norm, normalize(r));
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return bestScore >= 0.85 ? best : null;
}
