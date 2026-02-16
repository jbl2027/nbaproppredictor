/**
 * Fuzzy player name matching between API names and Excel dataset names.
 */

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function jaroWinkler(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length;
  const len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0;

  const matchDistance = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);
  const s1Matches = new Array(len1).fill(false);
  const s2Matches = new Array(len2).fill(false);

  let matches = 0;
  let transpositions = 0;

  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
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

  const jaro =
    (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  for (let i = 0; i < Math.min(4, Math.min(len1, len2)); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }

  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Find the best matching player name from the dataset for a given API name.
 * Returns null if no good match found (threshold 0.85).
 */
export function findBestMatch(
  apiName: string,
  datasetNames: string[]
): string | null {
  const normalizedApi = normalize(apiName);

  // Exact match first
  for (const name of datasetNames) {
    if (normalize(name) === normalizedApi) return name;
  }

  // Fuzzy match
  let bestScore = 0;
  let bestMatch: string | null = null;

  for (const name of datasetNames) {
    const score = jaroWinkler(normalizedApi, normalize(name));
    if (score > bestScore) {
      bestScore = score;
      bestMatch = name;
    }
  }

  return bestScore >= 0.85 ? bestMatch : null;
}

/**
 * Build a lookup cache for all API names -> dataset names.
 */
export function buildNameCache(
  apiNames: string[],
  datasetNames: string[]
): Map<string, string | null> {
  const cache = new Map<string, string | null>();
  for (const apiName of apiNames) {
    cache.set(apiName, findBestMatch(apiName, datasetNames));
  }
  return cache;
}
