/** Splits the paths box into a clean list of plain paths, one per line or comma separated. */
export function parsePaths(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter(Boolean);
}
