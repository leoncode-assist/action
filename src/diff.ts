export function parseChangedLines(patch: string): Set<number> {
  const lines = new Set<number>();
  let newLine = 0;

  for (const line of String(patch || "").split("\n")) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      newLine = Number.parseInt(hunk[1], 10);
      continue;
    }
    if (!line || line.startsWith("\\ No newline")) continue;
    if (line.startsWith("+") && !line.startsWith("+++")) {
      lines.add(newLine);
      newLine += 1;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      continue;
    } else {
      newLine += 1;
    }
  }

  return lines;
}
