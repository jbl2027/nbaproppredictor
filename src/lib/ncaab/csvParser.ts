export function parseCSV(text: string): Record<string, any>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === "," && !inQ) { result.push(current.trim()); current = ""; }
      else current += ch;
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]).map((h, i) => h.trim() === "" ? `_blank_${i}` : h.trim());

  return lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj: Record<string, any> = {};
    headers.forEach((h, i) => {
      const v = vals[i]?.trim() ?? "";
      const n = parseFloat(v.replace(/,/g, ""));
      obj[h] = isNaN(n) || v === "" ? v : n;
    });
    return obj;
  });
}
